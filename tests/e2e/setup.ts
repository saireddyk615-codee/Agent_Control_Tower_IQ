import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

export default async function setup() {
  const root = process.env.WATCHTOWER_E2E_ROOT!;
  await mkdir(root);
  await writeFile(join(root, "README.md"), "Synthetic fixture: http://localhost:3000");
  return () => rm(root, { recursive: true, force: true });
}
