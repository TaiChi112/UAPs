import type {
  AnalyzeJobDescriptionRequest,
  AnalyzeJobDescriptionResult,
  CreateSkillInput,
  FeatureResumeStatus,
  NewAwardDraft,
  NewCertificateDraft,
  NewExperienceDraft,
  NewProjectDraft,
  SavedResume,
  UpsertSavedResumeInput,
  VaultAward,
  VaultCertificate,
  VaultData,
  VaultExperience,
  VaultProject,
  VaultSkill,
} from "@uaps/shared/resume-builder";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/v1";
const WEB_BASE_URL =
  process.env.NEXT_PUBLIC_WEB_BASE_URL ?? "http://localhost:3000";

export const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

type ApiEnvelope<T> = {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
};

type ApiRequestOptions = RequestInit & {
  timeoutMs?: number;
};

type BinaryDownloadPayload = {
  blob: Blob;
  fileName: string;
};

export type SessionUser = {
  userId: string;
  email: string;
  name: string;
  githubLogin: string;
};

export type MutationResult<T> = {
  ok: boolean;
  data: T | null;
  message?: string;
  statusCode?: number;
};

export type ResumeBuilderSnapshotResponse = {
  savedResumes: SavedResume[];
  vault: VaultData;
};

const createTimedAbortController = (
  timeoutMs: number,
  externalSignal?: AbortSignal | null,
) => {
  const controller = new AbortController();
  let timedOut = false;

  const timerId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timerId);
      externalSignal?.removeEventListener("abort", onExternalAbort);
    },
  };
};

const request = async <T>(path: string, options?: ApiRequestOptions) => {
  const { timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS, signal, ...fetchOptions } =
    options ?? {};
  const mergedHeaders: HeadersInit = {
    "Content-Type": "application/json",
  };

  if (fetchOptions.headers) {
    Object.assign(mergedHeaders, fetchOptions.headers);
  }

  const timer = createTimedAbortController(timeoutMs, signal);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      credentials: "include",
      cache: "no-store",
      ...fetchOptions,
      headers: mergedHeaders,
      signal: timer.signal,
    });

    if (response.status === 204) {
      return { ok: true, data: null as T | null, response };
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) {
      return {
        ok: response.ok,
        data: null as T | null,
        error: {
          code: response.ok ? "NO_JSON" : "REQUEST_FAILED",
          message: response.ok
            ? "No JSON payload"
            : `Request failed with status ${response.status}`,
        },
        response,
      };
    }

    const body = (await response.json()) as ApiEnvelope<T>;

    return {
      ok: response.ok && body.ok,
      data: (body.data ?? null) as T | null,
      error: body.error,
      response,
    };
  } catch (error) {
    const message = timer.didTimeout()
      ? `Request timed out after ${timeoutMs}ms`
      : error instanceof Error
        ? error.message
        : "Network request failed";

    return {
      ok: false,
      data: null as T | null,
      error: {
        code: timer.didTimeout() ? "REQUEST_TIMEOUT" : "NETWORK_ERROR",
        message,
      },
      response: undefined,
    };
  } finally {
    timer.cleanup();
  }
};

const extractFileName = (
  contentDisposition: string | null,
  fallback: string,
) => {
  if (!contentDisposition) {
    return fallback;
  }

  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(contentDisposition);
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1]);
  }

  const quotedMatch = /filename="([^"]+)"/i.exec(contentDisposition);
  if (quotedMatch?.[1]) {
    return quotedMatch[1];
  }

  const plainMatch = /filename=([^;]+)/i.exec(contentDisposition);
  if (plainMatch?.[1]) {
    return plainMatch[1].trim();
  }

  return fallback;
};

const downloadBinary = async (
  path: string,
  fallbackFileName: string,
  options?: ApiRequestOptions,
): Promise<MutationResult<BinaryDownloadPayload>> => {
  const { timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS, signal, ...fetchOptions } =
    options ?? {};
  const timer = createTimedAbortController(timeoutMs, signal);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      credentials: "include",
      cache: "no-store",
      ...fetchOptions,
      signal: timer.signal,
    });

    if (!response.ok) {
      const contentType = response.headers.get("content-type") ?? "";

      if (contentType.includes("application/json")) {
        const body = (await response.json()) as ApiEnvelope<null>;
        return {
          ok: false,
          data: null,
          message:
            body.error?.message ??
            `Request failed with status ${response.status}`,
          statusCode: response.status,
        };
      }

      return {
        ok: false,
        data: null,
        message: `Request failed with status ${response.status}`,
        statusCode: response.status,
      };
    }

    const blob = await response.blob();
    const fileName = extractFileName(
      response.headers.get("content-disposition"),
      fallbackFileName,
    );

    return {
      ok: true,
      data: { blob, fileName },
      statusCode: response.status,
    };
  } catch (error) {
    return {
      ok: false,
      data: null,
      message: timer.didTimeout()
        ? `Request timed out after ${timeoutMs}ms`
        : error instanceof Error
          ? error.message
          : "Network request failed",
    };
  } finally {
    timer.cleanup();
  }
};

const toMutationResult = async <T>(
  promise: Promise<Awaited<ReturnType<typeof request<T>>>>,
): Promise<MutationResult<T>> => {
  const result = await promise;
  return {
    ok: result.ok,
    data: result.data,
    message: result.error?.message,
    statusCode: result.response?.status,
  };
};

