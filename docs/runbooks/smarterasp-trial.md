# SmarterASP.NET fresh single-site trial

This is preparation, not evidence of a hosted deployment. No AWS resource, DNS record, Pages workflow or preview URL is changed. Use a new trial database and empty uploads. The earlier Zurich resources were deleted; no restore or migration from AWS is assumed.

## What the package does

The existing .NET 8 project, SQL Server migrations, Vite configuration and `build:admin` entry are reused. Storefront `/`, staff `/staff/`, API `/api/v1`, health `/health/ready`, public media `/uploads/` all belong to one IIS application. No second IIS application or Node process is needed. Staff assets remain a separate build but **same-origin hosting cannot provide the original origin-level isolation**: storefront scripts share the staff origin. Existing backend role/MFA/session/Origin checks remain. Do not claim same-origin assets are an identity-aware gateway.

`Hosting:SingleSite=true` enables explicit SPA fallbacks, excluding API, health, upload, asset, font and private paths. Missing files remain 404; POSTs never return React HTML. Two small frontend opt-ins support the fixed `/staff/login` handoff and root shared sign-in. Without `VITE_SINGLE_SITE=true`, the existing separate-origin policy is unchanged. Pages workflow and Vite development defaults are untouched.

## Reproducible package

Prerequisites: Node 22+, SDK matching `global.json` (8.0.416 with its roll-forward policy). Build on Windows or a CI runner; the host only needs the .NET 8 Windows Hosting Bundle and x64 IIS worker. Do not run tests/restores concurrently with this command because they share `be/obj`.

```powershell
node scripts/build-iis.mjs .runtime/iis-trial-01
```

Use a NEW output directory each run. The script runs `npm ci`, publishes for `win-x64` framework-dependent, builds both applications with an empty Vite env directory, checks storefront isolation, checks EF model drift, writes an idempotent SQL script, and hashes site files in `manifest.json`. It strips environment-specific JSON, uses secret-free defaults, and excludes uploads/private data. Existing developer Vite env files are never read. Base paths are explicitly exported because `vite.config.js` reads `process.env`.

Underlying publish command:

```powershell
dotnet publish be/be.csproj -c Release -r win-x64 --self-contained false -o .runtime/iis-trial-01/site -p:ContinuousIntegrationBuild=true
```

Use the wrapper to assemble React output, sanitized settings, IIS configuration and migrations; bare `dotnet publish` does not assemble the complete site. Upload only CONTENTS of `site/` into the IIS application root, so `web.config` and `be.dll` are directly there and the frontend is in `wwwroot/`. Do not set the IIS physical root to `wwwroot`.

## Required trial control-panel information

1. Activate one trial site. Provide its assigned temporary hostname and HTTPS URL. Enable SSL in the panel (or ask support to provide HTTPS for the assigned hostname); do not test secure-cookie sign-in over HTTP.
2. Confirm ASP.NET Core 8 Hosting Bundle and an x64 application pool are available. Request Always On/preload if offered: the app contains background payment/email maintenance, which cannot run while a shared-host pool is idle or recycled.
3. Database Manager → MSSQL: create a NEW empty database. Obtain server/port, assigned database name, username and password. Do not assume the host permits CREATE DATABASE or your preferred DB name.
4. Website/File Manager: obtain the application physical path and write-permission controls. Enable Modify for the application identity on `wwwroot/uploads`, `App_Data/private-media`, and `App_Data/DataProtectionKeys` only. Keep binaries/configuration non-writable by the application if the panel allows it.
5. Provide the panel's secure upload/Web Deploy route through an approved session; never paste account/FTP/SQL passwords into chat. Do not publish with any option that deletes unmatched server files.

