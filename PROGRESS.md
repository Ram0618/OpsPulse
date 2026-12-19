# OpsPulse progress

## December 19 — Live Atlas verification of checkpoint 541a790 (Codex)

Verified on `code0/opspulse-monitoring-mvp` using the Atlas database `opspulse_test`. The initial sandbox connection returned `ECONNREFUSED`; host-network authentication and ping succeeded. The first test invocation skipped because the dedicated credential was absent. On retry the supplied credential passed the existing single-role guard, `readWrite` on `opspulse_test`. The application database was used only for read-only checks.

| Check | Live evidence |
| --- | --- |
| Connectivity and indexes | Atlas returned `ping.ok = 1`. All seven declared indexes matched across the four models. Duplicate registration returned HTTP 409, and a second active incident for the same service raised MongoDB duplicate-key error 11000. |
| Registration and authentication | Registration returned 201, valid login 200, incorrect password 401 and anonymous service access 401. The same account could log in again after the backend restart. |
| CRUD and isolation | The integration suite created, read, updated and deleted a service. The other disposable user received 404 for access, edits, deletion, history and manual checks. Its service list, incident list and dashboard excluded the owner's records. |
| Manual checks, incidents and recovery | A live manual request to the intentional 404 endpoint opened an incident. On a separate service, a controlled HTTP 503 opened another incident. After restart, the production scheduler received a live HTTP 200 from Wikipedia and resolved that same incident at the check timestamp, `2026-12-19T13:17:20.581Z`. The independent 404 incident remained open. |
| Restart persistence | The first backend process (PID 27872) shut down before the second started (PID 28448). After fresh login through the restarted API, the service, its 503 check and its still-open incident had the same IDs as before shutdown. |

**Suite evidence.** From `server/`, `node node_modules/vitest/vitest.mjs run tests/integration/services.test.mjs --reporter=verbose` reported **1 passed, 0 skipped** in 4.15 s, run `af01c488-22a9-4bff-9e8c-357566bb81c8`. Both run-specific account emails were absent after teardown. The suite used controlled transport responses and real Atlas transactions.

**Restart and cleanup evidence.** A separate in-memory harness launched the backend twice on loopback, run `ecb83299-1fe4-4b3f-96d7-fcd01acc27fb`. It restricted scheduler claims to the disposable service and made that service due after verifying persistence. Only its opening 503 was simulated. Teardown stopped the backend, removed records scoped to the run's account and service IDs, and verified **0 users, 0 services, 0 checks and 0 incidents** for that owner. This verifies application-process restart persistence; no Atlas cluster restart was performed.

## December 19 — Identify outbound monitoring requests (Codex)

On Node.js 24.24.0, the original probe sent `GET /` to Wikipedia with `Host: www.wikipedia.org` and `Connection: close` but no User-Agent. Wikipedia returned HTTP 403 and asked the client to set a User-Agent. Standalone Node fetch and cURL returned 200. Both Node requests connected to the same IP with the same hostname and verified TLS. Adding only an OpsPulse identifier to the pinned request in memory produced 200.

`server/src/services/probe.js` now sends `OpsPulseBot/1.0.0 (service availability monitor)` in the shared HTTP/HTTPS request options for manual and scheduled checks. The proposed GitHub contact URL and the unauthenticated repository API both returned 404. Ram selected the descriptive fallback. The existing HTTP and HTTPS transport tests now assert the header, and the HTTPS test verifies the recorded failure reason for a genuine 403.

**Live verification.** Called the updated `probe(url)` sequentially from the host network. These are individual observations from this host on December 19.

| URL | HTTP status | Health | Duration |
| --- | ---: | --- | ---: |
| https://www.wikipedia.org/ | 200 | Healthy | 313 ms |
| https://github.com/ | 200 | Healthy | 89 ms |
| https://www.google.com/ | 200 | Healthy | 219 ms |
| https://httpbingo.org/status/404 | 404 | Unhealthy | 858 ms |
| https://httpbingo.org/status/403 | 403 | Unhealthy | 488 ms |

**Automatic recovery.** In a disposable, authenticated MongoDB 7.0.24 replica set, an authenticated manual check recorded the live HTTP 404 and opened an incident. For a second service, the test seeded an open Wikipedia incident representing the previously observed 403. The normal ten-second scheduler ran the updated probe on its own. Wikipedia returned 200, the same incident acquired a resolution time matching the healthy check (`2026-12-19T12:49:00.504Z`), and the 404 incident remained open. The opening Wikipedia incident was fixture data. The recovery request, transaction and API reads were live.

**Test results.**

