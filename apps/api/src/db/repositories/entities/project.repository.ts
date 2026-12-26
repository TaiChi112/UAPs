import {
  asProjectId,
  type NewProjectDraft,
  type VaultProject,
} from "@uaps/shared/resume-builder";

import type { Project } from "../../../generated/prisma/client";
import { prisma } from "../../prisma";
import { RepositoryNotFoundError } from "../repository-errors";
import type { VaultBackendUserId } from "../vault-backend.types";
import { formatDuration, parseSafeDate } from "../vault-backend.utils";

const mapProject = (project: Project): VaultProject => ({
  id: asProjectId(project.projectId),
  title: project.title,
  duration: formatDuration(project.startDate, project.endDate),
  description: project.description ?? "",
  projectUrl: project.projectUrl ?? undefined,
});

export class ProjectRepository {
  async listByUser(userId: VaultBackendUserId): Promise<VaultProject[]> {
    const projects = await prisma.project.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
    });

    return projects.map(mapProject);
  }

  async create(
    userId: VaultBackendUserId,
    input: NewProjectDraft,
  ): Promise<VaultProject> {
    const project = await prisma.project.create({
      data: {
        userId,
        title: input.title.trim(),
        description: input.description.trim(),
        startDate: parseSafeDate(input.startDate),
        endDate: parseSafeDate(input.endDate),
        projectUrl: input.projectUrl || null,
        status: "Completed",
        isActive: true,
      },
    });

    return mapProject(project);
  }

  async update(
    userId: VaultBackendUserId,
    projectId: string,
    input: NewProjectDraft,
  ): Promise<VaultProject> {
    const existing = await prisma.project.findFirst({
      where: { projectId, userId },
      select: { projectId: true },
    });

    if (!existing) {
      throw new RepositoryNotFoundError("Resume builder project");
    }

    const project = await prisma.project.update({
      where: { projectId: existing.projectId },
      data: {
        title: input.title.trim(),
        description: input.description.trim(),
        startDate: parseSafeDate(input.startDate),
        endDate: parseSafeDate(input.endDate),
        projectUrl: input.projectUrl || null,
      },
    });

    return mapProject(project);
  }

  async delete(
    userId: VaultBackendUserId,
    projectId: string,
  ): Promise<boolean> {
    const deleted = await prisma.project.deleteMany({
      where: {
        projectId,
        userId,
      },
    });

    return deleted.count > 0;
  }
}
