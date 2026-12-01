import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POLL_MS } from "@/api/queries";
import { renderApp, signIn, useFakes } from "@/test/app";
import { BRIAN, events, thread, uuid } from "@/test/fixtures";
import { setPath } from "@/test/navigation";
import { deferred, FakeBackend, sseResponse } from "@/test/server";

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

const stateCalls = () => backend.calls("GET", /\/state$/).length;

describe("state polling", () => {
  it("does not poll the thread's state while this tab streams its own reply", async () => {
    const saved = backend.addThread(thread("Kettle"));
    const release = deferred();
    backend.stream = (threadId) => {
      // While the run holds the lease, the saved state says "running".
      backend.states.get(threadId)!.run_status = "running";
      const run = uuid();
      return sseResponse(
        [events.started(threadId, run), events.delta(threadId, run, "Done."), events.completed(threadId, run)],
        async (index) => {
          if (index === 1) {
            await release.promise;
            backend.states.get(threadId)!.run_status = "idle";
          }
        },
      );
    };
    renderApp(`/c/${saved.id}`);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const box = await screen.findByLabelText("Message");
    await waitFor(() => expect(box).toBeEnabled());
    await user.type(box, "Hello{Enter}");
    await waitFor(() => expect(box).toBeDisabled());

    // Leave and come back mid-reply after the cached state has gone stale:
    // the conversation refetches its state and gets "running".
    await act(async () => {
      await vi.advanceTimersByTimeAsync(11_000);
    });
    const fetchedBefore = stateCalls();
    act(() => setPath("/"));
    act(() => setPath(`/c/${saved.id}`));
    await waitFor(() => expect(stateCalls()).toBeGreaterThan(fetchedBefore));
    expect(backend.states.get(saved.id)!.run_status).toBe("running");
    const before = stateCalls();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(POLL_MS * 3 + 100);
    });
    expect(stateCalls()).toBe(before);

    release.resolve();
    // Navigating replaced the composer; look it up again.
    await waitFor(() => expect(screen.getByLabelText("Message")).toBeEnabled());
  });
});
