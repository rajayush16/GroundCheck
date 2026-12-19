import { requireVenv, run, venvPython } from "./python.mjs";

requireVenv();
run(venvPython, process.argv.slice(2));