- `npm.cmd test` passed 23 backend and 12 frontend unit tests. `npm.cmd run build` passed with a 662.92 kB JavaScript chunk warning. Lint and formatting checks passed.
- `vitest run tests/integration --reporter=verbose` ran all four integration tests twice against temporary local replica sets with a dedicated test user. The database, jsdom and Chrome tests passed on both runs. Database run `0c03e55a-78a6-4083-aac6-7f6a1723b134` exercised transactional failure and scheduled recovery. The database evidence is local to this host.
- Edge 159 exited with code 0 before requesting the test page in both full runs and in a targeted rerun. A targeted Edge 158 run failed during cleanup with a locked disposable profile. The Edge journey remains unverified for this change. The temporary MongoDB installation and locked test profile were removed.

## December 19 — Unknown monitoring results (Codex)

A check with no HTTP response now records Unknown, including a DNS, connection, TLS, deadline or address-policy failure. It retains the diagnostic reason and elapsed time. Only HTTP responses contribute to uptime or trigger incident transitions. Service cards, filters, the dashboard and check history show the distinction. Reports also classify historical checks by their recorded HTTP status. Previously recorded incidents retain their history.

- `npm.cmd test` passed 23 backend and 12 client tests on the final run. Two service tests timed out on the initial run alongside lint and the build, then passed on rerun with their original timeouts.
- `npm.cmd run build` passed with a 662.92 kB JavaScript chunk warning. `npm.cmd run lint` passed.
- `npm.cmd --prefix server run test:integration` passed three controlled journeys in jsdom, Edge and Chrome. Each went through the built UI and Express to observe Unknown, an empty incident list, two HTTP failures, one open incident and a scheduled recovery. The three conclusive observations produced 33.3% uptime. The isolated database test skipped because its dedicated test URI was unavailable. The test now covers stored legacy and new Unknown checks when run against that database.

## December 19 -- Refactor verification (Codex)

| Check on the revised tree | Observed result |
| --- | --- |
| Fresh `npm ci` installs using copies of the root, client and server manifests and locks | All three installed on Node 24.15.0. First sandbox install failed with an npm exit-handler error; approved host retry succeeded. Client installation warned about transitive whatwg-encoding deprecation. |
| `npm.cmd test` | 22 backend and 12 frontend unit tests passed. New cases cover shared scheduler/manual capacity, slow dashboard reads and cancellation, and retry with filtered pagination. |
| `npm.cmd run build` | Passed. JS 662.86 kB (198.32 kB gzip), CSS 10.38 kB (3.35 kB gzip). Vite retained its large-chunk warning. |
| `npm.cmd --prefix server run test:integration` | Final built client passed in jsdom, native Edge and native Chrome on the host with fixture storage and transport. Edit dialog focus, cancellation, saving and reload persistence were exercised. One database test skipped. |
| `npm.cmd --prefix server run test:database` | One skipped. No dedicated test URI in the execution environment. The earlier live run 360ac9f6-dea8-4174-be2b-1f768878396f predates this refactor. Use the README hidden-prompt procedure for current Atlas evidence. |
| `npm.cmd run lint`, `npm.cmd run format:check`, `git diff --check` | Passed. ESLint returned zero findings. No baseline linter or formatter configuration existed. |
| `npm.cmd --prefix server audit --omit=dev` and client equivalent | Registry unavailable inside sandbox. Host registry checks reported zero known production advisories for both lockfiles. |

**Moves and consolidation.** The four original screen modules moved to `client/src/pages`. App now owns session state. Layout and the data hook own navigation, request cancellation, polling and refresh. Observations split into history rendering, formatting, health display and the service detail page. Service cards, forms and chart rendering have focused feature modules. Shared inputs, errors, dialogs and pagination use native controls. Client tests moved to `client/tests`, the API client to `services/api.js`, and CSS to `styles/app.css`. The backend reports file split into `services/dashboard.js` and `services/incidents.js`. The journey driver and fixture moved to `server/tests/fixtures`. Client application files, counting CSS but excluding tests, went from 9 to 22; backend source files went from 16 to 17.

**Removal inventory.** Zero standalone files or existing dependencies were discarded. Former paths listed above were replaced by their moved or split implementations. Removed duplicate pagination markup, health labeling, page-number validation and monitor capacity literals. Removed redundant React imports using Vite's automatic JSX transform. Retained the diagnostic probe, native trace, lockfiles, deployment files and historical evidence. Added root-only quality tooling and a Windows CI workflow.

