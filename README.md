# OpsPulse

OpsPulse is a full-stack service monitoring and incident management application built using the MERN stack.

It helps developers monitor website and API availability, analyze response times, identify failures and track recovery through a centralized dashboard. Each user has an isolated workspace containing their monitored services, observations and incidents.

![OpsPulse dashboard showing response-time samples, observed uptime and service health counts](docs/screenshots/dashboard.png)

## Features

- **Authentication:** User registration, login and JWT-based authentication.
- **Service management:** Create, edit, search, filter and delete monitored endpoints.
- **Automated monitoring:** Schedule periodic HTTP and HTTPS availability checks.
- **Manual health checks:** Check the current status of a service on demand.
- **Incident management:** Automatically create and resolve incidents based on monitoring results.
- **Dashboard analytics:** Visualize uptime, response times and recent incidents.
- **Monitoring history:** Access historical observations with pagination.
- **Data isolation:** Restrict access to resources belonging to the authenticated user.
- **Request validation:** Validate inputs and restrict unsafe outbound monitoring requests.

## Screenshots

### Monitored services

The public JSON API returned HTTP 200 while the maintenance endpoint returned HTTP 503. Each card shows the latest result and the next scheduled check.

![Services page with healthy and unhealthy endpoints](docs/screenshots/services.png)

### Service details

The availability canary's history shows when it failed, when it recovered and how long each check took.

![Availability canary check history with HTTP 500 and HTTP 200 observations](docs/screenshots/service-details.png)

### Incident history

The maintenance incident is still open. The two canary incidents show their resolution times and durations.

![Incidents page with one open incident and two resolved incidents](docs/screenshots/incidents.png)

### Sign in

Sign in to access the monitoring workspace or create a new account.

![OpsPulse sign-in page with empty email and password fields](docs/screenshots/login.png)

## Technology Stack

| Layer          | Technologies                           |
| -------------- | -------------------------------------- |
| Frontend       | React.js, Vite, Tailwind CSS, Recharts |
| Backend        | Node.js, Express.js                    |
| Database       | MongoDB Atlas, Mongoose                |
| Authentication | JWT, bcrypt                            |
| Validation     | Zod                                    |
| Scheduling     | node-cron                              |
| Testing        | Vitest, Supertest                      |
| Code Quality   | ESLint, Prettier                       |
| DevOps         | Docker, GitHub Actions                 |

## Getting Started

### Prerequisites

- Node.js 24
- npm
- MongoDB Atlas or MongoDB 5.0+ configured as a replica set supporting transactions
- Git

The application database user requires write and index-creation permissions. Ensure the backend host is permitted to connect to MongoDB.

### 1. Clone the repository

```bash
git clone https://github.com/Ram0618/OpsPulse.git
cd OpsPulse
```

### 2. Install dependencies

Run the following commands from the repository root:

```bash
npm ci
npm --prefix server ci
npm --prefix client ci
```

### 3. Configure environment variables

If you are setting up OpsPulse for the first time, copy the template from the repository root. This command preserves an existing environment file.

```powershell
if (-not (Test-Path -LiteralPath 'server/.env')) {
    [System.IO.File]::Copy((Resolve-Path -LiteralPath 'server/.env.example').Path, (Join-Path $PWD 'server/.env'), $false)
}
```

Configure `server/.env` with your own values:

```dotenv
MONGO_URI=mongodb+srv://<username>:<password>@<cluster-host>/<database-name>
JWT_SECRET=<random-secret-of-at-least-32-bytes>
PORT=3001
NODE_ENV=development
```

Replace the placeholders with valid credentials and a securely generated JWT secret. Percent-encode reserved characters in database credentials.

Never commit your `.env` file.

### 4. Start the backend

```bash
npm --prefix server start
```

### 5. Start the frontend

Open a separate terminal in the repository root.

```bash
npm --prefix client run dev
```

### 6. Access the application

| Service    | Default URL                      |
| ---------- | -------------------------------- |
| Frontend   | http://localhost:5173            |
| Backend    | http://localhost:3001            |
| Health API | http://localhost:3001/api/health |

Vite forwards `/api` requests to the backend. If the backend port is changed, configure the same `PORT` in the client terminal before starting Vite.

