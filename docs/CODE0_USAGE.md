# Code0 usage log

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
