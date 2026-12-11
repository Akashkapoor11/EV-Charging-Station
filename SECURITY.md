# Security policy

This repository is a semifinal case-study implementation and local demonstration, not a certified production charging or payment platform.

## Reporting

Report suspected vulnerabilities privately to the repository maintainer rather than posting secrets or exploit details in a public issue.

## Security controls in the demonstration

- Password hashing and JWT access/refresh-token handling.
- Server-side role guards and ownership checks.
- Request DTO validation, Helmet headers and API throttling.
- PostgreSQL constraints and transactions for booking integrity.
- Environment-based secrets; `.env` files are excluded from source exports.
- Audit events for selected account and network operations.

Before a real deployment, conduct an independent security review, rotate secrets, add TLS and secret management, review retention/privacy requirements, add signed provider webhooks, and test authorization and concurrency against the deployed database.
