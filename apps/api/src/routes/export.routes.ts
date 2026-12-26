import { Elysia } from "elysia";

import {
  type IVaultBackendRepository,
  vaultBackendRepository,
} from "../db/index";
import {
  mapResumeBuilderExportPayload,
  renderResumeBuilderPdf,
} from "../resume-builder-export";

import {
  formatError,
  notFoundError,
  unauthorizedError,
} from "./http-errors";
import {
  previewExportRequestSchema,
  resumeIdParamSchema,
} from "./resume-builder.schemas";
import {
  createSessionContextPlugin,
  type SessionResolver,
} from "./session-context";

export type ExportRoutesDependencies = {
  repository?: IVaultBackendRepository;
  resolveSession?: SessionResolver;
};

export const createExportRoutes = (deps: ExportRoutesDependencies = {}) => {
  const repository = deps.repository ?? vaultBackendRepository;
  const sessionPlugin = createSessionContextPlugin(deps.resolveSession);

  return new Elysia({ name: "uaps-export-routes" })
    .use(sessionPlugin)
    .post("/resume-builder/export/preview", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const payload = previewExportRequestSchema.parse(ctx.body);
        const exportPayload = mapResumeBuilderExportPayload(
          payload.resume,
          payload.vault,
        );
        const pdfBytes = await renderResumeBuilderPdf(exportPayload);

        return new Response(pdfBytes, {
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="${exportPayload.fileName}.pdf"`,
            "Cache-Control": "no-store",
          },
        });
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to export resume builder PDF preview",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    })
    .get("/resume-builder/resumes/:resumeId/export", async (ctx) => {
      if (!ctx.userId) {
        ctx.set.status = 401;
        return unauthorizedError;
      }

      try {
        const { resumeId } = resumeIdParamSchema.parse(ctx.params);
        const exportable = await repository.getExportableResume(
          ctx.userId,
          resumeId,
        );

        if (!exportable) {
          ctx.set.status = 404;
          return notFoundError("Resume builder resume");
        }

        const exportPayload = mapResumeBuilderExportPayload(
          exportable.resume,
          exportable.vault,
        );
        const pdfBytes = await renderResumeBuilderPdf(exportPayload);

        return new Response(pdfBytes, {
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="${exportPayload.fileName}.pdf"`,
            "Cache-Control": "no-store",
          },
        });
      } catch (error) {
        const formatted = formatError(
          error,
          "Unable to export resume builder PDF",
        );
        ctx.set.status = formatted.status;
        return formatted.body;
      }
    });
};
