// Application Default Credentials for OpenClaw's google-vertex provider.
//
// Railway keeps the Vertex service account in GOOGLE_SERVICE_ACCOUNT_JSON (raw JSON or
// base64 of it — the same forms workflow-core accepts). OpenClaw wants a key FILE at
// GOOGLE_APPLICATION_CREDENTIALS, plus GOOGLE_CLOUD_PROJECT and GOOGLE_CLOUD_LOCATION.
// entrypoint.sh runs this as root before dropping to the openclaw user:
//
//   eval "$(node src/adc.js /run/gcp)"
//
// Unset variable: prints nothing, writes nothing, and the brain stays on AI Studio.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SAFE_ID = /^[a-z][a-z0-9-]{1,62}$/;

function decode(raw) {
  let text = raw.trim();
  if (!text.startsWith("{")) text = Buffer.from(text, "base64").toString("utf8").trim();
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
  } catch {
    // fall through: the message below must not quote the value
  }
  throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is neither a JSON object nor base64 of one");
}

/** Write the key to `<dir>/sa.json` (0600) and return where it is; null when the variable is unset. */
export function writeAdc(env, dir) {
  const raw = (env.GOOGLE_SERVICE_ACCOUNT_JSON ?? "").trim();
  if (!raw) return null;
  const account = decode(raw);
  const project = (env.VERTEX_PROJECT ?? "").trim() || account.project_id || "";
  const location = (env.VERTEX_LOCATION ?? "").trim() || "global";
  if (!SAFE_ID.test(project)) throw new Error("Vertex needs a project: set VERTEX_PROJECT or use a key that names a valid project_id");
  if (!SAFE_ID.test(location)) throw new Error("VERTEX_LOCATION is not a valid location");
  const file = path.join(dir, "sa.json");
  fs.writeFileSync(file, JSON.stringify(account), { mode: 0o600 });
  fs.chmodSync(file, 0o600);
  return { file, project, location };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const adc = writeAdc(process.env, process.argv[2] ?? "/run/gcp");
  if (adc) {
    process.stdout.write(
      `export GOOGLE_APPLICATION_CREDENTIALS='${adc.file}'\nexport GOOGLE_CLOUD_PROJECT='${adc.project}'\nexport GOOGLE_CLOUD_LOCATION='${adc.location}'\n`,
    );
  }
}
