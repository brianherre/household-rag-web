"use client";
import { useParams } from "next/navigation";
import { Suspense } from "react";

import { Conversation } from "@/chat/Conversation";

function ThreadConversation() {
  const { threadId } = useParams<{ threadId: string }>();
  // key: switching threads starts a fresh view (no state from the last one).
  return <Conversation key={threadId} threadId={threadId} />;
}

export default function ThreadPage() {
  // Under cacheComponents, route params are runtime data and need a boundary.
  return (
    <Suspense fallback={<p className="p-8 text-zinc-500">Loading conversation…</p>}>
      <ThreadConversation />
    </Suspense>
  );
}
