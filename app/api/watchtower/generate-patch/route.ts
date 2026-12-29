import { readPortalJson } from "@/lib/security/portalAccess";
import { readProjectText } from "@/lib/watchtower/projectFiles";
import { join } from "node:path";
import { RequestValidationError, validationErrorResponse } from "@/lib/security/validateRequest";
import { generateWatchtowerPatchPreview } from "@/lib/watchtower/patchPreview";
import { approvedPortalRepo } from "@/lib/watchtower/watchtowerValidation";
import type { WatchtowerRunResult } from "@/types/security";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await readPortalJson(request);
    const repoPath = await approvedPortalRepo(body.repoPath);
    const ids = Array.isArray(body.fixIds) ? body.fixIds.map((id) => typeof id === "string" ? id.replace(/^FIX-/, "") : id) : body.findingIds;
    if (!Array.isArray(ids) || !ids.length || ids.length > 500 || !ids.every((id) => typeof id === "string" && id.length <= 100)) {
      throw new RequestValidationError("Select at least one finding for the patch preview.");
    }
    const result = JSON.parse(await readProjectText(repoPath, join(repoPath, ".agent-control-tower", "watchtower-latest.json"))) as WatchtowerRunResult;
    return Response.json(await generateWatchtowerPatchPreview(repoPath, result, ids as string[]));
  } catch (error) {
    return validationErrorResponse(error, "Watchtower could not generate the manual-review patch preview.");
  }
}
