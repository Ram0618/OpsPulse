# Code0 usage log

## December 17, 2026 — Repeated Mongoose warning and startup diagnostics

Ram reported successful local startup followed by repeated query warnings. Code0 traced the warning to lease acquisition and service edits and checked the replacement against the installed Mongoose query implementation. Both operations now explicitly request the updated document. Independent HTTP regression tests assert the exact options, including claim order and update validation. A startup test bound a real HTTP port, served health, reproduced an occupied port and checked sanitized authentication errors with simulated database access. Server tests passed 14/14. Successful startup against the configured database was reported by Ram before this change.

## December 17, 2026 — Browser journey investigation

Ram asked why Edge requested the document but never loaded the driver. In the approved integration task, Code0 added stage reporting, browser stderr and request diagnostics. Two independent runs of the original Edge configuration returned one jsdom pass, one Edge timeout at the document and one database skip. The crash reporter also logged a launch failure. The revised journey exercises sign-in with the registered account and checks resource MIME types before browser launch. See the latest results in PROGRESS.md.

The final browser rerun recorded Edge's DevTools target crash and canceled document navigation after HTTP 200. Chrome exited before any request. Direct asset checks passed for both launches. Only jsdom completed the journey. See the 20:32:42 integration run in PROGRESS.md.

## December 17, 2026 — Monitored URL validation review

During the approved quality review, Code0 traced a submitted URL from the HTTP controller to storage and the outbound probe. The probe rejected embedded credentials, but the input schema permitted storing them. Code0 added a creation/update schema check and an authenticated Supertest request expecting HTTP 400. A subsequent independent Vitest run passed all 12 server tests. Evidence is in server/src/validators/requests.js and server/tests/unit/services.test.mjs.

## December 17, 2026 — Architecture and persistence contracts

Ram asked Code0 to resume task cb90c32d and verify the four models and their indexes. Code0's approved plan called for owner-scoped history and a single open incident per service. A separate Node process loaded the compiled Mongoose models and printed six index declarations. The Incident service index had both `unique: true` and the `resolvedAt: null` partial filter. Supertest independently exercised the app's health route and Vite compiled the React entry point. See the task completion record and the scaffold checkpoint in PROGRESS.md. MongoDB enforcement and Ram's walkthrough are pending.

## Recording standard

Use the Code0 VS Code extension for 3–5 meaningful assessment activities. Capture the date, task, prompt, actual findings or suggestions, actions taken, independent verification, outcome and evidence reference. Distinguish Code0 work from supplementary Codex use. Keep credentials out of all evidence. The entries below are preliminary setup activities and are excluded from the meaningful-activity tally. Prompt excerpts identify the original requests in the CodeZero conversation.

## December 17, 2026 — Workspace inspection

- **Task and prompt excerpt** — “Inspect the current workspace C:\OpsPulse in read-only mode.”
- **Actual findings** — The initial workspace held three root Markdown files and docs/CODE0_USAGE.md. Git had not yet been initialized.
- **Actions taken** — Listed the working directory and its contents, queried Git and ran the three version commands.
- **Independent verification** — Get-Location returned C:\OpsPulse. Git reported no repository. Direct CLI outputs showed Node.js v24.15.0, npm 11.12.1 and Git 2.53.0.windows.2.
- **Outcome** — Established the initial baseline.
- **Evidence reference** — CodeZero conversation, first workspace inspection, directory listing and version command outputs.

## December 17, 2026 — Empty-document audit

- **Task and prompt excerpt** — “Read the following existing project files completely”
- **Actual findings** — All four files existed and contained no assessment instructions, implementation evidence or AI-use policy.
- **Actions taken** — Read each Markdown file and checked its filesystem length.
- **Independent verification** — Get-Content returned no text and the directory listing reported 0 bytes for each file.
- **Outcome** — Reported the missing documentation without inferring requirements.
- **Evidence reference** — CodeZero conversation, read-only project audit, full-path file-length listing.

## December 17, 2026 — Git and dependency audit

- **Task and prompt excerpt** — “Verify: 1. Git repository initialization.” The request also covered ignore status, dependencies, documentation and folder structure.
- **Actual findings** — Git had since been initialized. The backend package and lockfile existed. The four Markdown files were still empty.
- **Actions taken** — Checked Git root, ignore matching and tracking status, inspected server/package.json and queried installed packages. Checked the environment file by path only.
- **Independent verification** — git rev-parse identified C:/OpsPulse. git check-ignore identified root .gitignore line 2 and git ls-files returned no entry for server/.env. npm.cmd --prefix server ls --depth=0 confirmed mongoose@9.13.6 and dotenv@18.0.10 against the manifest.
- **Outcome** — Confirmed backend setup and secret-file exclusion. Atlas ping success remained a result reported by Ram.
- **Evidence reference** — CodeZero conversation, Git/dependency audit command outputs, root .gitignore, server/package.json and server/package-lock.json.

## Planned meaningful activities

| Activity | Intended independent verification |
| --- | --- |
| Architecture and database schema planning | Trace proposed models, relationships and indexes through ownership and incident workflows. |
| Monitoring module and security analysis | Exercise URL safety, redirect handling, timeouts, overlap prevention and incident deduplication with controlled tests. |
| Debugging API or database workflows | Record a real failure, isolate its cause and rerun the original scenario after the fix. |
| Test coverage analysis | Compare executable tests with the MVP workflows and run tests for confirmed gaps. |
| Final code review | Check findings against source, run relevant tests and reconcile README claims with observed behavior. |

These are plans. Add dated entries with actual prompts, outcomes and evidence when the work occurs.

## December 17, 2026 — Candidate debugging activity: Atlas SRV discovery

- **Task and prompt** — “Investigate and resolve the MongoDB Atlas connectivity failure encountered during the previous CRUD verification.”
- **Finding** — Node reported one loopback resolver and ECONNREFUSED on Atlas SRV discovery under both restricted and explicitly approved execution.
- **Actions** — Compared identical Node DNS probes, queried the Windows resolver and adapter DNS configuration, then retried the scoped Mongoose connection with guarded CRUD.
- **Verification** — The independent SRV probe reproduced the connection error without attempting database authentication. Windows DNS returned error 5. Adapter inspection found zero eligible IPv4 resolvers. The approved Mongoose retry returned ECONNREFUSED and closed cleanly.
- **Outcome** — Isolated the observed failure to DNS discovery. Its underlying configuration cause and database permissions remain unresolved. CRUD never started. Ram's earlier successful direct ping is reported evidence only.
- **Evidence reference** — PROGRESS.md, “Atlas resolver comparison and CRUD retry”, and the corresponding CodeZero command outputs. Candidate activity pending Ram's independent review.
