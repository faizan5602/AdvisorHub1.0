# Deployment Guide

## Components

- Frontend: Next.js host
- API: host supporting ASP.NET Core on .NET 10
- Database: SQLite for local development; use a managed database for production
- Files: private, durable object storage (the API's local development directory is not production-ready)

## Configuration

Set server-side environment variables in the hosting provider's secret manager:

- `AdminBootstrap__Key` (only needed until the first administrator is created; rotate/remove it after bootstrap)
- `Cors__AllowedOrigins` with the exact production frontend origin(s)
- `Upload__MaxBytes` and `GroupRules__MinimumSize` / `GroupRules__MaximumSize` as required
- `NEXT_PUBLIC_API_URL` for the frontend build, pointing to the production API

Never put database credentials or bootstrap secrets in frontend variables. Use HTTPS for both applications. The API uses secure cookies outside Development; the browser and API deployment must support credentialed CORS.

## Database release

SQLite is intended for local development and a single application instance. For production or multiple API instances, configure a managed database and use provider-specific EF Core migrations before deployment.


## API and storage readiness

- Use private durable storage for submissions and verify authorized downloads.
- Configure file size limits, request timeouts and rate limits for the deployment.
- Configure health checks and structured logs; never log secrets or file contents.
- Verify CORS, authentication, role/resource checks and cookie behavior over HTTPS.
- Remove or rotate the one-time bootstrap key after setup.

## Post-deployment checks

- Check `/api/health` and confirm database connectivity.
- Bootstrap or provision test accounts, then verify each role's access.
- Test group proposal approval, submissions, reviews and result publication.
- Confirm student accounts cannot see unpublished results or access another group's files.
- Remove test accounts and data when no longer needed.
