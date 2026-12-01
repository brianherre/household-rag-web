/**
 * Mock Service Worker: a fake household API and fake Supabase Auth endpoints.
 * Nothing in the tests reaches a real server.
 */
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

import type { RunEvent } from "@/api/events";
import { parseSse } from "@/api/sse";

import { BRIAN, type DocumentStatus, emptyState, type Me, type State, type Thread, uuid } from "./fixtures";

export const API = "http://api.test";
export const AUTH = "https://project.supabase.test/auth/v1";
export const GOOD_CODE = "12345678";

function base64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

/** A JWT-shaped token (unsigned): supabase-js only reads its expiry. */
export function accessToken(userId: string, generation = 1): string {
  const payload = { sub: userId, exp: Math.floor(Date.now() / 1000) + 3600, generation };
  return `${base64url({ alg: "HS256", typ: "JWT" })}.${base64url(payload)}.signature`;
}

export interface RecordedRequest {
  method: string;
  path: string;
  authorization: string | null;
  body: unknown;
}

const encoder = new TextEncoder();

export function sseFrame(event: RunEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

/** An SSE response that sends each event, optionally waiting before each one. */
export function sseResponse(
  events: RunEvent[],
  beforeEach?: (index: number) => Promise<void>,
): Response {
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      for (const [index, event] of events.entries()) {
        if (beforeEach) await beforeEach(index);
        controller.enqueue(encoder.encode(sseFrame(event)));
      }
      controller.close();
    },
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream" } });
}

export function deferred<T = void>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

type StreamHandler = (threadId: string, message: string) => Response | Promise<Response>;
type TitleHandler = (threadId: string, message: string) => Response | Promise<Response>;

/** A small in-memory household API with recorded requests. */
export class FakeBackend {
  me: Me = BRIAN;
  meStatus = 200;
  threads: Thread[] = [];
  states = new Map<string, State>();
  documents = new Map<string, DocumentStatus[]>();
  /** What GET /documents returns; libraryStatus other than 200 is an error. */
  library: DocumentStatus[] = [];
  libraryStatus = 200;
  requests: RecordedRequest[] = [];
  stream: StreamHandler = (threadId) => {
    const run = uuid();
    return sseResponse([
      { type: "run.started", thread_id: threadId, run_id: run },
      { type: "message.delta", thread_id: threadId, run_id: run, message_id: "m", text: "OK" },
      {
        type: "run.completed",
        thread_id: threadId,
        run_id: run,
        message_id: "m",
        documents: [],
        submissions: [],
      },
    ]);
  };
  title: TitleHandler = (threadId) => HttpResponse.json({ thread_id: threadId, title: "A title" });

  addThread(thread: Thread, state?: Partial<State>): Thread {
    this.threads.push(thread);
    this.states.set(thread.id, { ...emptyState(thread.id), ...state });
    return thread;
  }

