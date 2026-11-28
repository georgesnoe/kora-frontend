import { HttpErrorResponse } from "@angular/common/http";
import type { ErrorResponse } from "../models/auth.models";

export interface ApiFailure {
  readonly message: string;
  readonly status: number;
  readonly code?: string;
  readonly fieldErrors: Readonly<Record<string, string>>;
}

function isErrorResponse(value: unknown): value is ErrorResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Partial<ErrorResponse>;
  return (
    typeof candidate.message === "string" &&
    typeof candidate.status === "number"
  );
}

/**
 * Normalises anything thrown by HttpClient into a predictable shape that the UI
 * can render without leaking implementation details.
 */
export function toApiFailure(error: unknown, fallback: string): ApiFailure {
  if (error instanceof HttpErrorResponse) {
    const body: unknown = error.error;

    if (isErrorResponse(body)) {
      return {
        message: body.message,
        status: body.status,
        code: body.code,
        fieldErrors: body.fieldErrors ?? {},
      };
    }

    if (typeof body === "string" && body.trim().length > 0) {
      return {
        message: body,
        status: error.status,
        fieldErrors: {},
      };
    }

    if (error.status === 0) {
      return {
        message:
          "We could not reach the Kora API. Check your connection and try again.",
        status: 0,
        fieldErrors: {},
      };
    }

    return {
      message: error.message || fallback,
      status: error.status,
      fieldErrors: {},
    };
  }

  if (error instanceof Error && error.message) {
    return { message: error.message, status: 0, fieldErrors: {} };
  }

  return { message: fallback, status: 0, fieldErrors: {} };
}
