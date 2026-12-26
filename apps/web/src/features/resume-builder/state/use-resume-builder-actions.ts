"use client";

import { useEffect, useMemo, useRef } from "react";

import type {
  AwardId,
  CertificateId,
  ExperienceId,
  FeatureResumeStatus,
  NewAwardDraft,
  NewCertificateDraft,
  NewExperienceDraft,
  NewProjectDraft,
  ProjectId,
  ResumeId,
  SavedResume,
  SkillId,
  UpsertSavedResumeInput,
  VaultAward,
  VaultCertificate,
  VaultData,
  VaultExperience,
  VaultProject,
  VaultSkill,
} from "@uaps/shared/resume-builder";

import { getResumeAnalysisService } from "@/features/resume-builder/services/ai";
import { ResumeAnalysisRequestError } from "@/features/resume-builder/services/ai/api-resume-analysis.service";
import { getResumeBuilderRepository } from "@/features/resume-builder/services/repositories";
import { previewResumeBuilderPdf } from "@/lib/api";

import { useResumeBuilder } from "./use-resume-builder";

const formatErrorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && error.message.trim() ? error.message : fallback;

const toProjectDraft = (
  project: VaultProject,
  draft: NewProjectDraft,
): NewProjectDraft => ({
  title: project.title,
  description: project.description,
  startDate: draft.startDate,
  endDate: draft.endDate,
  projectUrl: project.projectUrl,
});

const toExperienceDraft = (
  experience: VaultExperience,
  draft: NewExperienceDraft,
): NewExperienceDraft => ({
  company: experience.company,
  role: experience.role,
  startDate: draft.startDate,
  endDate: draft.endDate,
  responsibilities: experience.responsibilities || "",
});

const triggerBrowserDownload = (blob: Blob, fileName: string) => {
  const objectUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(objectUrl);
};

