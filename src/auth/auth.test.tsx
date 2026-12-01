import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { NOT_MEMBER } from "@/chat/ChatShell";
import { PRIVACY_TEXT } from "@/chat/PrivacyNotice";
import { renderApp, signIn, useFakes } from "@/test/app";
import { BRIAN, CASEY, thread } from "@/test/fixtures";
import { currentPath } from "@/test/navigation";
import { FakeBackend, GOOD_CODE } from "@/test/server";

import { CODE_INVALID, CODE_REQUEST_FAILED } from "./AuthProvider";

async function requestCode(email: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("Email"), email);
  await user.click(screen.getByRole("button", { name: "Email me a code" }));
  return user;
}

describe("signing in", () => {
  it("sends a signed-out visitor to the sign-in page, which shows the privacy notice", async () => {
    useFakes(new FakeBackend());
    renderApp("/");
    await waitFor(() => expect(currentPath()).toBe("/login"));
    expect(await screen.findByRole("note")).toHaveTextContent(PRIVACY_TEXT);
  });

  it("requests a code without creating accounts, then signs in with it", async () => {
    const backend = new FakeBackend();
    backend.addThread(thread("Kettle descaling"));
    const auth = useFakes(backend);
    renderApp("/login");

    const user = await requestCode(BRIAN.email);
    expect(auth.otpRequests).toEqual([{ email: BRIAN.email, create_user: false }]);
    expect(await screen.findByText(/8-digit code/)).toBeInTheDocument();

    await user.type(screen.getByLabelText("Code"), GOOD_CODE);
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(currentPath()).toBe("/"));
    expect(await screen.findByText("Brian")).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Kettle descaling" })).toBeInTheDocument();
  });

  it("shows an error for a wrong code and stays on the code step", async () => {
    useFakes(new FakeBackend());
    renderApp("/login");
    const user = await requestCode(BRIAN.email);
    await user.type(await screen.findByLabelText("Code"), "00000000");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(CODE_INVALID);
    expect(currentPath()).toBe("/login");
  });

  it("explains when no code can be sent to an address", async () => {
    const auth = useFakes(new FakeBackend());
    auth.unknownEmails.add("stranger@example.com");
    renderApp("/login");
    await requestCode("stranger@example.com");
    expect(await screen.findByRole("alert")).toHaveTextContent(CODE_REQUEST_FAILED);
    expect(screen.queryByLabelText("Code")).not.toBeInTheDocument();
  });

  it("shows the non-member screen when the API refuses the profile", async () => {
    const backend = new FakeBackend();
    backend.meStatus = 403;
    useFakes(backend);
    await signIn(BRIAN.email);
    renderApp("/");

    expect(await screen.findByRole("alert")).toHaveTextContent(NOT_MEMBER);
    await userEvent.setup().click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(currentPath()).toBe("/login"));
  });
});

describe("signing out", () => {
  it("clears the session and everything cached, so the next member sees only theirs", async () => {
    const backend = new FakeBackend();
    backend.addThread(thread("Brian's private chat"));
    const auth = useFakes(backend);
    auth.usersByEmail.set(CASEY.email, CASEY.id);
    await signIn(BRIAN.email);
    renderApp("/");

    const sidebar = await screen.findByRole("navigation", { name: "Conversations" });
    expect(await within(sidebar).findByText("Brian's private chat")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(currentPath()).toBe("/login"));
    expect(localStorage.length).toBe(0); // no session left in the browser

    // Casey signs in on the same browser; the API returns Casey's (empty) list.
    backend.me = CASEY;
    backend.threads = [];
    await user.type(await screen.findByLabelText("Email"), CASEY.email);
    await user.click(screen.getByRole("button", { name: "Email me a code" }));
    await user.type(await screen.findByLabelText("Code"), GOOD_CODE);
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Casey")).toBeInTheDocument();
    expect(screen.queryByText("Brian's private chat")).not.toBeInTheDocument();
  });
});
