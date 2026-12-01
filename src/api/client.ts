/**
 * Typed API client. Every request carries the current Supabase access token.
 * A 401 triggers one token refresh and a retry; if that fails too, the user is
 * signed out.
 */
import createClient from "openapi-fetch";

import type { components, paths } from "./schema";

export type Schemas = components["schemas"];

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
  ) {
    super(detail);
    this.name = "ApiError";
  }
}

export interface TokenSource {
  getToken(): Promise<string | null>;
  refreshToken(): Promise<string | null>;
  onUnauthorized(): void;
}

function withToken(request: Request, token: string | null): Request {
  if (token) request.headers.set("Authorization", `Bearer ${token}`);
  return request;
}

export function createAuthFetch(tokens: TokenSource) {
  return async function authFetch(request: Request): Promise<Response> {
    const retry = request.clone();
    const first = await fetch(withToken(request, await tokens.getToken()));
    if (first.status !== 401) return first;

    const refreshed = await tokens.refreshToken();
    if (!refreshed) {
      tokens.onUnauthorized();
      return first;
    }
    const second = await fetch(withToken(retry, refreshed));
    if (second.status === 401) tokens.onUnauthorized();
    return second;
  };
}

export function createApi(baseUrl: string, tokens: TokenSource) {
  const authFetch = createAuthFetch(tokens);
  const client = createClient<paths>({ baseUrl, fetch: authFetch });
  return { baseUrl, authFetch, client };
}

export type Api = ReturnType<typeof createApi>;

export async function detailOf(response: Response): Promise<string> {
  try {
    const body = await response.json();
    if (body && typeof body.detail === "string") return body.detail;
  } catch {
    // not JSON
  }
  return `Request failed (${response.status})`;
}

/** Resolve an openapi-fetch call to its data, or throw an ApiError. */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await call;
  if (error !== undefined || data === undefined) {
    const detail =
      error && typeof error === "object" && "detail" in error && typeof error.detail === "string"
        ? error.detail
        : `Request failed (${response.status})`;
    throw new ApiError(response.status, detail);
  }
  return data;
}
