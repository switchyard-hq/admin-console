# Switchyard admin console

**The operator's screen.** The admin console is the [Switchyard](https://github.com/switchyard-hq/switchyard-platform) web app for running the gateway day to day: create teams, set their rate limits and monthly budgets, issue and revoke their API keys, watch spend against each budget, see which files the knowledge base can use, and decide on the tickets AI agents drafted. It is static files served by unprivileged nginx; it holds no data of its own and calls the admin APIs of team-manager, usage-ledger, knowledge-base and agent-runner through the edge.

[![Quality checks](https://github.com/switchyard-hq/admin-console/actions/workflows/quality-checks.yml/badge.svg)](https://github.com/switchyard-hq/admin-console/actions/workflows/quality-checks.yml)
[![Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=switchyard-hq_admin-console&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=switchyard-hq_admin-console)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=switchyard-hq_admin-console&metric=coverage)](https://sonarcloud.io/summary/new_code?id=switchyard-hq_admin-console)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

## Where it sits

```text
browser ──/console/──▶ edge ──▶ admin-console (nginx, :8081)
browser ──/admin/v1/teams, /keys/{id}/revoke, /people, /me, /sign-up, /sign-in, /password, /sign-out──▶ edge ──▶ team-manager
browser ──/admin/v1/spend, /admin/v1/reports, /admin/v1/keys/last-used──▶ edge ──▶ usage-ledger
browser ──/admin/v1/knowledge──▶ edge ──▶ knowledge-base (optional)
browser ──/admin/v1/agents──▶ edge ──▶ agent-runner (optional)
```

The console and the admin APIs share the edge's origin, so its Content Security Policy allows nothing from anywhere else. Its API types come from the services' OpenAPI documents; `resources/api/` holds copies of them, and CI fails if they drift from the services' `main` (`make check-contracts`).

## What it does

| Page       | Use                                                                                                                                                                                                                                                                                                     | Calls                      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Sign in    | Create an account and wait for an admin to let you in; sign in with your email and password; choose a password with a link from an admin. The session is in a cookie no script can read. The admin token also works, to let the first people in; it is kept in this browser tab only (`sessionStorage`) | team-manager               |
| Overview   | This month's spend, requests and tokens, and each team's spend against its budget, flagged over 80% and over budget                                                                                                                                                                                     | team-manager, usage-ledger |
| Teams      | Create a team; open one to change its rate limit and budget, archive it, and issue and revoke its keys. A new key is shown once, with a copy button; the console never stores it                                                                                                                        | team-manager, usage-ledger |
| Reports    | Spend and tokens per team, model or day over any period, with a total row                                                                                                                                                                                                                               | usage-ledger               |
| Files      | The knowledge base's files: their state, why one is refused, and a button to have one checked again                                                                                                                                                                                                     | knowledge-base             |
| Approvals  | The tickets AI agents drafted for any team, with the goal and the sources; approve one to have it created exactly as shown, or reject it. For approvers and admins who signed in with their own account                                                                                                 | agent-runner               |
| Agent runs | What every team had AI agents research: how it ended, what it used, and who decided about its ticket; by team and status. For approvers and admins who signed in with their own account                                                                                                                 | agent-runner               |
| People     | Who may use the console: let in or turn down who signed up, add someone, change a role, remove them, and make a link to choose a password with                                                                                                                                                          | team-manager               |

Members and approvers can look at every page but Approvals and Agent runs, which members do not see; the buttons that change something show for admins only, and those on Approvals for approvers too. The services check the role too.

A 401 from any service sends you back to sign in.

## Run it

You need Node 26 (`.nvmrc`, the same as the image) and `make` (Windows: `winget install ezwinports.make`, or WSL).

With the Switchyard stack up (`make up` in the switchyard-platform repo), the console is at <http://localhost:8080/console/>. To work on it with live reload against that stack:

```sh
npm ci
npm run dev        # http://localhost:5173/console/, /admin proxied to :8080
```

The image serves the build under `/console/` on port 8081, as user `nginx`:

```sh
make docker        # admin-console image; fails if over 12 MB
```

## Development

| What                                                                | Command                                                                    | Needs Docker |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------ |
| Install, lint, Prettier, typecheck, generated API types up to date  | `make lint`                                                                | no           |
| Unit tests (Vitest, Testing Library; fails under 80%)               | `make test`                                                                | no           |
| In a browser (Playwright) on the production build, admin APIs faked | `make test-e2e`                                                            | no           |
| The same against a running stack, Swagger UI included               | `make test-e2e CONSOLE_URL=http://localhost:8080/console/ ADMIN_TOKEN=...` | yes          |
| `resources/api/` matches the services' OpenAPI documents            | `make check-contracts`                                                     | no           |
| Regenerate `src/api/*-schema.d.ts` from `resources/api/`            | `make generate`                                                            | no           |
| Build the image                                                     | `make docker`                                                              | yes          |

When a service changes its admin API, copy its `api/openapi/<service>.json` into `resources/api/`, then run `make generate` and `make lint`.

## Layout

```text
src/api/          the admin API client and the types generated per service
src/auth/         sign-in, who is signed in, and their role
src/overview/     src/teams/  src/keys/  src/reports/  src/files/  src/approvals/  src/runs/  src/people/   one folder per page
src/layout/       src/ui/     src/format/               shell, shared components, number and date formatting
e2e/              Playwright tests, with the admin APIs faked in the browser
resources/api/    copies of the services' OpenAPI documents
scripts/          gen-api.mjs: the type generator
nginx/            the image's nginx config
```

## Stack

React 19, TypeScript (strict), Vite, TanStack Query, React Router, Tailwind; Vitest, Testing Library, Playwright; nginx.

## License

[Apache 2.0](LICENSE)
