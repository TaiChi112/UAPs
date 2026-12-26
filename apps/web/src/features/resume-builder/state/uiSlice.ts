import type { SavedResume } from "@uaps/shared/resume-builder";

import { cloneSavedResume } from "./initial-state";
import type {
  ResumeBuilderAction,
  ResumeBuilderUiState,
} from "./resume-builder.types";

export const uiSliceReducer = (
  ui: ResumeBuilderUiState,
  action: ResumeBuilderAction,
  savedResumes: readonly SavedResume[],
): ResumeBuilderUiState => {
  switch (action.type) {
    case "editor/startManualCreate":
    case "resume/upsert":
    case "ui/closePreview":
      return {
        ...ui,
        previewModal: { kind: "closed" },
      };

    case "editor/loadResumeForEdit": {
      const exists = savedResumes.some(
        (item) => item.id === action.payload.resumeId,
      );
      if (!exists) {
        return ui;
      }

      return {
        ...ui,
        previewModal: { kind: "closed" },
      };
    }

    case "resume/delete": {
      const shouldClosePreview =
        ui.previewModal.kind === "open" &&
        ui.previewModal.resume.id === action.payload.resumeId;

      return shouldClosePreview
        ? {
            ...ui,
            previewModal: { kind: "closed" },
          }
        : ui;
    }

    case "resume/updateStatus": {
      if (
        ui.previewModal.kind !== "open" ||
        ui.previewModal.resume.id !== action.payload.resumeId
      ) {
        return ui;
      }

      return {
        ...ui,
        previewModal: {
          kind: "open",
          resume: {
            ...ui.previewModal.resume,
            status: action.payload.status,
          },
        },
      };
    }

    case "resume/updateVisibility": {
      if (
        ui.previewModal.kind !== "open" ||
        ui.previewModal.resume.id !== action.payload.resumeId
      ) {
        return ui;
      }

      return {
        ...ui,
        previewModal: {
          kind: "open",
          resume: {
            ...ui.previewModal.resume,
            visibility: action.payload.visibility,
          },
        },
      };
    }

    case "ui/showToast":
      return {
        ...ui,
        toastMessage: action.payload.message,
      };

    case "ui/clearToast":
      return {
        ...ui,
        toastMessage: null,
      };

    case "ui/openPreview":
      return {
        ...ui,
        previewModal: {
          kind: "open",
          resume: cloneSavedResume(action.payload.resume),
        },
      };

    default:
      return ui;
  }
};
