import type { Tone } from "./progress";

/** Badge colours for a document's progress, shared by every status display. */
export const TONES: Record<Tone, string> = {
  pending: "bg-amber-50 text-amber-900 border-amber-200",
  working: "bg-sky-50 text-sky-900 border-sky-200",
  ready: "bg-emerald-50 text-emerald-900 border-emerald-200",
  failed: "bg-rose-50 text-rose-900 border-rose-200",
};