Provider references: [trial](https://www.smarterasp.net/free_trial), [database manager and SMTP limitations](https://www.smarterasp.net/faq), [IIS configuration](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/iis/web-config). Panel labels/features must be confirmed on the actual account. Trial SMTP is not included according to the provider FAQ; external authenticated SMTP must be verified with support, not assumed.

## Fresh schema: explicit step before first start

Keep the site stopped or put `app_offline.htm` in the application root. Connect using SSMS or the host's SQL tool to the exact assigned empty database. Verify `SELECT DB_NAME();` first. Review the generated `migrations.sql`, then run the entire script with GO batch support. It sets ANSI_NULLS and QUOTED_IDENTIFIER; with sqlcmd use `-N -I -b -d ASSIGNED_DATABASE -i migrations.sql` and the password prompt, never `-P` on a shared command line. Use valid certificate validation; do not routinely enable TrustServerCertificate.

This applies ALL existing migrations; no new migration is introduced. Nothing auto-migrates at API startup. If any tables already exist, stop: identify the source/history and review pending migrations before treating the database as empty. In particular, cart variants/customer requests/session/customer lifecycle migrations must not be casually rolled back over existing data.

Run `deploy/iis/database-check.sql` against the trial. Compare each history ID with committed migration files (currently 22); do not rely solely on a count. Record allocated/used data and log sizes against the host's 1 GB quota definition. No actual database size is claimed without this output.

## Secrets and host-only configuration

The package deliberately cannot start until configured. Prefer host control-panel environment variables if available. Keys use `__` for nesting, e.g. `ConnectionStrings__DefaultConnection`, `Jwt__Key`, `AllowedHosts`, `Authentication__FrontendBaseUrl`, `Cors__AllowedOrigins__0`, `Administration__AllowedOrigins__0`.

If the panel does not offer environment variables, create `appsettings.Production.Local.json` **on the host only**, next to `be.dll`, based on `deploy/iis/appsettings.Production.Local.example.json`. The app already loads it; this needs no code change. It is outside `wwwroot` and excluded from Git/publish. The existing Local JSON provider loads after environment configuration, so avoid conflicting duplicate settings. Do not send this file back into a repository/package or enable stdout/sensitive-data logging.

Set:

| Key | Host value |
| --- | --- |
| `ConnectionStrings:DefaultConnection` | `Server=HOST,PORT;Database=ASSIGNED_DB;User ID=USER;Password="PRIVATE_VALUE";Encrypt=True;TrustServerCertificate=False` (escape connection-string quotes correctly) |
| `Jwt:Key` | Unique cryptographically random secret, at least 32 characters; generate privately using a password manager |
| `AllowedHosts` | Exact trial hostname, no scheme/path/wildcard |
| `PublicSite:BaseUrl`, `Authentication:FrontendBaseUrl` | Exact HTTPS origin, no trailing application subpath |
| `Cors:AllowedOrigins:0`, `Administration:AllowedOrigins:0` | Same exact HTTPS origin |
| `Administration:Enabled` | `true` when testing staff access |
| `Hosting:SingleSite` | Already true in package defaults |
| `Storage:Provider`, `Storage:AllowLocalInProduction` | `Local`, `true` (explicit existing durable-local option) |
| `DataProtection:KeysPath` | `App_Data/DataProtectionKeys` or approved private absolute path outside `wwwroot` |
| `ReleaseControls:AcceptUploads`, `ReleaseControls:AllowAdminChanges` | `true` for authenticated trial product/upload testing |
| `Email:Enabled` | False until real SMTP host/port/username/password/from-email/SSL configured |
| `Zahls:Enabled`, `ReleaseControls:AcceptNewPayments` | False until genuine TEST provider and shipping configuration are verified |

Do not set `ASPNETCORE_URLS` for IIS or reuse AWS loopback proxy/IP settings. IIS integration supplies the hosting endpoint. Enforce HTTPS and keep Production (never Development to obtain test seeds).

## First admin and data

Startup creates the existing identity roles. Temporarily configure `AdminBootstrap:Enabled=true`, `AdminBootstrap:Email`, and a unique password meeting the app's passphrase policy. It creates a verified SuperAdmin via Identity, preserving password hashing. Start/recycle and inspect readiness. Then immediately set bootstrap false and REMOVE email/password from host configuration. Restart and verify again. Do not keep bootstrap enabled: an existing matching customer could otherwise be promoted on a later startup.

Visit `/login`, complete first-time authenticator enrollment and save recovery codes privately. Continue to `/staff/login`; the staff app uses `/api/v1/auth/staff/*` on the same host and verifies its independent management session. Restart the pool and sign in again with the existing six-digit code to prove key persistence. Do not share QR codes/recovery codes in screenshots.

Catalogue, shipping and custom-builder seeders run ONLY in Development. A fresh Production trial has no demo catalogue automatically. Use authenticated staff screens to configure categories/products/media/stock, real shipping zones/methods, and builder options/prices/published configuration. Do not turn on development shipping or overwrite real data with sample seeding. Historical migrations can contain reference defaults: inspect actual rows after applying them.

## Persistent files and redeploy

Create empty `wwwroot/uploads`, `App_Data/private-media` and `App_Data/DataProtectionKeys` on host before first run. Public products and avatars are written below `wwwroot/uploads`; artwork/proofs remain private under App_Data and are streamed through authorized endpoints. The existing image processor needs Windows native SkiaSharp; the win-x64 package must include its DLL. Test a real small PNG upload to verify both native loading and ACLs.

No previous media is copied. If a backup is later provided, separately upload its CONTENTS into the matching folders, retaining exact relative paths and private ACLs. Back up database, files and key ring together before a redeploy. Upload application files while offline WITHOUT deleting unmatched remote files. Never use `/MIR`, `--delete` or Web Deploy remove-extra-files against the whole site. Preserve `appsettings.Production.Local.json`, `wwwroot/uploads/**`, `App_Data/**` and any host-specific configuration. Losing keys breaks protected MFA secrets/sessions. Keep keys and private artwork outside `wwwroot`.

## Acceptance on the actual trial URL (pending account access)

- Verify trusted HTTPS and HTTP redirect, `/`, `/products`, a real product route, `/login`, `/staff/admin` deep navigation and browser refresh.
- Verify GET `/api/v1/not-a-route`, `/uploads/not-found.png`, `/uploads/not-found`, `/assets/not-found.js` and `/App_Data/not-found` return 404, not SPA HTML. POST to a SPA route must not return index.html.
- Check `/health/ready` 200, schema history, admin bootstrap removal, login/MFA/logout, authorization (customer cannot access admin), and staff dashboard refresh/restart persistence.
- Create a product with stock/price/variant and PNG image; view it in storefront, upload avatar; verify private artwork ownership and denied anonymous reads. Recycle and redeploy to prove files persist.
- Configure external SMTP and verify customer registration, email confirmation and reset. Provider does not include trial SMTP; blocked mail is a reported acceptance gap, not a successful test.
- Test basket and checkout quote with real shipping configuration. For a full test order configure the existing Zahls TEST adapter (`Mode=TEST`, InstanceName, ApiKey, WebhookSigningKey, FrontendBaseUrl, WebhookUrl, verified TEST/CHF flags and payment methods), enable AcceptNewPayments and use provider sandbox payment details only. Public HTTPS callback must reach the trial. The runtime simulator was removed; never invent a successful payment or switch to LIVE. Without genuine TEST credentials, full test-order acceptance is blocked.
- If the panel exposes pool working set/private bytes, record idle, product browsing, MFA, upload, checkout peaks, recycle count and timestamp in a private acceptance log. No reliable 256/512 MB plan recommendation until real measurements. Shared pool idling can suspend maintenance jobs; verify provider behavior.

Do not share the URL with the client as accepted until the requested trial tests pass. Missing account access/SQL credentials/SMTP/payment credentials remain explicit gaps. No DNS or client-preview switch is part of this runbook.

## Local preparation results

- Built `.runtime/iis-trial-05/site` and `.runtime/Amaara-IIS-Trial.zip` (about 44 MiB compressed). The ZIP contains site contents, not SQL scripts or host secrets. Generated migration SQL is separately in `.runtime/iis-trial-05/migrations.sql`.
- Verified 260 package file hashes, root/staff asset references, absent persistent data/host-secret files, sanitized startup defaults and Windows native SkiaSharp DLL.
- Frontend lint/typecheck passed; 298 Vitest tests, three dev-process tests, isolation check, performance budgets and four webhook-proxy tests passed.
- Backend: 476 passed, 19 SQL-dependent tests skipped. Includes the single-site fallback regression test. EF reports no pending model changes. An expected startup-validation diagnostic during EF design-time commands is followed by the design-time factory; both commands exited successfully.
- Dependency audit reports existing React Router production advisories and critical development-tool advisories. Counts can change as the registry updates. Dependencies/lockfile were not changed as part of this hosting change; audit review is still required. The .NET 8 target was retained as requested; confirm host support/security servicing rather than implying a framework upgrade occurred.
- Actual trial database migrations, browser acceptance on IIS, uploads, email, test order and pool memory measurements are NOT performed: the trial account/site/database are not configured yet. No runtime capacity claim is made from local tests.
