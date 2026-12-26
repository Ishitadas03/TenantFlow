import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, clearTokens, getAccessToken, setAccessToken } from "./api";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("api client", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
    vi.stubGlobal("document", { cookie: "tf_csrf_token=csrf-abc-123" });
    vi.stubGlobal("fetch", fetchMock);
    clearTokens();
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stores access token in memory only and never writes tokens to localStorage", async () => {
    fetchMock.mockResolvedValueOnce(
      json({ access_token: "mem-access", refresh_token: "ignored-in-js", token_type: "bearer" }),
    );
    await api.login("a@example.com", "StrongPassword123!");
    expect(getAccessToken()).toBe("mem-access");
    expect(localStorage.getItem("tf_access_token")).toBeNull();
    expect(localStorage.getItem("tf_refresh_token")).toBeNull();
    clearTokens();
    expect(getAccessToken()).toBeNull();
  });

  it("sends credentials, bearer token, and Idempotency-Key on creates", async () => {
    setAccessToken("tok");
    fetchMock.mockResolvedValueOnce(json({ id: "1", name: "Acme", slug: "acme", role: "owner" }, 201));

    await api.createOrg("Acme", "acme");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(url).toBe("/api/v1/organizations");
    expect(init.credentials).toBe("include");
    expect(headers.Authorization).toBe("Bearer tok");
    expect(headers["Idempotency-Key"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("refreshes once via HttpOnly cookie + X-CSRF-Token on 401 and retries", async () => {
    setAccessToken("old");
    fetchMock
      .mockResolvedValueOnce(json({ error: { code: "AUTHENTICATION_FAILED", message: "expired" } }, 401))
      .mockResolvedValueOnce(
        json({ access_token: "new", refresh_token: "rotated", token_type: "bearer" }),
      )
      .mockResolvedValueOnce(json({ id: "u1", email: "a@example.com", full_name: "A B" }));

    const me = await api.me();

    expect(me.id).toBe("u1");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(getAccessToken()).toBe("new");

    const [refreshUrl, refreshInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    const refreshHeaders = refreshInit.headers as Record<string, string>;
    expect(refreshUrl).toBe("/api/v1/auth/refresh");
    expect(refreshInit.credentials).toBe("include");
    expect(refreshHeaders["X-CSRF-Token"]).toBe("csrf-abc-123");

    const retryHeaders = (fetchMock.mock.calls[2] as [string, RequestInit])[1].headers as Record<
      string,
      string
    >;
    expect(retryHeaders.Authorization).toBe("Bearer new");
  });

  it("clears in-memory token when cookie refresh is rejected", async () => {
    setAccessToken("old");
    fetchMock
      .mockResolvedValueOnce(json({ error: { code: "X", message: "expired" } }, 401))
      .mockResolvedValueOnce(json({ error: { code: "X", message: "nope" } }, 401));

    await expect(api.me()).rejects.toBeInstanceOf(ApiError);
    expect(getAccessToken()).toBeNull();
  });

  it("sends X-CSRF-Token on logout and clears in-memory access token", async () => {
    setAccessToken("active");
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await api.logout();

    const [logoutUrl, logoutInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = logoutInit.headers as Record<string, string>;
    expect(logoutUrl).toBe("/api/v1/auth/logout");
    expect(logoutInit.credentials).toBe("include");
    expect(headers["X-CSRF-Token"]).toBe("csrf-abc-123");
    expect(getAccessToken()).toBeNull();
  });

  it("turns validation details into a readable message", async () => {
    fetchMock.mockResolvedValueOnce(
      json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Request validation failed",
            details: [{ message: "password too short" }],
          },
        },
        422,
      ),
    );

    await expect(api.register("a@example.com", "x", "A B")).rejects.toMatchObject({
      status: 422,
      code: "VALIDATION_ERROR",
      message: "Request validation failed: password too short",
    });
  });

  it("returns undefined for 204 responses", async () => {
    setAccessToken("t");
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(api.deleteTask("o", "t")).resolves.toBeUndefined();
  });
});
