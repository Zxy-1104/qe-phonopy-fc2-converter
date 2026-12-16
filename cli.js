#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const core = require("./core.js");

const VERSION = (() => {
  try {
    return require("./package.json").version;
  } catch (e) {
    return "dev";
  }
})();

function usage() {
  return `qe-phonopy-fc2-converter ${VERSION}

Usage:
  node cli.js fc2-to-ifc2 <FC2> <HEADER_OR_IFC2> [options]
  node cli.js ifc2-to-fc2 <IFC2> [options]
  node cli.js info <IFC2>

Options for fc2-to-ifc2:
  -o, --out <file>          Output path (default: espresso.ifc2; "-" = stdout)
  --dims <n1 n2 n3>         Supercell dimensions (default: auto)
  --convention <name>       auto | basis-outer | cell-outer (default: auto)
  --unit-factor <number>    eV/A^2 -> Ry/bohr^2 factor (default: CODATA)
  --asr                     Apply acoustic sum rule correction
  --asr-method <name>       symmetric (default) | simple
  --json                    Print JSON diagnostics to stdout

Options for ifc2-to-fc2:
  -o, --out <file>          Output path (default: FORCE_CONSTANTS; "-" = stdout)
  --convention <name>       basis-outer (phonopy, default) | cell-outer
  --unit-factor <number>    Ry/bohr^2 -> eV/A^2 factor (default: CODATA)
  --born <file>             Write phonopy BORN file from epsilon / Z*
  --born-factor <value>     BORN first-line factor (default: "default")
  --no-nac                  Do not generate BORN metadata
  --json                    Print JSON diagnostics to stdout

General:
  -h, --help                Show this help
  -v, --version             Show version
`;
}

function parseArgv(argv) {
  const opts = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") opts.help = true;
    else if (a === "-v" || a === "--version") opts.version = true;
    else if (a === "--json") opts.json = true;
    else if (a === "--asr") opts.asr = true;
    else if (a === "--no-asr") opts.asr = false;
    else if (a === "--no-nac") opts.includeNac = false;
    else if (a === "--quiet" || a === "-q") opts.quiet = true;
    else if (a === "-o" || a === "--out" || a === "--output") {
      opts.out = argv[++i];
    } else if (a === "--dims") {
      opts.dimsRaw = argv[++i];
    } else if (a === "--convention") {
      opts.convention = argv[++i];
    } else if (a === "--unit-factor") {
      opts.unitFactor = argv[++i];
    } else if (a === "--asr-method") {
      opts.asrMethod = argv[++i];
    } else if (a === "--born") {
      opts.born = argv[++i];
    } else if (a === "--born-factor") {
      opts.bornFactor = argv[++i];
    } else if (a.startsWith("-") && a !== "-") {
      throw new core.ConverterError("E_CLI", `unknown option: ${a}`);
    } else {
      pos.push(a);
    }
  }
  return { opts, pos };
}

function parseDims(raw) {
  if (raw === undefined) return null;
  const parts = String(raw)
    .split(/[\s,，xX×]+/)
    .filter(Boolean);
  if (parts.length !== 3) {
    throw new core.ConverterError("E_CLI", `--dims expects three integers, got "${raw}"`);
  }
  const dims = parts.map((p) => core.parseIntStrict(p, "dims", null));
  if (dims.some((x) => x < 1)) {
    throw new core.ConverterError("E_CLI", `--dims values must be >= 1, got "${raw}"`);
  }
  return dims;
}

function parseUnitFactor(raw, fallback) {
  if (raw === undefined) return fallback;
  const v = Number(raw);
  if (!Number.isFinite(v) || v <= 0) {
    throw new core.ConverterError("E_CLI", `invalid --unit-factor: "${raw}"`);
  }
  return v;
}

function readText(file, what) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch (e) {
    throw new core.ConverterError("E_IO", `cannot read ${what} "${file}": ${e.message}`);
  }
}

function writeText(file, text, what) {
  if (file === "-") {
    process.stdout.write(text);
    return;
  }
  try {
    const dir = path.dirname(path.resolve(file));
    if (dir && !fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, text, "utf8");
  } catch (e) {
    throw new core.ConverterError("E_IO", `cannot write ${what} "${file}": ${e.message}`);
  }
}

function printSummary(lines, opts) {
  if (opts.quiet) return;
  for (const line of lines) process.stderr.write(line + "\n");
}

function handleError(e, opts) {
  const code = e && e.code ? e.code : "E_UNKNOWN";
  const line = e && e.line ? e.line : null;
  const message = e && e.message ? e.message : String(e);
  if (opts && opts.json) {
    process.stdout.write(
      JSON.stringify({ ok: false, error: { code, message, line } }, null, 2) + "\n"
    );
  } else {
    process.stderr.write(`Error [${code}]: ${message}\n`);
  }
  process.exitCode = 1;
}

