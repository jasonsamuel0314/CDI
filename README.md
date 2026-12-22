# Troop 61 Trips

Trip sign-ups and payments for Troop 61, Stony Point, NY (Scouting America).

- **Parents** open a trip link from Scoutbook, sign up their scouts and report how they paid (Venmo, Zelle, cash or check). They never need an account.
- **Leaders** sign in to create trips, see who's going, confirm payments, sign themselves up for parts of a trip, and print the roster.
- **Admins** approve new leaders, send password reset links, delete old trips, and check backups.

The plan is in [PLAN.md](PLAN.md) and the design in [DESIGN.md](DESIGN.md). To put the site online, follow [SETUP.md](SETUP.md).

## How it's built

| Part | What it does |
| --- | --- |
| [Next.js](https://nextjs.org) (App Router, TypeScript, Tailwind) | The website, hosted on Vercel |
| [Supabase](https://supabase.com) | Database, leader sign-in, and row-level security |
| [Resend](https://resend.com) | Sign-up, password-reset and backup emails |
| Squarespace Domains | Only points trips.troop61stonypointny.com at Vercel |

```
src/app/e/[code]        Public trip page (parents)
src/app/calendar        Family calendar subscription
src/app/leader          Leader app: events, payments, scouts, settings
src/app/admin           Admin area (asks for the password again)
src/app/api/cron/daily  Daily job: keep-awake, auto-archive, Sunday backup
supabase/migrations     Database tables, security rules and public functions
supabase/templates      Branded sign-up and password-reset emails
scripts/db-smoke-test.mjs  Security checks against a local database
```

Privacy and security rules the code keeps:

- The public trip page reads the database only through a few narrow functions. It shows a head count, never names; the scout picker shows first name and last initial.
- Parents can report a payment but never confirm one, and can't change a payment a leader confirmed.
- Only admins delete, and only archived trips. The activity log never stores parent contact details.
- New leader accounts wait for an admin's approval.

## Local development

You need Node 20+ and Docker.

```bash
npm install
npx supabase start          # local database, auth and a test inbox at http://127.0.0.1:54324
cp .env.example .env.local  # then fill in the values `npx supabase status` prints
npm run dev                 # http://localhost:3000
```

The first account you register becomes the admin. Confirmation emails land in the local test inbox.

Checks:

```bash
npm run lint
npm run typecheck
npm run build
SUPABASE_ANON_KEY=... SUPABASE_SERVICE_KEY=... npm run test:db   # wipes the local database
```

## Official brand marks

The Scouting America emblem isn't included. Until a leader adds it, a plain blue tent tile stands in. See `src/lib/brand.ts` for how to add the official file from the Scouting America Brand Center.
