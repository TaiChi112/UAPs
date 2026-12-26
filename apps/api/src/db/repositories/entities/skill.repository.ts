import {
  asSkillId,
  type CreateSkillInput,
  type VaultSkill,
} from "@uaps/shared/resume-builder";

import type { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../prisma";
import { RepositoryNotFoundError } from "../repository-errors";
import type { VaultBackendUserId } from "../vault-backend.types";

type PrismaUserSkillWithSkill = Prisma.UserSkillGetPayload<{
  include: { skill: true };
}>;

export class SkillRepository {
  async listByUser(userId: VaultBackendUserId): Promise<VaultSkill[]> {
    const userSkills = await prisma.userSkill.findMany({
      where: { userId },
      include: { skill: true },
      orderBy: {
        skill: {
          name: "asc",
        },
      },
    });

    return userSkills.map((userSkill: PrismaUserSkillWithSkill) => ({
      id: asSkillId(userSkill.skillId),
      name: userSkill.skill.name,
      category: userSkill.skill.category,
    }));
  }

  async create(
    userId: VaultBackendUserId,
    input: CreateSkillInput,
  ): Promise<VaultSkill> {
    const skill = await prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const upsertedSkill = await tx.skill.upsert({
          where: {
            name: input.name.trim(),
          },
          update: {
            category: input.category.trim(),
          },
          create: {
            name: input.name.trim(),
            category: input.category.trim(),
          },
        });

        await tx.userSkill.upsert({
          where: {
            userId_skillId: {
              userId,
              skillId: upsertedSkill.skillId,
            },
          },
          update: {},
          create: {
            userId,
            skillId: upsertedSkill.skillId,
            proficiencyLevel: "Intermediate",
          },
        });

        return upsertedSkill;
      },
    );

    return {
      id: asSkillId(skill.skillId),
      name: skill.name,
      category: skill.category,
    };
  }

  async update(
    userId: VaultBackendUserId,
    skillId: string,
    input: CreateSkillInput,
  ): Promise<VaultSkill> {
    const updatedSkill = await prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const existingUserSkill = await tx.userSkill.findUnique({
          where: {
            userId_skillId: {
              userId,
              skillId,
            },
          },
        });

        if (!existingUserSkill) {
          throw new RepositoryNotFoundError("Resume builder skill");
        }

        const nextSkill = await tx.skill.upsert({
          where: { name: input.name.trim() },
          update: { category: input.category.trim() },
          create: { name: input.name.trim(), category: input.category.trim() },
        });

        if (nextSkill.skillId !== skillId) {
          await tx.userSkill.delete({
            where: {
              userId_skillId: { userId, skillId },
            },
          });

          await tx.userSkill.upsert({
            where: {
              userId_skillId: { userId, skillId: nextSkill.skillId },
            },
            update: {},
            create: {
              userId,
              skillId: nextSkill.skillId,
              proficiencyLevel: existingUserSkill.proficiencyLevel,
            },
          });
        }

        return nextSkill;
      },
    );

    return {
      id: asSkillId(updatedSkill.skillId),
      name: updatedSkill.name,
      category: updatedSkill.category,
    };
  }

  async delete(userId: VaultBackendUserId, skillId: string): Promise<boolean> {
    const deleted = await prisma.userSkill.deleteMany({
      where: {
        userId,
        skillId,
      },
    });

    return deleted.count > 0;
  }
}
