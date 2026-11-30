# Our Room — Ledger

A minimal room expenses ledger powered by **React**, **Vite**, and **Supabase** (Postgres + Auth + Edge Functions).

## Features
- **Supabase Cloud Storage**: Meals, settlements, shared bills, roommates, settings, and activity logs live in Supabase Postgres with Row-Level Security (RLS).
- **Admin-Only Editing**: Anyone can view the ledger in read-only mode. Only signed-in room admins can record daily meals, toggle `Paid`/`Due`, add shared bills, manage roommates, or grant/revoke other admins.
- **Billing Cycles**: Tracks 10th-to-9th cycles with itemized Food + Rent + Shared Bills.

## Local Development

```bash
npm install
npm run dev
```

Environment variables (`.env`):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Default initial admin credentials:
- Username: `shahid`
- Passcode: `room1234`

Sign in and update your passcode under **Manage → Security & Data**, and add additional room admins under **Manage → Admins**.
