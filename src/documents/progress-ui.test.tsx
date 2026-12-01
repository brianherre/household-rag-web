import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POLL_MS } from "@/api/queries";
import { renderApp, signIn, useFakes } from "@/test/app";
import { BRIAN, documentStatus, events, thread, uuid } from "@/test/fixtures";
import { FakeBackend, sseResponse } from "@/test/server";

const DOC = "dishwasher-0001";
const SUBMISSION = { document_id: DOC, name: "Dishwasher manual", process_state: "queued" };

let backend: FakeBackend;

beforeEach(async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  backend = new FakeBackend();
  useFakes(backend);
  await signIn(BRIAN.email);
});

afterEach(() => {
  vi.useRealTimers();
});

function progress() {
  return screen.getByRole("region", { name: "Manuals added in this conversation" });
}

async function poll() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(POLL_MS + 100);
  });
}

describe("ingestion progress", () => {
  it("appears for a manual submitted in chat and polls until it is ready, then stops", async () => {
    const saved = backend.addThread(thread("Dishwasher"));
    backend.documents.set(DOC, [
      documentStatus(DOC, "queued", false),
      documentStatus(DOC, "embedding", false),
      documentStatus(DOC, "completed", true),
    ]);
    backend.stream = (threadId) => {
      const run = uuid();
      return sseResponse([
        events.started(threadId, run),
        events.delta(threadId, run, "I've queued the dishwasher manual."),
        events.completed(threadId, run, { submissions: [SUBMISSION] }),
      ]);
    };
    renderApp(`/c/${saved.id}`);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const box = await screen.findByLabelText("Message");
    await waitFor(() => expect(box).toBeEnabled());
    await user.type(box, "Add https://files.example/dishwasher.pdf{Enter}");

    await waitFor(() =>
      expect(within(progress()).getByText(/Queued/)).toBeInTheDocument(),
    );
    expect(within(progress()).getByText("Not searchable yet.")).toBeInTheDocument();

    await poll();
    await waitFor(() => expect(within(progress()).getByText(/Processing: Indexing/)).toBeInTheDocument());
    await poll();
    await waitFor(() => expect(within(progress()).getByText(/Ready/)).toBeInTheDocument());

    const calls = backend.calls("GET", /^\/documents\//).length;
    await poll();
    await poll();
    expect(backend.calls("GET", /^\/documents\//)).toHaveLength(calls); // settled: no more polling
  });

  it("resumes after a reload from the conversation's saved submissions", async () => {
    const saved = backend.addThread(thread("Dishwasher"), { submissions: [SUBMISSION] });
    backend.documents.set(DOC, [
      documentStatus(DOC, "downloading", false),
      documentStatus(DOC, "error", false, {
        code: "download_failed",
        message: "The manual could not be downloaded.",
      }),
    ]);
    renderApp(`/c/${saved.id}`);

    await waitFor(() =>
      expect(within(progress()).getByText(/Processing: Downloading/)).toBeInTheDocument(),
    );
    await poll();
    await waitFor(() => expect(within(progress()).getByText(/Failed/)).toBeInTheDocument());
    expect(within(progress()).getByText("The manual could not be downloaded.")).toBeInTheDocument();
  });

  it("says when an updating manual's previous version is still searchable", async () => {
    const saved = backend.addThread(thread("Dishwasher"), { submissions: [SUBMISSION] });
    backend.documents.set(DOC, [documentStatus(DOC, "extracting", true)]);
    renderApp(`/c/${saved.id}`);
    await waitFor(() =>
      expect(within(progress()).getByText(/Updating: Reading the PDF/)).toBeInTheDocument(),
    );
    expect(
      within(progress()).getByText("The previous version is still searchable."),
    ).toBeInTheDocument();
  });

  it("shows nothing for a conversation without submissions", async () => {
    const saved = backend.addThread(thread("Kettle"));
    renderApp(`/c/${saved.id}`);
    await screen.findByLabelText("Message");
    expect(screen.queryByRole("region", { name: "Manuals added in this conversation" })).toBeNull();
    expect(backend.calls("GET", /^\/documents\//)).toHaveLength(0);
  });
});
