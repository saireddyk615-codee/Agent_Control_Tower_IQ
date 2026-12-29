import { readPortalJson } from "@/lib/security/portalAccess";
import { readProjectText } from "@/lib/watchtower/projectFiles";
import { join } from "node:path";
import { RequestValidationError, validationErrorResponse } from "@/lib/security/validateRequest";
import { approvedPortalRepo } from "@/lib/watchtower/watchtowerValidation";
import { toWatchtowerUserReport } from "@/lib/watchtower/watchtowerUserReport";
import type { WatchtowerRunResult } from "@/types/security";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await readPortalJson(request);
    const repoPath = await approvedPortalRepo(body.repoPath);
    try {
      const report = JSON.parse(await readProjectText(repoPath, join(repoPath, ".agent-control-tower", "watchtower-latest.json"))) as WatchtowerRunResult;
      return Response.json(toWatchtowerUserReport(report));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        throw new RequestValidationError("No latest Watchtower report found. Run a scan first.", 404);
      }
      throw error;
    }
  } catch (error) {
    return validationErrorResponse(error, "No latest Watchtower report found. Run a scan first.");
  }
}
