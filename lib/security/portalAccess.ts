import { createHash, timingSafeEqual } from "node:crypto";
import { readJsonObject, RequestValidationError } from "./validateRequest.ts";

export function portalAccessError(request: Request): RequestValidationError | undefined {
  const password = process.env.WATCHTOWER_PASSWORD;
  if (!password || password.length < 20) {
    return new RequestValidationError("Set WATCHTOWER_PASSWORD (at least 20 characters) to enable the portal.", 503);
  }
  const expected = "Basic " + Buffer.from("watchtower:" + password).toString("base64");
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(expected))) {
    return new RequestValidationError("Sign in to Watchtower.", 401);
  }
  const origin = request.headers.get("origin");
  if (request.method === "POST" && origin && origin !== new URL(request.url).origin &&
      origin !== new URL(request.url).protocol + "//" + request.headers.get("host")) {
    return new RequestValidationError("Cross-origin requests are forbidden.", 403);
  }
}

export async function readPortalJson(request: Request) {
  const denied = portalAccessError(request);
  if (denied) throw denied;
  return readJsonObject(request);
}

// Both Azure routes share the single local operator's budget in this server process.
const shared = globalThis as typeof globalThis & { watchtowerAzureBudget?: { start: number; used: number } };
export function reserveAzureQueries(count: number) {
  const now = Date.now();
  if (!shared.watchtowerAzureBudget || now - shared.watchtowerAzureBudget.start >= 60_000) {
    shared.watchtowerAzureBudget = { start: now, used: 0 };
  }
  if (shared.watchtowerAzureBudget.used + count > 100) {
    throw new RequestValidationError("Azure query limit reached. Try again in one minute.", 429);
  }
  shared.watchtowerAzureBudget.used += count;
}
