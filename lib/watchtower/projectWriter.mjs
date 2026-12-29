// This short-lived process owns its working directory. Relative filesystem operations
// stay anchored to that directory even if a project replaces its parent with a link.
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

function write(root, name, mode) {
  const parts = name.split(path.sep);
  if (path.isAbsolute(name) || parts.some(part => !part || part === "." || part === "..")) {
    throw new Error("Invalid project file.");
  }
  let expected = root;
  if (fs.realpathSync(".") !== expected) throw new Error("Project root changed.");
  for (const part of parts.slice(0, -1)) {
    try { fs.mkdirSync(part, { mode: 0o700 }); } catch (error) { if (error.code !== "EEXIST") throw error; }
    if (!fs.lstatSync(part).isDirectory()) throw new Error("Expected a regular project directory.");
    process.chdir(part);
    expected = path.join(expected, part);
    if (fs.realpathSync(".") !== expected) throw new Error("Project directory changed.");
  }

  const dest = parts[parts.length - 1];
  const existing = fs.lstatSync(dest, { throwIfNoEntry: false });
  if (existing && !existing.isFile()) throw new Error("Refusing to replace a linked or special project file.");
  const temp = ".watchtower-" + randomUUID();
  const fd = fs.openSync(temp, "wx", mode);
  try {
    try { fs.writeFileSync(fd, fs.readFileSync(0)); } finally { fs.closeSync(fd); }
    fs.renameSync(temp, dest);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

try {
  write(process.argv[2], process.argv[3], Number(process.argv[4]));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
