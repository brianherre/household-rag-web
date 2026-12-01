"use client";
import { useLayoutEffect, useRef } from "react";

import { ApiError, type Schemas } from "@/api/client";
import { useThreadState } from "@/api/queries";
import { SubmissionProgress } from "@/documents/SubmissionProgress";

import { useChat } from "./ChatProvider";
import { Composer } from "./Composer";
import { Markdown } from "./Markdown";
import { Sources } from "./Sources";

type SavedMessage = Schemas["MessageOut"];

export const INTERRUPTED_NOTICE =
  "The last reply was interrupted. Send your message again if you still need an answer.";
export const RUNNING_ELSEWHERE =
  "A reply is being written in another tab or window. This page will update when it finishes.";

/** Within this distance of the bottom counts as "reading the latest". */
export const NEAR_BOTTOM_PX = 80;

/** Messages worth showing: user text and assistant text (not tool plumbing). */
function visible(messages: SavedMessage[]): SavedMessage[] {
  return messages.filter(
    (m) => (m.role === "user" || m.role === "assistant") && m.content.trim() !== "",
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="ml-auto max-w-[80%] whitespace-pre-wrap rounded-lg bg-zinc-900 px-4 py-2 text-white">
      {text}
    </div>
  );
}

function AssistantBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-[90%] rounded-lg border border-zinc-200 bg-white px-4 py-3" data-role="assistant">
      {children}
    </div>
  );
}

export function Conversation({ threadId }: { threadId: string | null }) {
  const { live, busy, error, send, clearError, sourcesFor } = useChat();
  const stateQuery = useThreadState(threadId, live !== null && live.threadId === threadId);
  const state = stateQuery.data;

  // Follow new content while the reader is at the bottom; leave them alone if
  // they have scrolled up to reread. Opening a conversation or sending a
  // message always goes to the bottom.
  const listRef = useRef<HTMLDivElement>(null);
  const followRef = useRef(true);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && followRef.current) list.scrollTop = list.scrollHeight;
  });
  function onScroll() {
    const list = listRef.current;
    if (!list) return;
    followRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < NEAR_BOTTOM_PX;
  }

  if (threadId && stateQuery.error instanceof ApiError && stateQuery.error.status === 404) {
    return <p className="p-8 text-zinc-600">Conversation not found.</p>;
  }

  const allMessages = state?.messages ?? [];
  const liveHere = live && live.threadId === threadId ? live : null;
  const saved = visible(liveHere ? allMessages.slice(0, liveHere.savedCount) : allMessages);
  const lastAssistantId = [...saved].reverse().find((m) => m.role === "assistant")?.id ?? null;
  const errorHere = error && error.threadId === threadId ? error : null;
  const runningElsewhere = !busy && state?.run_status === "running";
  const interrupted = !busy && !errorHere && state?.run_status === "interrupted";
  const loading = threadId !== null && stateQuery.isPending;

  return (
    <div className="flex h-full flex-col">
      <div
        ref={listRef}
        onScroll={onScroll}
        data-testid="message-list"
        className="flex-1 space-y-4 overflow-y-auto p-6"
        aria-live="polite"
      >
        {threadId === null && !liveHere && !errorHere ? (
          <p className="text-zinc-500">Ask a question about one of your household manuals.</p>
        ) : null}
        {loading ? <p className="text-zinc-500">Loading conversation…</p> : null}

        {saved.map((message) =>
          message.role === "user" ? (
            <UserBubble key={message.id ?? message.content} text={message.content} />
          ) : (
            <AssistantBubble key={message.id ?? message.content}>
              <Markdown>{message.content}</Markdown>
              <Sources
                passages={
                  sourcesFor(message.id) ??
                  (message.id === lastAssistantId ? (state?.documents ?? []) : [])
                }
              />
            </AssistantBubble>
          ),
        )}

        {liveHere ? (
          <>
            <UserBubble text={liveHere.userText} />
            <AssistantBubble>
              {liveHere.assistantText ? (
                <Markdown>{liveHere.assistantText}</Markdown>
              ) : (
                <p className="text-zinc-500" role="status">
                  Thinking…
                </p>
              )}
              <Sources passages={sourcesFor(liveHere.messageId) ?? []} />
            </AssistantBubble>
          </>
        ) : null}

        {errorHere ? (
          <div role="alert" className="rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
            <p>{errorHere.message}</p>
            {threadId ? (
              <button
                type="button"
                className="mt-2 underline"
                onClick={() => {
                  clearError();
                  void stateQuery.refetch();
                }}
              >
                Reload conversation
              </button>
            ) : null}
          </div>
        ) : null}
        {interrupted ? (
          <p role="status" className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {INTERRUPTED_NOTICE}
          </p>
        ) : null}
        {runningElsewhere ? (
          <p role="status" className="rounded border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
            {RUNNING_ELSEWHERE}
          </p>
        ) : null}

        <SubmissionProgress submissions={state?.submissions ?? []} />
      </div>
      <Composer
        disabled={busy || runningElsewhere || loading}
        onSend={(text) => {
          followRef.current = true;
          void send(text, threadId, allMessages.length);
        }}
      />
    </div>
  );
}
