/** Controlled API data and stream events for tests. */
import type { Schemas } from "@/api/client";
import type { RunEvent } from "@/api/events";

export type Thread = Schemas["ThreadOut"];
export type State = Schemas["StateOut"];
export type Me = Schemas["MeResponse"];
export type DocumentStatus = Schemas["DocumentStatus"];

export const BRIAN: Me = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "brian@example.com",
  display_name: "Brian",
  role: "owner",
};
export const CASEY: Me = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "casey@example.com",
  display_name: "Casey",
  role: "member",
};

let counter = 0;
export function uuid(): string {
  counter += 1;
  return `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`;
}

export function thread(title: string, minutesAgo = 0): Thread {
  const at = new Date(Date.UTC(2026, 0, 1, 12, 0) - minutesAgo * 60_000).toISOString();
  return { id: uuid(), title, created_at: at, updated_at: at };
}

export function emptyState(threadId: string): State {
  return { thread_id: threadId, run_status: "idle", messages: [], documents: [], submissions: [] };
}

export const PASSAGE = {
  id: "kettle:3",
  content: "Descale the kettle monthly with white vinegar.",
  metadata: {
    document_name: "Kettle manual",
    source_url: "https://files.example/kettle.pdf",
    page: 7,
  },
};

export function documentStatus(
  id: string,
  process_state: string,
  searchable: boolean,
  error: { code: string; message: string } | null = null,
): DocumentStatus {
  return {
    id,
    name: "Dishwasher manual",
    source_url: "https://files.example/dishwasher.pdf",
    process_state,
    searchable,
    chunk_count: searchable ? 12 : 0,
    error,
    created_at: "2026-01-01T12:00:00Z",
    updated_at: "2026-01-01T12:00:00Z",
  };
}

export const events = {
  started: (thread_id: string, run_id: string): RunEvent => ({ type: "run.started", thread_id, run_id }),
  delta: (thread_id: string, run_id: string, text: string): RunEvent => ({
    type: "message.delta",
    thread_id,
    run_id,
    message_id: "msg-live",
    text,
  }),
  completed: (
    thread_id: string,
    run_id: string,
    extra: Partial<Extract<RunEvent, { type: "run.completed" }>> = {},
  ): RunEvent => ({
    type: "run.completed",
    thread_id,
    run_id,
    message_id: "msg-live",
    documents: [],
    submissions: [],
    ...extra,
  }),
  error: (thread_id: string, run_id: string, message: string): RunEvent => ({
    type: "run.error",
    thread_id,
    run_id,
    code: "run_failed",
    message,
  }),
};