**Security review.** Reviewed bcrypt cost 12 and the 72-byte validation limit, expiring HS256 verification, owner-scoped service and incident operations, rate limits, restricted public address selection, TLS hostname verification, redirect refusal, five-second timeout, four concurrent checks, per-service claims, fenced writes and the partial unique incident index. Database integration checks the exact role and database before initialization and uses identity-scoped cleanup. Git ignores the local environment file. A filename and common token/URI pattern scan of tracked and candidate files surfaced one synthetic MongoDB URI in a mocked test. Runtime credentials were never opened. The SSRF review used the [OWASP prevention guidance](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).

**Submission status.** Ram's real database rerun, walkthrough, review of original Code0 evidence and public submission remain outstanding. GitHub-hosted CI and container deployment were not exercised. Source and CI files remain uncommitted. This refactor was Codex work.

## December 19 — Refactor audit

The checkout already contained uncommitted application, deployment and test files. The client mixed pages, networking, formatting, tests and workspace state in one directory. Service health labels and pagination controls were duplicated. The reports module also performed transactional incident writes, and the scheduler repeated its capacity limit. Both application manifests have referenced dependencies. The public probe and browser scripts have documented or executable callers. No obsolete patch was identified. Keep the independent package locks, app/start split, database leases, pinned DNS transport and historical assessment evidence.

Fresh pre-change baseline on Node 24.15.0: `npm.cmd --prefix server test` passed 21, `npm.cmd --prefix client test` passed 10, and `npm.cmd --prefix client run build` passed (662.56 kB JS, 198.12 kB gzip). Plan: separate UI responsibilities and incident logic, introduce root-only quality tooling and CI, then rerun the workflows.

Intermediate verification: the baseline integration command passed in jsdom, failed in sandboxed Edge and Chrome before either requested the page, and skipped Atlas. The host rerun passed all three controlled journeys with one database skip. After the page and component moves, all 10 UI tests and the production build passed. After incident separation, the unified unit run passed 21 server and 10 client tests. ESLint completed with zero findings.

## December 19 — Service editing and UI audit (Codex)

The service card's Edit handler switched the Add service form into edit mode. On a long list or narrow screen that form could be outside the viewport. The handler neither opened a dialog nor moved focus. Dashboard polling runs only on the dashboard. The owner-scoped PATCH route already existed. Edit and Delete now open native modal dialogs. Edits use a snapshot of the selected service, submit changed fields, and retain the draft on request failure. Inline errors, save progress and completion feedback distinguish validation, writes and refreshes. The earlier page-level Retry button only refetched data after a failed mutation. Mutation errors now appear with the action that can be retried.

Checks and incidents previously lacked a URL snapshot. After a URL change the old latest observation and uptime appeared on the replacement endpoint, and a later success could resolve the old incident as a recovery. A URL edit now starts a new endpoint revision and closes any open incident with the reason “Endpoint changed” in the same transaction. New history records carry the observed URL. Older records without a snapshot display “URL not recorded”. Per-service health and uptime use the current revision. Workspace totals still count every check during the selected period.

**Control audit.** The built React and Express journey exercised registration validation, sign-out and sign-in, service creation, search and health filtering, two manual failures, details, incident filtering, scheduled recovery, dashboard refresh and period selection, chart hover, dashboard-to-service navigation and theme switching. Native browsers opened the prefilled modal, confirmed focus, cancelled by button and by Escape, rejected an FTP URL, saved name/URL/interval changes and reloaded the page. The updated fields and original endpoint history were still visible. Delete cancellation preserved the service and confirmed deletion removed it. The browser harness used isolated fixture storage and transport. A client regression refetched the service list during editing, attempted duplicate submission and returned an API error. The draft survived and the server received one PATCH. Separate client checks exercised read retry, date filters and forward/back pagination.

**Commands and results on December 19.**

| Command | Result |
| --- | --- |
| `npm.cmd --prefix server test` | 21 passed, including owner denial, invalid URL edits and transactional closure on endpoint replacement |
| `npm.cmd --prefix client test` | 10 passed |
| `npm.cmd --prefix client run build` | Built 644 modules. Vite warned about the 662.56 kB JavaScript chunk |
| `npm.cmd --prefix server run test:integration` | 3 passed (jsdom, native Edge at 1280 × 900, native Chrome at 420 × 840), 1 skipped (Atlas). Exit 0. The harness captured no console errors or HTTP error responses from the API |
| `git diff --check` | Exit 0. Git reported line-ending conversion notices |
| `git status --short` | Existing modified and untracked work remains in the checkout |