  /** Save the turn as the real API does: the user message when the run starts,
   * and the assistant reply *before* run.completed reaches the client. */
  private persistTurn(threadId: string, message: string, response: Response): Response {
    const state = this.states.get(threadId);
    const source = response.body;
    if (!response.ok || !source || !state) return response;
    state.messages = [
      ...state.messages,
      { id: uuid(), role: "user", content: message, tool_calls: [] },
    ];
    let text = "";
    const forwarded = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for await (const frame of parseSse(source)) {
            const event = JSON.parse(frame.data) as RunEvent;
            if (event.type === "message.delta") text += event.text;
            if (event.type === "run.completed") {
              state.messages = [
                ...state.messages,
                { id: event.message_id, role: "assistant", content: text, tool_calls: [] },
              ];
              state.documents = event.documents;
              state.submissions = event.submissions;
            }
            controller.enqueue(encoder.encode(sseFrame(event)));
          }
          controller.close();
        } catch (error) {
          controller.error(error); // a dropped stream saves nothing more
        }
      },
    });
    return new Response(forwarded, { status: response.status, headers: response.headers });
  }

  calls(method: string, pathPattern: RegExp): RecordedRequest[] {
    return this.requests.filter((r) => r.method === method && pathPattern.test(r.path));
  }

  private async record(request: Request) {
    let body: unknown = null;
    try {
      body = await request.clone().json();
    } catch {
      body = null;
    }
    this.requests.push({
      method: request.method,
      path: new URL(request.url).pathname,
      authorization: request.headers.get("authorization"),
      body,
    });
  }

  handlers() {
    return [
      http.all(`${API}/*`, async ({ request }) => {
        await this.record(request);
        // fall through to the specific handlers
      }),
      http.get(`${API}/me`, () =>
        this.meStatus === 200
          ? HttpResponse.json(this.me)
          : HttpResponse.json({ detail: "No active household profile" }, { status: this.meStatus }),
      ),
      http.get(`${API}/threads`, () =>
        HttpResponse.json(
          [...this.threads].sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
        ),
      ),
      http.post(`${API}/threads`, () => {
        const now = new Date().toISOString();
        const created = this.addThread({ id: uuid(), title: "New chat", created_at: now, updated_at: now });
        return HttpResponse.json(created, { status: 201 });
      }),
      http.get(`${API}/threads/:id/state`, ({ params }) => {
        const state = this.states.get(String(params.id));
        return state
          ? HttpResponse.json(state)
          : HttpResponse.json({ detail: "Thread not found" }, { status: 404 });
      }),
      http.post(`${API}/threads/:id/title`, async ({ params, request }) => {
        const { message } = (await request.json()) as { message: string };
        const response = await this.title(String(params.id), message);
        if (response.ok) {
          const { title } = (await response.clone().json()) as { title: string };
          this.threads = this.threads.map((t) => (t.id === params.id ? { ...t, title } : t));
        }
        return response;
      }),
      http.post(`${API}/threads/:id/runs/stream`, async ({ params, request }) => {
        const { message } = (await request.json()) as { message: string };
        const threadId = String(params.id);
        const response = await this.stream(threadId, message);
        if (response.ok) {
          // A run is activity: the thread moves to the top of the list.
          const now = new Date().toISOString();
          this.threads = this.threads.map((t) => (t.id === threadId ? { ...t, updated_at: now } : t));
        }
        return this.persistTurn(threadId, message, response);
      }),
      http.get(`${API}/documents`, () =>
        this.libraryStatus === 200
          ? HttpResponse.json(this.library)
          : HttpResponse.json({ detail: "Server error" }, { status: this.libraryStatus }),
      ),
      http.get(`${API}/documents/:id`, ({ params }) => {
        const sequence = this.documents.get(String(params.id));
        if (!sequence || sequence.length === 0) {
          return HttpResponse.json({ detail: "Document not found" }, { status: 404 });
        }
        // Each call returns the next status; the last one repeats.
        const next = sequence.length > 1 ? sequence.shift()! : sequence[0];
        return HttpResponse.json(next);
      }),
    ];
  }
}

export interface FakeAuth {
  otpRequests: { email: string; create_user: boolean }[];
  /** Emails that Supabase refuses a code for (no account, signups off). */
  unknownEmails: Set<string>;
  usersByEmail: Map<string, string>;
  refreshes: number;
}

export function authHandlers(auth: FakeAuth) {
  function session(email: string, generation = 1) {
    const id = auth.usersByEmail.get(email) ?? BRIAN.id;
    return {
      access_token: accessToken(id, generation),
      refresh_token: `refresh-${generation}`,
      expires_in: 3600,
      token_type: "bearer",
      user: {
        id,
        email,
        aud: "authenticated",
        role: "authenticated",
        app_metadata: {},
        user_metadata: {},
        created_at: "2026-01-01T00:00:00Z",
      },
    };
  }
  let lastEmail = BRIAN.email;

  return [
    http.post(`${AUTH}/otp`, async ({ request }) => {
      const body = (await request.json()) as { email: string; create_user: boolean };
      auth.otpRequests.push({ email: body.email, create_user: body.create_user });
      if (auth.unknownEmails.has(body.email)) {
        return HttpResponse.json(
          { code: "otp_disabled", msg: "Signups not allowed for otp" },
          { status: 422 },
        );
      }
      return HttpResponse.json({});
    }),
    http.post(`${AUTH}/verify`, async ({ request }) => {
      const body = (await request.json()) as { email: string; token: string };
      if (body.token !== GOOD_CODE) {
        return HttpResponse.json(
          { code: "otp_expired", msg: "Token has expired or is invalid" },
          { status: 403 },
        );
      }
      lastEmail = body.email;
      return HttpResponse.json(session(body.email));
    }),
    http.post(`${AUTH}/token`, () => {
      auth.refreshes += 1;
      return HttpResponse.json(session(lastEmail, auth.refreshes + 1));
    }),
    http.post(`${AUTH}/logout`, () => new HttpResponse(null, { status: 204 })),
    http.get(`${AUTH}/user`, () => HttpResponse.json(session(lastEmail).user)),
  ];
}

export const server = setupServer();
