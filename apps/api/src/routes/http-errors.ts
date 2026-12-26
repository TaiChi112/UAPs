import { z } from "zod";

import { RepositoryNotFoundError } from "../db/repositories/repository-errors";

export type HttpErrorStatus = 400 | 401 | 403 | 404 | 409 | 500 | 503;

export type ApiErrorResponse = {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};

export type FormattedHttpError = {
  status: HttpErrorStatus;
  body: ApiErrorResponse;
};

export const unauthorizedError: ApiErrorResponse = {
  ok: false,
  error: {
    code: "UNAUTHORIZED",
    message: "Authentication required",
  },
};

export const notFoundError = (resource: string): ApiErrorResponse => ({
  ok: false,
  error: {
    code: "NOT_FOUND",
    message: `${resource} not found`,
  },
});

const extractErrorCode = (error: unknown): string | undefined => {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined;
  }
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
};

export const formatError = (
  error: unknown,
  fallbackMessage: string,
): FormattedHttpError => {
  if (error instanceof z.ZodError) {
    return {
      status: 400,
      body: {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Request payload is invalid",
          details: z.treeifyError(error),
        },
      },
    };
  }

  if (error instanceof RepositoryNotFoundError) {
    return {
      status: 404,
      body: notFoundError(error.resource),
    };
  }

  const code = extractErrorCode(error);

  if (code === "P2025") {
    return {
      status: 404,
      body: {
        ok: false,
        error: {
          code: "NOT_FOUND",
          message: "Requested resource was not found",
        },
      },
    };
  }

  if (code === "23505" || code === "P2002") {
    return {
      status: 409,
      body: {
        ok: false,
        error: {
          code: "CONFLICT",
          message: "A record with this value already exists",
        },
      },
    };
  }

  if (code === "23503" || code === "P2003" || code === "22P02") {
    return {
      status: 400,
      body: {
        ok: false,
        error: {
          code: "BAD_REQUEST",
          message: "Invalid resource identifier or reference",
        },
      },
    };
  }

  return {
    status: 500,
    body: {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: fallbackMessage,
      },
    },
  };
};
