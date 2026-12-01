import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { server } from "@/test/server";

import { ApiError, createApi, unwrap } from "./client";

const BASE = "http://api.test";

function tokens(initial: string | null, refreshed: string | null) {
  return {
    getToken: vi.fn(async () => initial),
    refreshToken: vi.fn(async () => refreshed),
    onUnauthorized: vi.fn(),
  };
}

describe("the API client", () => {
  it("sends the current access token as a bearer token", async () => {
    const seen: (string | null)[] = [];
    server.use(
      http.get(`${BASE}/threads`, ({ request }) => {
        seen.push(request.headers.get("authorization"));
        return HttpResponse.json([]);
      }),
    );
    const api = createApi(BASE, tokens("token-1", null));
    await unwrap(api.client.GET("/threads"));
    expect(seen).toEqual(["Bearer token-1"]);
  });

  it("refreshes once on a 401 and retries with the new token", async () => {
    const seen: (string | null)[] = [];
    server.use(
      http.post(`${BASE}/threads`, ({ request }) => {
        const auth = request.headers.get("authorization");
        seen.push(auth);
        return auth === "Bearer fresh"
          ? HttpResponse.json({ id: "t", title: "New chat", created_at: "x", updated_at: "x" }, { status: 201 })
          : HttpResponse.json({ detail: "Invalid or expired token" }, { status: 401 });
      }),
    );
    const source = tokens("stale", "fresh");
    const created = await unwrap(createApi(BASE, source).client.POST("/threads"));
    expect(created.id).toBe("t");
    expect(seen).toEqual(["Bearer stale", "Bearer fresh"]);
    expect(source.onUnauthorized).not.toHaveBeenCalled();
  });

  it("signs out when the refreshed token is also refused", async () => {
    server.use(http.get(`${BASE}/me`, () => HttpResponse.json({ detail: "no" }, { status: 401 })));
    const source = tokens("stale", "fresh");
    await expect(unwrap(createApi(BASE, source).client.GET("/me"))).rejects.toMatchObject({ status: 401 });
    expect(source.refreshToken).toHaveBeenCalledTimes(1);
    expect(source.onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("signs out when no refreshed token is available", async () => {
    server.use(http.get(`${BASE}/me`, () => HttpResponse.json({ detail: "no" }, { status: 401 })));
    const source = tokens("stale", null);
    await expect(unwrap(createApi(BASE, source).client.GET("/me"))).rejects.toBeInstanceOf(ApiError);
    expect(source.onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("reports the API's detail message", async () => {
    server.use(
      http.get(`${BASE}/threads/:id`, () => HttpResponse.json({ detail: "Thread not found" }, { status: 404 })),
    );
    const call = createApi(BASE, tokens("t", null)).client.GET("/threads/{thread_id}", {
      params: { path: { thread_id: "x" } },
    });
    await expect(unwrap(call)).rejects.toMatchObject({ status: 404, detail: "Thread not found" });
  });
});
