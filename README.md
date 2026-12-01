# Household manuals: frontend

Chat frontend for the [household-rag](https://github.com/brianherre/household-rag)
backend. Household members sign in with an emailed one-time code, chat with the
manual-grounded agent, revisit their private conversations, and watch the
progress of manuals they add in chat.

Built in the backend's
[DEPLOY-05](https://github.com/brianherre/household-rag/blob/main/requirements/deployment/5-frontend.md)
ticket; deployed in DEPLOY-06.

## Stack

- Next.js 16.4.6 (App Router), React 19.3.0, TypeScript, Tailwind CSS 4. Node 24 or
  newer (`engines.node`).
- **Client components only** for anything touching auth or the API. The root
  layout is only the page shell. No server actions, no Next.js API routes.
- Supabase's browser client (`@supabase/supabase-js`) for sign-in. Every API
  request sends the current access token as a bearer token; a 401 refreshes the
  token once and retries, then signs out.
- API types are generated from the backend's `/openapi.json` into
  `src/api/schema.ts` (committed), including the stream event models. JSON
  calls use `openapi-fetch`; the run stream is a POST read by a small SSE parser.
- `@tanstack/react-query` for fetching, the thread list order, and polling.
  `react-markdown` for replies (raw HTML is never rendered).

## Rules

- No privileged keys. Only the Supabase URL and publishable (anon) key are
  allowed here. Never use the service-role or secret key, a database URL, or a
  model or LangSmith key in this repository or in Vercel.
- `NEXT_PUBLIC_*` values are readable by anyone who opens the site. Treat them
  as public.

## Configuration

Copy `.env.local.example` to `.env.local` (gitignored) and fill it in:

```sh
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable-key>
```

Set the same three variables in the Vercel project settings for deployment.

## Local development

In the backend repository (see its README, "Running the frontend locally"):
create your local profile, then run `just api` (and `just worker` to process
manuals added in chat). The API allows `http://localhost:3000` by default.

```sh
npm install
npm run dev          # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build (needs the three `NEXT_PUBLIC_*` variables) |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no output |
| `npm test` | Vitest (jsdom). Mock Service Worker answers the API, the SSE stream and Supabase Auth; nothing reaches a real server |
| `npm run api:types` | Regenerate `src/api/schema.ts` from a running development API (`API_URL`, default `http://127.0.0.1:8000`). Commit the result |

## How it behaves

- **Sidebar:** conversations newest first, a New chat button, a Library button,
  the privacy notice, and sign-out (which clears the session, cached data and
  chat state).
- **Library:** lists every manual in the household library alphabetically, with
  its processing status, whether it is searchable, its size in passages, and a
  link to the PDF. It reads `GET /documents` afresh each time it opens. (The
  assistant itself has no tool for listing manuals; this panel is the way to
  see what is in the library.)
- **First message:** creates the thread, then requests the title and starts the
  streamed reply in parallel; the sidebar shows the title when it arrives.
- **Replies** stream in, with a Sources list (manual, page, excerpt) once the
  reply completes. After a reload only the latest reply keeps its sources; the
  backend keeps the most recent turn's passages only.
- **One reply at a time:** the composer is disabled while a reply is written; a
  reply running in another tab is waited for; an interrupted reply is explained
  and never resent automatically.
- **Manuals added in chat** show progress, polled every 3 s until ready or
  failed, including "Updating; the previous version is still searchable".

## Deployment

| Item | Value |
| --- | --- |
| Backend repository | `https://github.com/brianherre/household-rag` |
| Frontend URL (Vercel) | `https://household-rag-web-two.vercel.app` |
| Backend API URL (Heroku) | `https://brianherre-household-rag-327666227278.herokuapp.com` |
