import { cloneSavedResume, cloneVaultData } from "./initial-state";
import type {
  ResumeBuilderAction,
  ResumeBuilderState,
} from "./resume-builder.types";

export type VaultSliceState = Pick<
  ResumeBuilderState,
  "db" | "savedResumes" | "source"
>;

export const vaultSliceReducer = (
  state: VaultSliceState,
  action: ResumeBuilderAction,
): VaultSliceState => {
  switch (action.type) {
    case "data/hydrateSnapshot":
      return {
        db: cloneVaultData(action.payload.snapshot.vault),
        savedResumes:
          action.payload.snapshot.savedResumes.map(cloneSavedResume),
        source: action.payload.snapshot.source,
      };

    case "editor/addSkillToVault":
    case "ai/fixMissingSkill": {
      const existingDbSkill = state.db.skills.find(
        (skill) => skill.id === action.payload.skillId,
      );
      if (existingDbSkill) {
        return state;
      }

      return {
        ...state,
        db: {
          ...state.db,
          skills: [
            ...state.db.skills,
            {
              id: action.payload.skillId,
              name: action.payload.skillName.trim(),
              category: "custom",
            },
          ],
        },
      };
    }

    case "editor/updateSkillInVault":
      return {
        ...state,
        db: {
          ...state.db,
          skills: state.db.skills.map((skill) =>
            skill.id === action.payload.skillId
              ? { ...skill, name: action.payload.skillName.trim() }
              : skill,
          ),
        },
      };

    case "editor/deleteSkillFromVault":
      return {
        ...state,
        db: {
          ...state.db,
          skills: state.db.skills.filter(
            (skill) => skill.id !== action.payload.skillId,
          ),
        },
      };

    case "editor/addProjectToVault":
      return {
        ...state,
        db: {
          ...state.db,
          projects: [
            ...state.db.projects,
            {
              id: action.payload.projectId,
              ...action.payload.draft,
              duration: `${action.payload.draft.startDate} - ${action.payload.draft.endDate}`,
            },
          ],
        },
      };

    case "editor/updateProjectInVault":
      return {
        ...state,
        db: {
          ...state.db,
          projects: state.db.projects.map((project) =>
            project.id === action.payload.projectId
              ? {
                  ...project,
                  ...action.payload.draft,
                  duration: `${action.payload.draft.startDate} - ${action.payload.draft.endDate}`,
                }
              : project,
          ),
        },
      };

    case "editor/deleteProjectFromVault":
      return {
        ...state,
        db: {
          ...state.db,
          projects: state.db.projects.filter(
            (project) => project.id !== action.payload.projectId,
          ),
        },
      };

    case "editor/addExperienceToVault":
      return {
        ...state,
        db: {
          ...state.db,
          experience: [
            ...state.db.experience,
            {
              id: action.payload.experienceId,
              ...action.payload.draft,
              duration: `${action.payload.draft.startDate} - ${action.payload.draft.endDate}`,
            },
          ],
        },
      };

    case "editor/updateExperienceInVault":
      return {
        ...state,
        db: {
          ...state.db,
          experience: state.db.experience.map((experience) =>
            experience.id === action.payload.experienceId
              ? {
                  ...experience,
                  ...action.payload.draft,
                  duration: `${action.payload.draft.startDate} - ${action.payload.draft.endDate}`,
                }
              : experience,
          ),
        },
      };

    case "editor/deleteExperienceFromVault":
      return {
        ...state,
        db: {
          ...state.db,
          experience: state.db.experience.filter(
            (experience) => experience.id !== action.payload.experienceId,
          ),
        },
      };

    case "editor/addCertificateToVault":
      return {
        ...state,
        db: {
          ...state.db,
          certificates: [
            ...state.db.certificates,
            {
              id: action.payload.certificateId,
              ...action.payload.draft,
            },
          ],
        },
      };

    case "editor/updateCertificateInVault":
      return {
        ...state,
        db: {
          ...state.db,
          certificates: state.db.certificates.map((certificate) =>
            certificate.id === action.payload.certificateId
              ? {
                  ...certificate,
                  ...action.payload.draft,
                }
              : certificate,
          ),
        },
      };

    case "editor/deleteCertificateFromVault":
      return {
        ...state,
        db: {
          ...state.db,
          certificates: state.db.certificates.filter(
            (certificate) => certificate.id !== action.payload.certificateId,
          ),
        },
      };

    case "editor/addAwardToVault":
      return {
        ...state,
        db: {
          ...state.db,
          awards: [
            ...state.db.awards,
            {
              id: action.payload.awardId,
              ...action.payload.draft,
            },
          ],
        },
      };

    case "editor/updateAwardInVault":
      return {
        ...state,
        db: {
          ...state.db,
          awards: state.db.awards.map((award) =>
            award.id === action.payload.awardId
              ? {
                  ...award,
                  ...action.payload.draft,
                }
              : award,
          ),
        },
      };

    case "editor/deleteAwardFromVault":
      return {
        ...state,
        db: {
          ...state.db,
          awards: state.db.awards.filter(
            (award) => award.id !== action.payload.awardId,
          ),
        },
      };

    case "resume/upsert": {
      const nextResume = cloneSavedResume(action.payload.resume);
      const currentIndex = state.savedResumes.findIndex(
        (item) => item.id === nextResume.id,
      );
      const nextSavedResumes =
        currentIndex >= 0
          ? state.savedResumes.map((resume, index) =>
              index === currentIndex ? nextResume : resume,
            )
          : [nextResume, ...state.savedResumes];

      return {
        ...state,
        savedResumes: nextSavedResumes,
      };
    }

    case "resume/delete":
      return {
        ...state,
        savedResumes: state.savedResumes.filter(
          (resume) => resume.id !== action.payload.resumeId,
        ),
      };

    case "resume/duplicate":
      return {
        ...state,
        savedResumes: [
          cloneSavedResume(action.payload.duplicatedResume),
          ...state.savedResumes,
        ],
      };

    case "resume/updateStatus":
      return {
        ...state,
        savedResumes: state.savedResumes.map((resume) =>
          resume.id === action.payload.resumeId
            ? { ...resume, status: action.payload.status }
            : resume,
        ),
      };

    case "resume/updateVisibility":
      return {
        ...state,
        savedResumes: state.savedResumes.map((resume) =>
          resume.id === action.payload.resumeId
            ? { ...resume, visibility: action.payload.visibility }
            : resume,
        ),
      };

    default:
      return state;
  }
};
