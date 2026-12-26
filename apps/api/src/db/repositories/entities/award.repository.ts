import {
  asAwardId,
  type NewAwardDraft,
  type VaultAward,
} from "@uaps/shared/resume-builder";

import type { Award } from "../../../generated/prisma/client";
import { prisma } from "../../prisma";
import { RepositoryNotFoundError } from "../repository-errors";
import type { VaultBackendUserId } from "../vault-backend.types";

const mapAward = (award: Award): VaultAward => ({
  id: asAwardId(award.awardId),
  name: award.name,
  desc: award.description ?? "",
});

export class AwardRepository {
  async listByUser(userId: VaultBackendUserId): Promise<VaultAward[]> {
    const awards = await prisma.award.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
    });

    return awards.map(mapAward);
  }

  async create(
    userId: VaultBackendUserId,
    input: NewAwardDraft,
  ): Promise<VaultAward> {
    const award = await prisma.award.create({
      data: {
        userId,
        name: input.name.trim(),
        description: input.desc.trim(),
      },
    });

    return mapAward(award);
  }

  async update(
    userId: VaultBackendUserId,
    awardId: string,
    input: NewAwardDraft,
  ): Promise<VaultAward> {
    const existing = await prisma.award.findFirst({
      where: { awardId, userId },
      select: { awardId: true },
    });

    if (!existing) {
      throw new RepositoryNotFoundError("Resume builder award");
    }

    const award = await prisma.award.update({
      where: { awardId: existing.awardId },
      data: {
        name: input.name.trim(),
        description: input.desc.trim(),
      },
    });

    return mapAward(award);
  }

  async delete(userId: VaultBackendUserId, awardId: string): Promise<boolean> {
    const deleted = await prisma.award.deleteMany({
      where: {
        awardId,
        userId,
      },
    });

    return deleted.count > 0;
  }
}
