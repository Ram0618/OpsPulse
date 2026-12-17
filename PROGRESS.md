# OpsPulse progress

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
