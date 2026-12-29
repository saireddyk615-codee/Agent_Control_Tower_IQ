import { readPortalJson } from "@/lib/security/portalAccess";
import { readProjectText } from "@/lib/watchtower/projectFiles";
import { join } from "node:path";
import { validationErrorResponse } from "@/lib/security/validateRequest";
import { approvedPortalRepo } from "@/lib/watchtower/watchtowerValidation";
import { toWatchtowerUserReport } from "@/lib/watchtower/watchtowerUserReport";
import type { WatchtowerRunResult } from "@/types/security";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await readPortalJson(request);
    const repoPath = await approvedPortalRepo(body.repoPath);
    const report = JSON.parse(await readProjectText(repoPath, join(repoPath, ".agent-control-tower", "watchtower-latest.json"))) as WatchtowerRunResult;
    return Response.json({ result: report, userReport: toWatchtowerUserReport(report) });
  } catch (error) {
    return validationErrorResponse(error, "No local Agent Watchtower report is available for this repository.");
  }
}
