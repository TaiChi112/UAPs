import { createInitialAiState } from "./initial-state";
import type {
  ResumeBuilderAction,
  ResumeBuilderAiState,
} from "./resume-builder.types";

export const aiSliceReducer = (
  ai: ResumeBuilderAiState,
  action: ResumeBuilderAction,
): ResumeBuilderAiState => {
  switch (action.type) {
    case "ai/reset":
    case "resume/upsert":
      return createInitialAiState();

    case "ai/setJobDescription":
      return {
        ...ai,
        jobDescription: action.payload.value,
      };

    case "ai/startAnalysis":
      return {
        ...ai,
        analysisState: "analyzing",
      };

    case "ai/failAnalysis":
      return {
        ...ai,
        analysisState: "idle",
        feedback: {
          matchScore: 0,
          missingSkills: [],
        },
      };

    case "ai/completeAnalysis":
      return {
        ...ai,
        analysisState: "done",
        feedback: {
          matchScore: action.payload.feedback.matchScore,
          missingSkills: [...action.payload.feedback.missingSkills],
        },
      };

    case "ai/fixMissingSkill":
      return {
        ...ai,
        feedback: {
          matchScore: Math.min(100, ai.feedback.matchScore + 10),
          missingSkills: ai.feedback.missingSkills.filter(
            (skill) => skill !== action.payload.skillName,
          ),
        },
      };

    default:
      return ai;
  }
};
