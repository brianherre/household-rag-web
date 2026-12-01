import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, vi } from "vitest";

import { resetSupabaseForTests } from "@/auth/supabase";

import { resetNavigation } from "./navigation";
import { server } from "./server";

vi.mock("next/navigation", async () => (await import("./navigation")).navigationMock);
vi.mock("next/link", async () => await import("./link"));

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetSupabaseForTests();
  localStorage.clear();
  resetNavigation();
});
afterAll(() => server.close());
