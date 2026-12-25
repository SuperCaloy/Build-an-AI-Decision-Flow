// Wipe the E2E run store so every suite starts with empty history.
// Kept in .data (not test-results) because Playwright clears its outputDir.
import { mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const dir = resolve(process.env.RUN_STORE_DIR ?? ".data/e2e-runs");
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
console.log(`[e2e] reset run store at ${dir}`);
