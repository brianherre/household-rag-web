"use client";
/** React Query hooks for the API. Keys: ["threads"], ["state", id], ["document", id]. */
import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/auth/AuthProvider";
import { isSettled } from "@/documents/progress";

import { ApiError, unwrap } from "./client";

export const POLL_MS = 3000;

function notFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

export function useThreads() {
  const { api } = useAuth();
  return useQuery({
    queryKey: ["threads"],
    queryFn: () => unwrap(api.client.GET("/threads")),
  });
}

/**
 * `ownRunActive`: this tab is streaming a reply on the thread. Its saved state
 * then says "running" too, but the stream already reports progress, so the
 * polling meant for a reply in another tab is skipped.
 */
export function useThreadState(threadId: string | null, ownRunActive = false) {
  const { api } = useAuth();
  return useQuery({
    queryKey: ["state", threadId],
    queryFn: () =>
      unwrap(
        api.client.GET("/threads/{thread_id}/state", {
          params: { path: { thread_id: threadId as string } },
        }),
      ),
    enabled: threadId !== null,
    // A reply running elsewhere (another tab): check until it finishes.
    refetchInterval: (query) =>
      !ownRunActive && query.state.data?.run_status === "running" ? POLL_MS : false,
    retry: (count, error) => !notFound(error) && count < 2,
  });
}

export function useDocumentStatus(documentId: string) {
  const { api } = useAuth();
  return useQuery({
    queryKey: ["document", documentId],
    queryFn: () =>
      unwrap(
        api.client.GET("/documents/{document_id}", {
          params: { path: { document_id: documentId } },
        }),
      ),
    // Poll until processing completes or fails.
    refetchInterval: (query) => (query.state.data && isSettled(query.state.data) ? false : POLL_MS),
    retry: (count, error) => !notFound(error) && count < 2,
  });
}

/** The whole household library. Fetched afresh every time a view mounts it. */
export function useLibrary() {
  const { api } = useAuth();
  return useQuery({
    queryKey: ["library"],
    queryFn: () => unwrap(api.client.GET("/documents")),
    staleTime: 0,
    refetchOnMount: "always",
    // One quick retry; the panel offers "Try again" rather than a long wait.
    retry: 1,
  });
}
