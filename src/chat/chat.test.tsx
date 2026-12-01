import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import { renderApp, signIn, useFakes } from "@/test/app";
import { BRIAN, events, PASSAGE, thread, uuid } from "@/test/fixtures";
import { currentPath } from "@/test/navigation";
import { deferred, FakeBackend, sseFrame, sseResponse } from "@/test/server";

import { BUSY_MESSAGE, CONNECTION_LOST } from "./ChatProvider";
import { INTERRUPTED_NOTICE, RUNNING_ELSEWHERE } from "./Conversation";
import { PRIVACY_TEXT } from "./PrivacyNotice";

let backend: FakeBackend;

beforeEach(async () => {
  backend = new FakeBackend();
  useFakes(backend);
  await signIn(BRIAN.email);
});

/** Wait until the text is on screen. Re-queries each time, because a reply's
 * live bubble is replaced by the saved message when the run completes. */
async function expectText(text: string, timeout = 2000) {
  await waitFor(() => expect(screen.getByText(text)).toBeInTheDocument(), { timeout });
}

function sidebar() {
  return screen.getByRole("navigation", { name: "Conversations" });
}

async function send(text: string) {
  const user = userEvent.setup();
  const box = await screen.findByLabelText("Message");
  await waitFor(() => expect(box).toBeEnabled());
  await user.type(box, text);
  await user.keyboard("{Enter}");
  return user;
}

describe("the sidebar", () => {
  it("lists conversations newest first, with the privacy notice", async () => {
    backend.addThread(thread("Older", 60));
    backend.addThread(thread("Newest", 1));
    backend.addThread(thread("Middle", 30));
    renderApp("/");

    await within(await screen.findByRole("navigation", { name: "Conversations" })).findByText("Newest");
    const titles = within(sidebar())
      .getAllByRole("link")
      .map((link) => link.textContent);
    expect(titles).toEqual(["Newest", "Middle", "Older"]);
    expect(screen.getByRole("note")).toHaveTextContent(PRIVACY_TEXT);
  });

  it("opens a saved conversation, showing its messages but not tool plumbing", async () => {
    const saved = backend.addThread(thread("Kettle"), {
      messages: [
        { id: "h1", role: "user", content: "How do I descale?", tool_calls: [] },
        { id: "a1", role: "assistant", content: "", tool_calls: ["search_manuals"] },
        { id: "t1", role: "tool", content: '[{"id": "kettle:3"}]', tool_calls: [] },
        { id: "a2", role: "assistant", content: "Use **white vinegar**.", tool_calls: [] },
      ],
      documents: [PASSAGE],
    });
    renderApp("/");
    const user = userEvent.setup();
    const nav = await screen.findByRole("navigation", { name: "Conversations" });
    await user.click(await within(nav).findByText("Kettle"));

    expect(currentPath()).toBe(`/c/${saved.id}`);
    await expectText("How do I descale?");
    expect(screen.getByText("white vinegar").tagName).toBe("STRONG");
    expect(screen.queryByText('[{"id": "kettle:3"}]')).not.toBeInTheDocument();
    const sources = screen.getByRole("region", { name: "Sources" });
    expect(within(sources).getByRole("link", { name: "Kettle manual" })).toHaveAttribute(
      "href",
      "https://files.example/kettle.pdf",
    );
    expect(within(sources).getByText(/page 7/)).toBeInTheDocument();
  });

  it("New chat opens an empty conversation", async () => {
    const saved = backend.addThread(thread("Kettle"), {
      messages: [{ id: "h1", role: "user", content: "Old question", tool_calls: [] }],
    });
    renderApp(`/c/${saved.id}`);
    await expectText("Old question");
    await userEvent.setup().click(screen.getByRole("link", { name: "New chat" }));
    expect(currentPath()).toBe("/");
    expect(await screen.findByText(/Ask a question about one of your household manuals/)).toBeInTheDocument();
    expect(screen.queryByText("Old question")).not.toBeInTheDocument();
  });

  it("shows a missing or someone else's conversation as not found", async () => {
    renderApp(`/c/${uuid()}`);
    await expectText("Conversation not found.");
  });
});

