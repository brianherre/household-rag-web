/** Render the real pages for a path, with the providers, as Next would. */
import { render } from "@testing-library/react";
import { usePathname } from "next/navigation";

import ChatLayout from "@/app/(chat)/layout";
import NewChatPage from "@/app/(chat)/page";
import ThreadPage from "@/app/(chat)/c/[threadId]/page";
import LoginPage from "@/app/login/page";
import { Providers } from "@/app/providers";
import { getSupabase } from "@/auth/supabase";

import { setPath } from "./navigation";
import { type FakeAuth, authHandlers, type FakeBackend, GOOD_CODE, server } from "./server";

function Routes() {
  const path = usePathname();
  if (path === "/login") return <LoginPage />;
  return <ChatLayout>{path.startsWith("/c/") ? <ThreadPage /> : <NewChatPage />}</ChatLayout>;
}

export function newAuth(): FakeAuth {
  return { otpRequests: [], unknownEmails: new Set(), usersByEmail: new Map(), refreshes: 0 };
}

export function useFakes(backend: FakeBackend, auth: FakeAuth = newAuth()): FakeAuth {
  server.use(...authHandlers(auth), ...backend.handlers());
  return auth;
}

/** Sign in through the real Supabase client (against the fake Auth endpoints). */
export async function signIn(email: string): Promise<void> {
  const { error } = await getSupabase().auth.verifyOtp({ email, token: GOOD_CODE, type: "email" });
  if (error) throw error;
}

export function renderApp(path = "/") {
  setPath(path);
  return render(
    <Providers>
      <Routes />
    </Providers>,
  );
}
