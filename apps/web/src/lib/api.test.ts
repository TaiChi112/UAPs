import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createResumeBuilderSkill,
  DEFAULT_REQUEST_TIMEOUT_MS,
  deleteResumeBuilderSkill,
  downloadResumeBuilderPdf,
  logout,
  updateResumeBuilderSkill,
} from "./api";

const createHangingAbortableFetch = () =>
  vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
    return new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (signal?.aborted) {
        reject(new DOMException("Aborted", "AbortError"));
        return;
      }
      signal?.addEventListener(
        "abort",
        () => reject(new DOMException("Aborted", "AbortError")),
        { once: true },
      );
    });
  });

describe("lib/api client", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exports a 15_000ms default request timeout", () => {
    expect(DEFAULT_REQUEST_TIMEOUT_MS).toBe(15_000);
  });

  it("aborts hanging JSON requests and returns a timeout error result", async () => {
    const fetchMock = createHangingAbortableFetch();
    vi.stubGlobal("fetch", fetchMock);

    const result = await createResumeBuilderSkill(
      { name: "Rust", category: "programming" },
      { timeoutMs: 25 },
    );

    expect(result.ok).toBe(false);
    expect(result.data).toBeNull();
    expect(result.message).toMatch(/timed out after 25ms/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const callInit = fetchMock.mock.calls[0]?.[1];
    expect(callInit?.signal?.aborted).toBe(true);
  });

  it("aborts hanging binary downloads and returns a timeout error result", async () => {
    const fetchMock = createHangingAbortableFetch();
    vi.stubGlobal("fetch", fetchMock);

    const result = await downloadResumeBuilderPdf("res-1", { timeoutMs: 25 });

    expect(result.ok).toBe(false);
    expect(result.data).toBeNull();
    expect(result.message).toMatch(/timed out after 25ms/i);
  });

  it("routes CRUD skill wrappers with expected HTTP methods and payloads", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          ok: true,
          data: { id: "s-1", name: "Go", category: "programming" },
        }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const updated = await updateResumeBuilderSkill("s-1", {
      name: "Go",
      category: "programming",
    });
    expect(updated.ok).toBe(true);
    expect(updated.data?.name).toBe("Go");

    const deleted = await deleteResumeBuilderSkill("s-1");
    expect(deleted.ok).toBe(true);

    const loggedOut = await logout();
    expect(loggedOut).toBe(true);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("/resume-builder/skills/s-1"),
      expect.objectContaining({ method: "PUT", credentials: "include" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("/resume-builder/skills/s-1"),
      expect.objectContaining({ method: "DELETE", credentials: "include" }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining("/auth/logout"),
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );
  });
});
