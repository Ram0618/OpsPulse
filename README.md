# OpsPulse

OpsPulse monitors websites and HTTP APIs from the application host. A developer can see which endpoint last returned an error, how long its incident has been open, and whether a later check confirmed recovery. Each account has its own services, observations and incidents.

## Run locally

Use Node.js 24, npm and MongoDB 5.0 or newer on Atlas or a replica set that supports transactions. The application database user needs write and index-creation permissions in the application database. Allow connections from the backend host.

From the repository root in PowerShell:

```powershell
npm.cmd ci
npm.cmd --prefix server ci
npm.cmd --prefix client ci
if (!(Test-Path server/.env)) { Copy-Item server/.env.example server/.env }
```

Configure the local `server/.env` using your own values. The following are placeholders:

```dotenv
MONGO_URI=mongodb+srv://<app-user>:<encoded-password>@<cluster-host>/<application-database>
JWT_SECRET=<random-secret-of-at-least-32-bytes>
PORT=3001
NODE_ENV=development
```

Run each command in a separate terminal from the repository root:

```powershell
npm.cmd --prefix server start
npm.cmd --prefix client run dev
```

Open the URL printed by Vite (normally `http://localhost:5173`). Its development proxy forwards `/api` to port 3001. If the server uses another port, set the same `PORT` in the client terminal before starting Vite. A running API responds at `GET /api/health`.

## Demonstration walkthrough

1. Register, open **Services**, and add a public HTTP endpoint you control with a 60-second interval. Its status starts at **Pending**.
2. Configure the endpoint to return 200 and select **Check now**. Open its details to see the status, response time and timestamp.
3. Switch the endpoint to 503 and check twice. Open **Incidents** to see one open incident with the original opening reason. Use the service search or status filter to find it.
4. Restore 200 and leave the backend running. After the service becomes due and the scheduler checks it, the same incident gains a resolution time. Open **Dashboard** to compare the incident with uptime and successful response times over one hour, 24 hours or seven days.
5. Edit the service URL. The replacement endpoint starts a new health history on its card, while earlier observations remain available in service details. Deleting the service after confirmation removes its checks and incidents.

## Monitoring and incident rules

| Observation                                                   | Status    | Incident action                                            |
| ------------------------------------------------------------- | --------- | ---------------------------------------------------------- |
| HTTP 200–299                                                  | Healthy   | Resolve an open incident at the check time.                |
| Any other received HTTP status, including redirects           | Unhealthy | Open an incident if none is open.                          |
| No HTTP response, such as DNS failure, TLS failure or timeout | Unknown   | Preserve the current incident state and record the reason. |

Uptime is the percentage of conclusive observations that returned 2xx. For example, 200, 503 and a DNS failure produce 50% uptime and one unknown check. With no conclusive checks, uptime is unavailable. Mean successful latency uses only 2xx observations. Dashboard totals cover the full selected period, while history supplies up to 100 recent observations for the chart.

Manual and scheduled checks share four process-local slots. The scheduler looks for due services every ten seconds. Each worker claims a database lease, validates resolved addresses, pins the outbound connection to the validated set and uses one five-second deadline across resolution and response headers. Redirects are recorded without following them. A transaction checks that the lease and endpoint still match before writing the observation and updating the incident. A partial unique index permits one open incident per service.

## Architecture

OpsPulse uses MongoDB, Express, React and Node.js. Mongoose manages persistence, Zod validates requests, bcrypt hashes passwords and one-hour bearer tokens identify the owner. Vite builds the React client with Tailwind CSS and Recharts.

| Directory                                                      | Responsibility                                                                                 |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `client/src/pages`, `features`, `layout`                       | Authentication, workspace navigation, services, incident views and dashboard charts.           |
| `client/src/hooks`, `services`, `components`                   | Workspace refresh, authenticated requests, response validation and shared controls.            |
| `server/src/routes`, `controllers`, `validators`, `middleware` | Route mapping, input validation, authentication, rate limits and HTTP responses.               |
| `server/src/services`, `models`, `config`, `utils`             | Monitoring, transactions, reports, MongoDB schemas, database initialization and shared errors. |
| `server/tests`, `client/tests`                                 | Unit suites, database integration cases and the built-client journey with controlled fixtures. |

## API overview

Routes use the `/api` prefix. Health, registration and login are public. Other routes require `Authorization: Bearer <token>` and scope resources to the account. Data responses use a `data` field and errors use an `error` field.

| Method and path                           | Purpose                                                                                                     |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `GET /health`                             | Check that the HTTP process is responding.                                                                  |
| `POST /auth/register`, `POST /auth/login` | Submit email and password to obtain a token.                                                                |
| `GET /services`, `POST /services`         | List or create services with a name, URL and optional interval of 60–86,400 seconds.                        |
| `GET`, `PATCH`, `DELETE /services/:id`    | Read, edit or delete a service. Successful deletion returns 204.                                            |
| `POST /services/:id/checks`               | Run a check. Success returns 201, an active lease can return 409, and a capacity or rate limit returns 429. |
| `GET /services/:id/checks`                | Read newest-first history, up to 25 observations per page.                                                  |
| `GET /dashboard`                          | Read metrics and recent observations for `hours=1`, `24` (default) or `168`.                                |
| `GET /incidents`                          | Filter by `search`, `status`, `from`, `to` and `page`, up to 20 incidents per page.                         |

## Verification

From the repository root:

```powershell
npm.cmd run format:check
npm.cmd run lint
npm.cmd test
npm.cmd run build
git diff --check
```

The offline suites passed **29 backend and 27 frontend tests (56 total)**. They cover the API through Supertest, React workflows, monitoring deadlines, capacity recovery and report classification. Lint, formatting and the production build passed.

After building, `npm.cmd run test:integration` exercises the built React client and Express with controlled fixtures in jsdom and detected native browsers. To select a browser explicitly, set `OPSPULSE_TEST_BROWSER` to its executable path. Database cases skip when `OPSPULSE_TEST_MONGO_URI` is unset. For a dedicated database run, supply that variable in the shell with a separate Atlas credential whose only role is `readWrite` on `opspulse_test`, then run `npm.cmd --prefix server run test:database`. The suite checks the database and role before initializing models and cleans up its recorded fixture IDs.

## Verification limits and deployment

- The live Atlas suite passed at `541a790`. The newer database-native HTTP-boundary aggregation case still awaits a live run. Edge and Chrome completed the fixture journey before the recent fixes. A native-browser rerun on this revision is pending.
- Observations reflect the monitor host's network, and uptime is sampled by check count. History has no automatic retention policy. Scheduled checks require a continuously running backend.
- The production build reports a 663.89 kB minified JavaScript chunk. The multi-stage Dockerfile packages the client and Express together. Build with `docker build -t opspulse .` and supply the application environment at runtime. Container execution and a hosted deployment remain unverified.

See the [engineering and verification log](PROGRESS.md) and the [five CodeZero activities](docs/CODE0_USAGE.md).
