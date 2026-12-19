import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { requireVenv, root, run, version, venvPython, windows } from "./python.mjs";

const ml = process.argv.includes("--ml");
const cache = join(root, ".cache", "setup");

function current(name, inputs, verify) {
  const stamp = join(cache, name);
  const contents = JSON.stringify(inputs.map((path) => readFileSync(join(root, path), "utf8")));
  return {
    matches: existsSync(stamp) && readFileSync(stamp, "utf8") === contents && verify(),
    save() {
      mkdirSync(cache, { recursive: true });
      writeFileSync(stamp, contents);
    },
  };
}

if (!existsSync(venvPython)) {
  const candidates = windows
    ? [["py", ["-3.11"]], [join(root, ".tools", "python311", "python.exe"), []], ["python", []]]
    : [["python3.11", []], ["python3", []], ["python", []]];
  const python = candidates.find(([command, args]) => version(command, args) === "3.11");
  if (!python) throw new Error("Python 3.11 is required and could not be found.");
  run(python[0], [...python[1], "-m", "venv", ".venv"]);
}
requireVenv();

const pythonDeps = current("python", ["backend/requirements.txt", "backend/requirements-api.txt",
  "backend/requirements-dev.txt", ".venv/pyvenv.cfg"], () => {
  const modulePath = windows ? ".venv/Lib/site-packages/fastapi" : ".venv/lib/python3.11/site-packages/fastapi";
  return existsSync(join(root, modulePath));
});
if (!pythonDeps.matches) {
  run(venvPython, ["-m", "pip", "install", "-r", "backend/requirements-dev.txt"]);
  pythonDeps.save();
}

if (ml) {
  if (process.platform !== "darwin") {
    run(venvPython, ["-m", "pip", "install", "--index-url", "https://download.pytorch.org/whl/cpu", "torch==2.8.0"]);
  } else {
    run(venvPython, ["-m", "pip", "install", "torch==2.8.0"]);
  }
  run(venvPython, ["-m", "pip", "install", "-r", "backend/requirements-ml.txt"]);
  run(venvPython, ["-m", "backend.app.nli"]);
} else {
  const nodeDeps = current("node", ["package-lock.json"],
    () => existsSync(join(root, "node_modules", ".package-lock.json")) &&
          existsSync(join(root, "node_modules", "next", "package.json")));
  if (!nodeDeps.matches) {
    run(process.execPath, [process.env.npm_execpath, "ci", "--no-audit", "--no-fund"]);
    nodeDeps.save();
  }
}
