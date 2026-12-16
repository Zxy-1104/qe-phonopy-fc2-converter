#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const core = require("../core.js");

const outDir = path.join(__dirname, "..", "samples");
fs.mkdirSync(outDir, { recursive: true });

function write(name, text) {
  fs.writeFileSync(path.join(outDir, name), text, "utf8");
  process.stdout.write(`wrote samples/${name} (${Buffer.byteLength(text)} bytes)\n`);
}

const syn = core.generateSyntheticFc2({ nat: 2, dims: [2, 2, 2], kOnsite: 8, kOff: -1 });
write("sample_fc2_2atom_2x2x2.txt", syn.text);
write("sample_ifc2_header_2atom.txt", core.SAMPLE_HEADER_2ATOM);
write("sample_ifc2_header_wurtzite4_T.txt", core.SAMPLE_HEADER);
write("sample_ifc2_header_ibrav0.txt", core.SAMPLE_HEADER_IBRAV0);
write("sample_ifc2_2atom_2x2x2.fc", core.generateSampleIfc2());
