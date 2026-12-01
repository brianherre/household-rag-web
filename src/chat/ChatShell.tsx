"use client";
/** The signed-in layout: redirects to /login when signed out. */
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";

import { useAuth } from "@/auth/AuthProvider";

import { Sidebar } from "./Sidebar";

export const NOT_MEMBER =
  "This account is not a member of this household app. Ask the person who runs it to add you.";

export function ChatShell({ children }: { children: ReactNode }) {
  const { state, signOut, retry } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (state.status === "signedOut") router.replace("/login");
  }, [state.status, router]);

  if (state.status === "loading" || state.status === "signedOut") {
    return <p className="p-8 text-zinc-500">Loading…</p>;
  }
  if (state.status === "notMember") {
    return (
      <div className="mx-auto max-w-md space-y-4 p-8">
        <p role="alert">{NOT_MEMBER}</p>
        <button type="button" onClick={() => void signOut()} className="underline">
          Sign out
        </button>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="mx-auto max-w-md space-y-4 p-8">
        <p role="alert">{state.message}</p>
        <button type="button" onClick={retry} className="underline">
          Try again
        </button>
      </div>
    );
  }
  return (
    <div className="flex h-screen">
      <Sidebar />
      <main className="flex-1 overflow-hidden bg-zinc-50/50">{children}</main>
    </div>
  );
}
