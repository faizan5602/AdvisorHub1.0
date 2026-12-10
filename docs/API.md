# Implemented API

The frontend calls the ASP.NET Core API at `NEXT_PUBLIC_API_URL` (default `http://localhost:5140`). Routes use JSON except document uploads and downloads. Mutating API requests must include an `Origin` allowed by `Cors__AllowedOrigins`.

## Authentication

Authentication is cookie-based. The API sets an HTTP-only `fypms.session` cookie on sign-in. There is no client-side token or refresh-token endpoint.

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | Check database connectivity |
| POST | `/api/auth/bootstrap` | Public, one time | Create the first administrator; requires configured bootstrap key |
| POST | `/api/auth/login` | Public | Sign in |
| GET | `/api/auth/me` | Authenticated | Return the current user |
| POST | `/api/auth/logout` | Authenticated | End the session |
| GET | `/api/portal/bootstrap` | Authenticated | Return role-filtered portal data |

## Admin

All `/api/admin/*` routes require the administrator role.

| Method | Route | Purpose |
| --- | --- | --- |
| GET, POST | `/api/admin/students` | List or create student accounts |
| PATCH | `/api/admin/students/{id}` | Update or deactivate a student |
| GET, POST | `/api/admin/advisors` | List or create advisor accounts |
| PATCH | `/api/admin/advisors/{id}` | Update or deactivate an advisor |
| POST, DELETE | `/api/admin/groups` and `/api/admin/groups/{id}` | Create or archive a group |
| POST | `/api/admin/groups/{id}/approve` | Approve a proposal and create its group/project |
| POST | `/api/admin/groups/{id}/request-changes` | Request proposal changes |
| POST | `/api/admin/groups/{id}/reject` | Reject a proposal |
| PUT | `/api/admin/groups/{id}/advisor` | Assign or reassign an advisor |
| POST | `/api/admin/results/{evaluationId}/publish` | Publish an evaluation |
| GET | `/api/admin/audit-logs` | Read audit records |
| POST | `/api/admin/sessions` | Create an academic session |
| POST, DELETE | `/api/admin/deadlines` and `/api/admin/deadlines/{id}` | Add or remove a deadline |
| POST, PUT | `/api/admin/guidelines` and `/api/admin/guidelines/{id}` | Publish or update guideline content |
| POST | `/api/admin/announcements` | Send a notification to an audience |

## Student, group and project routes

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/students/lookup?regNo=...` | Student | Look up an eligible teammate by registration number |
| POST | `/api/groups/invitations` | Student | Save an invitation and notify the recipient |
| POST | `/api/groups/proposals` | Student | Submit a group/project proposal |
| GET | `/api/groups/{id}` | Authorized member, assigned advisor or admin | Read permitted group details |
| GET, PATCH | `/api/projects/{id}` | Authorized project user | Read or update project details |
| GET, POST | `/api/projects/{id}/milestones` | Authorized project user; creation restricted to advisor/admin | Read or create milestones |
| PATCH | `/api/milestones/{id}` | Authorized project user | Update milestone completion |
| GET, POST | `/api/projects/{id}/submissions` | Authorized project user; upload restricted to members | List or upload PDF/DOCX submissions |
| GET | `/api/projects/{id}/results` | Authorized project user | Read published results |
| POST | `/api/projects/{id}/evaluations` | Assigned advisor | Save a draft evaluation |
| GET | `/api/submissions/{id}` | Authorized project user | Read submission metadata |
| GET | `/api/submissions/{id}/download` | Authorized project user | Download a private submission |
| POST | `/api/submissions/{id}/reviews` | Assigned advisor | Review a submission |
| PUT | `/api/evaluations/{id}` | Assigned advisor, draft only | Update a draft evaluation |
| POST | `/api/evaluations/{id}/submit` | Assigned advisor | Submit an evaluation for publication |
| GET | `/api/notifications` | Authenticated | List the current user's notifications |
| PATCH | `/api/notifications/{id}/read` | Authenticated, own notification | Mark a notification read |
| PATCH | `/api/notifications/read-all` | Authenticated | Mark all current-user notifications read |
| POST | `/api/assistant/chat` | Authenticated | Search approved guideline content |

Invitation sending is persisted, but accepting or declining invitations is not implemented. Group membership is established through an approved proposal or an administrator-created group.

## Behavior and limitations

- Authorization is enforced by the API, including resource checks for groups, projects, submissions and downloads.
- Students receive only their permitted portal snapshot; unpublished evaluation marks are not exposed.
- The assistant returns matching approved guideline text or directs the user to an advisor/coordinator. It does not use a third-party AI key.
- The evaluation rubric is currently defined in the API, not configured through the database.
- Errors use standard HTTP status codes and Problem Details/validation responses. Unexpected exceptions are logged server-side and returned without stack traces.
