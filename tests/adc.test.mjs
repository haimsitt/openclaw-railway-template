import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { writeAdc } from "../src/adc.js";

/**
 * Gemini on Vertex: OpenClaw's google-vertex provider signs in with Application Default
 * Credentials — a key file at GOOGLE_APPLICATION_CREDENTIALS, plus GOOGLE_CLOUD_PROJECT
 * and GOOGLE_CLOUD_LOCATION. Railway holds the key as GOOGLE_SERVICE_ACCOUNT_JSON (raw
 * JSON or base64, as workflow-core accepts), so the entrypoint writes it out at boot.
 */

const SA = { type: "service_account", project_id: "sa-project", client_email: "brain-vertex@sa-project.test", private_key: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n" };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "adc-"));

test("writes the key as a 0600 file and names the project and location", () => {
  const dir = tmp();
  const adc = writeAdc({ GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify(SA) }, dir);
  assert.deepEqual(adc, { file: path.join(dir, "sa.json"), project: "sa-project", location: "global" });
  assert.deepEqual(JSON.parse(fs.readFileSync(adc.file, "utf8")), SA);
  assert.equal(fs.statSync(adc.file).mode & 0o777, 0o600);
});

test("VERTEX_PROJECT and VERTEX_LOCATION win over the defaults", () => {
  const adc = writeAdc({ GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify(SA), VERTEX_PROJECT: "other-project", VERTEX_LOCATION: "europe-west4" }, tmp());
  assert.equal(adc.project, "other-project");
  assert.equal(adc.location, "europe-west4");
});

test("base64 of the JSON is decoded before it is written", () => {
  const adc = writeAdc({ GOOGLE_SERVICE_ACCOUNT_JSON: Buffer.from(JSON.stringify(SA)).toString("base64") }, tmp());
  assert.equal(JSON.parse(fs.readFileSync(adc.file, "utf8")).project_id, "sa-project");
});

test("no variable: nothing is written", () => {
  const dir = tmp();
  assert.equal(writeAdc({}, dir), null);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("a malformed key or an unsafe project id is refused without echoing the key", () => {
  assert.throws(() => writeAdc({ GOOGLE_SERVICE_ACCOUNT_JSON: "not a key" }, tmp()), (err) => /GOOGLE_SERVICE_ACCOUNT_JSON/.test(err.message) && !/not a key/.test(err.message));
  assert.throws(() => writeAdc({ GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({ ...SA, project_id: "x; rm -rf /" }) }, tmp()), /project/);
});

test("the CLI prints the three exports the entrypoint evals", () => {
  const dir = tmp();
  const out = execFileSync(process.execPath, [path.resolve("src/adc.js"), dir], { env: { ...process.env, GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify(SA) } }).toString();
  assert.equal(
    out,
    `export GOOGLE_APPLICATION_CREDENTIALS='${path.join(dir, "sa.json")}'\nexport GOOGLE_CLOUD_PROJECT='sa-project'\nexport GOOGLE_CLOUD_LOCATION='global'\n`,
  );
});

test("the CLI prints nothing when the variable is unset", () => {
  const env = { ...process.env };
  delete env.GOOGLE_SERVICE_ACCOUNT_JSON;
  assert.equal(execFileSync(process.execPath, [path.resolve("src/adc.js"), tmp()], { env }).toString(), "");
});
