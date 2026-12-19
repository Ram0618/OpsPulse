# OpsPulse

OpsPulse helps developers answer three questions about their websites and APIs. Is a service responding now? When did it last fail? Has it recovered? Each registered user manages a private list of HTTP endpoints. Manual and scheduled checks feed the same incident history and dashboard.

## Run locally

Use Node.js 24, npm and MongoDB 5.0 or newer on Atlas or a replica set supporting transactions. Give the application database user permission to write records and create indexes in its database. Allow connections from the application host. From the repository root in PowerShell, run:

```powershell
npm.cmd ci
npm.cmd --prefix server ci
npm.cmd --prefix client ci
if (!(Test-Path server/.env)) { Copy-Item server/.env.example server/.env }
```

Set `MONGO_URI` in your local server environment to the application database URI and `JWT_SECRET` to a random secret of at least 32 bytes. The API and Vite proxy default to port 3001. For a custom backend port, set the same `PORT` in the client terminal (for example, `$env:PORT = '4000'`) before starting Vite. Use NODE_ENV=development locally and NODE_ENV=production for the packaged deployment. Vite normally serves port 5173. The client does not load the server's environment file. Start each command in a separate terminal from the root.

```powershell
npm.cmd --prefix server start
npm.cmd --prefix client run dev
```

Open the local URL printed by Vite. Its development proxy sends requests under `/api` to the configured backend port. Register, open **services**, add a public endpoint you control and select **Check now**. Make the endpoint return 503, check again and inspect **incidents**. Restore a 200 response and allow the next scheduled check to run. The incident gains a resolution time. The dashboard defaults to 24 hours and also supports one hour and seven days. The current tab keeps the one-hour session across reloads. Sign out to clear it.

## Architecture

The React client uses Vite, Tailwind CSS and Recharts. Express routes authenticate requests, controllers parse input with Zod, and services apply ownership filters and business rules. Mongoose stores users, services, checks and incidents. Passwords use bcrypt and bearer tokens expire after one hour.

| Directory                                                         | Responsibility                                                                                                                                                                                         |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `client/src/pages` and `features`                                 | Login, dashboard, service list, service history and incidents. Service forms, cards and the response-time chart live beside their feature.                                                             |
| `client/src/layout`, `components` and `hooks`                     | Workspace navigation, dialogs, pagination, status and observation displays. The workspace hook cancels stale reads and schedules the next visible dashboard refresh after the current request settles. |
| `client/src/services`, `utils` and `styles`                       | Bearer-authenticated API client, observation formatting and shared styles.                                                                                                                             |
| `server/src/routes`, `controllers`, `validators` and `middleware` | Endpoint mapping, HTTP response handling, request schemas, authentication, rate limits and error responses.                                                                                            |
| `server/src/services`, `models`, `config` and `utils`             | Authentication, owned service CRUD, scheduler and probe, incident transitions and dashboard queries, MongoDB schemas and startup dependencies.                                                         |
| `client/tests` and `server/tests`                                 | React unit tests, API unit tests, integration suites and controlled journey fixtures.                                                                                                                  |

Every ten seconds the scheduler looks for due services. Manual and scheduled checks share four process-local slots and claim each service with a database lease. The probe validates all returned addresses and supplies Node with only that validated set for IPv4/IPv6 connection selection. TLS uses the URL hostname. A non-2xx response retains its HTTP status. Pre-response failures retain a sanitized reason and a null status. It uses a five-second deadline and treats redirects as failures. A transaction checks the lease token and URL before writing a result and opening or resolving the incident. A partial unique index limits each service to one open incident. Deleting a service removes its checks and incidents in the same transaction.

## Reading monitoring results

A service is **Pending** until its first check. After that, the latest observation determines its status, even outside the selected dashboard period.

| Latest result | Meaning                                                                                                                                                 | Incident action                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Healthy       | The monitor received HTTP 200–299.                                                                                                                      | Resolve an open incident.                      |
| Unhealthy     | The monitor received another HTTP status, including a redirect.                                                                                         | Open an incident or keep the current one open. |
| Unknown       | The monitor received no HTTP status. Check history shows the recorded reason, such as DNS failure, a deadline, TLS failure, or an address-policy block. | Preserve the current incident state.           |

The API returns `healthy` as `true`, `false`, or `null` respectively. Uptime is the percentage of conclusive checks that were Healthy. One HTTP 200, one DNS failure and one HTTP 503 give 50% uptime and one Unknown check. If every check in the period is Unknown, uptime shows “No conclusive checks”. The dashboard exposes total, conclusive, successful and unknown check counts. Average successful response time uses only Healthy checks. The chart uses up to 100 recent observations while the aggregates use the full period.

These rules also apply when reading older checks. A missing HTTP status counts as Unknown. Incident records created under the old rules retain their recorded history.

