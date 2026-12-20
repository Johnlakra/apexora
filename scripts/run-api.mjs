// Cross-platform helper (Windows PowerShell, Git Bash, macOS, Linux) to run API tasks inside services/api/.venv
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const apiDir = join(process.cwd(), "services", "api");
const win = process.platform === "win32";
const py = join(apiDir, ".venv", win ? "Scripts" : "bin", win ? "python.exe" : "python");
if (!existsSync(py)) {
  console.error("Python venv not found. Run setup.ps1 (Windows) or: cd services/api && python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt");
  process.exit(1);
}
const tasks = {
  dev: ["-m", "uvicorn", "main:app", "--reload", "--port", "8000"],
  migrate: ["-m", "alembic", "upgrade", "head"],
  seed: ["-m", "seeds.run", "--with-samples"],
  test: ["-m", "pytest", "-q"],
};
const args = tasks[process.argv[2]];
if (!args) { console.error(`Unknown task. Use one of: ${Object.keys(tasks).join(", ")}`); process.exit(1); }
const child = spawn(py, args, { cwd: apiDir, stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 0));
