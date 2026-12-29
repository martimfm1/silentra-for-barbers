# Security Policy

## Supported versions

Security fixes are applied to the latest version deployed from the `main` branch.

## Reporting a vulnerability

Please do not report exploitable vulnerabilities in public issues or pull requests.

Use GitHub's **Report a vulnerability** flow in the repository's Security tab to send a private vulnerability report. Include:

- A clear description and potential impact.
- Reproduction steps or a proof of concept that does not access real user data.
- Affected routes, components, dependencies, or commit references.
- Any suggested mitigation.

Do not include real customer data, credentials, access tokens, or production secrets in a report.

## Response

Reports are triaged privately. We will assess severity, investigate the affected code, and coordinate a fix before public disclosure where practical.

## Repository security controls

The repository uses dependency auditing, Dependabot updates, Dependency Review on pull requests, CodeQL static analysis, and dedicated application/database security checks.

Repository owners should also enable GitHub Secret Scanning and Push Protection in **Settings → Code security and analysis**. These controls are repository settings and cannot be enabled by a committed file alone.
