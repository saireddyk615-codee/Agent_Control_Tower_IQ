import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { link, mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { portalAccessError, reserveAzureQueries } from "../lib/security/portalAccess.ts";
import { MAX_REQUEST_BODY_LENGTH, readJsonObject } from "../lib/security/validateRequest.ts";
import { approvedPortalRepo } from "../lib/watchtower/watchtowerValidation.ts";
import { writeProjectFile } from "../lib/watchtower/projectFiles.ts";

test("portal requires configured credentials and refuses foreign browser origins", (t) => {
  const password = randomUUID();
  const previous = process.env.WATCHTOWER_PASSWORD;
  t.after(() => {
    if (previous === undefined) delete process.env.WATCHTOWER_PASSWORD;
    else process.env.WATCHTOWER_PASSWORD = previous;
  });
  const url = "http://localhost:3000/api/watchtower/scan";
  delete process.env.WATCHTOWER_PASSWORD;
  assert.equal(portalAccessError(new Request(url)).status, 503);
  process.env.WATCHTOWER_PASSWORD = password;
  assert.equal(portalAccessError(new Request(url)).status, 401);
  const authorization = "Basic " + Buffer.from("watchtower:" + password).toString("base64");
  const post = (origin) => new Request(url, { method: "POST", headers: { authorization, origin } });
  assert.equal(portalAccessError(post("https://example.invalid")).status, 403);
  assert.equal(portalAccessError(post(new URL(url).origin)), undefined);
});

test("Azure quota counts queries across batches", () => {
  reserveAzureQueries(50);
  reserveAzureQueries(50);
  assert.throws(() => reserveAzureQueries(1), { status: 429 });
});

test("JSON reader counts streamed bytes and cancels at the limit", async () => {
  let cancelled = false;
  const body = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(64_000)); },
    cancel() { cancelled = true; },
  });
  const request = new Request("http://localhost", {
    method: "POST", headers: { "Content-Type": "application/json" }, body, duplex: "half",
  });
  await assert.rejects(readJsonObject(request), { status: 413 });
  assert.ok(cancelled);
  const value = '{"text":"' + "é".repeat((MAX_REQUEST_BODY_LENGTH - 12) / 2) + '"}';
  const valid = new Request("http://localhost", { method: "POST", headers: request.headers, body: value });
  assert.deepEqual(await readJsonObject(valid), JSON.parse(value));
});

test("project access and writes stay inside the selected directory", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "tower-file-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const approved = join(root, "approved");
  const other = join(root, "other");
  await mkdir(approved);
  await mkdir(other);
  await assert.rejects(approvedPortalRepo(other), { status: 403 });
  const marker = join(other, "report.txt");
  await writeFile(marker, "original");
  await symlink(other, join(approved, "reports"), "dir");
  await assert.rejects(writeProjectFile(approved, join(approved, "reports", "report.txt"), "updated"));
  await symlink(marker, join(approved, "report.txt"));
  await assert.rejects(writeProjectFile(approved, join(approved, "report.txt"), "updated"));
  const shared = join(approved, "hard-linked.txt");
  await link(marker, shared);
  await writeProjectFile(approved, shared, "replacement");
  assert.equal(await readFile(shared, "utf8"), "replacement");
  assert.equal(await readFile(marker, "utf8"), "original");
});
