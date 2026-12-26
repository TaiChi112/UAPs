import {
  asExperienceId,
  type NewExperienceDraft,
  type VaultExperience,
} from "@uaps/shared/resume-builder";

import type { Experience } from "../../../generated/prisma/client";
import { prisma } from "../../prisma";
import { RepositoryNotFoundError } from "../repository-errors";
import type { VaultBackendUserId } from "../vault-backend.types";
import { formatDuration, parseSafeDate } from "../vault-backend.utils";

const mapExperience = (experience: Experience): VaultExperience => ({
  id: asExperienceId(experience.experienceId),
  company: experience.organization,
  role: experience.role,
  duration: formatDuration(experience.startDate, experience.endDate),
  responsibilities: experience.achievement ?? experience.description ?? "",
});

export class ExperienceRepository {
  async listByUser(userId: VaultBackendUserId): Promise<VaultExperience[]> {
    const experiences = await prisma.experience.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
    });

    return experiences.map(mapExperience);
  }

  async create(
    userId: VaultBackendUserId,
    input: NewExperienceDraft,
  ): Promise<VaultExperience> {
    const experience = await prisma.experience.create({
      data: {
        userId,
        organization: input.company.trim(),
        role: input.role.trim(),
        startDate: parseSafeDate(input.startDate),
        endDate: parseSafeDate(input.endDate),
        description: input.responsibilities.trim(),
      },
    });

    return mapExperience(experience);
  }

  async update(
    userId: VaultBackendUserId,
    experienceId: string,
    input: NewExperienceDraft,
  ): Promise<VaultExperience> {
    const existing = await prisma.experience.findFirst({
      where: { experienceId, userId },
      select: { experienceId: true },
    });

    if (!existing) {
      throw new RepositoryNotFoundError("Resume builder experience");
    }

    const experience = await prisma.experience.update({
      where: { experienceId: existing.experienceId },
      data: {
        organization: input.company.trim(),
        role: input.role.trim(),
        startDate: parseSafeDate(input.startDate),
        endDate: parseSafeDate(input.endDate),
        description: input.responsibilities.trim(),
      },
    });

    return mapExperience(experience);
  }

  async delete(
    userId: VaultBackendUserId,
    experienceId: string,
  ): Promise<boolean> {
    const deleted = await prisma.experience.deleteMany({
      where: {
        experienceId,
        userId,
      },
    });

    return deleted.count > 0;
  }
}
