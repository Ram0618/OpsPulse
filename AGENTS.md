# OpsPulse development instructions

## Assessment and scope

Build a functional MERN application that solves the monitoring problem in PROJECT_CONTEXT.md. Deliver the working MVP first. Ram must be able to explain every component during an interview. Keep the 72-hour submission window visible when deciding scope.

Use the Code0 VS Code extension genuinely. Codex may supplement it. Review AI-generated code, understand its behavior and verify it with independent checks. Record 3–5 meaningful Code0 activities with evidence in docs/CODE0_USAGE.md. Report only work performed and limitations observed.

## Architecture

Keep React in client/ and the Node/Express API in server/. Organize the backend into config, models, routes, controllers, services, middleware, validators, utils and tests. Put HTTP parsing and response handling in controllers and business rules in services. Keep dependencies and abstractions minimal. Validate requests, use consistent REST response formats, return appropriate HTTP status codes and centralize error handling.

## Security and data handling

- Never inspect, display, log or commit the credentials in server/.env. Use environment variables and keep .env.example limited to placeholders.
- Hash passwords with bcrypt. Verify authentication and resource ownership on service and incident operations. Rate-limit sensitive endpoints.
- Treat monitored URLs as untrusted. Protect outbound requests against SSRF, private and reserved addresses, unsafe redirects and DNS rebinding.
- Bound outbound request time and concurrency. Prevent overlapping checks for a service and duplicate active incidents.
- Keep sandbox protections enabled. Use separate test data. Never run destructive tests against production.

## Workflow and testing

Plan major changes, explain significant decisions to Ram and implement incrementally. Update PROGRESS.md after meaningful milestones. Record actual commands, observed results and outstanding failures without exposing secrets.

Use Vitest, Supertest, isolated database integration tests and manual functional checks as appropriate. Exercise database operations, authentication, cross-user access denial, service CRUD, manual and scheduled checks, failure and recovery transitions, dashboard results and invalid input. Debug failures and rerun the affected workflow before marking it complete.

## Completion criteria

Claim a feature only after exercising it through its normal entry point. Before submission, review security and assessment compliance, verify setup instructions and reconcile the README with observed behavior. Include evidence of testing, 3–5 independently verified Code0 activities and honest limitations. Submit the public GitHub repository within the deadline.
