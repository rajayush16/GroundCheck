import { existsSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const windows = process.platform === "win32";
export const venvPython = join(root, ".venv", ...(windows ? ["Scripts", "python.exe"] : ["bin", "python"]));
export const env = { ...process.env, HF_HOME: process.env.HF_HOME ?? join(root, ".cache", "huggingface") };

export function version(command, args = []) {
  const result = spawnSync(command, [...args, "-c", "import sys; print('%d.%d' % sys.version_info[:2])"],
    { cwd: root, encoding: "utf8", windowsHide: true });
  return result.status === 0 ? result.stdout.trim() : "";
}

export function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, env, stdio: "inherit", ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

export function requireVenv() {
  if (!existsSync(venvPython) || version(venvPython) !== "3.11") {
    throw new Error("Set up the Python 3.11 virtual environment with npm run setup.");
  }
}
