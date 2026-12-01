import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { renderApp, signIn, useFakes } from "@/test/app";
import { BRIAN, documentStatus } from "@/test/fixtures";
import { FakeBackend } from "@/test/server";

let backend: FakeBackend;

beforeEach(async () => {
  backend = new FakeBackend();
  useFakes(backend);
  await signIn(BRIAN.email);
});

function manual(id: string, name: string, state: string, searchable: boolean, error = null as null | { code: string; message: string }) {
  return { ...documentStatus(id, state, searchable, error), name, source_url: `https://files.example/${id}.pdf` };
}

async function openLibrary() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Library" }));
  return { user, dialog: await screen.findByRole("dialog", { name: /Household library/ }) };
}

const libraryCalls = () => backend.calls("GET", /^\/documents$/).length;

describe("the library panel", () => {
  it("lists every manual alphabetically with its status, link and size", async () => {
    backend.library = [
      manual("tv", "TV manual", "completed", true),
      manual("dishwasher", "dishwasher manual", "embedding", false),
      manual("kettle", "Kettle manual", "error", true, {
        code: "download_failed",
        message: "The manual could not be downloaded.",
      }),
    ];
    renderApp("/");
    const { dialog } = await openLibrary();

    const rows = await within(dialog).findAllByRole("listitem");
    expect(rows.map((row) => within(row).getByRole("link").textContent)).toEqual([
      "dishwasher manual",
      "Kettle manual",
      "TV manual",
    ]);
    expect(within(dialog).getByText("3 manuals")).toBeInTheDocument();

    expect(within(rows[0]).getByText("Processing: Indexing")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Not searchable yet.")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Update failed")).toBeInTheDocument();
    expect(
      within(rows[1]).getByText(
        "The manual could not be downloaded. The previous version is still searchable.",
      ),
    ).toBeInTheDocument();
    expect(within(rows[2]).getByText("Ready")).toBeInTheDocument();
    expect(within(rows[2]).getByText("12 passages")).toBeInTheDocument();

    const link = within(rows[2]).getByRole("link", { name: "TV manual" });
    expect(link).toHaveAttribute("href", "https://files.example/tv.pdf");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("fetches a fresh list each time it opens, with the bearer token", async () => {
    backend.library = [manual("tv", "TV manual", "completed", true)];
    renderApp("/");
    const { user } = await openLibrary();
    await screen.findByText("TV manual");
    expect(libraryCalls()).toBe(1);

    await user.click(screen.getByRole("button", { name: "Close" }));
    backend.library = [...backend.library, manual("fan", "Fan manual", "queued", false)];
    await openLibrary();
    expect(await screen.findByText("Fan manual")).toBeInTheDocument();
    expect(libraryCalls()).toBe(2);
    for (const request of backend.calls("GET", /^\/documents$/)) {
      expect(request.authorization).toMatch(/^Bearer /);
    }
  });

  it("closes with Escape and returns focus to the Library button", async () => {
    renderApp("/");
    const { user } = await openLibrary();
    await waitFor(() => expect(screen.getByRole("button", { name: "Close" })).toHaveFocus());
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Library" })).toHaveFocus();
  });

  it("explains an empty library", async () => {
    renderApp("/");
    const { dialog } = await openLibrary();
    expect(await within(dialog).findByText(/No manuals yet/)).toBeInTheDocument();
  });

  it("shows an error with a retry", async () => {
    backend.libraryStatus = 500;
    renderApp("/");
    const { user, dialog } = await openLibrary();
    expect(
      await within(dialog).findByRole("alert", {}, { timeout: 5000 }),
    ).toHaveTextContent("The library could not be loaded.");

    backend.libraryStatus = 200;
    backend.library = [manual("tv", "TV manual", "completed", true)];
    await user.click(within(dialog).getByRole("button", { name: "Try again" }));
    expect(await within(dialog).findByText("TV manual")).toBeInTheDocument();
  }, 10_000);
});
