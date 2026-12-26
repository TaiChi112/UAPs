import type { ResumeConfig, SavedResume } from "@uaps/shared/resume-builder";

import {
  cloneResumeConfig,
  createInitialEditorState,
  createInitialNewAwardDraft,
  createInitialNewCertificateDraft,
  createInitialNewExperienceDraft,
  createInitialNewProjectDraft,
} from "./initial-state";
import type {
  ResumeBuilderAction,
  ResumeBuilderEditorState,
} from "./resume-builder.types";

const toggleIdInList = <TId extends string>(items: TId[], id: TId) =>
  items.includes(id) ? items.filter((item) => item !== id) : [...items, id];

const appendUniqueId = <TId extends string>(items: TId[], id: TId) =>
  items.includes(id) ? items : [...items, id];

const withConfig = (
  editor: ResumeBuilderEditorState,
  patch: Partial<ResumeConfig>,
): ResumeBuilderEditorState => ({
  ...editor,
  resumeConfig: { ...editor.resumeConfig, ...patch },
});

export const editorSliceReducer = (
  editor: ResumeBuilderEditorState,
  action: ResumeBuilderAction,
  savedResumes: readonly SavedResume[],
): ResumeBuilderEditorState => {
  switch (action.type) {
    case "editor/startManualCreate":
    case "resume/upsert":
      return createInitialEditorState();

    case "editor/loadResumeForEdit": {
      const resume = savedResumes.find(
        (item) => item.id === action.payload.resumeId,
      );
      if (!resume) return editor;
      return {
        ...createInitialEditorState(),
        mode: "edit",
        editingResumeId: resume.id,
        resumeConfig: cloneResumeConfig(resume.config),
      };
    }

    case "resume/delete":
      return editor.editingResumeId === action.payload.resumeId
        ? createInitialEditorState()
        : editor;

    case "editor/setTargetRole":
      return withConfig(editor, { targetRole: action.payload.value });

    case "editor/setTargetCompany":
      return withConfig(editor, { targetCompany: action.payload.value });

    case "editor/setSummary":
      return withConfig(editor, { summary: action.payload.value });

    case "editor/setSectionOrder":
      return withConfig(editor, { sectionOrder: action.payload.order });

    case "editor/toggleSkill":
      return withConfig(editor, {
        selectedSkills: toggleIdInList(
          editor.resumeConfig.selectedSkills,
          action.payload.skillId,
        ),
      });

    case "editor/toggleProject":
      return withConfig(editor, {
        selectedProjects: toggleIdInList(
          editor.resumeConfig.selectedProjects,
          action.payload.projectId,
        ),
      });

    case "editor/toggleExperience":
      return withConfig(editor, {
        selectedExperience: toggleIdInList(
          editor.resumeConfig.selectedExperience,
          action.payload.experienceId,
        ),
      });

    case "editor/toggleCertificate":
      return withConfig(editor, {
        selectedCerts: toggleIdInList(
          editor.resumeConfig.selectedCerts,
          action.payload.certificateId,
        ),
      });

    case "editor/toggleAward":
      return withConfig(editor, {
        selectedAwards: toggleIdInList(
          editor.resumeConfig.selectedAwards,
          action.payload.awardId,
        ),
      });

    case "editor/setNewSkill":
      return { ...editor, newSkill: action.payload.value };

    case "editor/addSkillToVault":
      return {
        ...withConfig(editor, {
          selectedSkills: appendUniqueId(
            editor.resumeConfig.selectedSkills,
            action.payload.skillId,
          ),
        }),
        newSkill: "",
      };

    case "editor/deleteSkillFromVault":
      return withConfig(editor, {
        selectedSkills: editor.resumeConfig.selectedSkills.filter(
          (id) => id !== action.payload.skillId,
        ),
      });

    case "editor/setProjectFormOpen":
      return { ...editor, showProjectForm: action.payload.open };

    case "editor/setNewProject":
      return { ...editor, newProject: { ...action.payload.draft } };

    case "editor/addProjectToVault":
      return {
        ...withConfig(editor, {
          selectedProjects: [
            ...editor.resumeConfig.selectedProjects,
            action.payload.projectId,
          ],
        }),
        showProjectForm: false,
        newProject: createInitialNewProjectDraft(),
      };

    case "editor/deleteProjectFromVault":
      return withConfig(editor, {
        selectedProjects: editor.resumeConfig.selectedProjects.filter(
          (id) => id !== action.payload.projectId,
        ),
      });

    case "editor/setExperienceFormOpen":
      return { ...editor, showExperienceForm: action.payload.open };

    case "editor/setNewExperience":
      return { ...editor, newExperience: { ...action.payload.draft } };

    case "editor/addExperienceToVault":
      return {
        ...withConfig(editor, {
          selectedExperience: [
            ...editor.resumeConfig.selectedExperience,
            action.payload.experienceId,
          ],
        }),
        showExperienceForm: false,
        newExperience: createInitialNewExperienceDraft(),
      };

    case "editor/deleteExperienceFromVault":
      return withConfig(editor, {
        selectedExperience: editor.resumeConfig.selectedExperience.filter(
          (id) => id !== action.payload.experienceId,
        ),
      });

    case "editor/setCertificateFormOpen":
      return { ...editor, showCertificateForm: action.payload.open };

    case "editor/setNewCertificate":
      return { ...editor, newCertificate: { ...action.payload.draft } };

    case "editor/addCertificateToVault":
      return {
        ...withConfig(editor, {
          selectedCerts: [
            ...editor.resumeConfig.selectedCerts,
            action.payload.certificateId,
          ],
        }),
        showCertificateForm: false,
        newCertificate: createInitialNewCertificateDraft(),
      };

    case "editor/deleteCertificateFromVault":
      return withConfig(editor, {
        selectedCerts: editor.resumeConfig.selectedCerts.filter(
          (id) => id !== action.payload.certificateId,
        ),
      });

    case "editor/setAwardFormOpen":
      return { ...editor, showAwardForm: action.payload.open };

    case "editor/setNewAward":
      return { ...editor, newAward: { ...action.payload.draft } };

    case "editor/addAwardToVault":
      return {
        ...withConfig(editor, {
          selectedAwards: [
            ...editor.resumeConfig.selectedAwards,
            action.payload.awardId,
          ],
        }),
        showAwardForm: false,
        newAward: createInitialNewAwardDraft(),
      };

    case "editor/deleteAwardFromVault":
      return withConfig(editor, {
        selectedAwards: editor.resumeConfig.selectedAwards.filter(
          (id) => id !== action.payload.awardId,
        ),
      });

    case "ai/completeAnalysis":
      return {
        ...editor,
        resumeConfig: cloneResumeConfig(action.payload.suggestedConfig),
      };

    case "ai/fixMissingSkill":
      return withConfig(editor, {
        selectedSkills: appendUniqueId(
          editor.resumeConfig.selectedSkills,
          action.payload.skillId,
        ),
      });

    default:
      return editor;
  }
};
