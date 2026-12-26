import {
  asAwardId,
  asProjectId,
  asResumeId,
  asSkillId,
} from "@uaps/shared/resume-builder";
import { describe, expect, it } from "vitest";

import { aiSliceReducer } from "./aiSlice";
import { editorSliceReducer } from "./editorSlice";
import {
  cloneSavedResume,
  createInitialAiState,
  createInitialEditorState,
  createInitialResumeBuilderState,
  createInitialUiState,
} from "./initial-state";
import { uiSliceReducer } from "./uiSlice";
import { vaultSliceReducer } from "./vaultSlice";

import {
  INITIAL_SAVED_RESUMES,
  INITIAL_VAULT_DATA,
} from "@/features/resume-builder/constants/mock-seed";

describe("ResumeBuilder slice reducers", () => {
  it("vaultSliceReducer adds, updates, and deletes vault skills and resumes", () => {
    const base = createInitialResumeBuilderState();
    const slice = {
      db: base.db,
      savedResumes: base.savedResumes,
      source: base.source,
    };

    const added = vaultSliceReducer(slice, {
      type: "editor/addSkillToVault",
      payload: { skillId: asSkillId("s-new"), skillName: "  TypeScript  " },
    });
    expect(
      added.db.skills.find((s) => s.id === asSkillId("s-new"))?.name,
    ).toBe("TypeScript");

    const updated = vaultSliceReducer(added, {
      type: "editor/updateSkillInVault",
      payload: { skillId: asSkillId("s-new"), skillName: "TypeScript 5" },
    });
    expect(
      updated.db.skills.find((s) => s.id === asSkillId("s-new"))?.name,
    ).toBe("TypeScript 5");

    const deleted = vaultSliceReducer(updated, {
      type: "editor/deleteSkillFromVault",
      payload: { skillId: asSkillId("s-new") },
    });
    expect(
      deleted.db.skills.some((s) => s.id === asSkillId("s-new")),
    ).toBe(false);

    const statusUpdated = vaultSliceReducer(deleted, {
      type: "resume/updateStatus",
      payload: { resumeId: INITIAL_SAVED_RESUMES[0].id, status: "Applied" },
    });
    expect(statusUpdated.savedResumes[0].status).toBe("Applied");
  });

  it("editorSliceReducer toggles selections and resets editor on deleted editing resume", () => {
    const initial = createInitialEditorState();
    const withProject = editorSliceReducer(
      initial,
      {
        type: "editor/addProjectToVault",
        payload: {
          projectId: asProjectId("p-new"),
          draft: {
            title: "UAPS",
            startDate: "2025",
            endDate: "2026",
            description: "Built portfolio platform",
          },
        },
      },
      INITIAL_SAVED_RESUMES,
    );

    expect(withProject.showProjectForm).toBe(false);
    expect(withProject.resumeConfig.selectedProjects).toContain(
      asProjectId("p-new"),
    );

    const toggledOff = editorSliceReducer(
      withProject,
      {
        type: "editor/toggleProject",
        payload: { projectId: asProjectId("p-new") },
      },
      INITIAL_SAVED_RESUMES,
    );
    expect(toggledOff.resumeConfig.selectedProjects).not.toContain(
      asProjectId("p-new"),
    );

    const loaded = editorSliceReducer(
      toggledOff,
      {
        type: "editor/loadResumeForEdit",
        payload: { resumeId: INITIAL_SAVED_RESUMES[0].id },
      },
      INITIAL_SAVED_RESUMES,
    );
    expect(loaded.mode).toBe("edit");
    expect(loaded.editingResumeId).toBe(INITIAL_SAVED_RESUMES[0].id);

    const resetAfterDelete = editorSliceReducer(
      loaded,
      {
        type: "resume/delete",
        payload: { resumeId: INITIAL_SAVED_RESUMES[0].id },
      },
      INITIAL_SAVED_RESUMES,
    );
    expect(resetAfterDelete.mode).toBe("create");
    expect(resetAfterDelete.editingResumeId).toBeNull();
  });

  it("aiSliceReducer tracks analysis lifecycle and caps matchScore at 100", () => {
    const initial = createInitialAiState();
    const analyzing = aiSliceReducer(initial, { type: "ai/startAnalysis" });
    expect(analyzing.analysisState).toBe("analyzing");

    const completed = aiSliceReducer(analyzing, {
      type: "ai/completeAnalysis",
      payload: {
        suggestedConfig: INITIAL_SAVED_RESUMES[0].config,
        feedback: {
          matchScore: 95,
          missingSkills: ["Rust", "Go"],
        },
      },
    });
    expect(completed.analysisState).toBe("done");
    expect(completed.feedback.matchScore).toBe(95);

    const fixed = aiSliceReducer(completed, {
      type: "ai/fixMissingSkill",
      payload: { skillId: asSkillId("s-rust"), skillName: "Rust" },
    });
    expect(fixed.feedback.matchScore).toBe(100);
    expect(fixed.feedback.missingSkills).toEqual(["Go"]);

    const failed = aiSliceReducer(fixed, { type: "ai/failAnalysis" });
    expect(failed.analysisState).toBe("idle");
    expect(failed.feedback.matchScore).toBe(0);
  });

  it("uiSliceReducer syncs open preview modal status, visibility, and delete close", () => {
    const resume = cloneSavedResume(INITIAL_SAVED_RESUMES[0]);
    const opened = uiSliceReducer(
      createInitialUiState(),
      { type: "ui/openPreview", payload: { resume } },
      INITIAL_SAVED_RESUMES,
    );
    expect(opened.previewModal.kind).toBe("open");

    const updatedStatus = uiSliceReducer(
      opened,
      {
        type: "resume/updateStatus",
        payload: { resumeId: resume.id, status: "Interviewing" },
      },
      INITIAL_SAVED_RESUMES,
    );
    expect(
      updatedStatus.previewModal.kind === "open" &&
        updatedStatus.previewModal.resume.status,
    ).toBe("Interviewing");

    const unchangedMissingEdit = uiSliceReducer(
      updatedStatus,
      {
        type: "editor/loadResumeForEdit",
        payload: { resumeId: asResumeId("res-does-not-exist") },
      },
      INITIAL_SAVED_RESUMES,
    );
    expect(unchangedMissingEdit.previewModal.kind).toBe("open");

    const closedOnDelete = uiSliceReducer(
      updatedStatus,
      { type: "resume/delete", payload: { resumeId: resume.id } },
      INITIAL_SAVED_RESUMES,
    );
    expect(closedOnDelete.previewModal).toEqual({ kind: "closed" });

    const awardIgnored = uiSliceReducer(
      closedOnDelete,
      { type: "editor/deleteAwardFromVault", payload: { awardId: asAwardId("a1") } },
      INITIAL_SAVED_RESUMES,
    );
    expect(awardIgnored).toBe(closedOnDelete);
  });

  it("vaultSliceReducer hydrates cleanly with isolated clones", () => {
    const base = createInitialResumeBuilderState();
    const hydrated = vaultSliceReducer(
      { db: base.db, savedResumes: base.savedResumes, source: base.source },
      {
        type: "data/hydrateSnapshot",
        payload: {
          snapshot: {
            source: "api",
            vault: INITIAL_VAULT_DATA,
            savedResumes: INITIAL_SAVED_RESUMES,
          },
        },
      },
    );
    expect(hydrated.source).toBe("api");
    expect(hydrated.db.basicInfo).not.toBe(INITIAL_VAULT_DATA.basicInfo);
  });
});
