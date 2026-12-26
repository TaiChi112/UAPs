import { Elysia } from "elysia";

import {
  getLocalDevSession,
  getSessionCookieName,
  isSinglePlayerMode,
  parseCookies,
  type SessionPayload,
  verifySessionToken,
} from "../auth";

export type SessionResolver = (
  cookieHeader?: string,
) => Promise<SessionPayload | null>;

export const defaultResolveSession: SessionResolver = async (cookieHeader) => {
  if (isSinglePlayerMode()) {
    return getLocalDevSession();
  }

  const cookieName = getSessionCookieName();
  const cookies = parseCookies(cookieHeader);
  const token = cookies[cookieName];
  return verifySessionToken(token);
};

export const createSessionContextPlugin = (
  resolveSession: SessionResolver = defaultResolveSession,
) =>
  new Elysia({ name: "uaps-session-context" }).derive(
    { as: "scoped" },
    async (ctx) => {
      const session = await resolveSession(ctx.headers.cookie);
      return {
        session,
        userId: session?.sub ?? null,
      };
    },
  );