describe("the first message", () => {
  it("creates the thread, then starts the title and the reply in parallel", async () => {
    const both = deferred();
    const seen = new Set<string>();
    const arrived = (what: string) => {
      seen.add(what);
      if (seen.has("title") && seen.has("stream")) both.resolve();
    };
    // Neither answers until both requests are in flight.
    backend.title = async (threadId) => {
      arrived("title");
      await both.promise;
      return HttpResponse.json({ thread_id: threadId, title: "Descaling the kettle" });
    };
    backend.stream = async (threadId, message) => {
      arrived("stream");
      await both.promise;
      const run = uuid();
      expect(message).toBe("How do I descale the kettle?");
      return sseResponse([
        events.started(threadId, run),
        events.delta(threadId, run, "Use white "),
        events.delta(threadId, run, "vinegar."),
        events.completed(threadId, run, { documents: [PASSAGE] }),
      ]);
    };
    renderApp("/");
    await send("How do I descale the kettle?");

    await expectText("Use white vinegar.");
    const created = backend.calls("POST", /^\/threads$/);
    expect(created).toHaveLength(1);
    const threadId = backend.threads[0].id;
    expect(currentPath()).toBe(`/c/${threadId}`);
    await waitFor(() => expect(within(sidebar()).getByText("Descaling the kettle")).toBeInTheDocument());
    expect(
      within(screen.getByRole("region", { name: "Sources" })).getByText("Kettle manual"),
    ).toBeInTheDocument();
    // The title is requested with the first message, once.
    expect(backend.calls("POST", /\/title$/).map((r) => r.body)).toEqual([
      { message: "How do I descale the kettle?" },
    ]);
  });

  it("keeps 'New chat' when the title fails, and the reply still arrives", async () => {
    backend.title = () => HttpResponse.json({ detail: "Could not generate a title" }, { status: 502 });
    renderApp("/");
    await send("Hello");
    await expectText("OK");
    expect(within(sidebar()).getByText("New chat")).toBeInTheDocument();
  });

  it("later messages do not request a title again", async () => {
    const saved = backend.addThread(thread("Kettle"));
    renderApp(`/c/${saved.id}`);
    await send("A follow-up");
    await expectText("OK");
    expect(backend.calls("POST", /\/title$/)).toHaveLength(0);
    expect(backend.calls("POST", /^\/threads$/)).toHaveLength(0);
  });
});

describe("streaming", () => {
  it("shows text as it arrives, before the reply completes", async () => {
    const saved = backend.addThread(thread("Kettle"));
    const release = deferred();
    backend.stream = (threadId) => {
      const run = uuid();
      return sseResponse(
        [
          events.started(threadId, run),
          events.delta(threadId, run, "First part. "),
          events.delta(threadId, run, "Second part."),
          events.completed(threadId, run),
        ],
        async (index) => {
          if (index === 2) await release.promise;
        },
      );
    };
    renderApp(`/c/${saved.id}`);
    await send("Tell me");

    await expectText("First part.");
    expect(screen.queryByText(/Second part/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Message")).toBeDisabled();
    release.resolve();
    await expectText("First part. Second part.");
    await waitFor(() => expect(screen.getByLabelText("Message")).toBeEnabled());
  });

  it("re-sorts the sidebar after a reply", async () => {
    const older = backend.addThread(thread("Older", 60));
    backend.addThread(thread("Newer", 1));
    renderApp(`/c/${older.id}`);
    await within(await screen.findByRole("navigation", { name: "Conversations" })).findByText("Newer");
    await send("Bump this one");
    await waitFor(() =>
      expect(within(sidebar()).getAllByRole("link").map((l) => l.textContent)).toEqual([
        "Older",
        "Newer",
      ]),
    );
  });

  it("shows a run error safely, with a way to reload", async () => {
    const saved = backend.addThread(thread("Kettle"));
    backend.stream = (threadId) => {
      const run = uuid();
      return sseResponse([
        events.started(threadId, run),
        events.error(threadId, run, "The assistant could not finish this reply."),
      ]);
    };
    renderApp(`/c/${saved.id}`);
    await send("Break please");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The assistant could not finish this reply.",
    );
    const before = backend.calls("GET", /\/state$/).length;
    await userEvent.setup().click(screen.getByRole("button", { name: "Reload conversation" }));
    await waitFor(() => expect(backend.calls("GET", /\/state$/).length).toBeGreaterThan(before));
  });

  it("explains a dropped connection and resends nothing", async () => {
    const saved = backend.addThread(thread("Kettle"));
    backend.stream = (threadId) => {
      const run = uuid();
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(sseFrame(events.started(threadId, run))));
          controller.error(new Error("network down"));
        },
      });
      return new Response(body, { headers: { "Content-Type": "text/event-stream" } });
    };
    renderApp(`/c/${saved.id}`);
    await send("Hello");
    expect(await screen.findByRole("alert")).toHaveTextContent(CONNECTION_LOST);
    expect(backend.calls("POST", /\/runs\/stream$/)).toHaveLength(1);
  });

  it("renders markdown but never raw HTML from a reply", async () => {
    const saved = backend.addThread(thread("Kettle"));
    backend.stream = (threadId) => {
      const run = uuid();
      return sseResponse([
        events.started(threadId, run),
        events.delta(threadId, run, '<img src="x" onerror="alert(1)"> **bold** [link](https://example.com)'),
        events.completed(threadId, run),
      ]);
    };
    const { container } = renderApp(`/c/${saved.id}`);
    await send("Markdown please");
    await expectText("bold");
    expect(screen.getByText("bold").tagName).toBe("STRONG");
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("link", { name: "link" })).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("sends every API call with the bearer token", async () => {
    const saved = backend.addThread(thread("Kettle"));
    renderApp(`/c/${saved.id}`);
    await send("Hello");
    await expectText("OK");
    expect(backend.requests.length).toBeGreaterThan(3);
    for (const request of backend.requests) {
      expect(request.authorization).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    }
  });
});

