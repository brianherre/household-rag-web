/** POST a message and read the agent's reply as typed stream events. */
import { type Api, ApiError, detailOf } from "./client";
import type { RunEvent } from "./events";
import { parseSse } from "./sse";

export async function* streamRun(
  api: Api,
  threadId: string,
  message: string,
  signal?: AbortSignal,
): AsyncGenerator<RunEvent> {
  const response = await api.authFetch(
    new Request(`${api.baseUrl}/threads/${encodeURIComponent(threadId)}/runs/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify({ message }),
      signal,
    }),
  );
  if (!response.ok || !response.body) {
    throw new ApiError(response.status, await detailOf(response));
  }
  for await (const frame of parseSse(response.body)) {
    yield JSON.parse(frame.data) as RunEvent;
  }
}
