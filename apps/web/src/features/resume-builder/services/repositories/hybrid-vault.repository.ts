import type {
  AwardId,
  CertificateId,
  CreateSkillInput,
  ExperienceId,
  FeatureResumeStatus,
  NewAwardDraft,
  NewCertificateDraft,
  NewExperienceDraft,
  NewProjectDraft,
  ProjectId,
  ResumeBuilderSnapshot,
  ResumeId,
  SavedResume,
  SkillId,
  UpsertSavedResumeInput,
  VaultAward,
  VaultCertificate,
  VaultExperience,
  VaultProject,
  VaultRepository,
  VaultSkill,
} from "@uaps/shared/resume-builder";

import { ApiVaultRepository } from "./api-vault.repository";
import { MockVaultRepository } from "./mock-vault.repository";
import {
  cloneSavedResume,
  cloneSnapshot,
  cloneVaultData,
} from "./repository.utils";

export interface HybridVaultRepositoryOptions {
  apiRepository?: VaultRepository;
  fallbackRepository?: VaultRepository;
  demoMode?: boolean;
}

export class HybridVaultRepository implements VaultRepository {
  private readonly apiRepository: VaultRepository;
  private readonly fallbackRepository: VaultRepository;
  private readonly demoModeOverride?: boolean;

  constructor(options: HybridVaultRepositoryOptions = {}) {
    this.apiRepository = options.apiRepository ?? new ApiVaultRepository();
    this.fallbackRepository =
      options.fallbackRepository ?? new MockVaultRepository();
    this.demoModeOverride = options.demoMode;
  }

  private isDemoMode(): boolean {
    if (this.demoModeOverride !== undefined) {
      return this.demoModeOverride;
    }

    return process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  }

  private async executeWithOptionalDemoFallback<TResult>(
    operationName: string,
    apiAction: () => Promise<TResult>,
    fallbackAction: () => Promise<TResult>,
  ): Promise<TResult> {
    try {
      return await apiAction();
    } catch (error) {
      if (this.isDemoMode()) {
        console.warn(
          `UAPS [DEMO_MODE]: ${operationName} failed on API. Falling back to Mock.`,
          error,
        );
        return fallbackAction();
      }

      throw error;
    }
  }

  async loadSnapshot(): Promise<ResumeBuilderSnapshot> {
    return this.executeWithOptionalDemoFallback<ResumeBuilderSnapshot>(
      "loadSnapshot",
      async () => {
        const apiSnapshot = await this.apiRepository.loadSnapshot();
        return {
          source: "api",
          vault: cloneVaultData(apiSnapshot.vault),
          savedResumes: apiSnapshot.savedResumes.map(cloneSavedResume),
        };
      },
      async () => {
        const fallbackSnapshot = await this.fallbackRepository.loadSnapshot();
        return {
          ...cloneSnapshot(fallbackSnapshot),
          source: "mock",
        };
      },
    );
  }

  async createSkill(input: CreateSkillInput): Promise<VaultSkill> {
    return this.executeWithOptionalDemoFallback(
      "createSkill",
      () => this.apiRepository.createSkill(input),
      () => this.fallbackRepository.createSkill(input),
    );
  }

  async updateSkill(
    skillId: SkillId,
    input: CreateSkillInput,
  ): Promise<VaultSkill> {
    return this.executeWithOptionalDemoFallback(
      "updateSkill",
      () => this.apiRepository.updateSkill(skillId, input),
      () => this.fallbackRepository.updateSkill(skillId, input),
    );
  }

  async deleteSkill(skillId: SkillId): Promise<boolean> {
    return this.executeWithOptionalDemoFallback(
      "deleteSkill",
      () => this.apiRepository.deleteSkill(skillId),
      () => this.fallbackRepository.deleteSkill(skillId),
    );
  }

  async createProject(input: NewProjectDraft): Promise<VaultProject> {
    return this.executeWithOptionalDemoFallback(
      "createProject",
      () => this.apiRepository.createProject(input),
      () => this.fallbackRepository.createProject(input),
    );
  }

  async updateProject(
    projectId: ProjectId,
    input: NewProjectDraft,
  ): Promise<VaultProject> {
    return this.executeWithOptionalDemoFallback(
      "updateProject",
      () => this.apiRepository.updateProject(projectId, input),
      () => this.fallbackRepository.updateProject(projectId, input),
    );
  }

  async deleteProject(projectId: ProjectId): Promise<boolean> {
    return this.executeWithOptionalDemoFallback(
      "deleteProject",
      () => this.apiRepository.deleteProject(projectId),
      () => this.fallbackRepository.deleteProject(projectId),
    );
  }

