# Local Development Setup

## Prerequisites

- Node.js 20.19 or newer and npm
- .NET 10 SDK

## Configure environment

The repository root contains `.env.example`. Copy it to `.env` and set the frontend/API URLs and CORS origin if they differ from the local defaults. The backend uses a local SQLite database at `backend/FypManagement.Api/App_Data/fyp-management.db`; no database service or credentials are required.

The development admin is seeded automatically on first startup with `admin@fyp.local` / `FypAdmin123!`. These are local-only demo credentials; change them before using any non-development environment. `.env` is ignored by Git.

## Start the application

Run the API from the project directory:

```powershell
cd backend\FypManagement.Api
dotnet restore
dotnet run --launch-profile http
```

The API listens at `http://localhost:5140`. On first development startup, EF Core creates the SQLite database and tables automatically. In a second terminal at the repository root:

```powershell
npm install
npm run dev
```

The portal is available at `http://localhost:3000`. Check `http://localhost:5140/api/health`; a healthy response confirms the API can connect to SQLite.

## Useful checks

```powershell
npm run typecheck
npm run lint
dotnet build backend\FypManagement.Api
```

If frontend dependencies report an unsupported Node engine, upgrade Node to 20.19+ and reinstall dependencies.

## Security and storage notes

- Authentication uses an HTTP-only cookie; API mutations require an allowed `Origin`.
- SQLite is suitable for local development and a single application instance. Use a managed database such as PostgreSQL for multi-instance production deployments.
- Uploaded PDF/DOCX files are stored in a private local directory by default. Local disk is suitable only for development; configure durable private storage before deploying.
- The assistant currently searches active guideline text locally and does not call an external AI provider.
- Do not commit credentials, private uploads, or production `.env` files.
