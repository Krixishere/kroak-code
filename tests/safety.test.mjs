// What a release says about its files: only what the scanners really saw.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import test from "node:test";
import { safety } from "../scripts/safety.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safety-"));
test.after(() => fs.rmSync(dir, { recursive: true }));
fs.writeFileSync(path.join(dir, "Kroak-Code-windows.exe"), "one");
fs.writeFileSync(path.join(dir, "Kroak-Code-windows.exe.sig"), "sig");
const sha256 = createHash("sha256").update("one").digest("hex");
const report = (by, more) => ({ by, engine: "1", signatures: "2", at: "2027-01-01T00:00:00Z", found: 0, files: { "Kroak-Code-windows.exe": sha256 }, ...more });
const both = (more) => [report("Microsoft Defender"), report("ClamAV", more)];

test("names each file and who looked at it", () => {
  const is = safety(dir, both(), { version: "1.0.0" });
  assert.deepEqual(is.files, { "Kroak-Code-windows.exe": { sha256, size: 3 } });
  assert.deepEqual(is.scans.map((s) => s.by), ["ClamAV", "Microsoft Defender"]);
  assert.ok(!("files" in is.scans[0]));
});
test("nothing goes out that a scanner didn't see, or found something in", () => {
  assert.throws(() => safety(dir, both({ files: { "Kroak-Code-windows.exe": "other" } }), {}), /didn't see/);
  assert.throws(() => safety(dir, both({ found: 1 }), {}), /found something/);
  assert.throws(() => safety(dir, [report("ClamAV")], {}), /Defender is missing/);
});
