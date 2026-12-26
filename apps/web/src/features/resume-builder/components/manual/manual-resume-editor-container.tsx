"use client";

import type { FormEvent } from "react";
import { useCallback, useEffect } from "react";

import type {
  AwardId,
  CertificateId,
  ExperienceId,
  ProjectId,
  SavedResume,
  SkillId,
} from "@uaps/shared/resume-builder";
import { asResumeId } from "@uaps/shared/resume-builder";
import { useRouter } from "next/navigation";

import { ManualBuilderView } from "@/features/resume-builder/components/manual/manual-builder-view";
import { useResumeBuilder } from "@/features/resume-builder/state/use-resume-builder";
import { useResumeBuilderActions } from "@/features/resume-builder/state/use-resume-builder-actions";

const formatResumeDate = () =>
  new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

const buildResumeTitle = (
  resumeConfig: SavedResume["config"],
  savedResumeCount: number,
) => {
  if (resumeConfig.targetRole || resumeConfig.targetCompany) {
    return `${resumeConfig.targetRole || "Untitled"} ${resumeConfig.targetCompany ? `@ ${resumeConfig.targetCompany}` : ""}`;
  }
  return `Untitled Resume ${savedResumeCount + 1}`;
};

type FormOpenActionType =
  | "editor/setProjectFormOpen"
  | "editor/setExperienceFormOpen"
  | "editor/setCertificateFormOpen"
  | "editor/setAwardFormOpen";

export interface ManualResumeEditorContainerProps {
  resumeId?: string;
}

