import { portalAccessError } from "./lib/security/portalAccess";

import { validationErrorResponse } from "./lib/security/validateRequest";

export function proxy(request: Request) {
  const denied = portalAccessError(request);
  if (denied) return validationErrorResponse(denied, "Sign in to Watchtower.");
}

export const config = { matcher: ["/((?!_next/|api/|favicon.ico$).*)"] };
