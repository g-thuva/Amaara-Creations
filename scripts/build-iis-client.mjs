// envDir is a Vite API option, not a CLI flag. Keep developer .env files out.
import { build } from '../client/node_modules/vite/dist/node/index.js';
import { resolve } from 'node:path';
if (!['production', 'admin'].includes(process.argv[2]) || !process.argv[3]) throw Error('Mode and isolated env directory required.');
await build({
  root: resolve('client'),
  configFile: resolve('client/vite.config.js'),
  mode: process.argv[2],
  envDir: resolve(process.argv[3]),
});
