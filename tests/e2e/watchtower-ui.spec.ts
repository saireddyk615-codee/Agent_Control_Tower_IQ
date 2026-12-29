import { expect, test } from "@playwright/test";

const fixtureRepo = process.env.WATCHTOWER_E2E_ROOT!;

const checks = ["Repo safety", "Agent / MCP config", "Git diff / scope creep", "Secrets & sensitive data", "Package & workflow risks", "Output firewall", "Generate safety files", "Code security review"];

test("Watchtower buttons drive the real local workflow", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
  await page.goto("/watchtower");
  await expect(page.getByRole("heading", { name: "Agent Watchtower" })).toBeVisible();
  for (const label of ["Watchtower", "Reports", "Compare", "IDE Extension", "Submission"]) await expect(page.getByRole("link", { name: label, exact: true })).toBeVisible();
  for (const label of ["Agent Preflight", "Repo Guardian", "Diff Guard", "Output Firewall", "Safe Handoff", "Safety Compiler", "Control Tower"]) await expect(page.getByRole("navigation").getByText(label, { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Run Scan", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Load Demo Project", exact: true }).click();
  await expect(page.getByLabel("Repository path")).toHaveValue("data/demo");
  await page.getByLabel("Repository path").fill(fixtureRepo);
  await expect(page.getByLabel("Repository path")).toHaveValue(fixtureRepo);
  await page.getByRole("button", { name: "Select All", exact: true }).click();
  for (const label of checks) await expect(page.getByLabel(label, { exact: true })).toBeChecked();
  await page.getByRole("button", { name: "Clear All", exact: true }).click();
  for (const label of checks) await expect(page.getByLabel(label, { exact: true })).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Run Scan", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Quick Scan", exact: true }).click();
  await expect(page.getByLabel("Repo safety", { exact: true })).toBeChecked();
  await expect(page.getByLabel("Code security review", { exact: true })).not.toBeChecked();
  await page.getByRole("button", { name: "Full Scan", exact: true }).click();
  for (const label of checks) await expect(page.getByLabel(label, { exact: true })).toBeChecked();
  await page.getByRole("button", { name: "Run Scan", exact: true }).click();
  await expect(page.getByText("Scan completed — no source code was uploaded or executed.", { exact: true })).toBeVisible();
  await expect(page.getByText("Unhandled Runtime Error", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Recommended fix", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Fix Plan", exact: true })).toBeVisible();
  await expect(page.getByText("Raw JSON response", { exact: true })).toBeVisible();
  await expect(page.locator("details").filter({ hasText: "Raw JSON" })).not.toHaveAttribute("open", "");
  const safeButton = page.getByRole("button", { name: "Select All Safe Fixes", exact: true });
  if (await safeButton.isEnabled()) {
    await safeButton.click();
    await expect(page.getByRole("button", { name: "Fix Selected Safe Issues", exact: true })).toBeEnabled();
    await page.getByRole("button", { name: "Fix Selected Safe Issues", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Safe fix results" })).toBeVisible();
    await expect(page.getByText("Re-scan to verify the applied fixes.", { exact: true })).toBeVisible();
  } else {
    await expect(page.getByRole("button", { name: "Fix Selected Safe Issues", exact: true })).toBeDisabled();
  }
  await page.getByRole("button", { name: "Generate Patch for Review", exact: true }).click();
  await expect(page.getByText("Manual-review patch preview", { exact: true })).toBeVisible();
  await expect(page.getByText(/watchtower-suggested-fixes\.patch/)).toBeVisible();
  const pdfDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF Report", exact: true }).click();
  await pdfDownload;
  await expect(page.getByRole("status").filter({ hasText: /WATCHTOWER_SECURITY_REPORT\.pdf/ })).toBeVisible();
  const jsonDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download JSON", exact: true }).click();
  await jsonDownload;
  await page.getByRole("button", { name: "Re-scan", exact: true }).click();
  await expect(page.getByText("Scan completed — no source code was uploaded or executed.", { exact: true })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("Reports and integrations actions work", async ({ page }) => {
  await page.goto("/reports");
  const pathInput = page.getByLabel("Repository path", { exact: true });
  await pathInput.fill(fixtureRepo);
  await expect(pathInput).toHaveValue(fixtureRepo);
  const loadReport = page.getByRole("button", { name: "Load Latest Report", exact: true });
  await expect(loadReport).toBeEnabled();
  await loadReport.click();
  await expect(page.getByText("Latest local Watchtower report loaded.", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Fix Plan", exact: true })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  await download;
  await expect(page.getByText(/PDF downloaded/)).toBeVisible();
  await page.goto("/integrations");
  await expect(page.getByRole("heading", { name: "Install from VSIX" })).toBeVisible();
  await expect(page.getByText(/Agent Watchtower: Run Quick Scan/)).toBeVisible();
});

test("button APIs validate, scan, patch, and generate PDF", async ({ request }) => {
  const invalid = await request.post("/api/watchtower/ui-scan", { data: { repoPath: "/", checks: ["repo_safety"] } });
  expect(invalid.status()).toBe(400);
  const scan = await request.post("/api/watchtower/ui-scan", { data: { repoPath: fixtureRepo, checks: ["repo_safety", "secrets_sensitive_data", "git_diff_scope"] } });
  expect(scan.ok()).toBeTruthy();
  const report = await scan.json();
  expect(report.findings.length).toBeGreaterThan(0);
  const manual = report.findings.find((finding: { humanApprovalRequired: boolean }) => finding.humanApprovalRequired);
  const patch = await request.post("/api/watchtower/generate-patch", { data: { repoPath: fixtureRepo, fixIds: [`FIX-${manual.id}`] } });
  expect(patch.ok()).toBeTruthy();
  expect((await patch.json()).manualReviewRequired).toBe(true);
  const fixes = await request.post("/api/watchtower/apply-fixes", { data: { repoPath: fixtureRepo, fixIds: [manual.id] } });
  expect(fixes.ok()).toBeTruthy();
  expect((await fixes.json()).skipped.length).toBe(1);
  const pdf = await request.post("/api/watchtower/pdf-report", { data: { repoPath: fixtureRepo } });
  expect(pdf.ok()).toBeTruthy();
  expect((await pdf.body()).length).toBeGreaterThan(500);
});

test("invalid and quoted repo paths are handled without a Next.js error overlay", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
  await page.goto("/watchtower");
  await page.getByLabel("Repository path").fill("/bad/path");
  await expect(page.getByRole("button", { name: "Run Scan", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Run Scan", exact: true }).click();
  await expect(page.getByText("Directory does not exist: /bad/path", { exact: true })).toBeVisible();
  await expect(page.getByText("Unhandled Runtime Error", { exact: true })).toHaveCount(0);
  await page.getByLabel("Repository path").fill(` "${fixtureRepo}" `);
  await page.getByRole("button", { name: "Run Scan", exact: true }).click();
  await expect(page.getByText("Scan completed — no source code was uploaded or executed.", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Repository path")).toHaveValue(fixtureRepo);
  expect(consoleErrors.filter((message) => !message.includes("status of 400"))).toEqual([]);
});

test("Compare page loads demo paths and compares existing local reports", async ({ page }) => {
  await page.goto("/compare");
  await page.getByRole("button", { name: "Load Demo Paths", exact: true }).click();
  await expect(page.getByLabel("Repo paths — one per line")).toHaveValue(/data\/demo/);
  await page.getByRole("button", { name: "Compare Projects", exact: true }).click();
  await expect(page.getByText("Executive summary", { exact: true })).toBeVisible();
  await expect(page.getByText("Repeated baseline risks", { exact: true }).first()).toBeVisible();
});

test("sensitive APIs require credentials and enforce project approval", async ({ baseURL, request }) => {
  // Node's fetch has no access to the test browser's cached Basic credentials.
  for (const path of ["/api/watchtower/install-hook", "/api/watchtower/report", "/api/foundry-iq/enrich", "/api/scan"]) {
    const response = await fetch(new URL(path, baseURL), {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    });
    expect(response.status).toBe(401);
  }
  const denied = await request.post("/api/watchtower/report", { data: { repoPath: process.cwd() } });
  expect(denied.status()).toBe(403);
});