export function useResumeBuilderActions() {
  const { state, dispatch } = useResumeBuilder();
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const repository = getResumeBuilderRepository();
  const resumeAnalysisService = getResumeAnalysisService();

  return useMemo(() => {
    const notifyError = (error: unknown, fallback: string) => {
      dispatch({
        type: "ui/showToast",
        payload: { message: formatErrorMessage(error, fallback) },
      });
    };

    const runOrNull = async <TResult>(
      fallbackMessage: string,
      action: () => Promise<TResult>,
    ): Promise<TResult | null> => {
      try {
        return await action();
      } catch (error) {
        notifyError(error, fallbackMessage);
        return null;
      }
    };

    const runDelete = async (
      fallbackMessage: string,
      action: () => Promise<boolean>,
      onDeleted: () => void,
    ): Promise<boolean> => {
      try {
        const deleted = await action();
        if (deleted) onDeleted();
        return deleted;
      } catch (error) {
        notifyError(error, fallbackMessage);
        return false;
      }
    };

    return {
      async loadSnapshot() {
        try {
          const snapshot = await repository.loadSnapshot();
          dispatch({ type: "data/hydrateSnapshot", payload: { snapshot } });
          return snapshot;
        } catch (error) {
          notifyError(error, "Failed to load workspace data.");
          throw error;
        }
      },

      async addSkillToVault(skillName: string): Promise<VaultSkill | null> {
        if (!skillName.trim()) return null;
        return runOrNull("Failed to save skill.", async () => {
          const skill = await repository.createSkill({ name: skillName, category: "custom" });
          dispatch({ type: "editor/addSkillToVault", payload: { skillId: skill.id, skillName: skill.name } });
          return skill;
        });
      },

      async updateSkillInVault(skillId: SkillId, skillName: string): Promise<VaultSkill | null> {
        if (!skillName.trim()) return null;
        return runOrNull("Failed to update skill.", async () => {
          const skill = await repository.updateSkill(skillId, { name: skillName, category: "custom" });
          dispatch({ type: "editor/updateSkillInVault", payload: { skillId: skill.id, skillName: skill.name } });
          return skill;
        });
      },

      deleteSkillFromVault: (skillId: SkillId) =>
        runDelete("Failed to delete skill.", () => repository.deleteSkill(skillId), () =>
          dispatch({ type: "editor/deleteSkillFromVault", payload: { skillId } }),
        ),

      async addProjectToVault(draft: NewProjectDraft): Promise<VaultProject | null> {
        if (!draft.title.trim()) return null;
        return runOrNull("Failed to save project.", async () => {
          const project = await repository.createProject(draft);
          dispatch({ type: "editor/addProjectToVault", payload: { projectId: project.id, draft: toProjectDraft(project, draft) } });
          return project;
        });
      },

      async updateProjectInVault(projectId: ProjectId, draft: NewProjectDraft): Promise<VaultProject | null> {
        if (!draft.title.trim()) return null;
        return runOrNull("Failed to update project.", async () => {
          const project = await repository.updateProject(projectId, draft);
          dispatch({ type: "editor/updateProjectInVault", payload: { projectId: project.id, draft: toProjectDraft(project, draft) } });
          return project;
        });
      },

      deleteProjectFromVault: (projectId: ProjectId) =>
        runDelete("Failed to delete project.", () => repository.deleteProject(projectId), () =>
          dispatch({ type: "editor/deleteProjectFromVault", payload: { projectId } }),
        ),

      async addExperienceToVault(draft: NewExperienceDraft): Promise<VaultExperience | null> {
        if (!draft.role.trim() || !draft.company.trim()) return null;
        return runOrNull("Failed to save experience.", async () => {
          const experience = await repository.createExperience(draft);
          dispatch({ type: "editor/addExperienceToVault", payload: { experienceId: experience.id, draft: toExperienceDraft(experience, draft) } });
          return experience;
        });
      },

      async updateExperienceInVault(experienceId: ExperienceId, draft: NewExperienceDraft): Promise<VaultExperience | null> {
        if (!draft.role.trim() || !draft.company.trim()) return null;
        return runOrNull("Failed to update experience.", async () => {
          const experience = await repository.updateExperience(experienceId, draft);
          dispatch({ type: "editor/updateExperienceInVault", payload: { experienceId: experience.id, draft: toExperienceDraft(experience, draft) } });
          return experience;
        });
      },

      deleteExperienceFromVault: (experienceId: ExperienceId) =>
        runDelete("Failed to delete experience.", () => repository.deleteExperience(experienceId), () =>
          dispatch({ type: "editor/deleteExperienceFromVault", payload: { experienceId } }),
        ),

      async addCertificateToVault(draft: NewCertificateDraft): Promise<VaultCertificate | null> {
        if (!draft.name.trim()) return null;
        return runOrNull("Failed to save certificate.", async () => {
          const certificate = await repository.createCertificate(draft);
          dispatch({ type: "editor/addCertificateToVault", payload: { certificateId: certificate.id, draft: { name: certificate.name, year: certificate.year || "" } } });
          return certificate;
        });
      },

      async updateCertificateInVault(certificateId: CertificateId, draft: NewCertificateDraft): Promise<VaultCertificate | null> {
        if (!draft.name.trim()) return null;
        return runOrNull("Failed to update certificate.", async () => {
          const certificate = await repository.updateCertificate(certificateId, draft);
          dispatch({ type: "editor/updateCertificateInVault", payload: { certificateId: certificate.id, draft: { name: certificate.name, year: certificate.year || "" } } });
          return certificate;
        });
      },

      deleteCertificateFromVault: (certificateId: CertificateId) =>
        runDelete("Failed to delete certificate.", () => repository.deleteCertificate(certificateId), () =>
          dispatch({ type: "editor/deleteCertificateFromVault", payload: { certificateId } }),
        ),

      async addAwardToVault(draft: NewAwardDraft): Promise<VaultAward | null> {
        if (!draft.name.trim()) return null;
        return runOrNull("Failed to save award.", async () => {
          const award = await repository.createAward(draft);
          dispatch({ type: "editor/addAwardToVault", payload: { awardId: award.id, draft: { name: award.name, desc: award.desc || "" } } });
          return award;
        });
      },

      async updateAwardInVault(awardId: AwardId, draft: NewAwardDraft): Promise<VaultAward | null> {
        if (!draft.name.trim()) return null;
        return runOrNull("Failed to update award.", async () => {
          const award = await repository.updateAward(awardId, draft);
          dispatch({ type: "editor/updateAwardInVault", payload: { awardId: award.id, draft: { name: award.name, desc: award.desc || "" } } });
          return award;
        });
      },

      deleteAwardFromVault: (awardId: AwardId) =>
        runDelete("Failed to delete award.", () => repository.deleteAward(awardId), () =>
          dispatch({ type: "editor/deleteAwardFromVault", payload: { awardId } }),
        ),

      saveResume: (input: UpsertSavedResumeInput): Promise<SavedResume | null> =>
        runOrNull("Failed to save resume.", async () => {
          const resume = await repository.saveResume(input);
          dispatch({ type: "resume/upsert", payload: { resume } });
          return resume;
        }),

      duplicateResume: (resumeId: ResumeId, duplicatedAt: string) =>
        runOrNull("Failed to duplicate resume.", async () => {
          const duplicatedResume = await repository.duplicateResume(resumeId, duplicatedAt);
          if (duplicatedResume) {
            dispatch({ type: "resume/duplicate", payload: { duplicatedResume } });
          }
          return duplicatedResume;
        }),

      deleteResume: (resumeId: ResumeId) =>
        runDelete("Failed to delete resume.", () => repository.deleteResume(resumeId), () =>
          dispatch({ type: "resume/delete", payload: { resumeId } }),
        ),

      updateResumeStatus: (resumeId: ResumeId, status: FeatureResumeStatus) =>
        runOrNull("Failed to update resume status.", async () => {
          const updated = await repository.updateResumeStatus(resumeId, status);
          if (updated) {
            dispatch({ type: "resume/updateStatus", payload: { resumeId, status: updated.status } });
          }
          return updated;
        }),

      updateResumeVisibility: (resumeId: ResumeId, visibility: string) =>
        runOrNull("Failed to update resume visibility.", async () => {
          const updated = await repository.updateResumeVisibility(resumeId, visibility);
          if (updated) {
            dispatch({ type: "resume/updateVisibility", payload: { resumeId, visibility: updated.visibility || visibility } });
          }
          return updated;
        }),

      async analyzeJobDescription(jobDescription: string) {
        if (!jobDescription.trim()) {
          dispatch({ type: "ui/showToast", payload: { message: "Please paste a Job Description first." } });
          return null;
        }

        const currentState = stateRef.current;
        if (currentState.ai.analysisState === "analyzing") return null;

        dispatch({ type: "ai/startAnalysis" });

        try {
          const analysis = await resumeAnalysisService.analyzeJobDescription({
            jobDescription,
            vault: currentState.db,
            currentConfig: currentState.editor.resumeConfig,
          });
          dispatch({ type: "ai/completeAnalysis", payload: analysis });
          return analysis;
        } catch (error) {
          dispatch({ type: "ai/failAnalysis" });
          const message =
            error instanceof ResumeAnalysisRequestError
              ? error.message
              : error instanceof Error
                ? `Analysis failed: ${error.message}`
                : "Analysis failed. Please try again in a moment.";
          dispatch({ type: "ui/showToast", payload: { message } });
          console.error("Resume analysis failed", error);
          return null;
        }
      },

      async downloadResumePdf(resume: SavedResume, vault: VaultData) {
        const result = await previewResumeBuilderPdf({ resume, vault });
        if (!result.ok || !result.data) {
          throw new Error(result.message ?? "Failed to download resume PDF");
        }
        triggerBrowserDownload(result.data.blob, result.data.fileName);
        return result.data.fileName;
      },

      fixMissingSkill: (skillName: string) =>
        runOrNull("Failed to add skill to vault.", async () => {
          const skill = await repository.createSkill({ name: skillName, category: "custom" });
          dispatch({ type: "ai/fixMissingSkill", payload: { skillId: skill.id, skillName: skill.name } });
          return skill;
        }),
    };
  }, [dispatch, repository, resumeAnalysisService]);
}