describe("duplicate sends and busy threads", () => {
  it("sends once on a double Enter and keeps the composer disabled during the run", async () => {
    const saved = backend.addThread(thread("Kettle"));
    const release = deferred();
    backend.stream = async (threadId) => {
      await release.promise;
      const run = uuid();
      return sseResponse([events.started(threadId, run), events.completed(threadId, run)]);
    };
    renderApp(`/c/${saved.id}`);
    const user = await send("Once");
    await user.keyboard("{Enter}{Enter}");
    expect(screen.getByLabelText("Message")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    release.resolve();
    await waitFor(() => expect(screen.getByLabelText("Message")).toBeEnabled());
    expect(backend.calls("POST", /\/runs\/stream$/)).toHaveLength(1);
  });

  it("explains a 409 when a reply is already running", async () => {
    const saved = backend.addThread(thread("Kettle"));
    backend.stream = () =>
      HttpResponse.json({ detail: "A run is already active on this thread" }, { status: 409 });
    renderApp(`/c/${saved.id}`);
    await send("Hello");
    expect(await screen.findByRole("alert")).toHaveTextContent(BUSY_MESSAGE);
  });

  it("shows an interrupted reply without resending anything", async () => {
    const saved = backend.addThread(thread("Kettle"), {
      run_status: "interrupted",
      messages: [{ id: "h1", role: "user", content: "Lost question", tool_calls: [] }],
    });
    renderApp(`/c/${saved.id}`);
    expect(await screen.findByText(INTERRUPTED_NOTICE)).toBeInTheDocument();
    expect(screen.getByText("Lost question")).toBeInTheDocument();
    expect(screen.getByLabelText("Message")).toBeEnabled();
    expect(backend.calls("POST", /\/runs\/stream$/)).toHaveLength(0);
  });

  it(
    "waits for a reply running in another tab, then re-enables the composer",
    async () => {
      const saved = backend.addThread(thread("Kettle"), { run_status: "running" });
      renderApp(`/c/${saved.id}`);
      expect(await screen.findByText(RUNNING_ELSEWHERE)).toBeInTheDocument();
      expect(screen.getByLabelText("Message")).toBeDisabled();

      backend.states.set(saved.id, {
        ...backend.states.get(saved.id)!,
        run_status: "idle",
        messages: [
          { id: "h1", role: "user", content: "From the other tab", tool_calls: [] },
          { id: "a1", role: "assistant", content: "Answered there.", tool_calls: [] },
        ],
      });
      expect(await screen.findByText("Answered there.", {}, { timeout: 5000 })).toBeInTheDocument();
      expect(screen.queryByText(RUNNING_ELSEWHERE)).not.toBeInTheDocument();
      expect(screen.getByLabelText("Message")).toBeEnabled();
    },
    10_000,
  );
});
