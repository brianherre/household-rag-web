"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useRef, useState } from "react";

import { useThreads } from "@/api/queries";
import { useAuth, useMe } from "@/auth/AuthProvider";
import { LibraryPanel } from "@/documents/LibraryPanel";

import { PrivacyNotice } from "./PrivacyNotice";

export function Sidebar() {
  const threads = useThreads();
  const pathname = usePathname();
  const { signOut } = useAuth();
  const me = useMe();
  const [libraryOpen, setLibraryOpen] = useState(false);
  const libraryButton = useRef<HTMLButtonElement>(null);
  const closeLibrary = useCallback(() => {
    setLibraryOpen(false);
    libraryButton.current?.focus(); // back to where the reader was
  }, []);

  return (
    <aside className="flex w-72 shrink-0 flex-col border-r border-zinc-200 bg-zinc-50">
      <div className="p-3">
        <Link
          href="/"
          className="block rounded bg-zinc-900 px-3 py-2 text-center text-sm font-medium text-white"
        >
          New chat
        </Link>
        <button
          ref={libraryButton}
          type="button"
          onClick={() => setLibraryOpen(true)}
          aria-haspopup="dialog"
          className="mt-2 block w-full rounded border border-zinc-300 px-3 py-2 text-center text-sm font-medium hover:bg-zinc-100"
        >
          Library
        </button>
      </div>
      <nav aria-label="Conversations" className="flex-1 overflow-y-auto px-2">
        {threads.isPending ? <p className="px-2 text-sm text-zinc-500">Loading…</p> : null}
        {threads.isError ? (
          <p className="px-2 text-sm text-rose-700">Conversations could not be loaded.</p>
        ) : null}
        <ul className="space-y-1">
          {(threads.data ?? []).map((thread) => {
            const href = `/c/${thread.id}`;
            const current = pathname === href;
            return (
              <li key={thread.id}>
                <Link
                  href={href}
                  aria-current={current ? "page" : undefined}
                  className={`block truncate rounded px-2 py-1.5 text-sm ${
                    current ? "bg-zinc-200 font-medium" : "hover:bg-zinc-100"
                  }`}
                >
                  {thread.title}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="space-y-2 border-t border-zinc-200 p-3">
        <PrivacyNotice />
        <div className="flex items-center justify-between text-sm">
          <span className="truncate">{me.display_name}</span>
          <button type="button" onClick={() => void signOut()} className="text-zinc-600 underline">
            Sign out
          </button>
        </div>
      </div>
      {libraryOpen ? <LibraryPanel onClose={closeLibrary} /> : null}
    </aside>
  );
}
