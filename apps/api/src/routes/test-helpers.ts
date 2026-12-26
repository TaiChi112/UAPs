import {
  asAwardId,
  asCertificateId,
  asExperienceId,
  asProjectId,
  asResumeId,
  asSkillId,
  type VaultData,
} from "@uaps/shared/resume-builder";

import { RepositoryNotFoundError } from "../db/repositories/repository-errors";
import type { IVaultBackendRepository } from "../db/repositories/vault-backend.types";

export const TEST_UUID = "11111111-1111-4111-8111-111111111111";
export const TEST_USER_ID = "22222222-2222-4222-8222-222222222222";

export const emptyVault: VaultData = {
  basicInfo: {
    name: "Test Engineer",
    email: "tester@uaps.local",
    phone: "+66 80 000 0000",
    linkedin: "https://linkedin.com/in/tester",
  },
  skills: [],
  projects: [],
  experience: [],
  certificates: [],
  awards: [],
};

export const createStubRepository = (
  overrides: Partial<IVaultBackendRepository> = {},
): IVaultBackendRepository => ({
  loadSnapshot: async () => ({ vault: emptyVault, savedResumes: [] }),
  loadVaultData: async () => emptyVault,
  loadSavedResumes: async () => [],
  getSavedResumeById: async () => null,
  getExportableResume: async () => null,
  createSkill: async (_uid, input) => ({
    id: asSkillId(TEST_UUID),
    name: input.name,
    category: input.category,
  }),
  updateSkill: async () => {
    throw new RepositoryNotFoundError("Resume builder skill");
  },
  deleteSkill: async () => false,
  createProject: async (_uid, input) => ({
    id: asProjectId(TEST_UUID),
    title: input.title,
    duration: "",
    description: input.description,
    projectUrl: input.projectUrl,
  }),
  updateProject: async () => {
    throw new RepositoryNotFoundError("Resume builder project");
  },
  deleteProject: async () => false,
  createExperience: async (_uid, input) => ({
    id: asExperienceId(TEST_UUID),
    company: input.company,
    role: input.role,
    duration: "",
    responsibilities: input.responsibilities,
  }),
  updateExperience: async () => {
    throw new RepositoryNotFoundError("Resume builder experience");
  },
  deleteExperience: async () => false,
  createCertificate: async (_uid, input) => ({
    id: asCertificateId(TEST_UUID),
    name: input.name,
    year: input.year,
  }),
  updateCertificate: async () => {
    throw new RepositoryNotFoundError("Resume builder certificate");
  },
  deleteCertificate: async () => false,
  createAward: async (_uid, input) => ({
    id: asAwardId(TEST_UUID),
    name: input.name,
    desc: input.desc,
  }),
  updateAward: async () => {
    throw new RepositoryNotFoundError("Resume builder award");
  },
  deleteAward: async () => false,
  saveResume: async (_uid, input) => ({
    id: asResumeId(TEST_UUID),
    title: input.title,
    date: input.date,
    status: input.status,
    visibility: "private",
    config: input.config,
  }),
  duplicateResume: async () => null,
  deleteResume: async () => false,
  updateResumeStatus: async () => null,
  getPublicResumes: async () => [],
  updateResumeVisibility: async () => null,
  ...overrides,
});
