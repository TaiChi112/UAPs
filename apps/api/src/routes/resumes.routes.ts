import type { ResumeAnalysisService } from "@uaps/shared/resume-builder";
import { Elysia } from "elysia";

import { resumeAnalysisService as defaultResumeAnalysisService } from "../ai";
import {
  type IVaultBackendRepository,
  vaultBackendRepository,
} from "../db/index";

import {
  formatError,
  notFoundError,
  unauthorizedError,
} from "./http-errors";
import {
  analyzeJobDescriptionRequestSchema,
  duplicateResumeBodySchema,
  resumeIdParamSchema,
  updateResumeStatusBodySchema,
  updateResumeVisibilityBodySchema,
  upsertSavedResumeBodySchema,
} from "./resume-builder.schemas";
import {
  createSessionContextPlugin,
  type SessionResolver,
} from "./session-context";

export type ResumesRoutesDependencies = {
  repository?: IVaultBackendRepository;
  analysisService?: ResumeAnalysisService;
  resolveSession?: SessionResolver;
};

export const createResumesRoutes = (deps: ResumesRoutesDependencies = {}) => {
  const repository = deps.repository ?? vaultBackendRepository;
  const analysisService =
    deps.analysisService ?? defaultResumeAnalysisService;
  const sessionPlugin = createSessionContextPlugin(deps.resolveSession);

  return new Elysia({ name: "uaps-resumes-routes" })
    .use(sessionPlugin)
    .post("/resume-builder/analyze-jd", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const parsed = analyzeJobDescriptionRequestSchema.parse(ctx.body);
        const analysis = await analysisService.analyzeJobDescription(parsed);
        return { ok: true, data: analysis };
      } catch (error) {
        console.error("[analyze-jd] AI generation failed:", error);
        const formatted = formatError(
          error,
          "Unable to analyze job description",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .get("/resume-builder/resumes/public", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const publicResumes = await repository.getPublicResumes();
        return { ok: true, data: publicResumes };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to fetch public resumes",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .post("/resume-builder/resumes", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const parsed = upsertSavedResumeBodySchema.parse(ctx.body);
        const created = await repository.saveResume(ctx.userId, parsed);
        ctx.set.status = 201;
        return { ok: true, data: created };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to create resume builder resume",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .put("/resume-builder/resumes/:resumeId", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { resumeId } = resumeIdParamSchema.parse(ctx.params);
        const existingResume = await repository.getSavedResumeById(
          ctx.userId,
          resumeId,
        );

        if (!existingResume) {
          ctx.set.status = 404;
          return notFoundError("Resume builder resume");
        }

        const parsed = upsertSavedResumeBodySchema.parse(ctx.body);
        const updated = await repository.saveResume(ctx.userId, {
          ...parsed,
          resumeId,
        });

        return { ok: true, data: updated };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to update resume builder resume",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .post("/resume-builder/resumes/:resumeId/duplicate", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { resumeId } = resumeIdParamSchema.parse(ctx.params);
        const parsed = duplicateResumeBodySchema.parse(ctx.body);
        const duplicatedResume = await repository.duplicateResume(
          ctx.userId,
          resumeId,
          parsed.duplicatedAt.trim(),
        );

        if (!duplicatedResume) {
          ctx.set.status = 404;
          return notFoundError("Resume builder resume");
        }

        ctx.set.status = 201;
        return { ok: true, data: duplicatedResume };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to duplicate resume builder resume",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .delete("/resume-builder/resumes/:resumeId", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { resumeId } = resumeIdParamSchema.parse(ctx.params);
        const deleted = await repository.deleteResume(ctx.userId, resumeId);

        if (!deleted) {
          ctx.set.status = 404;
          return notFoundError("Resume builder resume");
        }

        return { ok: true };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to delete resume builder resume",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .patch("/resume-builder/resumes/:resumeId/status", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { resumeId } = resumeIdParamSchema.parse(ctx.params);
        const parsed = updateResumeStatusBodySchema.parse(ctx.body);
        const updated = await repository.updateResumeStatus(
          ctx.userId,
          resumeId,
          parsed.status,
        );

        if (!updated) {
          ctx.set.status = 404;
          return notFoundError("Resume builder resume");
        }

        return { ok: true, data: updated };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to update resume builder status",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .patch("/resume-builder/resumes/:resumeId/visibility", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { resumeId } = resumeIdParamSchema.parse(ctx.params);
        const parsed = updateResumeVisibilityBodySchema.parse(ctx.body);
        const updated = await repository.updateResumeVisibility(
          ctx.userId,
          resumeId,
          parsed.visibility,
        );

        if (!updated) {
          ctx.set.status = 404;
          return notFoundError("Resume builder resume");
        }

        return { ok: true, data: updated };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to update resume builder visibility",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    });
};
