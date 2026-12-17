# OpsPulse — Service Monitoring and Incident Management Platform

## Assessment

Ram Kailas Ahire received the Frigga Cloud Labs Software Developer Intern assessment on December 17, 2026. Submit a public GitHub repository within 72 hours of receipt of the assessment email. The exact receipt time and time zone are needed to calculate the cutoff.

The assessment requires a functional application solving a practical problem using MongoDB, Express.js, React.js and Node.js. Demonstrate professional development practices, clean and maintainable architecture, proper API and database handling, input validation and meaningful error handling. Test and debug major workflows and database operations.

Use the Code0 VS Code extension genuinely, document 3–5 meaningful activities and independently verify their outcomes. Codex may supplement Code0. Ram must validate and understand every AI-generated component. Document known limitations honestly and retain evidence for tool usage and test results.

## Problem, users and objective

Developers and small engineering teams need one place to monitor websites and APIs, identify outages, track response times and manage incidents. OpsPulse will run scheduled and manual HTTP checks, store monitoring history and track incidents from failure through recovery. Prioritize this working MVP before optional enhancements.

## Planned features

- Register and log in. Let users create, view, edit and delete their own monitored services.
- Run scheduled and manual HTTP health checks. Record availability, HTTP status and response time, then derive uptime from monitoring history.
- Open an incident automatically on failure and resolve it on recovery. Provide searchable, filterable incident history.
- Display dashboard statistics and historical charts. Validate inputs and show meaningful errors.

## Proposed stack and architecture

MERN and genuine Code0 use are assessment requirements. The following supporting technologies and design choices are project decisions.

| Area | Design |
| --- | --- |
| Client | React.js with Vite, Tailwind CSS and Recharts in client/ |
| Server | Node.js and Express.js in server/, Mongoose for database access, JWT authentication, bcrypt password hashing and Zod validation |
| Monitoring | node-cron schedules checks. Manual and scheduled checks use the same monitoring logic. |
| Database | Connect directly to MongoDB Atlas. Docker and a local MongoDB installation are unnecessary. |
| Testing | Vitest, Supertest, manual functional checks and isolated database integration tests |
| Version control | Git and GitHub |

Organize backend code into config, models, routes, controllers, services, middleware, validators, utils and tests. Controllers handle HTTP and services implement business rules. Use consistent REST responses, appropriate status codes and centralized error handling. Avoid unnecessary dependencies and abstractions.

## Security requirements

Keep secrets in environment variables. Never read, display, log or commit server/.env credentials. Supply placeholders only in .env.example. Hash passwords, verify authentication and enforce ownership of services and incidents. Validate incoming requests and rate-limit sensitive endpoints.

Protect monitoring requests against SSRF, private and reserved addresses, unsafe redirects and DNS rebinding. Bound request timeouts and concurrency. Prevent overlapping checks and duplicate active incidents. Keep sandbox security enabled and isolate test data from production.

## Submission checklist

- [ ] Demonstrate a functional MERN workflow and verify API and database behavior.
- [ ] Review security, validation, error handling and maintainability.
- [ ] Include the overview, practical problem, features and stack in the README.
- [ ] Provide installation and execution instructions and explain the architecture.
- [ ] Include screenshots or a demonstration.
- [ ] Describe the AI-assisted development experience and document 3–5 meaningful Code0 activities with independent verification.
- [ ] Report actual testing results and known limitations.
- [ ] Check the public repository for secrets and submit its GitHub link within 72 hours.