Open a service's Details for paginated history. Its card shows the last HTTP status, next due time, interval and 24-hour uptime. Updating the interval sets the next due time relative to the edit. The dashboard shows the successful and total check counts behind its percentage and refreshes every 30 seconds while visible. Each response-time chart point represents one successful observation at its recorded time. The incidents screen shows the opening failure, duration and resolution. Older incident records can lack an opening reason.

On **Services**, search by name or URL and filter by health. **Edit** opens a prefilled dialog. **Save changes** updates the service, and **Cancel** or Escape discards the draft. Failed saves keep the form open. **Delete** opens a separate confirmation naming the service and the history that will be removed.

Changing a URL starts monitoring the replacement endpoint immediately at the next available scheduler tick. Its status starts at Pending and its uptime starts with its own first conclusive check. An open incident for the previous endpoint closes with “Endpoint changed”. Service history retains the URL observed at each check. Checks from before URL snapshots were introduced display “URL not recorded”. Workspace uptime includes conclusive observations across endpoints in the selected period.

To compare the monitor with the application host's DNS and network conditions, run the actual probe from ordinary PowerShell in the repository root:

```powershell
npm.cmd --prefix server run probe:public
```

This sequential check uses five fixed public URLs and writes no database records. A null HTTP status means the probe never obtained response headers. Its duration alone cannot identify the remote site's status.

## HTTP API

All paths below start with `/api`. Except for health and authentication, send `Authorization: Bearer <token>`. Successful reads return `{"data": ...}`. Errors return `{"error": "..."}`.

| Method and path                       | Input or result                                                                                                                     |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| GET /health                           | Process health                                                                                                                      |
| POST /auth/register, POST /auth/login | Email and password → token (201 or 200)                                                                                             |
| GET /services, POST /services         | List owned services or create one with name, URL and optional intervalSeconds (60–86400)                                            |
| GET, PATCH, DELETE /services/:id      | Read, update or delete an owned service. Deletion returns 204                                                                       |
| POST /services/:id/checks             | Run a check (201), report an active check (409) or capacity limit (429)                                                             |
| GET /services/:id/checks              | Owned service and check history, newest first. Optional page starting at 1, up to 25 rows per page                                  |
| GET /dashboard                        | Optional hours (1, 24 or 168). Returns service health, recent incidents, successful mean latency, observed uptime and recent checks |
| GET /incidents                        | Filter by service name (search), status (open/resolved), from/to dates and page. Pages contain up to 20 rows                        |

## Verification

