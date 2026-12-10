# Database — SQLite

## Connection and migrations

The ASP.NET Core API uses Entity Framework Core with a local SQLite database at `backend/FypManagement.Api/App_Data/fyp-management.db`. The browser never connects to the database. No external database service or connection string is needed for local development.

Schema is maintained by EF Core migrations in `backend/FypManagement.Api/Data/Migrations/`. The API applies migrations automatically at startup in Development and creates the database file and tables if needed. SQLite is intended for local development and a single application instance; use PostgreSQL or another managed database for multi-instance production.

## Implemented entities

`AppDbContext` maps the persisted application model:

- Identity and profiles: users, student profiles, advisor profiles
- Academic organization: academic sessions, FYP groups, group members, group proposals, invitations, advisor assignments
- Project work: projects, official deadlines, milestones, submissions and reviews
- Assessment: evaluations and criterion scores
- Portal support: notifications, guideline documents and audit logs

The exact field definitions and relationships are in `backend/FypManagement.Api/Domain/Entities.cs`; indexes, foreign keys and constraints are configured in `backend/FypManagement.Api/Data/AppDbContext.cs`.

## Data integrity and access

- Users have normalized unique email addresses; student registration numbers are unique.
- Group membership, project ownership, advisor assignments and evaluation scores are related by database keys and indexes.
- API business rules enforce one active group membership per student/session, advisor capacity, configured group size, proposal transitions, and evaluation score limits.
- Authorization is checked on the server for every protected resource. Do not rely on frontend visibility as access control.
- Evaluation totals are calculated from criterion scores. Students see results only after an administrator publishes them.
- Passwords are stored as ASP.NET Identity password hashes, never as plaintext.

## Files and retention

Submission metadata is stored in SQLite; document bytes are stored outside the database using generated private storage keys. Development storage defaults to a local `uploads` directory. Neither the SQLite file nor local uploads are shared across multiple API instances; use managed database and private durable file storage for production.

Audit events cover sensitive administrative and academic actions. Do not put passwords, session cookies, API keys, or document contents in audit details.

## Current scope

The rubric criteria are currently fixed in API code; database-configurable criteria are not implemented. Group invitations are persisted and notify recipients, but invitation acceptance/decline is not implemented. Update this document and add a migration whenever the schema changes.
