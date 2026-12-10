/**
 * Bundles the server-side jobs that run on Hostinger (outside Next.js) into worker-dist/:
 *   migrate.js      – applies SQL migrations (runs before `next start`)
 *   seed.js         – loads categories, exchange rates and the seed shop list (first deploy, safe to re-run)
 *   maintenance.js  – daily cron job
 * Everything except mysql2 is bundled, so the jobs do not depend on dev dependencies at runtime.
 */
import { defineConfig } from "tsup";

export default defineConfig({
  entry: { migrate: "scripts/migrate.ts", seed: "scripts/seed.ts", maintenance: "worker/maintenance.ts" },
  outDir: "worker-dist",
  format: ["esm"],
  platform: "node",
  target: "node20",
  bundle: true,
  splitting: false,
  clean: true,
  sourcemap: false,
  external: ["mysql2", "mysql2/promise"],
  noExternal: [/^(?!mysql2)/],
  esbuildOptions(options) {
    options.alias = { "@": "./src" };
  },
  // Bundled CommonJS deps (dotenv) may call require(); give ESM output a working one.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
