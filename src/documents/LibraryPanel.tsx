"use client";
/** The household library: every manual and whether it can be searched yet. */
import { useEffect, useRef } from "react";

import { useLibrary } from "@/api/queries";

import { type DocumentStatus, describeProgress } from "./progress";
import { TONES } from "./tones";

function safeUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function ManualRow({ manual }: { manual: DocumentStatus }) {
  const progress = describeProgress(manual);
  const url = safeUrl(manual.source_url);
  return (
    <li className="flex items-start justify-between gap-3 border-b border-zinc-100 py-2 last:border-0">
      <div className="min-w-0">
        {url ? (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-sky-700 underline"
          >
            {manual.name}
          </a>
        ) : (
          <span className="font-medium">{manual.name}</span>
        )}
        {progress.detail ? (
          <p className="text-xs text-zinc-500">{progress.detail}</p>
        ) : null}
      </div>
      <div className="shrink-0 text-right">
        <span className={`rounded border px-2 py-0.5 text-xs ${TONES[progress.tone]}`}>
          {progress.label}
        </span>
        <p className="mt-1 text-xs text-zinc-500">
          {manual.chunk_count} {manual.chunk_count === 1 ? "passage" : "passages"}
        </p>
      </div>
    </li>
  );
}

export function LibraryPanel({ onClose }: { onClose: () => void }) {
  const library = useLibrary();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const manuals = [...(library.data ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );

  return (
    <div className="fixed inset-0 z-20 flex items-start justify-center bg-black/30 p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="library-title"
        className="max-h-full w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-5 shadow-xl"
      >
        <header className="mb-3 flex items-center justify-between">
          <h2 id="library-title" className="text-lg font-semibold">
            Household library
            {library.data ? (
              <span className="ml-2 text-sm font-normal text-zinc-500">
                {manuals.length} {manuals.length === 1 ? "manual" : "manuals"}
              </span>
            ) : null}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-sm underline"
          >
            Close
          </button>
        </header>

        {library.isPending ? <p className="text-zinc-500">Loading the library…</p> : null}
        {library.isError ? (
          <div role="alert" className="space-y-2 text-sm text-rose-800">
            <p>The library could not be loaded.</p>
            <button type="button" onClick={() => void library.refetch()} className="underline">
              Try again
            </button>
          </div>
        ) : null}
        {library.data && manuals.length === 0 ? (
          <p className="text-zinc-500">No manuals yet. Ask the assistant to add one in chat.</p>
        ) : null}
        {manuals.length > 0 ? (
          <ul aria-label="Manuals">
            {manuals.map((manual) => (
              <ManualRow key={manual.id} manual={manual} />
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
