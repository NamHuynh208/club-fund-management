# Club fund management

[![CI](https://github.com/NamHuynh208/club-fund-management/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/NamHuynh208/club-fund-management/actions/workflows/ci.yml)

A web app that runs a student club's fund. The treasurer opens a collection period, every
member gets a VietQR code with their own transfer code, and incoming bank transfers are
matched to the right invoice automatically through a **Pay2S webhook**.

Built for the chess club at the University of Science, HCMC (HCMUS). The interface is in
Vietnamese.

**Try it:** [uscc-quy.namprojects.site/demo](https://uscc-quy.namprojects.site/demo). No account
needed: it is this interface on made-up data that stays in your browser. Switch between member
and treasurer at the top.

## Features

**Members** see what they owe with a VietQR code (exact amount and personal transfer code),
their payment history, and get a confirmation email when the money arrives.

**Treasurers** get:

- a monthly income and expense dashboard
- collection periods for everyone or for selected members, with email reminders and CSV export
- cash payments, expenses and outgoing transfers
- a review queue for transfers that could not be matched (assign or ignore)
- searchable transaction history and an activity log

## How it works

- **Matching payments.** Pay2S calls `POST /api/webhooks/pay2s` with a Bearer token. The app
  looks for the transfer code (`QUYxxxxxx`) in the transfer note and marks the invoice as
  paid. Each bank transaction is stored once, so webhook retries never count twice.
- **Sign-in.** There are no passwords here. The app uses the club Portal's session: the
  backend forwards the `uscc_session` cookie to the Portal's `GET /api/v1/session` and creates
  the member on first visit. Accounts with the `fund:manage` permission are treasurers. If the
  Portal does not answer, nobody is signed in.

## Run it locally

```bash
docker compose up -d                        # database, backend, Mailpit
cd frontend && npm install && npm run dev   # http://quy.localtest.me:5173
```

To work on the demo, run `npm run dev -- --mode demo` and open http://localhost:5173/demo/; it
needs no backend. Its data and rules are in `frontend/demo/data.ts`.

Signing in needs the club Portal running on port 3000; set the `PORTAL_*` variables from
`.env.example`. Emails sent in development show up at http://localhost:8025.

For production (Docker Compose, Caddy, Cloudflare Tunnel), see [DEPLOY.md](DEPLOY.md)
(in Vietnamese).

## Tests

```bash
docker compose run --rm backend python manage.py test apps   # 34 tests
cd frontend && npm run build                                  # typecheck, build, and build /demo
npm test                                                      # demo data and its isolation
```

## Built with

Django 5, django-ninja, PostgreSQL 16, React 19, TypeScript, Vite, Tailwind 4,
TanStack Query, Caddy 2, Docker Compose.
