# FYP Management System

A web application for managing the Final Year Project lifecycle: student
groups, proposals, advisor assignments, project milestones, submissions,
reviews, evaluations, and published results.

## Technology

- Frontend: Next.js, React, and TypeScript
- Backend: ASP.NET Core minimal API on .NET 10
- Local development database: SQLite with Entity Framework Core migrations
- Authentication: HTTP-only session cookie with role-based API authorization

## Run locally

Prerequisites: Node.js 20.19 or newer, npm, and the .NET 10 SDK.

1. Copy `.env.example` to `.env` in the repository root. Adjust the frontend
   URL or CORS origin only if your local setup differs from the defaults.
2. Start the backend:

   ```powershell
   cd backend\FypManagement.Api
   dotnet restore
   dotnet run --launch-profile http
   ```

   In Development, the API creates and migrates
   `backend\FypManagement.Api\App_Data\fyp-management.db` automatically.
   The local-only demo admin is `admin@fyp.local` /
   `FypAdmin123!`. Do not use these credentials outside local development.

3. In a second terminal at the repository root, start the frontend:

   ```powershell
   npm install
   npm run dev
   ```

4. Open `http://localhost:3000`. The API health check is at
   `http://localhost:5140/api/health`.

More detailed instructions are in [docs/SETUP.md](docs/SETUP.md).

## Current scope and limitations

- The portal assistant searches active approved guideline text and returns a
  matching excerpt or a safe fallback. It does not currently call a
  generative AI provider.
- Group invitations can be sent and recorded; accepting or declining them
  is not implemented.
- Evaluation rubric criteria are currently fixed in API code.
- SQLite and local file uploads are for development, not multi-instance
  production deployments.

See [docs/PROJECT_REQUIREMENTS.md](docs/PROJECT_REQUIREMENTS.md) for the
project requirements and [docs/API.md](docs/API.md) for implemented routes.

## Checks

```powershell
npm run typecheck
npm run lint
dotnet build backend\FypManagement.Api
```

## Security

Do not commit `.env`, database files, uploaded documents, or production
credentials. The repository ignore rules exclude local environment files,
SQLite data, uploads, and build output. Review
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) before deploying.