**Files changed in this audit.** Client: `App.jsx`, `Services.jsx`, `Observations.jsx`, `Incidents.jsx`, `Dashboard.jsx`, `styles.css`, `controls.test.jsx` under `client/src`. Server: `models/index.js` and `services/{services,monitor,reports}.js` under `server/src`. Tests: `server/tests/unit/services.test.mjs` and `server/tests/integration/{journey-driver.js,journey-fixture.mjs,journey.test.mjs,browser-trace.mjs,services.test.mjs}`. Documentation: `README.md` and `PROGRESS.md`.

**Remaining verification.** Rerun the expanded database suite using the README's hidden-prompt PowerShell block. It now checks the replacement URL transaction, incident closure, Pending state, retained history and first successful check against the real test database. The December 18 Atlas result below covers the previous suite. No live account data was used for this browser audit. Ram's assessment walkthrough and authorized public submission remain outstanding.

## December 18 — Live Atlas integration passed

Ram reran `npm.cmd --prefix server run test:database` in ordinary PowerShell against `opspulse_test`. Vitest 4.1.12 reported one file and one test passed in 2.20 seconds. Run ID: `360ac9f6-dea8-4174-be2b-1f768878396f`.

Atlas enforced the unique open-incident index and the API denied cross-user access. Two simulated HTTP 503 responses opened one incident. A scheduled HTTP 200 resolved it, and the dashboard reported one success across three persisted checks. Deleting the service removed its check and incident history. The suite completed its scoped teardown.

## December 18 — Live Atlas run and probe fixture correction

Ram ran `npm.cmd --prefix server run test:database` in ordinary PowerShell. Run `d8397b5c-3e0b-4afd-ac8a-af8158045609` passed the permission guard, index assertions, two manual check requests and the duplicate-open-incident check. It failed at the three-call probe assertion with zero calls recorded. The later recovery and dashboard assertions were not reached.

Codex reproduced the zero-call result locally through the manual HTTP route and scheduler with simulated persistence. Vitest's ES module import of the probe exposed a different object from the CommonJS export used by the monitor. The live fixture now uses Node's CommonJS loader for the probe and monitor, targets a reserved test address and checks the first HTTP 503 result immediately. The local regression exercised two HTTP 503 results followed by a scheduled HTTP 200 and counted all three calls. `npm.cmd --prefix server test` passed 21/21. The local database command skipped because the test URI was unavailable. The corrected suite still needs a live Atlas rerun.

## December 18 — Atlas permission validation fix

