# System Architecture

## Runtime flow

```text
Browser: Next.js + React + TypeScript
        | JSON, cookie credentials, multipart uploads
        v
ASP.NET Core minimal API
        | Entity Framework Core + SQLite
        v
Local SQLite database (`backend/FypManagement.Api/App_Data/fyp-management.db`)

Private document flow:
Browser -> API authorization and PDF/DOCX validation -> private file storage
```

The frontend's service layer calls the API, and the API returns a role-filtered snapshot used by the existing portal selectors. Mutations are persisted by the API and refresh that snapshot. The browser does not connect directly to the database.

## Backend responsibilities

- Authenticate users using an HTTP-only cookie.
- Enforce role and resource authorization in API endpoints.
- Apply business rules and persist records through EF Core.
- Build role-filtered portal data and keep unpublished marks private.
- Validate and authorize document uploads/downloads.
- Record relevant administrative actions in audit logs.
- Search active guideline records for assistant responses; no external model is currently configured.

Endpoints, persistence and host configuration currently live in `backend\FypManagement.Api\Program.cs`, `Data\AppDbContext.cs`, and `Infrastructure\PortalSnapshotBuilder.cs`. Keep new logic consistent with these implemented patterns; do not document unimplemented service layers as existing.

## Authentication and browser/API configuration

The frontend sends cookies with API requests. Configure `NEXT_PUBLIC_API_URL` on the frontend and `Cors__AllowedOrigins` on the API. The API validates `Origin` on state-changing `/api` requests. Production requires HTTPS and secure cookies; deploy the browser and API under compatible origins and configure CORS accordingly.

The development admin credentials are seeded only in Development. Never expose database files or server-only secrets as `NEXT_PUBLIC_*` variables.

## Storage and deployment boundary

Files are private and accessed through authorized API routes. The default local filesystem provider is for development only; production requires private, durable storage. Do not use a public bucket or expose storage keys to browser clients.

See [SETUP.md](./SETUP.md) for local startup and [DEPLOYMENT.md](./DEPLOYMENT.md) for production requirements.
