"use client";
import type { ReactNode } from "react";

import { ChatShell } from "@/chat/ChatShell";

export default function ChatLayout({ children }: { children: ReactNode }) {
  return <ChatShell>{children}</ChatShell>;
}
