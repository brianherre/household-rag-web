/** How a submitted manual's processing state is shown (the plan's table). */
import type { Schemas } from "@/api/client";

export type DocumentStatus = Schemas["DocumentStatus"];
export type Tone = "pending" | "working" | "ready" | "failed";

export interface Progress {
  label: string;
  detail: string | null;
  tone: Tone;
}

const STAGES: Record<string, string> = {
  downloading: "Downloading",
  extracting: "Reading the PDF",
  chunking: "Splitting into passages",
  embedding: "Indexing",
};

/** Processing has finished one way or the other: stop polling. */
export function isSettled(document: DocumentStatus): boolean {
  return document.process_state === "completed" || document.process_state === "error";
}

export function describeProgress(document: DocumentStatus): Progress {
  const previous = "The previous version is still searchable.";
  const error = document.error?.message ?? "Processing failed.";

  switch (document.process_state) {
    case "queued":
      return document.searchable
        ? { label: "Update queued", detail: previous, tone: "pending" }
        : { label: "Queued", detail: "Not searchable yet.", tone: "pending" };
    case "completed":
      return { label: "Ready", detail: "Searchable.", tone: "ready" };
    case "error":
      return document.searchable
        ? { label: "Update failed", detail: `${error} ${previous}`, tone: "failed" }
        : { label: "Failed", detail: error, tone: "failed" };
    default: {
      const stage = STAGES[document.process_state] ?? "Processing";
      return document.searchable
        ? { label: `Updating: ${stage}`, detail: previous, tone: "working" }
        : { label: `Processing: ${stage}`, detail: "Not searchable yet.", tone: "working" };
    }
  }
}
