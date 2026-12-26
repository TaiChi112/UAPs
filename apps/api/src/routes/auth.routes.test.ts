import { afterEach, describe, expect, it } from "bun:test";

import { createApp } from "../app";
import {
  assertAuthConfig,
  DEFAULT_DEV_JWT_SECRET,
  getReturnToUrl,
  getSessionCookieName,
  type SessionPayload,
  verifyOauthState,
} from "../auth";
import type { OAuthProviderAdapter } from "../auth/oauth-adapters";
import { createStubRepository, TEST_USER_ID } from "./test-helpers";

const testSession: SessionPayload = {
  sub: TEST_USER_ID,
  email: "tester@uaps.local",
  name: "Test Engineer",
  githubId: "gh-123",
  githubLogin: "tester",
};

const savedEnv = {
  NODE_ENV: process.env.NODE_ENV,
  SINGLE_PLAYER_MODE: process.env.SINGLE_PLAYER_MODE,
  JWT_SECRET: process.env.JWT_SECRET,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
  DISCORD_CLIENT_ID: process.env.DISCORD_CLIENT_ID,
  DISCORD_CLIENT_SECRET: process.env.DISCORD_CLIENT_SECRET,
  LINE_CHANNEL_ID: process.env.LINE_CHANNEL_ID,
  LINE_CHANNEL_SECRET: process.env.LINE_CHANNEL_SECRET,
};

afterEach(() => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

describe("Auth & OAuth security hardening", () => {
  it("gates POST /v1/auth/dev-bypass with 403 in production or when single-player is disabled", async () => {
    const testApp = createApp({
      repository: createStubRepository(),
      loadLocalDevSession: async () => testSession,
    });

    process.env.NODE_ENV = "production";
    process.env.SINGLE_PLAYER_MODE = "true";
    process.env.JWT_SECRET = "super-strong-prod-secret-value-1234";
    const prodRes = await testApp.handle(
      new Request("http://localhost/v1/auth/dev-bypass", { method: "POST" }),
    );
    expect(prodRes.status).toBe(403);

    process.env.NODE_ENV = "development";
    process.env.SINGLE_PLAYER_MODE = "false";
    const disabledRes = await testApp.handle(
      new Request("http://localhost/v1/auth/dev-bypass", { method: "POST" }),
    );
    expect(disabledRes.status).toBe(403);

    process.env.NODE_ENV = "development";
    process.env.SINGLE_PLAYER_MODE = "true";
    const allowedRes = await testApp.handle(
      new Request("http://localhost/v1/auth/dev-bypass", { method: "POST" }),
    );
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers.get("set-cookie")).toContain(
      `${getSessionCookieName()}=`,
    );
  });

  it("fails closed in production when JWT_SECRET is missing or default", () => {
    expect(() => assertAuthConfig({ NODE_ENV: "production" })).toThrow(
      "JWT_SECRET",
    );
    expect(() =>
      assertAuthConfig({
        NODE_ENV: "production",
        JWT_SECRET: DEFAULT_DEV_JWT_SECRET,
      }),
    ).toThrow("JWT_SECRET");
    expect(
      assertAuthConfig({
        NODE_ENV: "production",
        JWT_SECRET: "strong-non-default-secret",
      }),
    ).toBe("strong-non-default-secret");
  });

  it("rejects open redirects on OAuth returnTo and enforces exact origin equality", async () => {
    expect(
      getReturnToUrl(
        "http://localhost:3000.evil.com/phish",
        "http://localhost:3000",
      ),
    ).toBe("http://localhost:3000/");
    expect(
      getReturnToUrl("https://evil.com/phish", "http://localhost:3000"),
    ).toBe("http://localhost:3000/");
    expect(
      getReturnToUrl("//evil.com/phish", "http://localhost:3000"),
    ).toBe("http://localhost:3000/");
    expect(
      getReturnToUrl(
        "http://localhost:3000/dashboard?tab=vault",
        "http://localhost:3000",
      ),
    ).toBe("http://localhost:3000/dashboard?tab=vault");

    let capturedState = "";
    const fakeAdapter: OAuthProviderAdapter = {
      isConfigured: () => true,
      getAuthorizationUrl: (state) => {
        capturedState = state;
        return `https://accounts.example.com/auth?state=${encodeURIComponent(state)}`;
      },
      exchangeCode: async () => ({ accessToken: "tok" }),
      fetchProfile: async () => ({
        id: "1",
        name: "Test",
        email: "t@example.com",
      }),
    };

    const testApp = createApp({
      repository: createStubRepository(),
      getAdapter: (provider) =>
        provider === "google" ? fakeAdapter : undefined,
    });

    const startRes = await testApp.handle(
      new Request(
        "http://localhost/v1/auth/google/start?returnTo=http://localhost:3000.evil.com/steal",
      ),
    );
    expect(startRes.status).toBe(302);
    const decoded = await verifyOauthState(capturedState);
    expect(decoded?.returnTo).toBe("http://localhost:3000/");
  });

  it("returns 503 PROVIDER_NOT_CONFIGURED when OAuth secrets are absent and 404 for removed providers", async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.DISCORD_CLIENT_ID;
    delete process.env.DISCORD_CLIENT_SECRET;
    delete process.env.LINE_CHANNEL_ID;
    delete process.env.LINE_CHANNEL_SECRET;

    const testApp = createApp({ repository: createStubRepository() });

    for (const provider of ["google", "discord", "line"]) {
      const res = await testApp.handle(
        new Request(`http://localhost/v1/auth/${provider}/start`),
      );
      expect(res.status).toBe(503);
      const body = (await res.json()) as { error: { code: string } };
      expect(body.error.code).toBe("PROVIDER_NOT_CONFIGURED");
    }

    for (const removed of ["facebook", "instagram"]) {
      const res = await testApp.handle(
        new Request(`http://localhost/v1/auth/${removed}/start`),
      );
      expect(res.status).toBe(404);
      const body = (await res.json()) as { error: { code: string } };
      expect(body.error.code).toBe("PROVIDER_NOT_SUPPORTED");
    }
  });
});
