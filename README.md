# UMMA University Registry Management System

**Live website:** [Open the UMMA University Registry](https://abubakarrsaiedfofanah-star.github.io/UMMA-University-Registry/)

**Staff portal:** [Open Registry staff sign-in](https://abubakarrsaiedfofanah-star.github.io/UMMA-University-Registry/app)

A modular starter scaffold for an internal Registry web platform, public Registry website,
and a future React Native mobile application.

## Architecture
- `apps/web`: React + TypeScript + Vite. Public website and protected Registry application.
- `apps/mobile`: React Native / Expo starter.
- `packages/shared`: shared types and validation contracts.
- `supabase`: PostgreSQL migrations, seed data, and Edge Function placeholders.
- `docs`: architecture and implementation notes.

## Important
This is a development scaffold, not a production-ready records system. Before real student data
is entered, complete and test every migration, RLS policy, privileged function, backup/restore
procedure, retention policy, and security review. Do not use real student information in local
development or seed files.

## Requirements
- Node.js LTS
- npm
- Supabase CLI
- Git

## Getting started
1. Copy `.env.example` to `apps/web/.env.local`.
2. Create a Supabase project for development.
3. Fill in the Supabase URL and publishable/anon key.
4. Run `npm install`.
5. Run `npm run dev`.

## Logo
`apps/web/public/umma-logo.svg` is a replaceable placeholder mark, not a verified official
UMMA University brand asset. Replace it with the university-approved logo before deployment.