function cmdFc2ToIfc2(args, opts) {
  if (args.length < 2) {
    throw new core.ConverterError(
      "E_CLI",
      "usage: node cli.js fc2-to-ifc2 <FC2> <HEADER_OR_IFC2> [options]"
    );
  }
  const [fc2Path, headerPath] = args;
  const outPath = opts.out || "espresso.ifc2";
  if (opts.json && outPath === "-") {
    throw new core.ConverterError("E_CLI", "--json cannot be combined with --out -");
  }
  const fc2Text = readText(fc2Path, "FC2 file");
  const headerText = readText(headerPath, "header/ifc2 file");
  const result = core.convertFc2ToIfc2(fc2Text, headerText, {
    dims: parseDims(opts.dimsRaw),
    convention: opts.convention || "auto",
    unitFactor: parseUnitFactor(opts.unitFactor, core.FC_EV_A2_TO_RY_BOHR2),
    enforceAsr: opts.asr === true,
    asrMethod: opts.asrMethod || "symmetric",
  });
  writeText(outPath, result.text, "ifc2 output");
  if (opts.json) {
    process.stdout.write(
      JSON.stringify({ ok: true, info: result.info, output: outPath }, null, 2) + "\n"
    );
  } else {
    const i = result.info;
    printSummary(
      [
        `Converted FC2 -> IFC2`,
        `  output: ${outPath}`,
        `  N=${i.nSup}, nat=${i.nat}, supercell=${i.dims.join("x")}, ordering=${i.convention}`,
        `  Hermiticity=${i.hermiticityError.toExponential(3)}, max|ASR|=${i.maxAsr.toExponential(3)}`,
        `  ASR applied=${i.asrApplied}${i.asrMethod ? ` (${i.asrMethod})` : ""}, lines=${i.nLines}, time=${i.elapsedMs} ms`,
        ...i.warnings.map((w) => `  warning: ${w}`),
      ],
      opts
    );
  }
}

function cmdIfc2ToFc2(args, opts) {
  if (args.length < 1) {
    throw new core.ConverterError("E_CLI", "usage: node cli.js ifc2-to-fc2 <IFC2> [options]");
  }
  const [ifc2Path] = args;
  const outPath = opts.out || "FORCE_CONSTANTS";
  if (opts.json && outPath === "-") {
    throw new core.ConverterError("E_CLI", "--json cannot be combined with --out -");
  }
  const ifc2Text = readText(ifc2Path, "ifc2 file");
  const result = core.convertIfc2ToFc2(ifc2Text, {
    convention: opts.convention || "basis-outer",
    unitFactor: parseUnitFactor(opts.unitFactor, core.FC_RY_BOHR2_TO_EV_A2),
    includeNacMeta: opts.includeNac !== false,
    bornFactor: opts.bornFactor || "default",
  });
  writeText(outPath, result.text, "FC2 output");
  if (opts.born) {
    if (!result.bornText) {
      throw new core.ConverterError(
        "E_NAC",
        "--born requested but ifc2 has no NAC metadata (lrigid=F)"
      );
    }
    writeText(opts.born, result.bornText, "BORN output");
  }
  if (opts.json) {
    process.stdout.write(
      JSON.stringify(
        { ok: true, info: result.info, output: outPath, born: opts.born || null },
        null,
        2
      ) + "\n"
    );
  } else {
    const i = result.info;
    printSummary(
      [
        `Converted IFC2 -> FC2`,
        `  output: ${outPath}`,
        `  N=${i.N}, nat=${i.nat}, mesh=${i.mesh.join("x")}, ordering=${i.convention}`,
        `  Hermiticity=${i.hermiticityError.toExponential(3)}, max|ASR|=${i.maxAsr.toExponential(3)}`,
        `  lrigid=${i.hasZ}, lines=${i.nLines}, time=${i.elapsedMs} ms`,
        ...(opts.born ? [`  BORN: ${opts.born}`] : []),
        ...i.warnings.map((w) => `  warning: ${w}`),
      ],
      opts
    );
  }
}

function cmdInfo(args, opts) {
  if (args.length < 1) {
    throw new core.ConverterError("E_CLI", "usage: node cli.js info <IFC2>");
  }
  const ifc = core.parseIfc2(readText(args[0], "ifc2 file"));
  const summary = {
    ntyp: ifc.ntyp,
    nat: ifc.nat,
    ibrav: ifc.ibrav,
    hasZ: ifc.hasZ,
    mesh: ifc.mesh,
    N: ifc.N,
    nBlocks: ifc.nBlocks,
    latticeRows: ifc.latticeLines.length,
    species: ifc.species.map((s) => s.line.trim()),
  };
  if (opts.json) process.stdout.write(JSON.stringify({ ok: true, info: summary }, null, 2) + "\n");
  else {
    printSummary(
      [
        `IFC2 summary`,
        `  ntyp=${summary.ntyp}, nat=${summary.nat}, ibrav=${summary.ibrav}, lrigid=${summary.hasZ}`,
        `  mesh=${summary.mesh.join("x")}, N=${summary.N}, blocks=${summary.nBlocks}`,
      ],
      opts
    );
  }
}

function main() {
  const { opts, pos } = parseArgv(process.argv.slice(2));
  if (opts.version) {
    process.stdout.write(VERSION + "\n");
    return;
  }
  if (opts.help || pos.length === 0) {
    process.stdout.write(usage());
    if (pos.length === 0 && !opts.help) process.exitCode = 1;
    return;
  }
  const command = pos[0];
  const rest = pos.slice(1);
  if (command === "fc2-to-ifc2") cmdFc2ToIfc2(rest, opts);
  else if (command === "ifc2-to-fc2") cmdIfc2ToFc2(rest, opts);
  else if (command === "info") cmdInfo(rest, opts);
  else {
    throw new core.ConverterError(
      "E_CLI",
      `unknown command "${command}". Run with --help for usage.`
    );
  }
}

try {
  main();
} catch (e) {
  handleError(e, parseArgvSafe(process.argv.slice(2)));
}

function parseArgvSafe(argv) {
  try {
    return parseArgv(argv).opts;
  } catch (e) {
    return {};
  }
}
