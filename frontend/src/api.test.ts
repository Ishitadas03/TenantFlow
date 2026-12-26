import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, clearTokens, getStoredTokens, storeTokens } from "./api";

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
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stores and clears tokens", () => {
    storeTokens({ access_token: "a", refresh_token: "r", token_type: "bearer" });
    expect(getStoredTokens()).toEqual({ access: "a", refresh: "r" });
    clearTokens();
    expect(getStoredTokens()).toEqual({ access: null, refresh: null });
  });

  it("sends the bearer token and an Idempotency-Key on creates", async () => {
    storeTokens({ access_token: "tok", refresh_token: "r", token_type: "bearer" });
    fetchMock.mockResolvedValueOnce(json({ id: "1", name: "Acme", slug: "acme", role: "owner" }, 201));

    await api.createOrg("Acme", "acme");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(url).toBe("/api/v1/organizations");
    expect(headers.Authorization).toBe("Bearer tok");
    expect(headers["Idempotency-Key"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("refreshes once on 401 and retries the request", async () => {
    storeTokens({ access_token: "old", refresh_token: "refresh1", token_type: "bearer" });
    fetchMock
      .mockResolvedValueOnce(json({ error: { code: "AUTHENTICATION_FAILED", message: "expired" } }, 401))
      .mockResolvedValueOnce(
        json({ access_token: "new", refresh_token: "refresh2", token_type: "bearer" }),
      )
      .mockResolvedValueOnce(json({ id: "u1", email: "a@example.com", full_name: "A B" }));

    const me = await api.me();

    expect(me.id).toBe("u1");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(getStoredTokens()).toEqual({ access: "new", refresh: "refresh2" });
    const retryHeaders = (fetchMock.mock.calls[2] as [string, RequestInit])[1].headers as Record<
      string,
      string
    >;
    expect(retryHeaders.Authorization).toBe("Bearer new");
  });

  it("clears tokens when the refresh token is rejected", async () => {
    storeTokens({ access_token: "old", refresh_token: "bad", token_type: "bearer" });
    fetchMock
      .mockResolvedValueOnce(json({ error: { code: "X", message: "expired" } }, 401))
      .mockResolvedValueOnce(json({ error: { code: "X", message: "nope" } }, 401));

    await expect(api.me()).rejects.toBeInstanceOf(ApiError);
    expect(getStoredTokens()).toEqual({ access: null, refresh: null });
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
    storeTokens({ access_token: "t", refresh_token: "r", token_type: "bearer" });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(api.deleteTask("o", "t")).resolves.toBeUndefined();
  });
});
