import type { Passage } from "@/api/events";

function safeUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

/** The manual passages a reply was based on. */
export function Sources({ passages }: { passages: Passage[] }) {
  if (passages.length === 0) return null;
  return (
    <section aria-label="Sources" className="mt-3 border-t border-zinc-200 pt-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Sources</h3>
      <ul className="mt-1 space-y-1 text-sm">
        {passages.map((passage) => {
          const name = String(passage.metadata.document_name ?? "Manual");
          const url = safeUrl(passage.metadata.source_url);
          const page = passage.metadata.page;
          return (
            <li key={passage.id}>
              {url ? (
                <a href={url} target="_blank" rel="noopener noreferrer" className="text-sky-700 underline">
                  {name}
                </a>
              ) : (
                <span>{name}</span>
              )}
              {page !== undefined && page !== null ? <span> · page {String(page)}</span> : null}
              <details className="text-zinc-600">
                <summary className="cursor-pointer text-xs">Excerpt</summary>
                <p className="whitespace-pre-wrap text-xs">{passage.content}</p>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
