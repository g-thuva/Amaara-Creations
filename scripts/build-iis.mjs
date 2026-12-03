// Fresh Windows IIS package. Does not deploy, read developer env files or connect to SQL.
import { spawnSync } from 'node:child_process';
import { mkdirSync, existsSync, readFileSync, writeFileSync, cpSync, readdirSync, rmSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(root, process.argv[2] || '.runtime/iis-trial');
if (!output.startsWith(resolve(root, '.runtime') + '/') && !output.startsWith(resolve(root, '.runtime') + '\\')) throw Error('Output must be below .runtime.');
if (existsSync(output)) throw Error('Use a new output directory; existing releases are never overwritten.');
if (Number(process.versions.node.split('.')[0]) < 22) throw Error('Node 22+ is required.');
mkdirSync(output, { recursive: true });
const site = join(output, 'site');
const emptyEnv = join(output, 'empty-env');
mkdirSync(emptyEnv);
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('VITE_')));
Object.assign(env, { VITE_SINGLE_SITE: 'true', VITE_API_BASE_URL: '/api/v1', VITE_MEDIA_BASE_URL: '/', VITE_ROUTER_MODE: 'browser', DOTNET_ENVIRONMENT: 'Production', ASPNETCORE_ENVIRONMENT: 'Production' });
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, env, stdio: 'inherit', shell: process.platform === 'win32' && command === npm });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(`${command} failed (${result.status}).`);
}
run(npm, ['--prefix', 'client', 'ci']);
run('dotnet', ['publish', 'be/be.csproj', '-c', 'Release', '-r', 'win-x64', '--self-contained', 'false', '-o', site, '-p:ContinuousIntegrationBuild=true']);
// Never include environment-specific configuration or developer secrets in the artifact.
for (const name of readdirSync(site)) if (/^appsettings\..+\.json$/i.test(name)) rmSync(join(site, name));
const settings = JSON.parse(readFileSync(join(root, 'be/appsettings.json'), 'utf8').replace(/^\uFEFF/, ''));
Object.assign(settings, {
  ConnectionStrings: { DefaultConnection: '' }, AllowedHosts: '',
  Hosting: { SingleSite: true }, Storage: { Provider: 'Local', AllowLocalInProduction: true },
  DataProtection: { KeysPath: 'App_Data/DataProtectionKeys' },
  Administration: { Enabled: false, AllowedOrigins: [] },
  AdminBootstrap: { Enabled: false }, Email: { Enabled: false, Provider: 'SMTP' },
  Zahls: { Enabled: false }, Datatrans: { Enabled: false },
  ReleaseControls: { AcceptNewPayments: false, AcceptUploads: false, AllowAdminChanges: false },
  PublicSite: { BaseUrl: '' }, Cors: { AllowedOrigins: [] }
});
settings.Jwt = { Issuer: 'AmaaraCreations', Audience: 'AmaaraCreationsUsers', AccessTokenMinutes: 15 };
settings.Authentication.FrontendBaseUrl = '';
writeFileSync(join(site, 'appsettings.json'), JSON.stringify(settings, null, 2) + '\n');
cpSync(join(root, 'deploy/iis/web.config'), join(site, 'web.config'));
env.VITE_PUBLIC_BASE_PATH = '/';
run(process.execPath, ['scripts/build-iis-client.mjs', 'production', emptyEnv]);
env.VITE_PUBLIC_BASE_PATH = '/staff/';
run(process.execPath, ['scripts/build-iis-client.mjs', 'admin', emptyEnv]);
run(npm, ['--prefix', 'client', 'run', 'check:isolation']);
const filter = source => !source.split(/[\\/]/).includes('.vite') && !source.endsWith('.map');
cpSync(join(root, 'client/dist'), join(site, 'wwwroot'), { recursive: true, filter });
cpSync(join(root, 'client/dist-admin'), join(site, 'wwwroot/staff'), { recursive: true, filter });
if (existsSync(join(site, 'wwwroot/uploads')) || existsSync(join(site, 'App_Data'))) throw Error('Persistent data must not be in the release package.');
run('dotnet', ['tool', 'restore']);
run('dotnet', ['ef', 'migrations', 'has-pending-model-changes', '--project', 'be', '--configuration', 'Release']);
run('dotnet', ['ef', 'migrations', 'script', '--idempotent', '--project', 'be', '--configuration', 'Release', '--output', join(output, 'migrations.sql')]);
const sqlPath = join(output, 'migrations.sql');
writeFileSync(sqlPath, 'SET ANSI_NULLS ON;\nSET QUOTED_IDENTIFIER ON;\nGO\n' + readFileSync(sqlPath, 'utf8').replace(/^\uFEFF/, ''));
function files(directory, prefix = '') {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory()
    ? files(join(directory, entry.name), prefix + entry.name + '/')
    : [{ path: prefix + entry.name, sha256: createHash('sha256').update(readFileSync(join(directory, entry.name))).digest('hex') }]);
}
writeFileSync(join(output, 'manifest.json'), JSON.stringify({ runtime: 'win-x64', hosting: 'single-site', files: files(site) }, null, 2));
console.log(`IIS package: ${site}\nMigration script (review before applying): ${join(output, 'migrations.sql')}`);