At checkpoint `541a790`, the dedicated live Atlas integration suite passed. It verified service CRUD, cross-user isolation, indexes and duplicate-key enforcement. A separate run verified fresh login and persisted service, check and incident IDs after restarting the backend. A scheduled live HTTP 200 resolved an incident opened with a controlled 503, while a separate live 404 incident stayed open. [Verification evidence and cleanup](PROGRESS.md#december-19--live-atlas-verification-of-checkpoint-541a790-codex)

Use the root scripts when contributing. Run them in this order so the browser tests exercise the current production build.

```powershell
npm.cmd run lint
npm.cmd run format:check
npm.cmd test
npm.cmd run build
npm.cmd run test:integration
```

`npm.cmd run format` applies Prettier. CI installs the three lockfiles on Windows with Node 24 and runs these checks with controlled fixtures. The separate live database test needs a dedicated test credential. The root package contains development tools only. Docker installs from the application lockfiles.

The build supplies the bundle used by the integration suite. The UI journey registers through Express, signs out and back in, creates and checks a service, observes failure and recovery, checks dashboard uptime, edits and deletes the service and signs out. Storage and transport are controlled. The same driver runs under jsdom and each detected Chromium browser. To reproduce the native run outside the agent, open ordinary PowerShell and run:

```powershell
Set-Location C:\OpsPulse
npm.cmd --prefix client run build
if ($LASTEXITCODE -ne 0) { throw 'Client build failed' }
$env:OPSPULSE_TEST_BROWSER = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
npm.cmd --prefix server run test:integration
$env:OPSPULSE_TEST_BROWSER = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
npm.cmd --prefix server run test:integration
Remove-Item Env:OPSPULSE_TEST_BROWSER
```

Check the browser-specific result in each run. Each launch uses a fresh temporary profile with browser sandboxing enabled. A successful jsdom row alone verifies only the simulated DOM.

### Run the Atlas integration test on the existing cluster

1. In the Atlas project, open **Database Access → Add New Database User**. Select password authentication, use a separate username such as `opspulse_test_runner`, and generate a password.
2. Under **Specific Privileges**, grant `readWrite` on database `opspulse_test`, for all its collections. Remove any default or additional role. Enable **Restrict Access to Specific Clusters** and select the existing cluster. Save the user. [Atlas database user instructions](https://www.mongodb.com/docs/atlas/security-add-mongodb-users/)
3. In **Network Access**, add your current IP address if it is not already allowed. Under **Connect → Drivers → Node.js**, copy the SRV hostname. Use the following URI format, substituting the test credentials and hostname. Percent-encode any reserved characters in the credentials.

```text
mongodb+srv://opspulse_test_runner:<encoded-password>@<cluster-host>/opspulse_test?authSource=admin&retryWrites=true&w=majority
```

4. From ordinary PowerShell, run the block below and paste the URI at the hidden prompt. Use the server dependencies installed during local setup. The suite starts Express through Supertest. It reads the test URI from this process environment and supplies its own signing key.

```powershell
Set-Location C:\OpsPulse
$testUri = Read-Host 'Atlas opspulse_test URI' -AsSecureString
try {
    if ($testUri.Length -eq 0) { throw 'Enter the dedicated test URI.' }
    $env:OPSPULSE_TEST_MONGO_URI = [Net.NetworkCredential]::new('', $testUri).Password
    npm.cmd --prefix server run test:database
} finally {
    Remove-Item Env:OPSPULSE_TEST_MONGO_URI -ErrorAction SilentlyContinue
    $testUri.Dispose()
}
```

Expect **1 passed**. A skip means the integration test did not run. Before model initialization, the suite checks the selected database and authenticated roles using `connectionStatus`. Only the single role `readWrite` on `opspulse_test` passes. The initial run creates missing application collections and indexes there. Existing indexes and collections are retained. [MongoDB connectionStatus](https://www.mongodb.com/docs/manual/reference/command/connectionstatus/)

Each run prints a UUID, registers two application users with that UUID in their email addresses, and tracks their user and service IDs. The scheduled check targets one service. Teardown uses a transaction and matches the registered user ID and email, then deletes only its recorded services and their checks and incidents. The database and collections persist between runs. A forced process termination or lost database connection can leave fixtures behind. The run UUID identifies those accounts for inspection.

On December 18, Codex verified 21 backend and eight frontend unit tests and built the production client. The registration-to-recovery journey passed in jsdom, native Edge and native Chrome with controlled storage and transport. Both native browsers rendered a successful response-time point and switched to dark theme. Host execution was required on this machine. In the workspace sandbox, both browsers failed before requesting the page. The production build warned about its 659.74 kB JavaScript chunk. Monitoring history currently has no retention policy.

Ram separately ran the database suite against the live Atlas database `opspulse_test`. Vitest reported **1 passed in 2.20 seconds**. With controlled HTTP probe responses and real database transactions, the suite verified cross-user isolation, incident deduplication and recovery, dashboard uptime and scoped deletion. [Run record](PROGRESS.md#december-18--live-atlas-integration-passed)

On December 19, the edit and URL-history changes passed 21 backend tests, 10 client tests, the production build and the jsdom, Edge and Chrome fixture journeys. Both native browsers verified saved changes across a page reload. The build reported a 662.56 kB JavaScript chunk. The expanded Atlas suite subsequently passed at checkpoint `541a790`.

### Public probe results on December 18

The sandbox resolver returned ECONNREFUSED for all five requested URLs. Running the same probe with approved host networking produced the following observations. The durations include DNS and transport.

| Endpoint                        | Probe outcome              | Duration |
| ------------------------------- | -------------------------- | -------: |
| example.com                     | Deadline during DNS lookup |  5004 ms |
| httpbingo.org/status/200        | HTTP 402                   |   443 ms |
| httpbingo.org/status/503        | HTTP 402                   |   450 ms |
| httpbingo.org/status/404        | HTTP 402                   |   365 ms |
| httpbingo.org/delay/3           | HTTP 402                   |   390 ms |
| github.com (additional control) | HTTP 200, healthy          |    82 ms |

Both direct DNS record queries for example.com timed out in a separate host comparison. The operating system lookup returned ENOTFOUND. The probe observed real response headers for httpbingo.org. Its status classification follows the received code regardless of the URL path. To investigate an earlier 0.0% dashboard, open the relevant service history and match the timestamps and failure reasons to that period. The five historical durations alone cannot identify the cause.

## Deployment

The multi-stage Dockerfile builds the client and packages its assets with Express for same-origin serving. The build context excludes local environment files. From the root, build with `docker build -t opspulse .`. For a local deployment with a reachable replica set, run `docker run --rm --env-file server/.env -p 3001:3001 opspulse` with PORT set to 3001. For hosting, inject secrets at runtime, terminate HTTPS at the ingress and keep the process running for scheduled checks. Container build and hosted deployment remain unverified.

## Assessment evidence

The reproducible demonstration above and executable journey accompany the [Code0 activity record](docs/CODE0_USAGE.md) and [test and debugging history](PROGRESS.md). Codex implemented the reporting, interface and probe changes in this revision. The Code0 activity log retains its original attribution. Ram's independent walkthrough and public submission remain outstanding. The submission window is 72 hours from receipt of the assessment email.
