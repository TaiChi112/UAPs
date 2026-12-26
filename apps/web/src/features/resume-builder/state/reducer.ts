import { aiSliceReducer } from "./aiSlice";
import { editorSliceReducer } from "./editorSlice";
import type {
  ResumeBuilderAction,
  ResumeBuilderState,
} from "./resume-builder.types";
import { uiSliceReducer } from "./uiSlice";
import { vaultSliceReducer } from "./vaultSlice";

export const resumeBuilderReducer = (
  state: ResumeBuilderState,
  action: ResumeBuilderAction,
): ResumeBuilderState => {
  const nextVault = vaultSliceReducer(
    {
      db: state.db,
      savedResumes: state.savedResumes,
      source: state.source,
    },
    action,
  );
  const nextEditor = editorSliceReducer(
    state.editor,
    action,
    state.savedResumes,
  );
  const nextAi = aiSliceReducer(state.ai, action);
  const nextUi = uiSliceReducer(state.ui, action, state.savedResumes);

  if (
    nextVault.db === state.db &&
    nextVault.savedResumes === state.savedResumes &&
    nextVault.source === state.source &&
    nextEditor === state.editor &&
    nextAi === state.ai &&
    nextUi === state.ui
  ) {
    return state;
  }

  return {
    ...state,
    ...nextVault,
    editor: nextEditor,
    ai: nextAi,
    ui: nextUi,
  };
};
