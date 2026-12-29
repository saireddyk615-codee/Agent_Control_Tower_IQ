import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { constants } from "node:fs";
import { lstat, open, realpath } from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";

// The root comes from the operator. Every component beneath it belongs to the scanned project.
async function projectFile(root: string, target: string) {
  const name = relative(root, target);
  if (!name || name === ".." || name.startsWith(".." + sep) || isAbsolute(name)) {
    throw new Error("File is outside the selected project.");
  }
  let parent = await realpath(root);
  const parts = name.split(sep);
  for (const part of parts.slice(0, -1)) {
    parent = join(parent, part);
    if (!(await lstat(parent)).isDirectory()) throw new Error("Expected a regular project directory.");
  }
  return join(parent, parts[parts.length - 1]);
}

export async function readProjectFile(root: string, target: string) {
  const path = await projectFile(root, target);
  const entry = await lstat(path);
  if (!entry.isFile()) throw new Error("Expected a regular project file.");
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const opened = await file.stat();
    if (!opened.isFile() || entry.ino !== opened.ino || entry.dev !== opened.dev || await realpath(path) !== path) {
      throw new Error("Project file changed while opening.");
    }
    return await file.readFile();
  } finally {
    await file.close();
  }
}

export async function readProjectText(root: string, target: string) {
  return (await readProjectFile(root, target)).toString("utf8");
}

export async function writeProjectFile(root: string, target: string, content: string | Buffer, mode = 0o600) {
  const base = await realpath(root);
  const worker = fileURLToPath(new URL("./projectWriter.mjs", import.meta.url));
  await new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, [worker, base, relative(root, target), String(mode)], {
      cwd: base, env: { ELECTRON_RUN_AS_NODE: "1", SystemRoot: process.env.SystemRoot, NODE_ENV: process.env.NODE_ENV },
      stdio: ["pipe", "ignore", "pipe"],
    });
    let error = "";
    child.stderr.on("data", (chunk) => { error += chunk; });
    child.on("error", reject);
    child.once("close", code => code === 0 ? resolve() : reject(new Error(error.trim() || "Project write failed.")));
    child.stdin.on("error", (err: NodeJS.ErrnoException) => { if (err.code !== "EPIPE") reject(err); });
    child.stdin.end(content);
  });
}
