#!/usr/bin/env node
"use strict";

/* Performance benchmark for forward/reverse conversions. */
const core = require("../core.js");

const full = process.argv.includes("--full");
const cases = full
  ? [
      { label: "128 atoms", nat: 2, dims: [4, 4, 4] },
      { label: "256 atoms", nat: 4, dims: [4, 4, 4] },
      { label: "432 atoms", nat: 2, dims: [6, 6, 6] },
    ]
  : [
      { label: "16 atoms", nat: 2, dims: [2, 2, 2] },
      { label: "64 atoms", nat: 2, dims: [4, 4, 4] },
    ];

function mb(bytes) {
  return (bytes / 1024 / 1024).toFixed(1);
}

const rows = [];
for (const c of cases) {
  const tGen0 = Date.now();
  const syn = core.generateSyntheticFc2({ nat: c.nat, dims: c.dims });
  const genMs = Date.now() - tGen0;
  const header = c.nat === 2 ? core.SAMPLE_HEADER_2ATOM : core.SAMPLE_HEADER;

  const tFwd0 = Date.now();
  const fwd = core.convertFc2ToIfc2(syn.text, header, { dims: c.dims, convention: "basis-outer" });
  const fwdMs = Date.now() - tFwd0;

  const tRev0 = Date.now();
  const rev = core.convertIfc2ToFc2(fwd.text, { convention: "basis-outer" });
  const revMs = Date.now() - tRev0;

  const row = {
    case: c.label,
    N: syn.n,
    fc2_MB: mb(syn.text.length),
    generate_ms: genMs,
    fc2_to_ifc2_ms: fwdMs,
    ifc2_to_fc2_ms: revMs,
    ifc2_lines: fwd.info.nLines,
    fc2_lines: rev.info.nLines,
    herm_err: fwd.info.hermiticityError,
    max_asr: fwd.info.maxAsr,
    heap_MB: mb(process.memoryUsage().heapUsed),
  };
  rows.push(row);
}

console.log(JSON.stringify(rows, null, 2));
