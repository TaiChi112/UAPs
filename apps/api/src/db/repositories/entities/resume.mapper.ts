import {
  asAwardId,
  asCertificateId,
  asExperienceId,
  asProjectId,
  asSkillId,
  type SavedResume,
  type UpsertSavedResumeInput,
  type VaultData,
} from "@uaps/shared/resume-builder";

import type {
  Award,
  Certificate,
  Experience,
  Prisma,
  Project,
  ResumeAward,
  ResumeCertificate,
  ResumeExperience,
  ResumeProject,
  ResumeSkill,
} from "../../../generated/prisma/client";
import type { VaultBackendUserId } from "../vault-backend.types";
import {
  formatDuration,
  sanitizeIds,
  toBasicInfo,
  toSavedResume,
} from "../vault-backend.utils";

export const resumeCompositionInclude = {
  resumeBasic: true,
  resumeExperiences: true,
  resumeCertificates: true,
  resumeAwards: true,
  resumeProjects: true,
  resumeSkills: true,
  user: true,
} as const;

export const publicResumeInclude = {
  resumeBasic: true,
  user: true,
  resumeSkills: { include: { skill: true } },
  resumeProjects: { include: { project: true } },
  resumeExperiences: { include: { experience: true } },
  resumeCertificates: { include: { certificate: true } },
  resumeAwards: { include: { award: true } },
} as const;

export type PrismaResumeWithComposition = Prisma.ResumeGetPayload<{
  include: typeof resumeCompositionInclude;
}>;

export type PrismaPublicResumeRecord = Prisma.ResumeGetPayload<{
  include: typeof publicResumeInclude;
}>;

export const mapResumeRecord = (
  resume: PrismaResumeWithComposition,
): SavedResume =>
  toSavedResume({
    resumeId: resume.resumeId,
    title: resume.versionName,
    targetJobTitle: resume.targetJobTitle,
    targetCompany: resume.targetCompany,
    summary: resume.resumeBasic?.summary,
    status: resume.status,
    updatedAt: resume.updatedAt,
    projectIds: resume.resumeProjects.map(
      (project: ResumeProject) => project.projectId,
    ),
    skillIds: resume.resumeSkills.map((skill: ResumeSkill) => skill.skillId),
    experienceIds: resume.resumeExperiences.map(
      (experience: ResumeExperience) => experience.experienceId,
    ),
    certificateIds: resume.resumeCertificates.map(
      (certificate: ResumeCertificate) => certificate.certificateId,
    ),
    awardIds: resume.resumeAwards.map((award: ResumeAward) => award.awardId),
    visibility: resume.visibility,
    authorName: resume.user?.name,
    authorAvatarUrl: resume.user?.avatarUrl || undefined,
    sectionOrder: resume.sectionOrder,
  });

export const mapPublicResumeRecord = (
  resume: PrismaPublicResumeRecord,
): SavedResume => {
  const savedResume = mapResumeRecord(resume);

  const redactedVault: VaultData = {
    basicInfo: toBasicInfo({
      name: resume.resumeBasic?.fullName ?? resume.user?.name ?? "",
      email: "",
      phone: "",
      linkedin:
        resume.resumeBasic?.linkedinUrl ?? resume.user?.githubUrl ?? "",
    }),
    skills: resume.resumeSkills.map(({ skill }) => ({
      id: asSkillId(skill.skillId),
      name: skill.name,
      category: skill.category,
    })),
    projects: resume.resumeProjects.map(({ project }) => ({
      id: asProjectId(project.projectId),
      title: project.title,
      duration: formatDuration(project.startDate, project.endDate),
      description: project.description ?? "",
      projectUrl: project.projectUrl ?? undefined,
    })),
    experience: resume.resumeExperiences.map(({ experience }) => ({
      id: asExperienceId(experience.experienceId),
      company: experience.organization,
      role: experience.role,
      duration: formatDuration(experience.startDate, experience.endDate),
      responsibilities: experience.achievement ?? experience.description ?? "",
    })),
    certificates: resume.resumeCertificates.map(({ certificate }) => ({
      id: asCertificateId(certificate.certificateId),
      name: certificate.name,
      year: certificate.year ?? "",
    })),
    awards: resume.resumeAwards.map(({ award }) => ({
      id: asAwardId(award.awardId),
      name: award.name,
      desc: award.description ?? "",
    })),
  };

  return {
    ...savedResume,
    vaultData: redactedVault,
  };
};

