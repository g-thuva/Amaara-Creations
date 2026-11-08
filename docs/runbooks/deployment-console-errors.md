# Deployed storefront console errors

The public API on `amaara-preview.yarlix.lk` was checked on 2026-11-08. Its builder response was an application-level `503` with `Custom builder is not configured`; the home CMS response was `404 CMS_NOT_FOUND`. These were reachable API endpoints, rather than missing Nginx proxy routes. The API returned `Permissions-Policy: camera=(), microphone=(), geolocation=()`. The HTML response had no Permissions-Policy header. None of the five reported advertising directives appeared in those responses.

A clean headless Chrome visit to `/` and `/custom` reproduced the `404` and `503` resource errors and found no advertising policy directives or Permissions-Policy console warnings. The source of the originally reported header warning remains unconfirmed.

## Deploy the fixes

Deploy the updated ASP.NET API and both frontend artifacts using the existing deployment procedure. No database migration is needed for this change. Keep `ASPNETCORE_ENVIRONMENT=Production`; the development seeder contains example commercial prices and must not be used to populate a deployed database.

For this domain's root-mounted storefront, build with `VITE_PUBLIC_BASE_PATH=/` and `VITE_API_BASE_URL=/api/v1`, plus the existing approved media, site and staff-login settings. See `deploy/frontend.production.env.example` and the normal release packaging procedure. Rebuild the separate staff artifact with its existing staff settings as well.

## Configure the builder

Open the staff workspace's **Custom builder configuration** page. A database without a configuration now opens an editable form instead of an indefinite loading state. Enter the approved dimensions, quantity limits, prices and customer options, save the draft, test the saved quote, then publish it. The currency must match the API's `Checkout:Currency`; the form shows that currency for a new configuration. Existing published versions remain immutable. New drafts are private until published.

If an existing draft uses another currency, enter approved prices in the store currency before saving; do not simply relabel monetary values. Staff changes require the existing management access, catalog permission and `ReleaseControls:AllowAdminChanges` setting.

Until a matching configuration is published, the storefront's optional configuration read returns `204` and shows an unavailable state with a shop link and availability retry. Required configuration reads and quote operations still return `503`, so deployment checks continue to detect an unusable builder.

## Optional home content

The storefront includes a built-in home page. CMS content enhances it but is optional. Requests with `?optional=true` now return `204` when no published page exists; published content still returns `200`. Ordinary missing-page API reads retain `404`, and draft CMS content remains private. To supply a CMS home page, create and publish the `home` slug in the existing content editor.

## Apply the browser-compatible header at Nginx

Use the updated `deploy/nginx.conf.template` and `deploy/security-headers.conf.template`. For an existing Nginx deployment, put the following in its HTTPS server block:

```nginx
proxy_hide_header Permissions-Policy;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
```

Nginx locations with their own `add_header` directives need the same `add_header Permissions-Policy` directive (or the security-headers include), because those locations do not inherit the server's headers. This includes locations that add preview `X-Robots-Tag` or cache headers. Validate with `nginx -t` before reloading the existing service. Use one policy header per response.

The reported directives (`attribution-reporting`, `private-aggregation`, `join-ad-interest-group`, `run-ad-auction`, `browsing-topics`) are absent from this repository's policy. If they still appear, inspect the particular response producing the warning in DevTools and remove those entries at its actual source, such as an additional reverse proxy, response-header rule, or third-party resource. A first-party header cannot replace a third-party resource's response headers. [Chrome's Permissions Policy documentation](https://developer.chrome.com/docs/privacy-security/permissions-policy) describes the header; [Nginx documents header inheritance](https://nginx.org/en/docs/http/ngx_http_headers_module.html).

## Verify the deployment

After publishing the approved builder configuration and applying the header, run:

```powershell
python scripts/smoke-release.py --api-origin https://amaara-preview.yarlix.lk --site-origin https://amaara-preview.yarlix.lk
```

The smoke check now reads the actual builder configuration, accepts absent optional home CMS content, and rejects missing, duplicate or reported incompatible permissions-policy directives on the home/custom HTML responses. Open the home page, custom builder and staff editor in a fresh browser session and verify their network responses as well.

## Local verification, 2026-11-08

- Backend: 481 passed; 19 SQL-dependent cases skipped because no disposable SQL connection was supplied. A Windows file-watcher disposal error occurred on the first full run; its isolated rerun and the final full run passed. The in-memory builder tests do not prove SQL transaction isolation.
- Frontend: 299 tests passed; lint and type checks passed.
- Browser: six distinct journeys passed, covering first-draft creation/publication, existing staff access, absent CMS/builder content, draft preservation/recovery, CMS hero rendering, normal design save/upload/cart, and responsive builder behavior (some assertions share a journey).
- Release tooling: 25 tests passed. Both production frontend builds and storefront isolation passed. `git diff --check` passed.

These are local source checks. The running server was inspected read-only; the new application artifacts and Nginx configuration have not been deployed by this change, and no production prices or content were inserted.
