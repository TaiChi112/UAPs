import {
  asResumeId,
  type FeatureResumeStatus,
  type ResumeId,
  type SavedResume,
  type UpsertSavedResumeInput,
  type VaultData,
} from "@uaps/shared/resume-builder";

import type { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../prisma";
import { RepositoryNotFoundError } from "../repository-errors";
import type {
  ExportableResumeBundle,
  VaultBackendUserId,
} from "../vault-backend.types";
import {
  DEFAULT_SECTION_ORDER,
  toPersistedResumeStatus,
} from "../vault-backend.utils";

import {
  mapPublicResumeRecord,
  mapResumeRecord,
  publicResumeInclude,
  replaceResumeComposition,
  resumeCompositionInclude,
} from "./resume.mapper";

export {
  mapPublicResumeRecord,
  type PrismaPublicResumeRecord,
} from "./resume.mapper";

export class ResumeRepository {
  async listByUser(userId: VaultBackendUserId): Promise<SavedResume[]> {
    const resumes = await prisma.resume.findMany({
      where: { userId },
      include: resumeCompositionInclude,
      orderBy: {
        updatedAt: "desc",
      },
    });

    return resumes.map(mapResumeRecord);
  }

  async getById(
    userId: VaultBackendUserId,
    resumeId: ResumeId,
  ): Promise<SavedResume | null> {
    const resume = await prisma.resume.findFirst({
      where: {
        userId,
        resumeId: String(resumeId),
      },
      include: resumeCompositionInclude,
    });

    return resume ? mapResumeRecord(resume) : null;
  }

  async getExportable(
    requesterUserId: VaultBackendUserId,
    resumeId: ResumeId,
    loadVaultData: (userId: VaultBackendUserId) => Promise<VaultData>,
  ): Promise<ExportableResumeBundle | null> {
    const resume = await prisma.resume.findUnique({
      where: { resumeId: String(resumeId) },
      include: resumeCompositionInclude,
    });

    if (
      !resume ||
      (resume.userId !== requesterUserId && resume.visibility !== "public")
    ) {
      return null;
    }

    const savedResume = mapResumeRecord(resume);
    const ownerVault = await loadVaultData(resume.userId);
    const isOwner = resume.userId === requesterUserId;

    return {
      resume: savedResume,
      vault: isOwner
        ? ownerVault
        : {
            ...ownerVault,
            basicInfo: {
              ...ownerVault.basicInfo,
              email: "",
              phone: "",
            },
          },
    };
  }

  async save(
    userId: VaultBackendUserId,
    input: UpsertSavedResumeInput,
  ): Promise<SavedResume> {
    const savedResumeId = await prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const user = await tx.user.findUnique({
          where: { userId },
          include: {
            resumes: {
              orderBy: { updatedAt: "desc" },
              take: 1,
              include: {
                resumeBasic: true,
              },
            },
          },
        });

        if (!user) {
          throw new RepositoryNotFoundError("User profile");
        }

        const persistedStatus = toPersistedResumeStatus(input.status);
        const sectionOrder =
          input.config.sectionOrder && input.config.sectionOrder.length > 0
            ? input.config.sectionOrder
            : [...DEFAULT_SECTION_ORDER];

        const savedResume = input.resumeId
          ? await (async () => {
              const existing = await tx.resume.findFirst({
                where: {
                  userId,
                  resumeId: String(input.resumeId),
                },
                select: {
                  resumeId: true,
                },
              });

              if (!existing) {
                throw new RepositoryNotFoundError("Resume builder resume");
              }

              return tx.resume.update({
                where: { resumeId: existing.resumeId },
                data: {
                  versionName: input.title,
                  targetJobTitle: input.config.targetRole || null,
                  targetCompany: input.config.targetCompany || null,
                  status: persistedStatus,
                  sectionOrder,
                },
              });
            })()
          : await tx.resume.create({
              data: {
                versionName: input.title,
                targetJobTitle: input.config.targetRole || null,
                targetCompany: input.config.targetCompany || null,
                userId,
                visibility: "private",
                isActive: false,
                status: persistedStatus,
                sectionOrder,
              },
            });

        const latestBasic = user.resumes[0]?.resumeBasic;

        await tx.resumeBasic.upsert({
          where: { resumeId: savedResume.resumeId },
          update: {
            fullName: latestBasic?.fullName ?? user.name,
            email: latestBasic?.email ?? user.email,
            phone: latestBasic?.phone ?? null,
            linkedinUrl: latestBasic?.linkedinUrl ?? user.githubUrl,
            summary: input.config.summary || null,
          },
          create: {
            resumeId: savedResume.resumeId,
            fullName: latestBasic?.fullName ?? user.name,
            email: latestBasic?.email ?? user.email,
            phone: latestBasic?.phone ?? null,
            linkedinUrl: latestBasic?.linkedinUrl ?? user.githubUrl,
            summary: input.config.summary || null,
          },
        });

        await replaceResumeComposition(
          tx,
          userId,
          savedResume.resumeId,
          input.config,
        );

        return savedResume.resumeId;
      },
    );

    const savedResume = await this.getById(userId, asResumeId(savedResumeId));

    if (!savedResume) {
      throw new Error("Saved resume could not be reloaded");
    }

    return savedResume;
  }

  async duplicate(
    userId: VaultBackendUserId,
    resumeId: ResumeId,
    duplicatedAt: string,
  ): Promise<SavedResume | null> {
    const existingResume = await this.getById(userId, resumeId);
    if (!existingResume) {
      return null;
    }

    const duplicated = await this.save(userId, {
      title: `${existingResume.title} (Copy)`,
      date: duplicatedAt,
      status: "Draft",
      config: existingResume.config,
    });

    return {
      ...duplicated,
      date: duplicatedAt,
    };
  }

  async delete(
    userId: VaultBackendUserId,
    resumeId: ResumeId,
  ): Promise<boolean> {
    const deleted = await prisma.resume.deleteMany({
      where: {
        userId,
        resumeId: String(resumeId),
      },
    });

    return deleted.count > 0;
  }

  async updateStatus(
    userId: VaultBackendUserId,
    resumeId: ResumeId,
    status: FeatureResumeStatus,
  ): Promise<SavedResume | null> {
    const existingResume = await this.getById(userId, resumeId);
    if (!existingResume) {
      return null;
    }

    return this.save(userId, {
      resumeId,
      title: existingResume.title,
      date: existingResume.date,
      status,
      config: existingResume.config,
    });
  }

  async updateVisibility(
    userId: VaultBackendUserId,
    resumeId: ResumeId,
    visibility: string,
  ): Promise<SavedResume | null> {
    const updated = await prisma.resume.updateMany({
      where: {
        userId,
        resumeId: String(resumeId),
      },
      data: { visibility },
    });

    if (updated.count === 0) {
      return null;
    }

    return this.getById(userId, resumeId);
  }

  async listPublic(): Promise<SavedResume[]> {
    const resumes = await prisma.resume.findMany({
      where: { visibility: "public" },
      include: publicResumeInclude,
      orderBy: {
        updatedAt: "desc",
      },
      take: 50,
    });

    return resumes.map(mapPublicResumeRecord);
  }
}
