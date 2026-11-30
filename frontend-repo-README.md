<!--
Draft README for the separate frontend repository. Copy it to that repo's
README.md when you create it (DEPLOY-01), then delete this file. The frontend
itself is built in DEPLOY-05.
-->

# Household manuals: frontend

Chat frontend for the [household-rag](https://github.com/brianherre/household-rag)
backend. Household members sign in with an emailed one-time code, chat with the
manual-grounded agent, revisit their private conversations, and watch document
ingestion progress.

Status: placeholder repository. The app is built in the backend's
[DEPLOY-05](https://github.com/brianherre/household-rag/blob/main/requirements/deployment/5-frontend.md)
ticket.

## Stack

- Next.js (App Router) with TypeScript.
- **Client components only.** Every component that touches auth or the API
  starts with `"use client"`.
- Supabase's browser client (`@supabase/supabase-js`) for sign-in. The session
  access token is sent to the backend API as a bearer token.
- Request and response types are generated from the backend's `/openapi.json`.
- Deployed on Vercel.

## Rules

- No server components for auth, no server actions, and no Next.js API routes.
  All server logic lives in the backend repository.
- No privileged keys. Only the Supabase URL and anon (publishable) key are
  allowed here. Never use the service-role or secret key, a database URL, or a
  model or LangSmith key in this repository or in Vercel.
- `NEXT_PUBLIC_*` values are readable by anyone who opens the site. Treat them
  as public.

## Configuration

Copy `.env.local.example` to `.env.local` (gitignored). Placeholders only:

```sh
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-or-publishable-key>
```

Set the same three variables in the Vercel project settings for deployment.

## Deployment

| Item | Value |
| --- | --- |
| Backend repository | `https://github.com/brianherre/household-rag` |
| Frontend URL (Vercel) | _TBD_ |
| Backend API URL (Heroku) | _TBD_ |
