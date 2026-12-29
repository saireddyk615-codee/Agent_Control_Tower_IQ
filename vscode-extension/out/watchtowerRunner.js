"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseWatchtowerResult = parseWatchtowerResult;
exports.runWatchtowerScan = runWatchtowerScan;
exports.runWatchtowerCommand = runWatchtowerCommand;
const node_child_process_1 = require("node:child_process");
const node_path_1 = require("node:path");
function parseWatchtowerResult(value) {
    const parsed = JSON.parse(value);
    if (!["safe", "needs_review", "blocked"].includes(parsed.decision ?? "") || !Array.isArray(parsed.findings)) {
        throw new Error("Watchtower CLI returned an invalid result.");
    }
    return {
        decision: parsed.decision,
        riskScore: typeof parsed.riskScore === "number" ? parsed.riskScore : 0,
        checksRun: Array.isArray(parsed.checksRun) ? parsed.checksRun : [],
        findings: parsed.findings,
        fixPlan: Array.isArray(parsed.fixPlan) ? parsed.fixPlan : [],
        artifacts: Array.isArray(parsed.artifacts) ? parsed.artifacts : [],
        summary: typeof parsed.summary === "string" ? parsed.summary : "Agent Watchtower scan complete.",
        timestamp: parsed.timestamp,
    };
}
async function runWatchtowerScan(options) {
    const cli = (0, node_path_1.join)(options.extensionPath, "out", "scanner.mjs");
    const args = [cli, "scan", "--repo", options.workspacePath, "--checks", options.checks, ...(options.applySafeFixes ? ["--apply-safe-fixes"] : []), "--output", "json"];
    const command = `node ${args.map((item) => JSON.stringify(item)).join(" ")}`;
    options.output?.appendLine(`Scan started: ${options.checks}`);
    const stdout = await new Promise((resolvePromise, reject) => {
        const child = (0, node_child_process_1.spawn)(process.execPath, args, { cwd: (0, node_path_1.dirname)(cli), shell: false, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } });
        let output = "";
        let error = "";
        child.stdout.on("data", (data) => { output += data.toString(); });
        child.stderr.on("data", (data) => { error += data.toString(); });
        child.on("error", reject);
        child.on("close", (code) => code === 0 ? resolvePromise(output.trim()) : reject(new Error(error.trim() || `Watchtower CLI exited with code ${code}.`)));
    });
    return { ...parseWatchtowerResult(stdout), cliCommand: command };
}
async function runWatchtowerCommand(workspacePath, extensionPath, command) {
    const cli = (0, node_path_1.join)(extensionPath, "out", "scanner.mjs");
    return new Promise((resolvePromise, reject) => {
        const child = (0, node_child_process_1.spawn)(process.execPath, [cli, command, "--repo", workspacePath], { cwd: (0, node_path_1.dirname)(cli), shell: false, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } });
        let output = "";
        let error = "";
        child.stdout.on("data", (data) => { output += data.toString(); });
        child.stderr.on("data", (data) => { error += data.toString(); });
        child.on("error", reject);
        child.on("close", (code) => code === 0 ? resolvePromise(output.trim()) : reject(new Error(error.trim() || `Watchtower CLI exited with code ${code}.`)));
    });
}
