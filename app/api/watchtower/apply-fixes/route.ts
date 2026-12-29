import { readPortalJson } from "@/lib/security/portalAccess";
import { readProjectText } from "@/lib/watchtower/projectFiles";
import { join } from "node:path";
import { RequestValidationError, validationErrorResponse } from "@/lib/security/validateRequest";
import { applySelectedWatchtowerSafeFixes } from "@/lib/watchtower/safeFixEngine";
import { approvedPortalRepo } from "@/lib/watchtower/watchtowerValidation";
import type { WatchtowerRunResult } from "@/types/security";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await readPortalJson(request);
    const repoPath = await approvedPortalRepo(body.repoPath);
    if (!Array.isArray(body.fixIds) || body.fixIds.length > 200 || !body.fixIds.every((id) => typeof id === "string" && id.length <= 100)) {
      throw new RequestValidationError("fixIds must be a bounded string array.");
    }
    const result = JSON.parse(await readProjectText(repoPath, join(repoPath, ".agent-control-tower", "watchtower-latest.json"))) as WatchtowerRunResult;
    return Response.json(await applySelectedWatchtowerSafeFixes(repoPath, result, body.fixIds));
  } catch (error) {
    return validationErrorResponse(error, "Watchtower could not apply the selected safe fixes.");
  }
}
