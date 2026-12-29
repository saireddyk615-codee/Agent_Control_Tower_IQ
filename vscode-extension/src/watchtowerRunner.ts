import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import type * as vscode from "vscode";

export type WatchtowerSeverity = "critical" | "high" | "medium" | "low";

export interface WatchtowerCliFinding {
  id: string;
  severity: WatchtowerSeverity;
  category: string;
  file?: string;
  line?: number;
  evidence?: string;
  title: string;
  explanation: string;
  recommendation: string;
  safeFixAvailable?: boolean;
}

export interface WatchtowerCliResult {
  decision: "safe" | "needs_review" | "blocked";
  riskScore: number;
  checksRun: string[];
  findings: WatchtowerCliFinding[];
  fixPlan: { id?: string; title: string; file?: string; recommendedFix: string; humanApprovalRequired: boolean; safePatchPreview?: string }[];
  artifacts: { path: string; description: string }[];
  summary: string;
  timestamp?: string;
  cliCommand?: string;
}

export function parseWatchtowerResult(value: string): WatchtowerCliResult {
  const parsed = JSON.parse(value) as Partial<WatchtowerCliResult>;
  if (!["safe", "needs_review", "blocked"].includes(parsed.decision ?? "") || !Array.isArray(parsed.findings)) {
    throw new Error("Watchtower CLI returned an invalid result.");
  }
  return {
    decision: parsed.decision as WatchtowerCliResult["decision"],
    riskScore: typeof parsed.riskScore === "number" ? parsed.riskScore : 0,
    checksRun: Array.isArray(parsed.checksRun) ? parsed.checksRun : [],
    findings: parsed.findings,
    fixPlan: Array.isArray(parsed.fixPlan) ? parsed.fixPlan : [],
    artifacts: Array.isArray(parsed.artifacts) ? parsed.artifacts : [],
    summary: typeof parsed.summary === "string" ? parsed.summary : "Agent Watchtower scan complete.",
    timestamp: parsed.timestamp,
  };
}

export async function runWatchtowerScan(options: {
  workspacePath: string;
  extensionPath: string;
  checks: "quick" | "full" | string;
  applySafeFixes?: boolean;
  output?: vscode.OutputChannel;
}): Promise<WatchtowerCliResult> {
  const cli = join(options.extensionPath, "out", "scanner.mjs");
  const args = [cli, "scan", "--repo", options.workspacePath, "--checks", options.checks, ...(options.applySafeFixes ? ["--apply-safe-fixes"] : []), "--output", "json"];
  const command = `node ${args.map((item) => JSON.stringify(item)).join(" ")}`;
  options.output?.appendLine(`Scan started: ${options.checks}`);
  const stdout = await new Promise<string>((resolvePromise, reject) => {
    const child = spawn(process.execPath, args, { cwd: dirname(cli), shell: false, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } });
    let output = "";
    let error = "";
    child.stdout.on("data", (data: Buffer) => { output += data.toString(); });
    child.stderr.on("data", (data: Buffer) => { error += data.toString(); });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolvePromise(output.trim()) : reject(new Error(error.trim() || `Watchtower CLI exited with code ${code}.`)));
  });
  return { ...parseWatchtowerResult(stdout), cliCommand: command };
}

export async function runWatchtowerCommand(workspacePath: string, extensionPath: string, command: "install-hook" | "generate-instructions") {
  const cli = join(extensionPath, "out", "scanner.mjs");
  return new Promise<string>((resolvePromise, reject) => {
    const child = spawn(process.execPath, [cli, command, "--repo", workspacePath], { cwd: dirname(cli), shell: false, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } });
    let output = "";
    let error = "";
    child.stdout.on("data", (data: Buffer) => { output += data.toString(); });
    child.stderr.on("data", (data: Buffer) => { error += data.toString(); });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolvePromise(output.trim()) : reject(new Error(error.trim() || `Watchtower CLI exited with code ${code}.`)));
  });
}
