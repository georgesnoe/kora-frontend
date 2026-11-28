/**
 * Generates `src/environments/environment.ts` from the `.env` file.
 *
 * Angular bundles are static, so runtime configuration has to be generated at
 * build time. Run this script whenever `.env` changes:
 *
 *   bun run env
 *
 * The npm/bun `prestart`, `prebuild` and `pretest` hooks also run it.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const envFile = join(rootDir, ".env");
const outputDir = join(rootDir, "src", "environments");
const outputFile = join(outputDir, "environment.ts");

/** Parses a dotenv-style file without pulling in a dependency. */
function parseEnvFile(contents) {
  const values = {};

  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const separator = line.indexOf("=");
    if (separator === -1) {
      continue;
    }

    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    values[key] = value;
  }

  return values;
}

const fileValues = existsSync(envFile)
  ? parseEnvFile(readFileSync(envFile, "utf8"))
  : {};

// Real environment variables win over the file so CI can override values.
const values = { ...fileValues, ...process.env };

const production =
  process.argv.includes("--production") || values["NODE_ENV"] === "production";

const apiBaseUrl = (values["API_BASE_URL"] ?? "").replace(/\/+$/, "");

const output = `/*
 * AUTO-GENERATED FILE - do not edit by hand.
 * Source: .env
 * Regenerate with: bun run env
 */
export const environment = {
  production: ${production},
  apiBaseUrl: ${JSON.stringify(apiBaseUrl)},
} as const;
`;

mkdirSync(outputDir, { recursive: true });
writeFileSync(outputFile, output, "utf8");

console.log(
  `[env] ${production ? "production" : "development"} configuration written to src/environments/environment.ts`,
);
console.log(`[env] API_BASE_URL=${apiBaseUrl || "(same origin / dev proxy)"}`);