const createEntityCrudClient = <TEntity, TInput>(resourcePath: string) => ({
  create: (payload: TInput, options?: ApiRequestOptions) =>
    toMutationResult(
      request<TEntity>(resourcePath, {
        ...options,
        method: "POST",
        body: JSON.stringify(payload),
      }),
    ),
  update: (id: string, payload: TInput, options?: ApiRequestOptions) =>
    toMutationResult(
      request<TEntity>(`${resourcePath}/${id}`, {
        ...options,
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    ),
  remove: (id: string, options?: ApiRequestOptions) =>
    toMutationResult(
      request<null>(`${resourcePath}/${id}`, {
        ...options,
        method: "DELETE",
      }),
    ),
});

const skillsApi = createEntityCrudClient<VaultSkill, CreateSkillInput>(
  "/resume-builder/skills",
);
const projectsApi = createEntityCrudClient<VaultProject, NewProjectDraft>(
  "/resume-builder/projects",
);
const experiencesApi = createEntityCrudClient<
  VaultExperience,
  NewExperienceDraft
>("/resume-builder/experiences");
const certificatesApi = createEntityCrudClient<
  VaultCertificate,
  NewCertificateDraft
>("/resume-builder/certificates");
const awardsApi = createEntityCrudClient<VaultAward, NewAwardDraft>(
  "/resume-builder/awards",
);
const resumesApi = createEntityCrudClient<
  SavedResume,
  Omit<UpsertSavedResumeInput, "resumeId">
>("/resume-builder/resumes");

export const buildGithubLoginUrl = (returnTo: string = `${WEB_BASE_URL}/`) => {
  const url = new URL(`${API_BASE_URL}/auth/github/start`);
  url.searchParams.set("returnTo", returnTo);
  return url.toString();
};

export const getSession = async (options?: ApiRequestOptions) =>
  (await request<SessionUser | null>("/auth/session", options)).data;

export const logout = async (options?: ApiRequestOptions) =>
  (await request<null>("/auth/logout", { ...options, method: "POST" })).ok;

export const getResumeBuilderSnapshot = async (options?: ApiRequestOptions) =>
  (
    await request<ResumeBuilderSnapshotResponse>(
      "/resume-builder/snapshot",
      options,
    )
  ).data;

export const createResumeBuilderSkill = skillsApi.create;
export const updateResumeBuilderSkill = skillsApi.update;
export const deleteResumeBuilderSkill = skillsApi.remove;

export const createResumeBuilderProject = projectsApi.create;
export const updateResumeBuilderProject = projectsApi.update;
export const deleteResumeBuilderProject = projectsApi.remove;

export const createResumeBuilderExperience = experiencesApi.create;
export const updateResumeBuilderExperience = experiencesApi.update;
export const deleteResumeBuilderExperience = experiencesApi.remove;

export const createResumeBuilderCertificate = certificatesApi.create;
export const updateResumeBuilderCertificate = certificatesApi.update;
export const deleteResumeBuilderCertificate = certificatesApi.remove;

export const createResumeBuilderAward = awardsApi.create;
export const updateResumeBuilderAward = awardsApi.update;
export const deleteResumeBuilderAward = awardsApi.remove;

export const createResumeBuilderResume = resumesApi.create;
export const updateResumeBuilderResume = resumesApi.update;
export const deleteResumeBuilderResume = resumesApi.remove;

export const duplicateResumeBuilderResume = async (
  resumeId: string,
  payload: { duplicatedAt: string },
  options?: ApiRequestOptions,
) =>
  toMutationResult(
    request<SavedResume>(`/resume-builder/resumes/${resumeId}/duplicate`, {
      ...options,
      method: "POST",
      body: JSON.stringify(payload),
    }),
  );

export const updateResumeBuilderStatus = async (
  resumeId: string,
  payload: { status: FeatureResumeStatus },
  options?: ApiRequestOptions,
) =>
  toMutationResult(
    request<SavedResume>(`/resume-builder/resumes/${resumeId}/status`, {
      ...options,
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  );

export const updateResumeBuilderVisibility = async (
  resumeId: string,
  payload: { visibility: string },
  options?: ApiRequestOptions,
) =>
  toMutationResult(
    request<SavedResume>(`/resume-builder/resumes/${resumeId}/visibility`, {
      ...options,
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  );

export const getResumeBuilderPublicResumes = async (
  options?: ApiRequestOptions,
) =>
  (
    await request<SavedResume[]>(
      "/resume-builder/resumes/public",
      options,
    )
  ).data;

export const analyzeResumeBuilderJobDescription = async (
  payload: AnalyzeJobDescriptionRequest,
  options?: ApiRequestOptions,
) =>
  toMutationResult(
    request<AnalyzeJobDescriptionResult>("/resume-builder/analyze-jd", {
      ...options,
      method: "POST",
      body: JSON.stringify(payload),
    }),
  );

export const downloadResumeBuilderPdf = async (
  resumeId: string,
  options?: ApiRequestOptions,
) =>
  downloadBinary(
    `/resume-builder/resumes/${resumeId}/export`,
    "resume.pdf",
    options,
  );

export const previewResumeBuilderPdf = async (
  payload: { resume: SavedResume; vault: VaultData },
  options?: ApiRequestOptions,
) =>
  downloadBinary("/resume-builder/export/preview", "resume.pdf", {
    ...options,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