export function ManualResumeEditorContainer({
  resumeId,
}: ManualResumeEditorContainerProps) {
  const router = useRouter();
  const { isHydrated, state, dispatch } = useResumeBuilder();
  const actions = useResumeBuilderActions();

  const isEditMode = Boolean(resumeId);
  const routeResumeId = resumeId ? asResumeId(resumeId) : null;
  const savedResume = routeResumeId
    ? state.savedResumes.find((resume) => resume.id === routeResumeId)
    : undefined;

  useEffect(() => {
    if (!isEditMode) {
      if (state.editor.mode === "edit") {
        dispatch({ type: "editor/startManualCreate" });
      }
      return;
    }

    if (!isHydrated) return;

    if (!savedResume || !routeResumeId) {
      router.replace("/");
      return;
    }

    if (
      state.editor.mode !== "edit" ||
      state.editor.editingResumeId !== routeResumeId
    ) {
      dispatch({
        type: "editor/loadResumeForEdit",
        payload: { resumeId: routeResumeId },
      });
    }
  }, [
    dispatch,
    isEditMode,
    isHydrated,
    routeResumeId,
    router,
    savedResume,
    state.editor.editingResumeId,
    state.editor.mode,
  ]);

  const handleCloseAndSaveForms = useCallback(async () => {
    const { editor } = state;

    if (editor.showProjectForm) {
      if (editor.newProject.title.trim()) {
        await actions.addProjectToVault(editor.newProject);
      } else {
        dispatch({ type: "editor/setProjectFormOpen", payload: { open: false } });
      }
    }

    if (editor.showExperienceForm) {
      if (
        editor.newExperience.company.trim() ||
        editor.newExperience.role.trim()
      ) {
        await actions.addExperienceToVault(editor.newExperience);
      } else {
        dispatch({
          type: "editor/setExperienceFormOpen",
          payload: { open: false },
        });
      }
    }

    if (editor.showCertificateForm) {
      if (editor.newCertificate.name.trim()) {
        await actions.addCertificateToVault(editor.newCertificate);
      } else {
        dispatch({
          type: "editor/setCertificateFormOpen",
          payload: { open: false },
        });
      }
    }

    if (editor.showAwardForm) {
      if (editor.newAward.name.trim()) {
        await actions.addAwardToVault(editor.newAward);
      } else {
        dispatch({ type: "editor/setAwardFormOpen", payload: { open: false } });
      }
    }
  }, [actions, dispatch, state]);

  useEffect(() => {
    if (!isEditMode) return;

    const handleGlobalMouseDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target || target.closest("form") || target.closest("button")) return;
      void handleCloseAndSaveForms();
    };

    document.addEventListener("mousedown", handleGlobalMouseDown);
    return () => {
      document.removeEventListener("mousedown", handleGlobalMouseDown);
    };
  }, [handleCloseAndSaveForms, isEditMode]);

  if (!isEditMode && state.editor.mode === "edit") return null;

  if (
    isEditMode &&
    (!isHydrated ||
      !savedResume ||
      state.editor.mode !== "edit" ||
      state.editor.editingResumeId !== routeResumeId)
  ) {
    return null;
  }

  const handleSave = async () => {
    const saved = await actions.saveResume({
      resumeId: savedResume?.id,
      title: buildResumeTitle(
        state.editor.resumeConfig,
        state.savedResumes.length,
      ),
      date: savedResume?.date ?? formatResumeDate(),
      status: savedResume?.status ?? "Draft",
      config: state.editor.resumeConfig,
    });
    if (!saved) return;

    dispatch({
      type: "ui/showToast",
      payload: {
        message: isEditMode
          ? "Resume updated successfully!"
          : "New resume saved to Vault!",
      },
    });
    router.push("/vault");
  };

  const handleOpenForm = async (type: FormOpenActionType) => {
    if (isEditMode) {
      await handleCloseAndSaveForms();
    }
    dispatch({ type, payload: { open: true } });
  };

  const handleFormSubmit =
    (task: () => Promise<unknown>) => async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      await task();
    };

  return (
    <ManualBuilderView
      isEditing={isEditMode}
      db={state.db}
      config={state.editor.resumeConfig}
      newSkill={state.editor.newSkill}
      showProjectForm={state.editor.showProjectForm}
      newProject={state.editor.newProject}
      showExperienceForm={state.editor.showExperienceForm}
      newExperience={state.editor.newExperience}
      showCertificateForm={state.editor.showCertificateForm}
      newCertificate={state.editor.newCertificate}
      showAwardForm={state.editor.showAwardForm}
      newAward={state.editor.newAward}
      onCancel={() => {
        if (!isEditMode) {
          dispatch({ type: "editor/startManualCreate" });
        }
        router.push("/vault");
      }}
      onSave={handleSave}
      onTargetRoleChange={(value) =>
        dispatch({ type: "editor/setTargetRole", payload: { value } })
      }
      onTargetCompanyChange={(value) =>
        dispatch({ type: "editor/setTargetCompany", payload: { value } })
      }
      onSummaryChange={(value) =>
        dispatch({ type: "editor/setSummary", payload: { value } })
      }
      onToggleSkill={(skillId: SkillId) =>
        dispatch({ type: "editor/toggleSkill", payload: { skillId } })
      }
      onNewSkillChange={(value) =>
        dispatch({ type: "editor/setNewSkill", payload: { value } })
      }
      onAddSkill={handleFormSubmit(() =>
        actions.addSkillToVault(state.editor.newSkill),
      )}
      onToggleProject={(projectId: ProjectId) =>
        dispatch({ type: "editor/toggleProject", payload: { projectId } })
      }
      onShowProjectForm={() => void handleOpenForm("editor/setProjectFormOpen")}
      onHideProjectForm={() =>
        dispatch({ type: "editor/setProjectFormOpen", payload: { open: false } })
      }
      onProjectDraftChange={(draft) =>
        dispatch({ type: "editor/setNewProject", payload: { draft } })
      }
      onAddProject={handleFormSubmit(() =>
        actions.addProjectToVault(state.editor.newProject),
      )}
      onToggleExperience={(experienceId: ExperienceId) =>
        dispatch({ type: "editor/toggleExperience", payload: { experienceId } })
      }
      onShowExperienceForm={() =>
        void handleOpenForm("editor/setExperienceFormOpen")
      }
      onHideExperienceForm={() =>
        dispatch({
          type: "editor/setExperienceFormOpen",
          payload: { open: false },
        })
      }
      onExperienceDraftChange={(draft) =>
        dispatch({ type: "editor/setNewExperience", payload: { draft } })
      }
      onAddExperience={handleFormSubmit(() =>
        actions.addExperienceToVault(state.editor.newExperience),
      )}
      onToggleCert={(certificateId: CertificateId) =>
        dispatch({
          type: "editor/toggleCertificate",
          payload: { certificateId },
        })
      }
      onShowCertificateForm={() =>
        void handleOpenForm("editor/setCertificateFormOpen")
      }
      onHideCertificateForm={() =>
        dispatch({
          type: "editor/setCertificateFormOpen",
          payload: { open: false },
        })
      }
      onCertificateDraftChange={(draft) =>
        dispatch({ type: "editor/setNewCertificate", payload: { draft } })
      }
      onAddCertificate={handleFormSubmit(() =>
        actions.addCertificateToVault(state.editor.newCertificate),
      )}
      onToggleAward={(awardId: AwardId) =>
        dispatch({ type: "editor/toggleAward", payload: { awardId } })
      }
      onShowAwardForm={() => void handleOpenForm("editor/setAwardFormOpen")}
      onHideAwardForm={() =>
        dispatch({ type: "editor/setAwardFormOpen", payload: { open: false } })
      }
      onAwardDraftChange={(draft) =>
        dispatch({ type: "editor/setNewAward", payload: { draft } })
      }
      onAddAward={handleFormSubmit(() =>
        actions.addAwardToVault(state.editor.newAward),
      )}
      onSectionOrderChange={(order: string[]) =>
        dispatch({ type: "editor/setSectionOrder", payload: { order } })
      }
    />
  );
}
