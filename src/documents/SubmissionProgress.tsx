"use client";
import { useDocumentStatus } from "@/api/queries";
import type { Submission } from "@/api/events";

import { describeProgress } from "./progress";
import { TONES } from "./tones";

function SubmissionRow({ submission }: { submission: Submission }) {
  const { data, isError } = useDocumentStatus(submission.document_id);
  const name = data?.name ?? submission.name;
  if (isError) {
    return (
      <li className="rounded border border-zinc-200 px-3 py-2 text-sm">
        <span className="font-medium">{name}</span>: status unavailable.
      </li>
    );
  }
  if (!data) {
    return (
      <li className="rounded border border-zinc-200 px-3 py-2 text-sm">
        <span className="font-medium">{name}</span>: checking…
      </li>
    );
  }
  const progress = describeProgress(data);
  return (
    <li
      className={`rounded border px-3 py-2 text-sm ${TONES[progress.tone]}`}
      data-testid={`progress-${submission.document_id}`}
    >
      <span className="font-medium">{name}</span>: {progress.label}
      {progress.detail ? <span className="block text-xs opacity-80">{progress.detail}</span> : null}
    </li>
  );
}

export function SubmissionProgress({ submissions }: { submissions: Submission[] }) {
  if (submissions.length === 0) return null;
  return (
    <section aria-label="Manuals added in this conversation" className="space-y-2">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
        Manuals added in this conversation
      </h2>
      <ul className="space-y-2">
        {submissions.map((submission) => (
          <SubmissionRow key={submission.document_id} submission={submission} />
        ))}
      </ul>
    </section>
  );
}
