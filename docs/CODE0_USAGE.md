# How I used CodeZero on OpsPulse

I used the CodeZero extension in VS Code with Codex as its provider. The initial MVP plan covered eight tasks, from defining what to store in MongoDB to preparing the assessment. These five activities show where the extension helped me understand the code, choose a fix or decide what evidence I needed before accepting a change.

## 1. Follow a check from sign-in to incident recovery

At the MVP checkpoint (`541a790`), I asked CodeZero to trace authentication, ownership and both ways to trigger a check before editing anything. Following a manual request and a scheduled check led to the same worker and the same transaction.

Two cases from the controlled experiments were worth reproducing. A worker could commit a check and still report an error during lease cleanup. In the opposite direction, the UI could report success after receiving an unreadable response. I chose a regression test for each case. Both failed before the fixes. [Pull request #1](https://github.com/Ram0618/OpsPulse/pull/1)

## 2. Keep a committed check from being reported as a failure

I asked CodeZero to follow what happened after the transaction returned. The transaction had already released the lease, but a second cleanup ran on the way out. If it threw, the caller could receive HTTP 500 for a check already saved. On a failed check, cleanup could also hide the original error.

CodeZero implemented the correction. In Git Tree, I reviewed when the fallback ran and which lease it could clear. Cleanup now runs on failure only if the worker acquired the service. It matches the service ID and lease token, preserves the original error and releases the worker’s capacity slot on exit. With simulated persistence, the tests checked HTTP 201 after a successful commit, the original error on failure and reuse of all four slots. The backend run went from **23 passed and 2 failed** to **25 passed**. [Commit 057836f](https://github.com/Ram0618/OpsPulse/commit/057836f)

<details>
<summary>Git Tree review of monitoring lease cleanup</summary>

![Git Tree diff of the error handler in server/src/services/monitor.js](Codezero_images/git-diff.png)

The move from `finally` to `catch` is visible alongside the service ID and lease-token filter I checked during review.

</details>

## 3. Decide when the client can report success

A dashboard stuck on its loading screen and a misleading “check completed” message looked like separate UI bugs. I used CodeZero to trace both React callers back to the API client. An HTTP 200 carrying HTML left the dashboard loading. A truncated HTTP 201 still triggered the success message.

I chose to validate the payload each caller expects in the shared client. The fix preserved empty HTTP 204 responses for deletion, request cancellation and sign-out on an authenticated HTTP 401. Retry restored the dashboard, and a malformed check response no longer triggered a confirmation. The frontend run went from **11 passed and 16 failed** to **27 passed**. The jsdom workflow also passed with controlled fixtures. [Commit 0060726](https://github.com/Ram0618/OpsPulse/commit/0060726)

## 4. Trace which callers share monitoring behavior

Before choosing more tests, I used the Functions panel and repository graph to find callers of the monitoring service. CodeZero traced the source at `6cf0319`. The API calls `manual()`, and startup schedules `tick()`. Both reach `run()` for probing, persistence and incident transitions.

That trace explained why testing the manual route’s rate limit alone would miss a worker-capacity defect. It also helped me narrow the next plan to two questions. Do history, incidents and reports classify the same observation consistently? How much of the five-second deadline remains after DNS resolution? [Monitoring implementation](../server/src/services/monitor.js)

<details>
<summary>Repository graph and monitoring dependencies</summary>

![CodeZero repository graph with client and server module clusters](Codezero_images/dependency-graph.png)

The blue cluster contains the React client. In the green server cluster, the arrows lead from routes to controllers and then to services.

![Highlighted imports into and out of the monitoring service](Codezero_images/function-tracing.png)

At file level, both `api.js` and `start.js` import `monitor.js`. From there I could follow the imports into `probe.js` and `incidents.js`.

</details>

## 5. Approve and run the monitoring regression plan

I asked for deterministic tests that could run offline without changing production behavior. Before approving the plan in Planned mode, I asked CodeZero to distinguish what simulated dependencies could demonstrate from what needed a real database. Coffee Mode then ran the four approved tasks.

1. Classify HTTP 199, 200, 299 and 300 at the success boundaries and normalize inconsistent health flags in older observations.
2. Follow an incident through opening, repeated failure and recovery. Two successful responses among five conclusive checks should give 40% uptime and a mean successful response time of 20 ms.
3. Give DNS and response headers one five-second deadline. With three seconds spent on DNS, headers arriving at 4,999 ms succeed. Missing headers at 5,000 ms produce an unknown result.
4. Fill all four monitoring slots, reject a fifth manual check with HTTP 429, record the four timeouts as unknown and admit a second batch of four.

During execution, a fixture returned dashboard totals for a query that expected per-service uptime. I asked CodeZero to correct the fixture and keep the assertions. The offline backend suite passed **29/29 tests across seven files**. A separate database test seeds contradictory historical flags and calls the dashboard HTTP endpoint. Running that specific aggregation case against MongoDB remains pending. [Monitoring tests](../server/tests/unit/monitor.test.mjs) · [Reporting tests](../server/tests/unit/reports.test.mjs) · [Database integration case](../server/tests/integration/services.test.mjs)

<details>
<summary>Plan approval and Coffee Mode execution</summary>

![Planned mode with the revised regression plan, verification commands and approval button](Codezero_images/planned-mode.png)

Before approval, I could read the revised scope and see exactly which verification commands the plan would allow.

![Coffee Mode showing plan approval and four completed tasks](Codezero_images/coffee-mode.png)

The Tasks panel records my approval and shows 4/4 complete, split evenly between classification consistency and the monitoring deadline.

</details>

### Additional review with Codex

I used Codex for a separate review of the tests and documentation. Codex corrected formatting, consolidated the offline Vitest configuration, supplied MongoDB’s summary fields in both fixtures and made the capacity test explicitly assert the HTTP 429 rejection. After those changes, the offline suites passed **29 backend and 27 frontend tests**. Codex also helped me consolidate the verification record for this submission.
