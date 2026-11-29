# Stellar

Monorepo for Stellar backend services.

## Projects

| Project | Stack | Location |
| --- | --- | --- |
| Stellar Server | NestJS / TypeScript | `apps/server` |
| Stellar Yuki | FastAPI / Python | `apps/stellar-yuki` |

Each service has its own dependencies, lockfile, environment, and deployment lifecycle.

## Stellar Server

```bash
cd apps/server
pnpm install
pnpm run start:dev
```

Use the scripts in `apps/server/package.json` for build, lint, and tests.

## Stellar Yuki

```bash
cd apps/stellar-yuki
uv sync
uv run uvicorn main:app --reload --port 3034
```

Python requirements: 3.14+ and `uv`. Configure each service using its local environment settings. Do not commit `.env` files.

## Layout

```text
.
└── apps/
    ├── server/         # NestJS service
    └── stellar-yuki/   # FastAPI service
```