## Application Workflow

1. Register or log in to your account.
2. Navigate to **Services** and add a public HTTP endpoint with a monitoring interval.
3. Select **Check now** to perform an immediate health check.
4. View the HTTP status, response time and observation history.
5. Monitor service availability through the dashboard.
6. Inspect automatically generated incidents and their recovery status.

### Demonstrating Incident Recovery

Use a public endpoint you control to demonstrate the complete monitoring lifecycle.

1. Configure the endpoint to return HTTP 200 and perform a manual check.
2. Change the response to HTTP 503 and perform two consecutive checks.
3. Open **Incidents** and verify that only one active incident exists.
4. Restore the endpoint to HTTP 200.
5. Allow the scheduled monitoring process to perform the next check.
6. Verify that the existing incident is automatically resolved.

## Monitoring and Incident Management

### Health Classification

| Observation                                                  | Status    | Incident Action                     |
| ------------------------------------------------------------ | --------- | ----------------------------------- |
| HTTP 200–299                                                 | Healthy   | Resolve an existing incident        |
| Other HTTP responses, including redirects                    | Unhealthy | Create or retain an active incident |
| DNS failure, TLS failure or timeout without an HTTP response | Unknown   | Preserve the current incident state |
| No checks performed                                          | Pending   | No incident action                  |

### Uptime Calculation

Uptime is calculated using successful checks and conclusive HTTP observations.

```text
Uptime (%) = Successful Checks / Conclusive Checks × 100
```

For example:

| Observation | Classification |
| ----------- | -------------- |
| HTTP 200    | Healthy        |
| HTTP 503    | Unhealthy      |
| DNS failure | Unknown        |

The resulting uptime is **50%**, with one unknown observation.

Unknown observations are excluded from uptime calculations. Average successful response time is calculated using only successful HTTP responses.

### Monitoring Engine

- The scheduler checks for due services every 10 seconds.
- Manual and scheduled checks share four concurrent monitoring slots per application process.
- Each monitoring request has a five-second deadline covering DNS resolution and response headers.
- Database leases prevent overlapping checks for the same service.
- Redirects are recorded without being followed.
- MongoDB transactions maintain consistency between observations and incident updates.
- A partial unique index prevents duplicate active incidents for the same service.

## System Architecture

OpsPulse follows a layered architecture that separates presentation, request handling, business logic and database operations.

```mermaid
flowchart TD
    A[React Frontend] --> B[Express REST API]
    B --> C[Authentication and Validation]
    C --> D[Controllers]
    D --> E[Service Layer]
    F[Scheduled Monitoring] --> G[Monitoring Engine]
    E --> G
    G --> H[HTTP and HTTPS Probe]
    G --> I[Incident Management]
    E --> J[(MongoDB)]
    G --> J
    I --> J
```

### Project Structure

```text
OpsPulse/
├── .github/
│   └── workflows/
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── features/
│   │   ├── hooks/
│   │   ├── layout/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── styles/
│   │   └── utils/
│   └── tests/
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   └── validators/
│   ├── scripts/
│   └── tests/
├── docs/
│   └── CODE0_USAGE.md
├── Dockerfile
├── PROGRESS.md
├── README.md
└── package.json
```

## API Overview

All endpoints use the `/api` prefix.

Protected endpoints require a bearer token:

```http
Authorization: Bearer <token>
```

### Authentication

| Method | Endpoint         | Description            |
| ------ | ---------------- | ---------------------- |
| GET    | `/health`        | Check API availability |
| POST   | `/auth/register` | Register a new user    |
| POST   | `/auth/login`    | Authenticate a user    |

### Service Management

| Method | Endpoint        | Description                                 |
| ------ | --------------- | ------------------------------------------- |
| GET    | `/services`     | Retrieve monitored services                 |
| POST   | `/services`     | Create a monitored service                  |
| GET    | `/services/:id` | Retrieve service details                    |
| PATCH  | `/services/:id` | Update a service                            |
| DELETE | `/services/:id` | Delete a service and its associated records |

### Monitoring and Analytics

