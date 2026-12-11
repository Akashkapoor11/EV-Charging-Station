# Contributing

Thank you for helping improve Green Mobility Charge Hub. Keep changes reviewable, tested and traceable to a business requirement or a documented product decision.

## Repository boundaries

- `frontend/` contains the React application, browser tests and UI assets.
- `backend/` contains the NestJS API, Prisma schema, migrations and seed data.
- `infra/` contains production deployment examples.
- `docs/` contains architecture, requirements traceability, assumptions and test plans.
- `scripts/` contains repository verification and source-export tooling.

Do not place frontend implementation inside `backend/` or backend implementation inside `frontend/`.

## Development workflow

1. Create a focused branch from `main`.
2. Read `docs/BRD_TRACEABILITY.md` and `docs/ASSUMPTIONS_AND_LIMITATIONS.md` before changing business behavior.
3. Keep business rules in backend services; UI checks are helpful but are not authorization or concurrency controls.
4. Add a Prisma migration for schema changes. Do not edit an already-applied migration; create a new migration.
5. Add or update tests for changed behavior.
6. Run `npm run verify:source`, `npm run lint`, `npm test` and `npm run build`.
7. Update the traceability and developer-code-map documents when modules or workflows change.

## Engineering rules

- Never commit `.env`, credentials, customer data or real payment information.
- Demo seed data must remain clearly synthetic.
- Keep controller methods thin; validate input with DTOs and enforce authorization in backend guards/services.
- Preserve the PostgreSQL booking exclusion constraint and transaction-level safeguards.
- Avoid logging access tokens, passwords, refresh tokens or sensitive personal information.
- Do not claim an integration is live when it is simulated or mocked.
