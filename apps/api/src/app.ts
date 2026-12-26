import { cors } from "@elysiajs/cors";
import type { ResumeAnalysisService } from "@uaps/shared/resume-builder";
import { Elysia } from "elysia";

import { getWebAppUrl, type SessionPayload } from "./auth";
import type { OAuthProviderAdapter } from "./auth/oauth-adapters";
import { checkDbReady, type IVaultBackendRepository } from "./db/index";
import type { OAuthUserPayload, UserRow } from "./db/users";
import { createAuthRoutes } from "./routes/auth.routes";
import { createExportRoutes } from "./routes/export.routes";
import { createResumesRoutes } from "./routes/resumes.routes";
import {
  defaultResolveSession,
  type SessionResolver,
} from "./routes/session-context";
import { createVaultRoutes } from "./routes/vault.routes";

export type AppDependencies = {
  repository?: IVaultBackendRepository;
  analysisService?: ResumeAnalysisService;
  resolveSession?: SessionResolver;
  checkReady?: () => Promise<boolean>;
  getAdapter?: (provider: string) => OAuthProviderAdapter | undefined;
  upsertOAuthUser?: (payload: OAuthUserPayload) => Promise<UserRow | undefined>;
  loadLocalDevSession?: () => Promise<SessionPayload>;
};

export const createApp = (deps: AppDependencies = {}) => {
  const resolveSession = deps.resolveSession ?? defaultResolveSession;
  const checkReady = deps.checkReady ?? checkDbReady;

  return new Elysia({ prefix: "/v1" })
    .use(
      cors({
        origin: getWebAppUrl(),
        credentials: true,
      }),
    )
    .get("/health", () => ({
      ok: true,
      service: "uaps-api",
      time: new Date().toISOString(),
    }))
    .get("/health/ready", async (ctx) => {
      const dbReady = await checkReady();
      if (!dbReady) {
        ctx.set.status = 503;
        return {
          ok: false,
          service: "uaps-api",
          database: "unavailable",
          time: new Date().toISOString(),
        };
      }

      return {
        ok: true,
        service: "uaps-api",
        database: "ready",
        time: new Date().toISOString(),
      };
    })
    .use(
      createAuthRoutes({
        resolveSession,
        getAdapter: deps.getAdapter,
        upsertOAuthUser: deps.upsertOAuthUser,
        loadLocalDevSession: deps.loadLocalDevSession,
      }),
    )
    .use(
      createVaultRoutes({
        repository: deps.repository,
        resolveSession,
      }),
    )
    .use(
      createResumesRoutes({
        repository: deps.repository,
        analysisService: deps.analysisService,
        resolveSession,
      }),
    )
    .use(
      createExportRoutes({
        repository: deps.repository,
        resolveSession,
      }),
    );
};

export const app = createApp();