  async createExperience(
    input: NewExperienceDraft,
  ): Promise<VaultExperience> {
    return this.executeWithOptionalDemoFallback(
      "createExperience",
      () => this.apiRepository.createExperience(input),
      () => this.fallbackRepository.createExperience(input),
    );
  }

  async updateExperience(
    id: ExperienceId,
    input: NewExperienceDraft,
  ): Promise<VaultExperience> {
    return this.executeWithOptionalDemoFallback(
      "updateExperience",
      () => this.apiRepository.updateExperience(id, input),
      () => this.fallbackRepository.updateExperience(id, input),
    );
  }

  async deleteExperience(id: ExperienceId): Promise<boolean> {
    return this.executeWithOptionalDemoFallback(
      "deleteExperience",
      () => this.apiRepository.deleteExperience(id),
      () => this.fallbackRepository.deleteExperience(id),
    );
  }

  async createCertificate(
    input: NewCertificateDraft,
  ): Promise<VaultCertificate> {
    return this.executeWithOptionalDemoFallback(
      "createCertificate",
      () => this.apiRepository.createCertificate(input),
      () => this.fallbackRepository.createCertificate(input),
    );
  }

  async updateCertificate(
    id: CertificateId,
    input: NewCertificateDraft,
  ): Promise<VaultCertificate> {
    return this.executeWithOptionalDemoFallback(
      "updateCertificate",
      () => this.apiRepository.updateCertificate(id, input),
      () => this.fallbackRepository.updateCertificate(id, input),
    );
  }

  async deleteCertificate(id: CertificateId): Promise<boolean> {
    return this.executeWithOptionalDemoFallback(
      "deleteCertificate",
      () => this.apiRepository.deleteCertificate(id),
      () => this.fallbackRepository.deleteCertificate(id),
    );
  }

  async createAward(input: NewAwardDraft): Promise<VaultAward> {
    return this.executeWithOptionalDemoFallback(
      "createAward",
      () => this.apiRepository.createAward(input),
      () => this.fallbackRepository.createAward(input),
    );
  }

  async updateAward(
    id: AwardId,
    input: NewAwardDraft,
  ): Promise<VaultAward> {
    return this.executeWithOptionalDemoFallback(
      "updateAward",
      () => this.apiRepository.updateAward(id, input),
      () => this.fallbackRepository.updateAward(id, input),
    );
  }

  async deleteAward(id: AwardId): Promise<boolean> {
    return this.executeWithOptionalDemoFallback(
      "deleteAward",
      () => this.apiRepository.deleteAward(id),
      () => this.fallbackRepository.deleteAward(id),
    );
  }

  async saveResume(input: UpsertSavedResumeInput): Promise<SavedResume> {
    return this.executeWithOptionalDemoFallback(
      "saveResume",
      () => this.apiRepository.saveResume(input),
      () => this.fallbackRepository.saveResume(input),
    );
  }

  async duplicateResume(
    resumeId: ResumeId,
    duplicatedAt: string,
  ): Promise<SavedResume | null> {
    return this.executeWithOptionalDemoFallback(
      "duplicateResume",
      () => this.apiRepository.duplicateResume(resumeId, duplicatedAt),
      () => this.fallbackRepository.duplicateResume(resumeId, duplicatedAt),
    );
  }

  async deleteResume(resumeId: ResumeId): Promise<boolean> {
    return this.executeWithOptionalDemoFallback(
      "deleteResume",
      () => this.apiRepository.deleteResume(resumeId),
      () => this.fallbackRepository.deleteResume(resumeId),
    );
  }

  async updateResumeStatus(
    resumeId: ResumeId,
    status: FeatureResumeStatus,
  ): Promise<SavedResume | null> {
    return this.executeWithOptionalDemoFallback(
      "updateResumeStatus",
      () => this.apiRepository.updateResumeStatus(resumeId, status),
      () => this.fallbackRepository.updateResumeStatus(resumeId, status),
    );
  }

  async updateResumeVisibility(
    resumeId: ResumeId,
    visibility: string,
  ): Promise<SavedResume | null> {
    return this.executeWithOptionalDemoFallback(
      "updateResumeVisibility",
      () => this.apiRepository.updateResumeVisibility(resumeId, visibility),
      () => this.fallbackRepository.updateResumeVisibility(resumeId, visibility),
    );
  }

  async getPublicResumes(): Promise<SavedResume[]> {
    return this.executeWithOptionalDemoFallback(
      "getPublicResumes",
      () => this.apiRepository.getPublicResumes(),
      () => this.fallbackRepository.getPublicResumes(),
    );
  }
}
