import { Elysia } from "elysia";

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
  awardIdParamSchema,
  certificateIdParamSchema,
  createSkillInputSchema,
  experienceIdParamSchema,
  newAwardDraftSchema,
  newCertificateDraftSchema,
  newExperienceDraftSchema,
  newProjectDraftSchema,
  projectIdParamSchema,
  skillIdParamSchema,
} from "./resume-builder.schemas";
import {
  createSessionContextPlugin,
  type SessionResolver,
} from "./session-context";

export type VaultRoutesDependencies = {
  repository?: IVaultBackendRepository;
  resolveSession?: SessionResolver;
};

export const createVaultRoutes = (deps: VaultRoutesDependencies = {}) => {
  const repository = deps.repository ?? vaultBackendRepository;
  const sessionPlugin = createSessionContextPlugin(deps.resolveSession);

  return new Elysia({ name: "uaps-vault-routes" })
    .use(sessionPlugin)
    .get("/resume-builder/snapshot", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const snapshot = await repository.loadSnapshot(ctx.userId);
        return { ok: true, data: snapshot };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to load resume builder snapshot",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .post("/resume-builder/skills", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const parsed = createSkillInputSchema.parse(ctx.body);
        const created = await repository.createSkill(ctx.userId, parsed);
        ctx.set.status = 201;
        return { ok: true, data: created };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to create resume builder skill",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .put("/resume-builder/skills/:skillId", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { skillId } = skillIdParamSchema.parse(ctx.params);
        const parsed = createSkillInputSchema.parse(ctx.body);
        const updated = await repository.updateSkill(
          ctx.userId,
          skillId,
          parsed,
        );
        return { ok: true, data: updated };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to update resume builder skill",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .delete("/resume-builder/skills/:skillId", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { skillId } = skillIdParamSchema.parse(ctx.params);
        const deleted = await repository.deleteSkill(ctx.userId, skillId);
        if (!deleted) {
          ctx.set.status = 404;
          return notFoundError("Resume builder skill");
        }
        return { ok: true };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to delete resume builder skill",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .post("/resume-builder/projects", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const parsed = newProjectDraftSchema.parse(ctx.body);
        const created = await repository.createProject(ctx.userId, parsed);
        ctx.set.status = 201;
        return { ok: true, data: created };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to create resume builder project",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .put("/resume-builder/projects/:projectId", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { projectId } = projectIdParamSchema.parse(ctx.params);
        const parsed = newProjectDraftSchema.parse(ctx.body);
        const updated = await repository.updateProject(
          ctx.userId,
          projectId,
          parsed,
        );
        return { ok: true, data: updated };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to update resume builder project",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .delete("/resume-builder/projects/:projectId", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { projectId } = projectIdParamSchema.parse(ctx.params);
        const deleted = await repository.deleteProject(ctx.userId, projectId);
        if (!deleted) {
          ctx.set.status = 404;
          return notFoundError("Resume builder project");
        }
        return { ok: true };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to delete resume builder project",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .post("/resume-builder/experiences", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const parsed = newExperienceDraftSchema.parse(ctx.body);
        const created = await repository.createExperience(ctx.userId, parsed);
        ctx.set.status = 201;
        return { ok: true, data: created };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to create resume builder experience",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .put("/resume-builder/experiences/:experienceId", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { experienceId } = experienceIdParamSchema.parse(ctx.params);
        const parsed = newExperienceDraftSchema.parse(ctx.body);
        const updated = await repository.updateExperience(
          ctx.userId,
          experienceId,
          parsed,
        );
        return { ok: true, data: updated };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to update resume builder experience",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .delete("/resume-builder/experiences/:experienceId", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { experienceId } = experienceIdParamSchema.parse(ctx.params);
        const deleted = await repository.deleteExperience(
          ctx.userId,
          experienceId,
        );
        if (!deleted) {
          ctx.set.status = 404;
          return notFoundError("Resume builder experience");
        }
        return { ok: true };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to delete resume builder experience",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .post("/resume-builder/certificates", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const parsed = newCertificateDraftSchema.parse(ctx.body);
        const created = await repository.createCertificate(ctx.userId, parsed);
        ctx.set.status = 201;
        return { ok: true, data: created };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to create resume builder certificate",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .put("/resume-builder/certificates/:certificateId", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { certificateId } = certificateIdParamSchema.parse(ctx.params);
        const parsed = newCertificateDraftSchema.parse(ctx.body);
        const updated = await repository.updateCertificate(
          ctx.userId,
          certificateId,
          parsed,
        );
        return { ok: true, data: updated };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to update resume builder certificate",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .delete("/resume-builder/certificates/:certificateId", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { certificateId } = certificateIdParamSchema.parse(ctx.params);
        const deleted = await repository.deleteCertificate(
          ctx.userId,
          certificateId,
        );
        if (!deleted) {
          ctx.set.status = 404;
          return notFoundError("Resume builder certificate");
        }
        return { ok: true };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to delete resume builder certificate",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .post("/resume-builder/awards", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const parsed = newAwardDraftSchema.parse(ctx.body);
        const created = await repository.createAward(ctx.userId, parsed);
        ctx.set.status = 201;
        return { ok: true, data: created };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to create resume builder award",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .put("/resume-builder/awards/:awardId", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { awardId } = awardIdParamSchema.parse(ctx.params);
        const parsed = newAwardDraftSchema.parse(ctx.body);
        const updated = await repository.updateAward(
          ctx.userId,
          awardId,
          parsed,
        );
        return { ok: true, data: updated };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to update resume builder award",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .delete("/resume-builder/awards/:awardId", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { awardId } = awardIdParamSchema.parse(ctx.params);
        const deleted = await repository.deleteAward(ctx.userId, awardId);
        if (!deleted) {
          ctx.set.status = 404;
          return notFoundError("Resume builder award");
        }
        return { ok: true };
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to delete resume builder award",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    });
};
