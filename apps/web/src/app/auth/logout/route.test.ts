import { afterEach, describe, expect, it, vi } from "vitest";

const { cookieDeleteMock, cookieGetMock, revalidatePathMock } = vi.hoisted(
  () => ({
    cookieDeleteMock: vi.fn(),
    cookieGetMock: vi.fn(),
    revalidatePathMock: vi.fn(),
  }),
);

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: cookieGetMock,
    delete: cookieDeleteMock,
  })),
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

import * as logoutRoute from "./route";

describe("/auth/logout route handler", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("does not export a CSRF-vulnerable GET handler", () => {
    expect("GET" in logoutRoute).toBe(false);
    expect(typeof logoutRoute.POST).toBe("function");
  });

  it("calls API logout with the session cookie, clears the web cookie, and revalidates", async () => {
    cookieGetMock.mockReturnValue({ value: "session-token-123" });
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await logoutRoute.POST();
    const body = (await response.json()) as { ok: boolean };

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/auth/logout"),
      expect.objectContaining({
        method: "POST",
        headers: { cookie: "uaps_session=session-token-123" },
      }),
    );
    expect(cookieDeleteMock).toHaveBeenCalledWith("uaps_session");
    expect(revalidatePathMock).toHaveBeenCalledWith("/", "layout");
    expect(response.cookies.get("uaps_session")?.value).toBe("");
  });

  it("still clears the web cookie and returns 200 if the API logout fetch fails", async () => {
    cookieGetMock.mockReturnValue(undefined);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("API unreachable");
      }),
    );

    const response = await logoutRoute.POST();
    const body = (await response.json()) as { ok: boolean };

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true });
    expect(cookieDeleteMock).toHaveBeenCalledWith("uaps_session");
    expect(revalidatePathMock).toHaveBeenCalledWith("/", "layout");
    expect(errorSpy).toHaveBeenCalled();
  });
});
