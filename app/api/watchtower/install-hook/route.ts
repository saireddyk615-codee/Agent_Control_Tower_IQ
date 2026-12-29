import { readPortalJson } from "@/lib/security/portalAccess";
import { validationErrorResponse } from "@/lib/security/validateRequest";
import { installWatchtowerPreCommitHook } from "@/lib/watchtower/gitHookInstaller";
import { approvedPortalRepo } from "@/lib/watchtower/watchtowerValidation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await readPortalJson(request);
    const repoPath = await approvedPortalRepo(body.repoPath);
    return Response.json(await installWatchtowerPreCommitHook(repoPath));
  } catch (error) {
    return validationErrorResponse(error, "Agent Watchtower could not install the local pre-commit gate.");
  }
}