| Method | Endpoint               | Description                   |
| ------ | ---------------------- | ----------------------------- |
| POST   | `/services/:id/checks` | Perform a manual health check |
| GET    | `/services/:id/checks` | Retrieve monitoring history   |
| GET    | `/dashboard`           | Retrieve dashboard statistics |
| GET    | `/incidents`           | Retrieve and filter incidents |

### Supported Parameters

- Service monitoring interval: 60–86,400 seconds.
- Dashboard periods: 1 hour, 24 hours and 7 days.
- Service history: Up to 25 observations per page.
- Incident history: Up to 20 incidents per page.
- Incident filters: `search`, `status`, `from`, `to` and `page`.

## Security and Data Integrity

- Password hashing using bcrypt.
- JWT authentication with a one-hour token lifetime.
- Owner-scoped database queries.
- Request validation using Zod.
- Rate limiting for sensitive operations.
- Outbound URL and resolved IP address validation.
- DNS address pinning to reduce rebinding risks.
- Bounded monitoring timeouts and concurrency.
- Transaction-based incident and observation updates.
- Environment-based credential management.

## Testing and Quality Assurance

The application includes automated backend and frontend tests covering core workflows, error handling and monitoring reliability.

### Latest Offline Verification

| Check               | Result    |
| ------------------- | --------- |
| Backend unit tests  | 29 passed |
| Frontend unit tests | 27 passed |
| Total unit tests    | 56 passed |
| ESLint              | Passed    |
| Prettier            | Passed    |
| Production build    | Passed    |

### Run Automated Checks

Execute the following commands from the repository root:

```bash
npm run format:check
npm run lint
npm test
npm run build
git diff --check
```

### Integration Testing

Build the frontend before executing the integration suite.

```bash
npm run build
npm run test:integration
```

The integration suite exercises application workflows using controlled fixtures through Express, jsdom and supported native browsers.

### Database Testing

Earlier live MongoDB Atlas integration testing verified:

- User registration and authentication
- Service CRUD operations
- Cross-user data isolation
- Database index enforcement
- Incident creation and automatic recovery
- Data persistence across backend restarts

To execute the dedicated database suite, configure the `OPSPULSE_TEST_MONGO_URI` environment variable with a separate test database credential.

The credential must have only the `readWrite` role on the `opspulse_test` database.

```bash
npm --prefix server run test:database
```

Database integration tests are skipped when the dedicated test URI is unavailable.

Detailed verification results, debugging history and outstanding verification items are documented in [PROGRESS.md](PROGRESS.md).

## Continuous Integration

GitHub Actions automates code quality and verification checks for repository changes, including formatting, linting, automated tests and production builds.

## Docker

The repository includes a multi-stage Dockerfile that builds the React frontend and packages it with the Express backend.

Build the Docker image:

```bash
docker build -t opspulse .
```

Run the container with the required environment configuration:

```bash
docker run --rm --env-file server/.env -p 3001:3001 opspulse
```

Container execution and hosted deployment have not been independently verified.

## Known Limitations

- Monitoring results depend on the application host's network environment.
- Uptime represents sampled observations rather than continuous availability.
- Scheduled monitoring requires a continuously running backend.
- Monitoring history currently has no automatic retention policy.
- Monitoring concurrency is limited to four simultaneous checks per application process.

## AI-Assisted Development

CodeZero was used throughout the engineering workflow for repository exploration, architecture analysis, debugging, dependency tracing and planned regression testing.

Five documented engineering activities demonstrate its application during development:

1. Repository architecture and workflow analysis.
2. Monitoring lease cleanup defect resolution.
3. Frontend API response validation and error handling.
4. Function tracing and dependency impact analysis.
5. Planned regression testing using Coffee Mode.

Codex also supported implementation, independent review and verification.

Detailed activities, findings and verification evidence are available in [CODE0_USAGE.md](docs/CODE0_USAGE.md).

## Documentation

- [CodeZero Usage and Engineering Activities](docs/CODE0_USAGE.md)
- [Development and Verification History](PROGRESS.md)

## Author

**Ram Kailas Ahire**

B.E. Computer Engineering\
International Institute of Information Technology, Pune

[GitHub](https://github.com/Ram0618)
