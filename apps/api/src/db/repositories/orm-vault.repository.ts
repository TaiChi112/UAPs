import type {
  CreateSkillInput,
  FeatureResumeStatus,
  NewAwardDraft,
  NewCertificateDraft,
  NewExperienceDraft,
  NewProjectDraft,
  ResumeId,
  SavedResume,
  UpsertSavedResumeInput,
  VaultAward,
  VaultCertificate,
  VaultData,
  VaultExperience,
  VaultProject,
  VaultSkill,
} from "@uaps/shared/resume-builder";

import { prisma } from "../prisma";

import { AwardRepository } from "./entities/award.repository";
import { CertificateRepository } from "./entities/certificate.repository";
import { ExperienceRepository } from "./entities/experience.repository";
import { ProjectRepository } from "./entities/project.repository";
import { ResumeRepository } from "./entities/resume.repository";
import { SkillRepository } from "./entities/skill.repository";
import { RepositoryNotFoundError } from "./repository-errors";
import type {
  ExportableResumeBundle,
  IVaultBackendRepository,
  VaultBackendSnapshot,
  VaultBackendUserId,
} from "./vault-backend.types";
import { emptyVaultCollections, toBasicInfo } from "./vault-backend.utils";

export class OrmVaultRepository implements IVaultBackendRepository {
  private readonly skills = new SkillRepository();
  private readonly projects = new ProjectRepository();
  private readonly experiences = new ExperienceRepository();
  private readonly certificates = new CertificateRepository();
  private readonly awards = new AwardRepository();
  private readonly resumes = new ResumeRepository();

  async loadSnapshot(userId: VaultBackendUserId): Promise<VaultBackendSnapshot> {
    const [vault, savedResumes] = await Promise.all([
      this.loadVaultData(userId),
      this.loadSavedResumes(userId),
    ]);

    return {
      vault,
      savedResumes,
    };
  }

  async loadVaultData(userId: VaultBackendUserId): Promise<VaultData> {
    const [user, skills, projects, experience, certificates, awards] =
      await Promise.all([
        prisma.user.findUnique({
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
        }),
        this.skills.listByUser(userId),
        this.projects.listByUser(userId),
        this.experiences.listByUser(userId),
        this.certificates.listByUser(userId),
        this.awards.listByUser(userId),
      ]);

    if (!user) {
      throw new RepositoryNotFoundError("User profile");
    }

    const latestResumeBasic = user.resumes[0]?.resumeBasic;

    return {
      basicInfo: toBasicInfo({
        name: latestResumeBasic?.fullName ?? user.name,
        email: latestResumeBasic?.email ?? user.email,
        phone: latestResumeBasic?.phone ?? "",
        linkedin: latestResumeBasic?.linkedinUrl ?? user.githubUrl ?? "",
      }),
      skills,
      projects,
      experience,
      certificates:
        certificates.length > 0
          ? certificates
          : emptyVaultCollections().certificates,
      awards: awards.length > 0 ? awards : emptyVaultCollections().awards,
    };
  }

  loadSavedResumes(userId: VaultBackendUserId): Promise<SavedResume[]> {
    return this.resumes.listByUser(userId);
  }

  getSavedResumeById(
    userId: VaultBackendUserId,
    resumeId: ResumeId,
  ): Promise<SavedResume | null> {
    return this.resumes.getById(userId, resumeId);
  }

  getExportableResume(
    requesterUserId: VaultBackendUserId,
    resumeId: ResumeId,
  ): Promise<ExportableResumeBundle | null> {
    return this.resumes.getExportable(requesterUserId, resumeId, (ownerId) =>
      this.loadVaultData(ownerId),
    );
  }

  createSkill(
    userId: VaultBackendUserId,
    input: CreateSkillInput,
  ): Promise<VaultSkill> {
    return this.skills.create(userId, input);
  }

  updateSkill(
    userId: VaultBackendUserId,
    skillId: string,
    input: CreateSkillInput,
  ): Promise<VaultSkill> {
    return this.skills.update(userId, skillId, input);
  }

  deleteSkill(userId: VaultBackendUserId, skillId: string): Promise<boolean> {
    return this.skills.delete(userId, skillId);
  }

  createProject(
    userId: VaultBackendUserId,
    input: NewProjectDraft,
  ): Promise<VaultProject> {
    return this.projects.create(userId, input);
  }

  updateProject(
    userId: VaultBackendUserId,
    projectId: string,
    input: NewProjectDraft,
  ): Promise<VaultProject> {
    return this.projects.update(userId, projectId, input);
  }

  deleteProject(
    userId: VaultBackendUserId,
    projectId: string,
  ): Promise<boolean> {
    return this.projects.delete(userId, projectId);
  }

  createExperience(
    userId: VaultBackendUserId,
    input: NewExperienceDraft,
  ): Promise<VaultExperience> {
    return this.experiences.create(userId, input);
  }

  updateExperience(
    userId: VaultBackendUserId,
    experienceId: string,
    input: NewExperienceDraft,
  ): Promise<VaultExperience> {
    return this.experiences.update(userId, experienceId, input);
  }

  deleteExperience(
    userId: VaultBackendUserId,
    experienceId: string,
  ): Promise<boolean> {
    return this.experiences.delete(userId, experienceId);
  }

  createCertificate(
    userId: VaultBackendUserId,
    input: NewCertificateDraft,
  ): Promise<VaultCertificate> {
    return this.certificates.create(userId, input);
  }

  updateCertificate(
    userId: VaultBackendUserId,
    certificateId: string,
    input: NewCertificateDraft,
  ): Promise<VaultCertificate> {
    return this.certificates.update(userId, certificateId, input);
  }

  deleteCertificate(
    userId: VaultBackendUserId,
    certificateId: string,
  ): Promise<boolean> {
    return this.certificates.delete(userId, certificateId);
  }

  createAward(
    userId: VaultBackendUserId,
    input: NewAwardDraft,
  ): Promise<VaultAward> {
    return this.awards.create(userId, input);
  }

  updateAward(
    userId: VaultBackendUserId,
    awardId: string,
    input: NewAwardDraft,
  ): Promise<VaultAward> {
    return this.awards.update(userId, awardId, input);
  }

  deleteAward(userId: VaultBackendUserId, awardId: string): Promise<boolean> {
    return this.awards.delete(userId, awardId);
  }

  saveResume(
    userId: VaultBackendUserId,
    input: UpsertSavedResumeInput,
  ): Promise<SavedResume> {
    return this.resumes.save(userId, input);
  }

  duplicateResume(
    userId: VaultBackendUserId,
    resumeId: ResumeId,
    duplicatedAt: string,
  ): Promise<SavedResume | null> {
    return this.resumes.duplicate(userId, resumeId, duplicatedAt);
  }

  deleteResume(
    userId: VaultBackendUserId,
    resumeId: ResumeId,
  ): Promise<boolean> {
    return this.resumes.delete(userId, resumeId);
  }

  updateResumeStatus(
    userId: VaultBackendUserId,
    resumeId: ResumeId,
    status: FeatureResumeStatus,
  ): Promise<SavedResume | null> {
    return this.resumes.updateStatus(userId, resumeId, status);
  }

  getPublicResumes(): Promise<SavedResume[]> {
    return this.resumes.listPublic();
  }

  updateResumeVisibility(
    userId: VaultBackendUserId,
    resumeId: ResumeId,
    visibility: string,
  ): Promise<SavedResume | null> {
    return this.resumes.updateVisibility(userId, resumeId, visibility);
  }
}
