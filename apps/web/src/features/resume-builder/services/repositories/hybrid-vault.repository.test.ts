import {
  asExperienceId,
  asProjectId,
  asResumeId,
  asSkillId,
  type VaultRepository,
} from "@uaps/shared/resume-builder";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HybridVaultRepository } from "./hybrid-vault.repository";

import {
  INITIAL_SAVED_RESUMES,
  INITIAL_VAULT_DATA,
} from "@/features/resume-builder/constants/mock-seed";

const createFallbackRepository = (): VaultRepository => ({
  loadSnapshot: async () => ({
    source: "mock",
    vault: INITIAL_VAULT_DATA,
    savedResumes: INITIAL_SAVED_RESUMES,
  }),
  createSkill: async (input) => ({
    id: asSkillId("s-fallback"),
    name: input.name,
    category: input.category,
  }),
  createProject: async (input) => ({
    id: asProjectId("p-fallback"),
    title: input.title,
    duration: `${input.startDate} - ${input.endDate}`,
    projectUrl: input.projectUrl,
    description: input.description,
  }),
  saveResume: async (input) => ({
    id: input.resumeId ?? asResumeId("res-fallback"),
    title: input.title,
    date: input.date,
    status: input.status,
    visibility: input.visibility ?? "private",
    config: input.config,
  }),
  updateProject: async () => ({}) as never,
  deleteProject: async () => true,
  updateSkill: async () => ({}) as never,
  deleteSkill: async () => true,
  createExperience: async () => ({}) as never,
  updateExperience: async () => ({}) as never,
  deleteExperience: async () => true,
  createCertificate: async () => ({}) as never,
  updateCertificate: async () => ({}) as never,
  deleteCertificate: async () => true,
  createAward: async () => ({}) as never,
  updateAward: async () => ({}) as never,
  deleteAward: async () => true,
  duplicateResume: async () => null,
  updateResumeVisibility: async () => null,
  getPublicResumes: async () => [],
  deleteResume: async () => true,
  updateResumeStatus: async (resumeId, status) => ({
    ...INITIAL_SAVED_RESUMES[0],
    id: resumeId,
    status,
  }),
});

describe("HybridVaultRepository", () => {
  const originalDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE;

  afterEach(() => {
    if (originalDemoMode === undefined) {
      delete process.env.NEXT_PUBLIC_DEMO_MODE;
    } else {
      process.env.NEXT_PUBLIC_DEMO_MODE = originalDemoMode;
    }
    vi.restoreAllMocks();
  });

  it("returns authoritative API snapshot data without merging mock fallback items", async () => {
    const fallbackRepository = createFallbackRepository();
    const apiRepository: VaultRepository = {
      ...createFallbackRepository(),
      loadSnapshot: async () => ({
        source: "api",
        vault: {
          ...INITIAL_VAULT_DATA,
          skills: [
            {
              id: asSkillId("s-api"),
              name: "Kubernetes",
              category: "tools",
            },
          ],
          projects: [
            {
              id: asProjectId("p-api"),
              title: "Realtime Platform",
              duration: "2025 - Present",
              projectUrl: undefined,
              description: "Scaled event-driven APIs.",
            },
          ],
          experience: [
            {
              id: asExperienceId("e-api"),
              company: "Cloud Labs",
              role: "Platform Engineer",
              duration: "2025",
              responsibilities: "Built Kubernetes operators.",
            },
          ],
          certificates: [],
          awards: [],
        },
        savedResumes: [],
      }),
    };

    const repository = new HybridVaultRepository({
      apiRepository,
      fallbackRepository,
    });

    const snapshot = await repository.loadSnapshot();

    expect(snapshot.source).toBe("api");
    expect(snapshot.savedResumes).toEqual([]);
    expect(snapshot.vault.skills.map((skill) => skill.name)).toEqual([
      "Kubernetes",
    ]);
    expect(snapshot.vault.certificates).toEqual([]);
    expect(snapshot.vault.awards).toEqual([]);
  });

  it("fails loud and rethrows write failures by default instead of swallowing into mock", async () => {
    delete process.env.NEXT_PUBLIC_DEMO_MODE;

    const fallbackCreateSkill = vi.fn();
    const fallbackSaveResume = vi.fn();
    const fallbackRepository: VaultRepository = {
      ...createFallbackRepository(),
      createSkill: fallbackCreateSkill,
      saveResume: fallbackSaveResume,
    };

    const apiRepository: VaultRepository = {
      ...createFallbackRepository(),
      createSkill: async () => {
        throw new Error("Unauthorized (401)");
      },
      saveResume: async () => {
        throw new Error("Database write failed (500)");
      },
      deleteResume: async () => {
        throw new Error("Network failure");
      },
    };

    const repository = new HybridVaultRepository({
      apiRepository,
      fallbackRepository,
    });

    await expect(
      repository.createSkill({ name: "Docker Compose", category: "tools" }),
    ).rejects.toThrow("Unauthorized (401)");

    await expect(
      repository.saveResume({
        title: "Staff Engineer",
        date: "26 Dec 2026",
        status: "Draft",
        config: INITIAL_SAVED_RESUMES[0].config,
      }),
    ).rejects.toThrow("Database write failed (500)");

    await expect(
      repository.deleteResume(INITIAL_SAVED_RESUMES[0].id),
    ).rejects.toThrow("Network failure");

    expect(fallbackCreateSkill).not.toHaveBeenCalled();
    expect(fallbackSaveResume).not.toHaveBeenCalled();
  });

  it("fails loud on loadSnapshot when API is unreachable and demo mode is off", async () => {
    delete process.env.NEXT_PUBLIC_DEMO_MODE;

    const fallbackLoadSnapshot = vi.fn();
    const apiRepository: VaultRepository = {
      ...createFallbackRepository(),
      loadSnapshot: async () => {
        throw new Error("API unavailable");
      },
    };

    const repository = new HybridVaultRepository({
      apiRepository,
      fallbackRepository: {
        ...createFallbackRepository(),
        loadSnapshot: fallbackLoadSnapshot,
      },
    });

    await expect(repository.loadSnapshot()).rejects.toThrow("API unavailable");
    expect(fallbackLoadSnapshot).not.toHaveBeenCalled();
  });

  it("allows mock fallback ONLY when NEXT_PUBLIC_DEMO_MODE is explicitly true", async () => {
    process.env.NEXT_PUBLIC_DEMO_MODE = "true";
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const fallbackRepository = createFallbackRepository();
    const apiRepository: VaultRepository = {
      ...createFallbackRepository(),
      loadSnapshot: async () => {
        throw new Error("API offline");
      },
      createSkill: async () => {
        throw new Error("API offline");
      },
    };

    const repository = new HybridVaultRepository({
      apiRepository,
      fallbackRepository,
    });

    const snapshot = await repository.loadSnapshot();
    expect(snapshot.source).toBe("mock");

    const skill = await repository.createSkill({
      name: "Docker Compose",
      category: "tools",
    });
    expect(skill.id).toBe(asSkillId("s-fallback"));
    expect(skill.name).toBe("Docker Compose");
    expect(warnSpy).toHaveBeenCalledTimes(2);
  });
});
