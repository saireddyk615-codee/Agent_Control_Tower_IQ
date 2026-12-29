import { readProjectText, writeProjectFile } from "./projectFiles.ts";
import { access } from "node:fs/promises";
import { join } from "node:path";
import { validateWatchtowerRepoPath } from "./watchtowerValidation.ts";

async function exists(path: string) {
  try { await access(path); return true; } catch { return false; }
}

export async function installWatchtowerPreCommitHook(repoPath: string, cliPath = join(process.cwd(), "cli", "watchtower.mjs")): Promise<{
  installed: boolean;
  hookPath: string;
  message: string;
}> {
  const resolved = await validateWatchtowerRepoPath(repoPath);
  const hooksDirectory = join(resolved, ".git", "hooks");
  const hookPath = join(hooksDirectory, "pre-commit");
  const backupPath = join(hooksDirectory, "pre-commit.agent-watchtower.bak");
  if (!(await exists(join(resolved, ".git"))) || !(await exists(hooksDirectory))) {
    return { installed: false, hookPath, message: "No local .git/hooks directory was found." };
  }
  const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
  const hookContent = `#!/bin/sh
echo "Running Agent Watchtower commit gate..."
exec env ELECTRON_RUN_AS_NODE=1 ${quote(process.execPath)} ${quote(cliPath)} scan --repo . --commit-gate
`;
  if (await exists(hookPath)) {
    const current = await readProjectText(resolved, hookPath);
    if (current === hookContent) return { installed: true, hookPath, message: "Agent Watchtower pre-commit gate is already installed." };
    await writeProjectFile(resolved, backupPath, current, 0o755);
  }
  await writeProjectFile(resolved, hookPath, hookContent, 0o755);
  return { installed: true, hookPath, message: await exists(backupPath) ? `Installed Watchtower gate. Existing hook backed up to ${backupPath}.` : "Installed Agent Watchtower pre-commit gate." };
}