export const replaceResumeComposition = async (
  tx: Prisma.TransactionClient,
  userId: VaultBackendUserId,
  resumeId: string,
  config: UpsertSavedResumeInput["config"],
) => {
  await Promise.all([
    tx.resumeAward.deleteMany({ where: { resumeId } }),
    tx.resumeCertificate.deleteMany({ where: { resumeId } }),
    tx.resumeProject.deleteMany({ where: { resumeId } }),
    tx.resumeSkill.deleteMany({ where: { resumeId } }),
    tx.resumeExperience.deleteMany({ where: { resumeId } }),
  ]);

  const projectIds = sanitizeIds(config.selectedProjects.map(String));
  const skillIds = sanitizeIds(config.selectedSkills.map(String));
  const experienceIds = sanitizeIds(config.selectedExperience.map(String));
  const certificateIds = sanitizeIds(config.selectedCerts.map(String));
  const awardIds = sanitizeIds(config.selectedAwards.map(String));

  const [
    ownedProjects,
    ownedSkills,
    ownedExperiences,
    ownedCertificates,
    ownedAwards,
  ] = await Promise.all([
    projectIds.length > 0
      ? tx.project.findMany({
          where: { userId, projectId: { in: projectIds } },
          select: { projectId: true },
        })
      : Promise.resolve([]),
    skillIds.length > 0
      ? tx.userSkill.findMany({
          where: { userId, skillId: { in: skillIds } },
          select: { skillId: true },
        })
      : Promise.resolve([]),
    experienceIds.length > 0
      ? tx.experience.findMany({
          where: { userId, experienceId: { in: experienceIds } },
          select: { experienceId: true },
        })
      : Promise.resolve([]),
    certificateIds.length > 0
      ? tx.certificate.findMany({
          where: { userId, certificateId: { in: certificateIds } },
          select: { certificateId: true },
        })
      : Promise.resolve([]),
    awardIds.length > 0
      ? tx.award.findMany({
          where: { userId, awardId: { in: awardIds } },
          select: { awardId: true },
        })
      : Promise.resolve([]),
  ]);

  await Promise.all([
    ownedProjects.length > 0
      ? tx.resumeProject.createMany({
          data: ownedProjects.map((item: Pick<Project, "projectId">) => ({
            resumeId,
            projectId: item.projectId,
          })),
        })
      : Promise.resolve(),
    ownedSkills.length > 0
      ? tx.resumeSkill.createMany({
          data: ownedSkills.map((item: { skillId: string }) => ({
            resumeId,
            skillId: item.skillId,
          })),
        })
      : Promise.resolve(),
    ownedExperiences.length > 0
      ? tx.resumeExperience.createMany({
          data: ownedExperiences.map(
            (item: Pick<Experience, "experienceId">) => ({
              resumeId,
              experienceId: item.experienceId,
            }),
          ),
        })
      : Promise.resolve(),
    ownedCertificates.length > 0
      ? tx.resumeCertificate.createMany({
          data: ownedCertificates.map(
            (item: Pick<Certificate, "certificateId">) => ({
              resumeId,
              certificateId: item.certificateId,
            }),
          ),
        })
      : Promise.resolve(),
    ownedAwards.length > 0
      ? tx.resumeAward.createMany({
          data: ownedAwards.map((item: Pick<Award, "awardId">) => ({
            resumeId,
            awardId: item.awardId,
          })),
        })
      : Promise.resolve(),
  ]);
};
