"use client";
/**
 * The running chat. It lives above the routes so a reply keeps streaming when
 * the URL moves from / to /c/<new id> after the first message.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

import { ApiError, type Schemas, unwrap } from "@/api/client";
import type { Passage } from "@/api/events";
import { streamRun } from "@/api/stream";
import { useAuth } from "@/auth/AuthProvider";

type Thread = Schemas["ThreadOut"];

export const BUSY_MESSAGE =
  "A reply is already being written in this conversation. Wait for it to finish.";
export const CONNECTION_LOST =
  "The connection was lost before the reply finished. Reload the conversation to see what was saved.";
export const START_FAILED = "The conversation could not be started. Please try again.";

/** The turn being streamed right now, shown on top of the saved messages. */
export interface LiveTurn {
  threadId: string;
  /** How many saved messages existed when it started; later ones are this turn. */
  savedCount: number;
  userText: string;
  assistantText: string;
  messageId: string | null;
}

export interface TurnError {
  threadId: string | null;
  message: string;
}

interface ChatContextValue {
  live: LiveTurn | null;
  busy: boolean;
  error: TurnError | null;
  send(text: string, threadId: string | null, savedCount: number): Promise<void>;
  clearError(): void;
  sourcesFor(messageId: string | null): Passage[] | undefined;
}

const ChatContext = createContext<ChatContextValue | null>(null);

/** One chat state per signed-in member: signing out, or another member
 * signing in, starts from nothing (the key remounts the state). */
export function ChatProvider({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  const memberId = state.status === "signedIn" ? state.me.id : "signed-out";
  return <ChatState key={memberId}>{children}</ChatState>;
}

function ChatState({ children }: { children: ReactNode }) {
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<LiveTurn | null>(null);
  const [error, setError] = useState<TurnError | null>(null);
  const [sources, setSources] = useState<Record<string, Passage[]>>({});

  const moveToTop = useCallback(
    (thread: Thread) =>
      queryClient.setQueryData<Thread[]>(["threads"], (old = []) => [
        thread,
        ...old.filter((t) => t.id !== thread.id),
      ]),
    [queryClient],
  );

  const generateTitle = useCallback(
    async (threadId: string, message: string) => {
      try {
        const { title } = await unwrap(
          api.client.POST("/threads/{thread_id}/title", {
            params: { path: { thread_id: threadId } },
            body: { message },
          }),
        );
        queryClient.setQueryData<Thread[]>(["threads"], (old = []) =>
          old.map((t) => (t.id === threadId ? { ...t, title } : t)),
        );
      } catch {
        // The title stays "New chat"; the reply is unaffected.
      }
    },
    [api, queryClient],
  );

  const send = useCallback(
    async (text: string, existingThreadId: string | null, savedCount: number) => {
      if (busyRef.current) return; // a second Enter while a run is active
      busyRef.current = true;
      setBusy(true);
      setError(null);

      let threadId = existingThreadId;
      try {
        if (threadId === null) {
          const thread = await unwrap(api.client.POST("/threads"));
          threadId = thread.id;
          moveToTop(thread);
          router.push(`/c/${thread.id}`);
          // Title and run start together; neither waits for the other.
          void generateTitle(thread.id, text);
        } else {
          const cached = queryClient
            .getQueryData<Thread[]>(["threads"])
            ?.find((t) => t.id === threadId);
          if (cached) moveToTop(cached);
        }

        const runThread = threadId;
        setLive({ threadId: runThread, savedCount, userText: text, assistantText: "", messageId: null });
        for await (const event of streamRun(api, runThread, text)) {
          if (event.type === "message.delta") {
            setLive((turn) =>
              turn && {
                ...turn,
                assistantText: turn.assistantText + event.text,
                messageId: event.message_id ?? turn.messageId,
              },
            );
          } else if (event.type === "run.completed") {
            const messageId = event.message_id;
            if (messageId) setSources((all) => ({ ...all, [messageId]: event.documents }));
            setLive((turn) => turn && { ...turn, messageId: messageId ?? turn.messageId });
          } else if (event.type === "run.error") {
            setError({ threadId: runThread, message: event.message });
          }
        }
      } catch (caught) {
        if (threadId === null) setError({ threadId: null, message: START_FAILED });
        else if (caught instanceof ApiError && caught.status === 409)
          setError({ threadId, message: BUSY_MESSAGE });
        else setError({ threadId, message: CONNECTION_LOST });
      } finally {
        if (threadId !== null) {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["state", threadId] }),
            queryClient.invalidateQueries({ queryKey: ["threads"] }),
            queryClient.invalidateQueries({ queryKey: ["document"] }),
          ]);
        }
        setLive(null);
        busyRef.current = false;
        setBusy(false);
      }
    },
    [api, generateTitle, moveToTop, queryClient, router],
  );

  const sourcesFor = useCallback(
    (messageId: string | null) => (messageId ? sources[messageId] : undefined),
    [sources],
  );
  const clearError = useCallback(() => setError(null), []);

  const value = useMemo(
    () => ({ live, busy, error, send, clearError, sourcesFor }),
    [live, busy, error, send, clearError, sourcesFor],
  );
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const value = useContext(ChatContext);
  if (!value) throw new Error("useChat must be used inside ChatProvider");
  return value;
}
