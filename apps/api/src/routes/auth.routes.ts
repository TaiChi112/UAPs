import { Elysia } from "elysia";

import {
  createOauthState,
  createSessionToken,
  getLocalDevSession,
  getReturnToUrl,
  getWebAppUrl,
  isDevBypassAllowed,
  isSinglePlayerMode,
  makeExpiredSessionCookie,
  makeSessionCookie,
  type SessionPayload,
  verifyOauthState,
} from "../auth";
import {
  getGithubOAuthConfigStatus,
  getOAuthAdapter,
  type OAuthProviderAdapter,
} from "../auth/oauth-adapters";
import {
  type OAuthUserPayload,
  type UserRow,
  upsertUserFromOAuth,
} from "../db/users";

import {
  createSessionContextPlugin,
  type SessionResolver,
} from "./session-context";

export type AuthRoutesDependencies = {
  resolveSession?: SessionResolver;
  getAdapter?: (provider: string) => OAuthProviderAdapter | undefined;
  upsertOAuthUser?: (payload: OAuthUserPayload) => Promise<UserRow | undefined>;
  loadLocalDevSession?: () => Promise<SessionPayload>;
};

export const createAuthRoutes = (deps: AuthRoutesDependencies = {}) => {
  const sessionPlugin = createSessionContextPlugin(deps.resolveSession);
  const resolveAdapter = deps.getAdapter ?? getOAuthAdapter;
  const persistOAuthUser = deps.upsertOAuthUser ?? upsertUserFromOAuth;
  const loadDevSession = deps.loadLocalDevSession ?? getLocalDevSession;

  return new Elysia({ name: "uaps-auth-routes" })
    .get("/auth/:provider/start", async (ctx) => {
      const { provider } = ctx.params;
      const adapter = resolveAdapter(provider);

      if (!adapter) {
        ctx.set.status = 404;
        return {
          ok: false,
          error: {
            code: "PROVIDER_NOT_SUPPORTED",
            message: `OAuth provider '${provider}' is not supported.`,
          },
        };
      }

      if (!adapter.isConfigured()) {
        ctx.set.status = 503;
        return {
          ok: false,
          error: {
            code: "PROVIDER_NOT_CONFIGURED",
            message: `OAuth provider '${provider}' is not configured.`,
          },
        };
      }

      const returnTo = getReturnToUrl(
        typeof ctx.query.returnTo === "string" ? ctx.query.returnTo : undefined,
      );
      const state = await createOauthState({
        nonce: crypto.randomUUID(),
        returnTo,
      });

      const authorizeUrl = adapter.getAuthorizationUrl(state);
      return Response.redirect(authorizeUrl, 302);
    })
    .get("/auth/github/config", () => {
      const githubConfig = getGithubOAuthConfigStatus();
      return {
        ok: true,
        data: {
          singlePlayerMode: isSinglePlayerMode(),
          clientIdConfigured: githubConfig.clientIdConfigured,
          clientSecretConfigured: githubConfig.clientSecretConfigured,
          apiBaseUrl: githubConfig.apiBaseUrl,
          webAppUrl: getWebAppUrl(),
          redirectUri: githubConfig.redirectUri,
        },
      };
    })
    .get("/auth/:provider/callback", async (ctx) => {
      const { provider } = ctx.params;
      const adapter = resolveAdapter(provider);
      const webAppUrl = getWebAppUrl();

      if (!adapter) {
        ctx.set.status = 404;
        return {
          ok: false,
          error: {
            code: "PROVIDER_NOT_SUPPORTED",
            message: `OAuth provider '${provider}' is not supported.`,
          },
        };
      }

      if (!adapter.isConfigured()) {
        ctx.set.status = 503;
        return {
          ok: false,
          error: {
            code: "PROVIDER_NOT_CONFIGURED",
            message: `OAuth provider '${provider}' is not configured.`,
          },
        };
      }

      try {
        const code =
          typeof ctx.query.code === "string" ? ctx.query.code : undefined;
        const stateToken =
          typeof ctx.query.state === "string" ? ctx.query.state : undefined;

        if (!code || !stateToken) {
          ctx.set.status = 400;
          return {
            ok: false,
            error: {
              code: "INVALID_CALLBACK",
              message: "Missing code or state from OAuth callback",
            },
          };
        }

        const state = await verifyOauthState(stateToken);
        if (!state) {
          ctx.set.status = 400;
          return {
            ok: false,
            error: {
              code: "INVALID_STATE",
              message: "OAuth state is invalid or expired",
            },
          };
        }

        const tokenData = await adapter.exchangeCode(code);
        const profile = await adapter.fetchProfile(tokenData);

        const mappedUser = await persistOAuthUser({
          provider: provider.toLowerCase(),
          providerId: profile.id,
          providerLogin: profile.login,
          name: profile.name,
          email: profile.email,
          avatarUrl: profile.avatarUrl,
          profileUrl: profile.profileUrl,
        });

        if (!mappedUser) {
          ctx.set.status = 500;
          return {
            ok: false,
            error: {
              code: "USER_MAPPING_FAILED",
              message: `Unable to map ${provider} user to UAPS user record`,
            },
          };
        }

        const sessionToken = await createSessionToken({
          sub: mappedUser.user_id,
          email: mappedUser.email,
          name: mappedUser.name,
          githubId: mappedUser.github_id ?? profile.id,
          githubLogin: mappedUser.github_login ?? profile.login ?? "",
        });

        return new Response(null, {
          status: 302,
          headers: {
            Location: getReturnToUrl(state.returnTo),
            "Set-Cookie": makeSessionCookie(sessionToken),
          },
        });
      } catch (error) {
        console.error(`[auth][${provider}] OAuth callback failure:`, error);
        const loginUrl = new URL(`${webAppUrl}/auth/login`);
        loginUrl.searchParams.set("error", "oauth_callback_internal_error");
        return Response.redirect(loginUrl.toString(), 302);
      }
    })
    .post("/auth/dev-bypass", async (ctx) => {
      if (!isDevBypassAllowed()) {
        ctx.set.status = 403;
        return {
          ok: false,
          error: {
            code: "FORBIDDEN",
            message: "Dev bypass authentication is disabled",
          },
        };
      }

      const devSession = await loadDevSession();
      const sessionToken = await createSessionToken(devSession);

      ctx.set.headers["set-cookie"] = makeSessionCookie(sessionToken);
      return { ok: true };
    })
    .post("/auth/logout", (ctx) => {
      ctx.set.headers["set-cookie"] = makeExpiredSessionCookie();
      return { ok: true };
    })
    .use(
      new Elysia({ name: "uaps-auth-session-route" })
        .use(sessionPlugin)
        .get("/auth/session", ({ session }) => {
          if (!session) {
            return { ok: true, data: null };
          }

          return {
            ok: true,
            data: {
              userId: session.sub,
              email: session.email,
              name: session.name,
              githubLogin: session.githubLogin,
            },
          };
        }),
    );
};
