# Public status page

The independent public status page is hosted by Phare:

- Public status page: https://status.silentra.me
- Phare-hosted origin: https://silentra.status.phare.io
- Legacy application route: https://barbers.silentra.me/status (redirects to the public status page)

## Monitoring scope

Configure the following independent HTTP monitors in Phare:

| Component | URL | Expected result |
| --- | --- | --- |
| Website | https://barbers.silentra.me/ | HTTP 2xx |
| Application API | https://barbers.silentra.me/api/health | HTTP 200 and JSON status `healthy` |
| Primary database | https://barbers.silentra.me/api/health/database | HTTP 200 and JSON status `healthy` |

The database health endpoint calls a server-only `silentra_database_health_check` PostgreSQL RPC using service-role credentials. The RPC returns only a boolean and does not read or return application rows. The endpoint exposes only a generic health result and timestamp; it never exposes credentials, table contents, customer information or database error details. It returns HTTP 503 when the database cannot be reached, the RPC is unavailable or the required server configuration is missing, allowing an external uptime monitor to detect the failure.

The API health endpoint confirms that the application server can respond. The website monitor checks public page availability. The database monitor independently checks connectivity to the primary database.

Phare monitor creation, check intervals, retry thresholds, notification channels and component mapping are configured in the Phare dashboard. Those external settings are not managed by this repository.

## Legacy status endpoint

The existing read-only JSON endpoint remains available at:

- https://barbers.silentra.me/api/public/status

It provides a combined snapshot of the application API and database for diagnostics and compatibility. It is not the independent uptime monitor and should not replace the dedicated Phare checks. The old in-app status page has been retired; `/status` redirects to Phare.

## Security

The database health route uses `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` server-side only. The service-role key must never be exposed to the browser or included in the health response. Keep all health responses minimal and uncached.
