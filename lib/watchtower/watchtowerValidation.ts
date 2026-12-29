import { realpath } from "node:fs/promises";
import { basename, delimiter, resolve } from "node:path";
import { RequestValidationError } from "../security/validateRequest.ts";
import type { WatchtowerConfig } from "../../types/security.ts";
import { validateRepoDirectory } from "./pathValidation.ts";

function list(value: unknown, label: string): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 100 || !value.every((item) => typeof item === "string" && item.length <= 500)) {
    throw new RequestValidationError(`${label} must be a bounded string array.`);
  }
  return value.map((item) => item.trim()).filter(Boolean);
}

export async function validateWatchtowerRepoPath(value: unknown): Promise<string> {
  if (typeof value !== "string" || value.length > 4_096) throw new RequestValidationError("Enter a valid project folder path.");
  const validation = validateRepoDirectory(value);
  if (!validation.ok || !validation.repoPath) throw new RequestValidationError(validation.error ?? "Choose a valid project folder.");
  const canonical = await realpath(validation.repoPath);
  if (!validateRepoDirectory(canonical).ok) throw new RequestValidationError("Choose a project folder.");
  return canonical;
}

export async function approvedPortalRepo(value: unknown): Promise<string> {
  const canonical = await validateWatchtowerRepoPath(value);
  const roots = ["data/demo", "data/policies", ...(process.env.WATCHTOWER_PROJECT_ROOTS ?? "").split(delimiter).filter(Boolean)];
  for (const root of roots) {
    // Stale or unavailable configured roots never grant access.
    if (await realpath(resolve(root)).catch(() => undefined) === canonical) return canonical;
  }
  throw new RequestValidationError("Project folder is outside the configured Watchtower roots.", 403);
}

export async function watchtowerConfigFromBody(body: Record<string, unknown>): Promise<WatchtowerConfig> {
  const repoPath = await approvedPortalRepo(body.repoPath);
  const projectName = typeof body.projectName === "string" && body.projectName.trim() ? body.projectName.trim().slice(0, 240) : basename(repoPath);
  return {
    repoPath, projectName, watchMode: false, installGitHook: false,
    allowedFiles: list(body.allowedFiles, "allowedFiles"),
    blockedFiles: list(body.blockedFiles, "blockedFiles"),
    blockedTools: ["shell", "deploy", "publish", "credential-access"],
    approvalRequiredTools: ["write", "network", "dependency-install"],
    riskThreshold: 70,
  };
}
