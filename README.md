# Quỹ CLB: club fund management

A web app for managing a club's fund: it collects membership fees by period, generates
a separate transfer QR code for each member, reconciles incoming payments automatically
through the **Casso webhook**, records expenses, approves new members and logs every action.

The interface is in Vietnamese, with a flat, sharp-edged green design. There are no
passwords: members sign in with an emailed link or 6-digit code.

## Features

**Members**: see what they owe with a VietQR code (exact amount and personal reference
code), copy transfer details quickly, view payment history and get a confirmation email
when the money arrives.

**Treasurers**: monthly income and expense dashboard; create, edit and delete collection
periods (for everyone or selected members); email reminders to those who have not paid;
CSV export; record cash payments; resolve unmatched transactions (assign or ignore); full
transaction history with filters and search; expenses and outgoing transfers; member
management (roles, lock/unlock, transfer codes); registration approval; activity log.

**Automation**: the Casso webhook (HMAC-SHA512 signature) matches incoming payments by
transfer code; duplicate transaction protection; confirmation emails; rate limiting on
sign-in requests.

## Try it in 5 minutes (dev)

```bash
docker compose up -d                                  # db + backend + mailpit
cd frontend && npm install && npm run dev             # web at :5173
# test mailbox: http://localhost:8025
```

Production deployment (VPS/Docker): see **[DEPLOY.md](DEPLOY.md)** (in Vietnamese).

## Tests

```bash
docker compose run --rm --no-deps backend python manage.py test apps   # 29 test
cd frontend && npm run build                                            # build + typecheck
```

## Tech stack

Django 5 · django-ninja · PostgreSQL 16 · React 19 · Vite · Tailwind 4 ·
TypeScript · TanStack Query · Caddy 2 · Docker Compose.

## Layout

See section 11 of [DEPLOY.md](DEPLOY.md) for a detailed folder map and the purpose of
each Django app.
