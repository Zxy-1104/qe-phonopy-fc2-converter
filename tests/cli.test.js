"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const core = require("../core.js");

const ROOT = path.join(__dirname, "..");
const CLI = path.join(ROOT, "cli.js");
const SAMPLES = path.join(ROOT, "samples");

function run(args, options) {
  const res = spawnSync(process.execPath, [CLI].concat(args), {
    encoding: "utf8",
    cwd: ROOT,
    ...options,
  });
  return res;
}

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "fc2conv-test-"));
}

test("cli: --version and --help", () => {
  const v = run(["--version"]);
  assert.equal(v.status, 0);
  assert.match(v.stdout.trim(), /^\d+\.\d+\.\d+$/);
  const h = run(["--help"]);
  assert.equal(h.status, 0);
  assert.match(h.stdout, /fc2-to-ifc2/);
  assert.match(h.stdout, /ifc2-to-fc2/);
});

test("cli: fc2-to-ifc2 with samples and --json", () => {
  const dir = tmpDir();
  const out = path.join(dir, "out.fc");
  const res = run([
    "fc2-to-ifc2",
    path.join(SAMPLES, "sample_fc2_2atom_2x2x2.txt"),
    path.join(SAMPLES, "sample_ifc2_header_2atom.txt"),
    "--dims",
    "2 2 2",
    "--asr",
    "--json",
    "-o",
    out,
  ]);
  assert.equal(res.status, 0, res.stderr);
  const payload = JSON.parse(res.stdout);
  assert.equal(payload.ok, true);
  assert.equal(payload.info.nSup, 16);
  assert.equal(payload.info.asrApplied, true);
  assert.ok(payload.info.maxAsr < 1e-12);
  const parsed = core.parseIfc2(fs.readFileSync(out, "utf8"));
  assert.equal(parsed.nBlocks, 36);
});

test("cli: ifc2-to-fc2 with BORN export from T header", () => {
  const dir = tmpDir();
  const fc2Path = path.join(dir, "syn4.fc2");
  const syn = core.generateSyntheticFc2({ nat: 4, dims: [2, 2, 2] });
  fs.writeFileSync(fc2Path, syn.text, "utf8");
  const ifcPath = path.join(dir, "ganlike.fc");
  const r1 = run([
    "fc2-to-ifc2",
    fc2Path,
    path.join(SAMPLES, "sample_ifc2_header_wurtzite4_T.txt"),
    "--dims",
    "2 2 2",
    "-o",
    ifcPath,
    "--quiet",
  ]);
  assert.equal(r1.status, 0, r1.stderr);

  const outFc2 = path.join(dir, "FORCE_CONSTANTS");
  const bornPath = path.join(dir, "BORN");
  const r2 = run(["ifc2-to-fc2", ifcPath, "-o", outFc2, "--born", bornPath, "--json"]);
  assert.equal(r2.status, 0, r2.stderr);
  const payload = JSON.parse(r2.stdout);
  assert.equal(payload.ok, true);
  assert.equal(payload.info.N, 32);
  assert.equal(payload.info.hasZ, true);
  assert.equal(payload.info.bornExported, true);
  assert.equal(core.parseFc2(fs.readFileSync(outFc2, "utf8")).n, 32);
  const bornLines = fs.readFileSync(bornPath, "utf8").trim().split("\n");
  assert.equal(bornLines.length, 6);
  assert.equal(bornLines[0], "default");
  assert.equal(bornLines[1].split(/\s+/).length, 9);
});

test("cli: info command", () => {
  const res = run(["info", path.join(SAMPLES, "sample_ifc2_2atom_2x2x2.fc"), "--json"]);
  assert.equal(res.status, 0, res.stderr);
  const payload = JSON.parse(res.stdout);
  assert.equal(payload.ok, true);
  assert.equal(payload.info.nat, 2);
  assert.deepEqual(payload.info.mesh, [2, 2, 2]);
  assert.equal(payload.info.nBlocks, 36);
});

test("cli: error handling (exit code, stderr, JSON error)", () => {
  const dir = tmpDir();
  const missing = run(["ifc2-to-fc2", path.join(dir, "nope.fc"), "-o", path.join(dir, "x")]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /E_IO/);

  const badHeader = path.join(dir, "bad_header.txt");
  fs.writeFileSync(badHeader, core.SAMPLE_HEADER_2ATOM.replace(/\n F\n/, "\n"), "utf8");
  const bad = run([
    "fc2-to-ifc2",
    path.join(SAMPLES, "sample_fc2_2atom_2x2x2.txt"),
    badHeader,
    "-o",
    path.join(dir, "x.fc"),
  ]);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /E_LRIGID/);

  const badJson = run([
    "fc2-to-ifc2",
    path.join(SAMPLES, "sample_fc2_2atom_2x2x2.txt"),
    badHeader,
    "-o",
    path.join(dir, "x.fc"),
    "--json",
  ]);
  assert.equal(badJson.status, 1);
  const payload = JSON.parse(badJson.stdout);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, "E_LRIGID");
  assert.equal(payload.error.line, 5);

  const badBorn = run([
    "ifc2-to-fc2",
    path.join(SAMPLES, "sample_ifc2_2atom_2x2x2.fc"),
    "--born",
    path.join(dir, "BORN"),
    "-o",
    path.join(dir, "fc2"),
  ]);
  assert.equal(badBorn.status, 1);
  assert.match(badBorn.stderr, /E_NAC/);
});

test("cli: -o - writes output to stdout", () => {
  const res = run([
    "ifc2-to-fc2",
    path.join(SAMPLES, "sample_ifc2_2atom_2x2x2.fc"),
    "-o",
    "-",
    "--quiet",
  ]);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /^16  16\n/);
});
