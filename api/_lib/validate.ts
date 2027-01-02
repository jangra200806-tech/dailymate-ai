import { HttpError } from "./http.js";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type StringRule = {
  label: string;
  min?: number;
  max: number;
};

function invalid(message: string): HttpError {
  return new HttpError(400, message, "VALIDATION");
}

/** Validate a required string field, trimming surrounding whitespace. */
export function readString(value: unknown, rule: StringRule): string {
  if (value === undefined || value === null) {
    throw invalid(`${rule.label} is required.`);
  }
  if (typeof value !== "string") {
    throw invalid(`${rule.label} must be text.`);
  }

  const text = value.replace(/\r\n/g, "\n").trim();
  const min = rule.min ?? 1;

  if (text.length < min) {
    throw invalid(
      min <= 1 ? `${rule.label} is required.` : `${rule.label} must be at least ${min} characters.`,
    );
  }
  if (text.length > rule.max) {
    throw invalid(`${rule.label} must be ${rule.max.toLocaleString("en-US")} characters or fewer.`);
  }

  return text;
}

/** Validate an optional string field. Missing or blank values become "". */
export function readOptionalString(value: unknown, rule: Omit<StringRule, "min">): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") {
    throw invalid(`${rule.label} must be text.`);
  }

  const text = value.replace(/\r\n/g, "\n").trim();
  if (!text) return "";
  if (text.length > rule.max) {
    throw invalid(`${rule.label} must be ${rule.max.toLocaleString("en-US")} characters or fewer.`);
  }
  return text;
}

type EnumRule<T extends string> = {
  label: string;
  fallback?: T;
};

/** Validate that a field is one of the allowed values. */
export function readEnum<T extends string>(value: unknown, allowed: readonly T[], rule: EnumRule<T>): T {
  if ((value === undefined || value === null || value === "") && rule.fallback !== undefined) {
    return rule.fallback;
  }
  if (typeof value === "string" && (allowed as readonly string[]).includes(value)) {
    return value as T;
  }
  throw invalid(`${rule.label} must be one of: ${allowed.join(", ")}.`);
}

type IntegerRule = {
  label: string;
  min: number;
  max: number;
  fallback?: number;
};

/** Validate an optional integer field (numbers or numeric strings). */
export function readInteger(value: unknown, rule: IntegerRule): number {
  if ((value === undefined || value === null || value === "") && rule.fallback !== undefined) {
    return rule.fallback;
  }
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isInteger(parsed) || parsed < rule.min || parsed > rule.max) {
    throw invalid(`${rule.label} must be a whole number between ${rule.min} and ${rule.max}.`);
  }
  return parsed;
}