Ram reported an independent PowerShell diagnostic selecting `opspulse_test` with one authenticated user and the single role `readWrite` on that database. A local driver fixture reproduced the original rejection with these values. The connection selected the expected database and issued `{ connectionStatus: 1 }`, but destructured lowercase `authinfo`. The returned field is `authInfo`. Passing the resulting undefined value into the guard hid both arrays. The earlier unit test had the same lowercase mock field. [MongoDB command reference](https://www.mongodb.com/docs/manual/reference/command/connectionstatus/)

Corrected the field read and exercised the guard through `connectTestDatabase`. The regressions cover the valid role, additional roles, a wrong role database, absent authentication metadata and zero authenticated users. Permission errors include the selected database, role count, sanitized role names and databases, and user count. Model initialization still follows successful validation. `npm.cmd --prefix server test` passed 21/21. `npm.cmd --prefix server run test:database` skipped its single test because the test URI was unavailable to this process. Live suite verification remains pending.

## December 18 — Shared-cluster Atlas integration

Replaced random sibling databases and database drops with a fixed `opspulse_test` target. Before attaching Mongoose, the suite authenticates with the dedicated URI and checks that the account has exactly one role, `readWrite` on the test database. The run records UUID-tagged users and their service IDs. Teardown removes only those users, services and associated history in one transaction. The scheduled recovery step uses an owner and service filter and now includes a second due service as an isolation control. Existing live assertions for indexes, ownership, CRUD, incidents, reporting and deletion remain in the suite.

`npm.cmd --prefix server test` passed 21/21. The first run found a test mock for a Mongoose connection property that exists only after connection. Corrected the fixture and reran the full server suite. An explicit dummy URI with a different database path made `npm.cmd --prefix server run test:database` fail at URI validation before connection. With no test URI the same command skipped its single test. The role and cleanup regression tests used mocks. No live Atlas credentials were supplied or application data accessed. README has the database-user setup and hidden-prompt PowerShell command. An interrupted run can leave uniquely identifiable test fixtures.

## December 18 verification and submission status

- Monitoring. The custom lookup now respects a requested address family for both Node callback shapes. TLS certificate verification is explicit. Deadline diagnostics identify the last stage reached. The final host run of `npm.cmd --prefix server run probe:public` returned a DNS deadline at 5004 ms for example.com and HTTP 402 for each httpbingo URL (443, 450, 365 and 390 ms). An additional call to the same probe recorded HTTP 200 in 82 ms for github.com. Both direct DNS record types timed out for example.com in a separate resolver comparison. The earlier five application records have not been inspected.
- Startup and scheduling. The existing post-update queries use `returnDocument: 'after'`. Added validation for whitespace in PORT before opening a database connection. Direct Vite config imports returned localhost:3001 and localhost:4123 using a test override. An interval PATCH now updates the due date immediately. A check claimed under an older interval is fenced from committing over the new schedule. The edit form omits an unchanged interval.
- Dashboard. The period totals now expose the numerator and denominator of observed uptime. The chart plots individual successes on a time axis and identifies the service in its tooltip. Failed durations remain available in recent checks and service history.
- Verification. `npm.cmd --prefix server test` passed 18/18 and `npm.cmd --prefix client test` passed 8/8. `npm.cmd --prefix client run build` succeeded with a 659.74 kB chunk warning. The initial sandbox integration run passed jsdom and failed both browsers before any page request. The final approved host run of `npm.cmd --prefix server run test:integration` passed jsdom, Edge and Chrome with one Atlas skip. Both native runs verified the chart point, theme switch and registration-to-recovery journey. All three journeys used fixture persistence and transport.
- Live database. The dedicated test now exercises two manual failures, unique incident enforcement, scheduled recovery, report aggregation and cross-owner isolation. `npm.cmd --prefix server run test:database` skipped its single test without a disposable URI. The README contains the secure PowerShell invocation. Actual Atlas transactions and indexes still require verification.
- Submission. Docker reported a missing engine pipe, so the container remains unbuilt. By filename, Git ignores server/.env and the only candidate environment or key file in its tracked and non-ignored files was server/.env.example. The four existing Code0 activity records retain their attribution. This session was Codex work. Ram's independent walkthrough and public submission remain pending. No push or publication was performed.

## Codex verification and product update, December 17

A. The starting tree already recorded sanitized DNS, TLS and HTTP failures. A direct call to the original probe on Node 24.15.0 returned DNS ECONNREFUSED and null HTTP status for example.com and all four requested httpbingo paths. The OS resolver also failed on example.com. Without the five original records their failure stage is unknown. Check duration includes DNS and transport. Updated the connector to supply only the complete validated address set to Node's family selection while retaining the original URL for hostname verification and the five-second deadline.

B. The existing working tree already used returnDocument in the two post-update reads, validated startup settings and reported the port. Scheduler restart now clears its shutdown flag. No environment values were inspected.

C. Added owner-scoped latest observations, period summaries, paged service history and opening failure reasons. Service status is independent of the stats window. Original Code0 activities are recorded separately.

D. Implemented the responsive dashboard, sidebar, themes, service history and incident details. The tab session survives reload and clears on sign-out. The overview separates latest service state, windowed uptime, successful latency and failed durations. Its refresh interval is 30 seconds while visible.

E. Ran npm.cmd --prefix server test (16 passed), npm.cmd --prefix client test (8 passed) and npm.cmd --prefix client run build (success, 663.40 kB JS warning). The integration fixture initially left its checks behind after deleting a service, causing a false failure in the empty-list step. Fixed fixture cleanup and reran npm.cmd --prefix server run test:integration. Native Edge and jsdom passed the built React/Express journey, including HTTP 503 history, scheduled recovery and 50% uptime. Edge also had an earlier startup timeout. Chrome failed before making a request, with crash-server initialization failure. The database suite skipped without a disposable URI. Overall integration exit was 1. An optional attempt to reach the local fixture from the in-app browser timed out.

F. Reviewed authentication, owner predicates in aggregation and history, URL rejection, DNS pinning, TLS behavior, timeout, scheduler capacity, transactional incident updates and query option use. Regression coverage includes both Node lookup shapes, both address families, rejection of a mixed safe/blocked set, incident opening reason retention, history authorization and existing direct API tests. The live index and aggregation assertions still require the dedicated MongoDB run. The development proxy resolved correctly for default 3001 and a test override of 4123. The original checkout ignores server/.env and has no tracked environment credential file.

G. Updated README with metrics, endpoints, actual test results, limitations, deployment and authorship. npm.cmd --prefix server run probe:public returned a null HTTP status and DNS ECONNREFUSED for all five URLs (10, 7, 4, 4 and 3 ms in request order). Docker CLI could not connect to a running engine. No database credentials or existing application records were accessed. The workspace copy includes existing source changes. The delivery patch is relative to those changes. Ram's independent assessment evidence and submission remain pending.


## December 17, 2026 — Mongoose and startup regression check

Audited the working-tree database connection, model initialization, CRUD, monitoring and reporting operations. The two deprecated options found were in service edits and the shared manual/scheduled lease claim. Installed Mongoose source confirmed the post-update equivalent. Both now pass `returnDocument: 'after'`; the query filters, sort, validation, transactions and incident update options were preserved. A follow-up search found no remaining legacy option names in server/src.

Startup now validates MONGO_URI, JWT_SECRET and PORT, reports the actual listening port after scheduler startup, and emits fixed diagnostics for configuration, database initialization and listener failures. An isolated test started the real HTTP listener with simulated persistence and scheduler, fetched health and reproduced EADDRINUSE. Ram reported live startup before this patch. No local secret file was inspected or changed.

`npm.cmd --prefix server test` passed 14/14; `npm.cmd --prefix client test` passed 6/6. `npm.cmd --prefix client run build` succeeded with the existing chunk warning. Direct imports of the Vite config confirmed /api targeted localhost:3001 by default and localhost:4123 with a test PORT override. `npm.cmd --prefix server run test:integration` returned 1: jsdom passed, Edge's target crashed after receiving HTML, Chrome exited before requesting the page, and the disposable database suite skipped.

## Submission preparation and native browser diagnosis — December 17, 2026

- `npm.cmd --prefix server run test:integration` at 20:32:42 returned 1. The built React + Express journey passed in jsdom, including registration, separate login, creation, manual failure, scheduled recovery, dashboard, edit, delete and logout. Both native browser rows failed. The isolated MongoDB row skipped without an explicit disposable URI.
- HTTP preflight checked the served HTML, bundle, CSS and driver before each launch. Asset responses were 200 with the expected content types and nonempty bodies. Native processes used distinct temporary profiles, loopback diagnostics and the normal browser sandbox. Edge received a 200 HTML document, then DevTools reported “Target crashed” and a canceled Document request with net::ERR_ABORTED. No driver or bundle request followed. No application console error was captured. Chrome made zero requests and reported that its crash server failed to launch and it was self-terminating (exit 4294930433). These observations locate the failure before React execution. An ordinary-host comparison is still needed to attribute the crash to a specific restriction. An intermediate debugging-pipe experiment exited the Vitest worker unexpectedly and was replaced by loopback DevTools tracing.
- `npm.cmd --prefix server test` passed 12/12 after the URL validation fix. `npm.cmd --prefix client test` passed 6/6. `npm.cmd --prefix client run build` built 643 modules with a 645.68 kB chunk warning. Reviewed ownership filters, leases, bounded outbound requests, incident transitions and centralized errors. Added live database assertions for cross-user checks, incidents and dashboard. Live index enforcement remains unverified.
- README includes an executable demo and ordinary PowerShell instructions for native browser and disposable database checks. Container configuration is prepared but unbuilt. Git tracking and ignore checks confirmed server/.env is ignored and untracked without reading it. The working tree remains uncommitted. Ram's walkthrough, hosted deployment and public submission are pending.

## Full user journey checkpoint

Five of eight milestones are complete. Server unit tests passed 12/12, client tests passed 6/6, and the production build succeeded. The integration suite exercised registration, service creation, a manual failure, scheduled recovery, dashboard uptime, editing, deletion and sign-out through the built React app and Express using jsdom with controlled storage and transport. Chrome exited before reporting a result. The last completed Edge run timed out after 30 seconds, with one jsdom pass, one browser failure and one MongoDB skip. The following browser diagnostic run was interrupted before its result was collected. Live database checks require an explicit disposable test URI.

Frontend task verified with npm.cmd --prefix client test (six passed including jsdom registration, manual check and sign-out) and npm.cmd --prefix client run build (643 modules, 645.68 kB JavaScript chunk warning). The dashboard now labels the uptime period.

Incident transitions now share the fenced check transaction. Owner-scoped dashboard and incident endpoints passed the HTTP tests for empty history, date boundaries, pagination and invalid filters. npm.cmd --prefix server test passed 12 tests. The separate database integration command skipped its single test because no disposable URI was configured.

Manual and scheduled monitoring share a bounded probe and fenced transaction. npm.cmd --prefix server test passed nine tests, exercising the authenticated manual route and due-service tick with simulated persistence and transport. Deadline, mixed-address rejection, pinning, redirect handling and stale completion checks passed.

Dependency trees verified with npm ls --depth=0 (both exited 0). Reused compiled Mongoose models after reproducing OverwriteModelError. The server suite passed all six tests including owner-scoped HTTP operations. Six client tests passed. Vite built 643 modules with a 645.67 kB JavaScript chunk warning.

## Run all checkpoint — December 17, 2026 at 18:20:13

Resumed e7d67b0d and ran `npm.cmd --prefix server test`. The health and model suites passed (four tests). The services suite stopped during collection with Mongoose OverwriteModelError at server/src/models/index.js:40 when registering User a second time. Exit code 1. The earlier missing-module error did not recur. Owner-scoped CRUD remains unverified.

## Run all checkpoint — December 17, 2026 at 18:18:57

Resumed e7d67b0d. `npm.cmd --prefix server test` exited 1. Three model tests passed. The health and services suites failed during collection because server/src/routes/api.js could not load express-rate-limit. No HTTP tests ran. Stopped at this task.

The 18:19:33 Run all retry produced the same result: exit 1, three model tests passed, both HTTP suites blocked on express-rate-limit. Task e7d67b0d remains open.

## Scaffold checkpoint after manual dependency installation

Both `npm.cmd --prefix server ls --depth=0` and the client equivalent exited 0 with every declared direct package installed. Loading the four compiled Mongoose models and inspecting `schema.indexes()` confirmed unique user email, due-service and owner listing indexes, owned check and incident histories, and one unique service per unresolved incident. Database enforcement still requires an isolated MongoDB test.

Both starter test commands passed (one test each). Supertest exercised GET /api/health and verified HTTP 200 and the expected JSON body. The Vite production build passed and transformed 23 modules.

## Setup milestones — December 17, 2026

- Workspace inspection confirmed C:\OpsPulse. VS Code is operational. Ram reports Codex CLI v0.178.0 installed and authenticated, CodeZero configured with the Codex provider, and the Windows sandbox issue resolved using MXC.
- Version commands returned Node.js v24.15.0, npm 11.12.1 and Git 2.53.0.windows.2.
- Git is initialized. The root .gitignore exists. The audit found server/.env present, ignored and untracked. Its contents were never inspected. No commits were reported in the supplied audit.
- The backend npm project is initialized as CommonJS. server/package-lock.json exists. The installed direct dependencies are mongoose@9.13.6 and dotenv@18.0.10. Ram reports npm returned zero known vulnerabilities during installation. This is an installation-time result.
- MongoDB Atlas was selected as the primary database. Docker and local MongoDB are unnecessary. Ram reports that the Atlas deployment was created, credentials were configured locally, the current IP was authorized, and the connection and ping test passed.
- The four project documents were empty at the preliminary audit. This documentation milestone records the supplied assessment brief, project decisions, progress and preliminary Code0 activity evidence.

## Audit evidence

| Command | Observed result |
| --- | --- |
| node --version / npm.cmd --version / git --version | Versions recorded above |
| git rev-parse --show-toplevel | C:/OpsPulse |
| git check-ignore -v -- server/.env | Root .gitignore line 2 matched |
| git ls-files -- server/.env | No tracked entry |
| npm.cmd --prefix server ls --depth=0 | dotenv@18.0.10 and mongoose@9.13.6 |
| Get-Item on the four Markdown files | Each was 0 bytes before population |

## Pending work and blockers

Database write/read/delete integration testing is pending. Database role permissions have not been independently verified. A successful ping alone does not demonstrate those permissions. No application features, frontend or automated test suite have been implemented. The exact assessment email receipt time is outstanding for deadline tracking.

## Next steps

1. Verify write, read and delete access with one disposable record in a dedicated Atlas test database. Verify cleanup, record the actual command and redacted outcome, and distinguish tested operations from any broader role claims.
2. Plan the architecture and schema using Code0. Document the actual suggestions, decisions and independent verification.
3. Build and test the MVP incrementally. Track security checks, workflow results, README evidence and submission readiness against PROJECT_CONTEXT.md.

## Atlas CRUD verification attempt — December 17, 2026

Executed a one-off PowerShell here-string piped to `node -` from `C:\OpsPulse\server`, using the existing Mongoose and dotenv packages. The script selected `opspulse_test.crud_verification` and scoped record operations to a fresh UUID and run identifier.

| Operation | Observed result |
| --- | --- |
| Connect | Failed with ECONNREFUSED before CRUD. |
| Create and read back | Neither executed. |
| Update and verify updated contents | Neither executed. |
| Delete and verify absence | Neither executed. |
| Cleanup | No insert attempted, so no record needed cleanup. |
| Close | Mongoose connection object closed successfully. |

A separate Node DNS probe for the configured Atlas SRV record also returned ECONNREFUSED. Both commands exited with code 1. Database permissions remain unverified. Check the approved network's DNS resolver for SRV lookup support and reachability, then rerun the scoped verification. No credentials were printed and no Atlas permissions were changed.

## Atlas resolver comparison and CRUD retry — December 17, 2026

Ran PowerShell and Node from `C:\OpsPulse\server`. dotenv loaded the existing URI programmatically. In the commands below, `h` and `$atlasHost` represent the parsed hostname. No credentials or hostnames are included.

| Diagnostic command or expression | Execution | Observed result |
| --- | --- | --- |
| `dns.getServers()` and `dns.promises.resolveSrv('_mongodb._tcp.' + h)` via `node -` | Restricted, then with explicit execution approval | Both runs saw one resolver, loopback only. Both SRV queries returned ECONNREFUSED. |
| `Resolve-DnsName -Name ('_mongodb._tcp.' + $atlasHost) -Type SRV -DnsOnly -ErrorAction Stop` | Approved | Windows error 5. The subsequent TXT query was skipped. |
| `[System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()` and `GetIPProperties().DnsAddresses` | Approved | Zero non-loopback IPv4 resolver addresses found on active non-loopback adapters visible to the process. |
| `conn.openUri(uri, {dbName: 'opspulse_test', ...})` via `node -`, followed by guarded CRUD and finally `conn.close()` | Approved | Connect returned ECONNREFUSED. Close succeeded. |

**Finding.** Atlas SRV discovery through the Node process's loopback resolver failed in both contexts. Per-command approval did not restore DNS. The observations do not establish why the resolver refused the request or whether MXC alone caused it. Ram's earlier successful direct PowerShell ping is user-reported.

**CRUD and fix status.** Create, read, update, delete and absence verification were skipped. No insert was attempted, so no cleanup deletion was needed. Atlas authentication, database access and role permissions remain unverified. No configuration fix was applied.

**Smallest manual intervention.** From Ram's normal PowerShell in the server directory, run the same Node SRV probe, followed by the same disposable-record test if DNS succeeds. Supply only resolver counts, status codes and operation outcomes. If direct resolution succeeds, the remaining CodeZero-specific follow-up is to restore supported access to the approved DNS resolver.
## MVP scaffold attempt — December 17, 2026

Started Code0 task cb90c32d. Read back the nested Express health route and React App component. Added application entry points, model definitions and initial tests. `npm.cmd --prefix server install` exited 1 while fetching Express because DNS lookup of registry.npmjs.org returned ENOTFOUND. Stopped at this task. Runtime, index creation, tests and frontend build remain unverified.

## Owner-scoped service API in progress

Started task e7d67b0d after completing cb90c32d. Added registration, login, ownership checks, validation and transactional service deletion. Added HTTP tests and a disposable replica-set integration suite. The integration suite requires an explicit OPSPULSE_TEST_MONGO_URI targeting /opspulse_test and uses a generated database name.

The current server test run passed three model tests. Two HTTP suites stopped during import because express-rate-limit was missing. Backend source and tests passed Node syntax checks. The client install for the expanded manifest exited 1 with registry DNS ENOTFOUND fetching the Tailwind Vite plugin. Runtime verification of the service API is pending.

The server install also exited 1 with ENOTFOUND fetching bcrypt. Each install ran once. In ordinary PowerShell from the repository root, run `npm.cmd --prefix server install` and `npm.cmd --prefix client install` for the expanded manifests.

## Frontend milestone in progress

Started be25f62f independently of the blocked API milestone. Added sign-in, registration, service forms, manual-check and deletion controls, dashboard metrics and response-time history, incident filters and pagination. The API client holds the bearer token in React state and clears the session on HTTP 401. Before the chart and styling integrations, the client suite passed five tests and the production build transformed 29 modules. After adding Recharts, Tailwind and a jsdom interaction test, both client verification commands stopped loading the Vite config because @tailwindcss/vite was missing. The current frontend build, control interactions and live user journey remain unverified.

## December 18, 2026 — Monitoring diagnosis

On the expected branch the existing unit suites passed (16 server and 8 client) and Vite built 644 modules. The sandbox probe returned DNS ECONNREFUSED for every target. The approved host-network comparison returned a five-second deadline for example.com and HTTP 402 for every httpbingo path. All five failures count toward observed uptime. The historical five records remain unavailable. Existing post-update reads already use returnDocument.
