"use client";
/**
 * Sign-in state. Supabase Auth owns the session (email code, refresh); the
 * household API decides membership through GET /me.
 */
import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { type Api, ApiError, createApi, type Schemas, unwrap } from "@/api/client";
import { getConfig } from "@/config";

import { getSupabase } from "./supabase";

export type Me = Schemas["MeResponse"];

export type AuthState =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "notMember" }
  | { status: "signedIn"; me: Me }
  | { status: "error"; message: string };

interface AuthContextValue {
  state: AuthState;
  api: Api;
  requestCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<void>;
  signOut(): Promise<void>;
  retry(): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const CODE_REQUEST_FAILED =
  "We couldn't send a code to that address. Use the email your household account was created with.";
export const CODE_INVALID = "That code didn't work. Check it, or request a new code.";
export const SERVER_UNREACHABLE = "The household server could not be reached. Try again shortly.";

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: "loading" });
  const signOut = useCallback(async () => {
    await getSupabase().auth.signOut({ scope: "local" });
    queryClient.clear();
    setState({ status: "signedOut" });
  }, [queryClient]);

  const api = useMemo(
    () =>
      createApi(getConfig().apiUrl, {
        getToken: async () =>
          (await getSupabase().auth.getSession()).data.session?.access_token ?? null,
        refreshToken: async () =>
          (await getSupabase().auth.refreshSession()).data.session?.access_token ?? null,
        onUnauthorized: () => void signOut(),
      }),
    [signOut],
  );

  const loadMe = useCallback(async () => {
    try {
      const me = await unwrap(api.client.GET("/me"));
      setState({ status: "signedIn", me });
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) setState({ status: "notMember" });
      else if (error instanceof ApiError && error.status === 401) await signOut();
      else setState({ status: "error", message: SERVER_UNREACHABLE });
    }
  }, [api, signOut]);

  useEffect(() => {
    const supabase = getSupabase();
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Supabase asks callers not to await its own calls inside this callback.
      if (event === "INITIAL_SESSION" || event === "SIGNED_IN") {
        if (session) setTimeout(() => void loadMe(), 0);
        else setState({ status: "signedOut" });
      } else if (event === "SIGNED_OUT") {
        setState({ status: "signedOut" });
      }
    });
    return () => data.subscription.unsubscribe();
  }, [loadMe]);

  const requestCode = useCallback(async (email: string) => {
    const { error } = await getSupabase().auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false },
    });
    if (error) throw new Error(CODE_REQUEST_FAILED);
  }, []);

  const verifyCode = useCallback(async (email: string, code: string) => {
    const { error } = await getSupabase().auth.verifyOtp({ email, token: code, type: "email" });
    if (error) throw new Error(CODE_INVALID);
  }, []);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    void loadMe();
  }, [loadMe]);

  const value = useMemo(
    () => ({ state, api, requestCode, verifyCode, signOut, retry }),
    [state, api, requestCode, verifyCode, signOut, retry],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

/** The signed-in member; only for components rendered after sign-in. */
export function useMe(): Me {
  const { state } = useAuth();
  if (state.status !== "signedIn") throw new Error("useMe needs a signed-in member");
  return state.me;
}
