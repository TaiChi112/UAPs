import { jwtVerify, SignJWT } from "jose";

import { prisma } from "./db/prisma";

const textEncoder = new TextEncoder();

export const DEFAULT_DEV_JWT_SECRET = "change-this-secret-in-production";
const DEFAULT_WEB_APP_URL = "http://localhost:3000";
const DEFAULT_SESSION_COOKIE_NAME = "uaps_session";

declare global {
  var __uapsLocalDevSession__: SessionPayload | undefined;
}

export type SessionPayload = {
  sub: string;
  email: string;
  name: string;
  githubId: string;
  githubLogin: string;
};

type StatePayload = {
  nonce: string;
  returnTo?: string;
};

const LOCAL_DEV_USER = {
  email: "maya.chen.demo@uaps.local",
  name: "Maya Chen",
  githubId: "demo-maya-chen-001",
  githubLogin: "maya-chen-demo",
  githubUrl: "https://github.com/maya-chen-demo",
  avatarUrl: "https://avatars.githubusercontent.com/u/1001001?v=4",
} as const;

export const assertAuthConfig = (
  env: NodeJS.ProcessEnv = process.env,
): string => {
  const configuredSecret = env.JWT_SECRET?.trim();

  if (env.NODE_ENV === "production") {
    if (!configuredSecret || configuredSecret === DEFAULT_DEV_JWT_SECRET) {
      throw new Error(
        "FATAL: JWT_SECRET must be set to a strong non-default secret in production.",
      );
    }
    return configuredSecret;
  }

  return configuredSecret || DEFAULT_DEV_JWT_SECRET;
};

// Fail closed on startup if production JWT_SECRET is missing or default.
assertAuthConfig();

const getJwtSecretKey = (env: NodeJS.ProcessEnv = process.env): Uint8Array =>
  textEncoder.encode(assertAuthConfig(env));

export const getWebAppUrl = (env: NodeJS.ProcessEnv = process.env): string =>
  env.WEB_APP_URL ?? DEFAULT_WEB_APP_URL;

export const getSessionCookieName = (
  env: NodeJS.ProcessEnv = process.env,
): string => env.SESSION_COOKIE_NAME ?? DEFAULT_SESSION_COOKIE_NAME;

export const isSinglePlayerMode = (
  env: NodeJS.ProcessEnv = process.env,
): boolean =>
  env.NODE_ENV !== "production" && env.SINGLE_PLAYER_MODE === "true";

export const isDevBypassAllowed = (
  env: NodeJS.ProcessEnv = process.env,
): boolean =>
  env.NODE_ENV !== "production" && env.SINGLE_PLAYER_MODE === "true";

export const getReturnToUrl = (
  value?: string,
  baseWebAppUrl: string = getWebAppUrl(),
): string => {
  const allowedUrl = new URL(baseWebAppUrl);
  const fallback = `${allowedUrl.origin}/`;

  if (!value) {
    return fallback;
  }

  try {
    const isSafeRelativePath = value.startsWith("/") && !value.startsWith("//");
    const targetUrl = isSafeRelativePath
      ? new URL(value, allowedUrl.origin)
      : new URL(value);

    if (targetUrl.origin !== allowedUrl.origin) {
      return fallback;
    }

    return targetUrl.toString();
  } catch {
    return fallback;
  }
};

export const parseCookies = (cookieHeader?: string) => {
  if (!cookieHeader) {
    return {} as Record<string, string>;
  }

  return cookieHeader.split(";").reduce<Record<string, string>>((acc, part) => {
    const [rawKey, ...rawValue] = part.trim().split("=");
    if (!rawKey || rawValue.length === 0) {
      return acc;
    }

    try {
      acc[rawKey] = decodeURIComponent(rawValue.join("="));
    } catch {
      acc[rawKey] = rawValue.join("=");
    }
    return acc;
  }, {});
};

export const createSessionToken = async (payload: SessionPayload) => {
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecretKey());
};

export const verifySessionToken = async (token?: string) => {
  if (!token) {
    return null;
  }

  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey());
    return payload as SessionPayload;
  } catch {
    return null;
  }
};

export const clearLocalDevSessionCache = () => {
  globalThis.__uapsLocalDevSession__ = undefined;
};

export const getLocalDevSession = async (): Promise<SessionPayload> => {
  if (!isSinglePlayerMode()) {
    throw new Error("Single-player mode is disabled");
  }

  if (globalThis.__uapsLocalDevSession__) {
    return globalThis.__uapsLocalDevSession__;
  }

  const user = await prisma.user.upsert({
    where: {
      email: LOCAL_DEV_USER.email,
    },
    update: {
      name: LOCAL_DEV_USER.name,
      githubId: LOCAL_DEV_USER.githubId,
      githubLogin: LOCAL_DEV_USER.githubLogin,
      githubUrl: LOCAL_DEV_USER.githubUrl,
      avatarUrl: LOCAL_DEV_USER.avatarUrl,
    },
    create: {
      email: LOCAL_DEV_USER.email,
      name: LOCAL_DEV_USER.name,
      githubId: LOCAL_DEV_USER.githubId,
      githubLogin: LOCAL_DEV_USER.githubLogin,
      githubUrl: LOCAL_DEV_USER.githubUrl,
      avatarUrl: LOCAL_DEV_USER.avatarUrl,
    },
  });

  const session: SessionPayload = {
    sub: user.userId,
    email: user.email,
    name: user.name,
    githubId: user.githubId ?? LOCAL_DEV_USER.githubId,
    githubLogin: user.githubLogin ?? LOCAL_DEV_USER.githubLogin,
  };

  globalThis.__uapsLocalDevSession__ = session;
  return session;
};

export const createOauthState = async (payload: StatePayload) => {
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(getJwtSecretKey());
};

export const verifyOauthState = async (token?: string) => {
  if (!token) {
    return null;
  }

  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey());
    return payload as StatePayload;
  } catch {
    return null;
  }
};

export const makeSessionCookie = (token: string) => {
  const cookieName = getSessionCookieName();
  const isSecure = getWebAppUrl().startsWith("https://");
  return `${cookieName}=${encodeURIComponent(token)}; Path=/; HttpOnly; ${isSecure ? "SameSite=None; Secure;" : "SameSite=Lax;"} Max-Age=604800`;
};

export const makeExpiredSessionCookie = () => {
  const cookieName = getSessionCookieName();
  const isSecure = getWebAppUrl().startsWith("https://");
  return `${cookieName}=; Path=/; HttpOnly; ${isSecure ? "SameSite=None; Secure;" : "SameSite=Lax;"} Max-Age=0`;
};
