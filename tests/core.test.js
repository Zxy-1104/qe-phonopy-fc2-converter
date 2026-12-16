"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const core = require("../core.js");
const fwd = require("../converter.js");
const rev = require("../ifc2_to_fc2.js");

const ROOT = path.join(__dirname, "..");

function assertThrowsCode(fn, code, extra) {
  assert.throws(fn, (e) => {
    assert.equal(e.code, code, `expected code ${code}, got ${e.code}: ${e.message}`);
    if (extra) extra(e);
    return true;
  });
}

function makeHermitianPhi(nat, dims, seed) {
  const [n1, n2, n3] = dims;
  const ncell = n1 * n2 * n3;
  const Phi = [];
  for (let a = 0; a < 3; a++) {
    Phi[a] = [];
    for (let b = 0; b < 3; b++) {
      Phi[a][b] = [];
      for (let s = 0; s < nat; s++) {
        Phi[a][b][s] = [];
        for (let sp = 0; sp < nat; sp++) {
          Phi[a][b][s][sp] = new Float64Array(ncell);
        }
      }
    }
  }
  let st = seed >>> 0;
  const rnd = () => {
    st = (st * 1664525 + 1013904223) >>> 0;
    return st / 4294967296 - 0.5;
  };
  for (let s = 0; s < nat; s++) {
    for (let sp = 0; sp < nat; sp++) {
      for (let l0 = 0; l0 < n1; l0++) {
        for (let l1 = 0; l1 < n2; l1++) {
          for (let l2 = 0; l2 < n3; l2++) {
            const cell = l0 + n1 * l1 + n1 * n2 * l2;
            const r0 = (n1 - l0) % n1;
            const r1 = (n2 - l1) % n2;
            const r2 = (n3 - l2) % n3;
            const cneg = r0 + n1 * r1 + n1 * n2 * r2;
            const idx1 = ((s * n1 + l0) * n2 + l1) * n3 + l2;
            const idx2 = ((sp * n1 + r0) * n2 + r1) * n3 + r2;
            if (idx1 > idx2) continue;
            for (let a = 0; a < 3; a++) {
              for (let b = 0; b < 3; b++) {
                const v = rnd() * 5;
                Phi[a][b][s][sp][cell] = v;
                Phi[b][a][sp][s][cneg] = v;
              }
            }
          }
        }
      }
    }
  }
  return Phi;
}

test("unit factors are exact CODATA inverses", () => {
  assert.ok(Math.abs(core.FC_EV_A2_TO_RY_BOHR2 - 0.020581716639325204) < 1e-15);
  assert.ok(Math.abs(core.FC_RY_BOHR2_TO_EV_A2 - 48.58681214614109) < 1e-10);
  assert.ok(Math.abs(core.FC_EV_A2_TO_RY_BOHR2 * core.FC_RY_BOHR2_TO_EV_A2 - 1) < 1e-14);
  assert.equal(fwd.FC_EV_A2_TO_RY_BOHR2, core.FC_EV_A2_TO_RY_BOHR2);
  assert.equal(rev.FC_RY_BOHR2_TO_EV_A2, core.FC_RY_BOHR2_TO_EV_A2);
});

test("parseIfc2Header: ibrav!=0 F header without lattice rows", () => {
  const h = core.parseIfc2Header(core.SAMPLE_HEADER_2ATOM);
  assert.equal(h.ntyp, 2);
  assert.equal(h.nat, 2);
  assert.equal(h.ibrav, 1);
  assert.equal(h.hasZ, false);
  assert.equal(h.latticeLines.length, 0);
  assert.equal(h.headerLines.length, 6);
  assert.equal(h.headerLines[h.headerLines.length - 1].trim(), "F");
  assert.deepEqual(h.remainingLines, []);
});

test("parseIfc2Header: T header consumes epsilon and Born blocks", () => {
  const h = core.parseIfc2Header(core.SAMPLE_HEADER);
  assert.equal(h.nat, 4);
  assert.equal(h.hasZ, true);
  assert.equal(h.headerLines.length, 27);
  assert.equal(h.eps.length, 3);
  assert.equal(h.born.length, 4);
  assert.equal(h.born[0].length, 3);
  assert.ok(Math.abs(h.eps[0][0] - 6.435147750739) < 1e-12);
  assert.ok(Math.abs(h.born[0][0][0] - -2.6760895) < 1e-9);
});

test("parseIfc2Header: ibrav=0 reads 3 explicit lattice lines after line 1", () => {
  const h = core.parseIfc2Header(core.SAMPLE_HEADER_IBRAV0);
  assert.equal(h.ibrav, 0);
  assert.equal(h.latticeLines.length, 3);
  assert.equal(h.headerLines.length, 9);
  assert.equal(h.headerLines[1].trim().split(/\s+/)[0], "5.6700000000");
  assert.equal(h.species.length, 2);
  assert.equal(h.atoms.length, 2);
  assert.equal(h.hasZ, false);
});

test("parseIfc2Header: missing or unknown lrigid flag is a hard error", () => {
  const noFlag = core.SAMPLE_HEADER_2ATOM.replace(/\n F\n/, "\n");
  assertThrowsCode(
    () => core.parseIfc2Header(noFlag),
    "E_LRIGID",
    (e) => {
      assert.equal(e.line, 5);
    }
  );
  const badFlag = core.SAMPLE_HEADER_2ATOM.replace(/\n F\n/, "\n X\n");
  assertThrowsCode(
    () => core.parseIfc2Header(badFlag),
    "E_LRIGID",
    (e) => {
      assert.equal(e.line, 6);
    }
  );
  assert.equal(
    core.parseIfc2Header(core.SAMPLE_HEADER_2ATOM.replace(/\n F\n/, "\n .FALSE.\n")).hasZ,
    false
  );
  assert.equal(
    core.parseIfc2Header(core.SAMPLE_HEADER.replace(/\n T\n/, "\n .TRUE.\n")).hasZ,
    true
  );
});

test("strict integer / float parsing rejects trailing garbage", () => {
  assertThrowsCode(
    () => core.parseIfc2Header(core.SAMPLE_HEADER_2ATOM.replace("2    2   1", "2    2   1x")),
    "E_INT",
    (e) => assert.equal(e.line, 1)
  );
  assertThrowsCode(
    () => core.parseIfc2Header(core.SAMPLE_HEADER_2ATOM.replace("5.6700000", "5.67oops")),
    "E_FLOAT",
    (e) => assert.equal(e.line, 1)
  );
  assertThrowsCode(
    () => core.parseFc2("16x 16\n" + "1 1\n0 0 0\n0 0 0\n0 0 0\n"),
    "E_INT",
    (e) => assert.equal(e.line, 1)
  );
  assertThrowsCode(() => core.parseIntStrict("1abc", "x", 3), "E_INT");
  assertThrowsCode(() => core.parseFloatStrict("1.2.3", "x", 3), "E_FLOAT");
});

test("header validation catches truncated / out-of-range / duplicate Born blocks", () => {
  const shortHeader = core.SAMPLE_HEADER_2ATOM.split("\n").slice(0, 3).join("\n");
  assertThrowsCode(() => core.parseIfc2Header(shortHeader), "E_TRUNCATED");
  const badSpecies = core.SAMPLE_HEADER_2ATOM.replace("           2  'B '", "           3  'B '");
  assertThrowsCode(() => core.parseIfc2Header(badSpecies), "E_VALUE");
  const badAtomType = core.SAMPLE_HEADER_2ATOM.replace(
    "    2    1      0.5000000000",
    "    2    9      0.5000000000"
  );
  assertThrowsCode(() => core.parseIfc2Header(badAtomType), "E_VALUE");
  const dupBorn = core.SAMPLE_HEADER.replace(/^    2$/m, "    1");
  assertThrowsCode(() => core.parseIfc2Header(dupBorn), "E_DUP_BLOCK");
});

test("parseIfc2: valid full sample parses all blocks and fields", () => {
  const sample = core.generateSampleIfc2();
  const p = core.parseIfc2(sample);
  assert.equal(p.nat, 2);
  assert.equal(p.N, 16);
  assert.deepEqual(p.mesh, [2, 2, 2]);
  assert.equal(p.nBlocks, 36);
  assert.equal(p.Phi.length, 3);
  assert.equal(p.Phi[0][0].length, 2);
  assert.equal(p.Phi[0][0][0][0].length, 8);
});

test("parseIfc2: duplicate / missing / duplicate-R / extra-data errors with line numbers", () => {
  const sample = core.generateSampleIfc2();
  const lines = sample.split("\n");
  const headerLen = core.parseIfc2Header(sample).headerLines.length;
  const meshLineIdx = headerLen; // 0-based line index of mesh line
  const blockStart = meshLineIdx + 1;
  const blockLen = 1 + 8;
  const block = lines.slice(blockStart, blockStart + blockLen);
  // duplicate first block in the middle
  const dupLines = lines
    .slice(0, blockStart + blockLen)
    .concat(block, lines.slice(blockStart + blockLen));
  assertThrowsCode(
    () => core.parseIfc2(dupLines.join("\n")),
    "E_DUP_BLOCK",
    (e) => {
      assert.equal(e.line, blockStart + blockLen + 1);
    }
  );
  // missing last block
  const missing = lines.slice(0, lines.length - blockLen - 1).join("\n") + "\n";
  assertThrowsCode(() => core.parseIfc2(missing), "E_MISSING_BLOCK");
  // duplicate R line inside first block
  const badR = lines.slice();
  const firstDataIdx = blockStart + 1;
  badR[firstDataIdx + 1] = badR[firstDataIdx];
  assertThrowsCode(
    () => core.parseIfc2(badR.join("\n")),
    "E_DUP_R",
    (e) => {
      assert.equal(e.line, firstDataIdx + 2);
    }
  );
  // extra trailing data
  const extra = sample + "999 1 1 1\n";
  assertThrowsCode(() => core.parseIfc2(extra), "E_EXTRA_DATA");
  // real file line numbers account for blank lines / comments
  const shifted = "\n# a comment\n\n" + dupLines.join("\n");
  assertThrowsCode(
    () => core.parseIfc2(shifted),
    "E_DUP_BLOCK",
    (e) => {
      assert.equal(e.line, blockStart + blockLen + 4);
    }
  );
});

test("parseIfc2 handles CRLF, blank lines and comment lines", () => {
  const sample = core.generateSampleIfc2();
  const messy = "# comment\r\n\r\n" + sample.replace(/\n/g, "\r\n");
  const p = core.parseIfc2(messy);
  assert.equal(p.nBlocks, 36);
});

test("parseFc2: rejects HDF5 / XML / binary inputs with clear messages", () => {
  assertThrowsCode(
    () => core.parseFc2('<?xml version="1.0"?><root/>'),
    "E_FORMAT",
    (e) => {
      assert.match(e.message, /XML FC2 is not supported/);
    }
  );
  assertThrowsCode(
    () => core.parseFc2("\u0089HDF\r\n\u001a\n..."),
    "E_FORMAT",
    (e) => {
      assert.match(e.message, /HDF5 FC2 is not supported/);
    }
  );
  assertThrowsCode(
    () => core.parseFc2("16 16\u0000\u0000"),
    "E_FORMAT",
    (e) => {
      assert.match(e.message, /binary\/HDF5/);
    }
  );
});

test("parseFc2: full N×N store, duplicate/missing/truncated errors", () => {
  const syn = core.generateSyntheticFc2({ nat: 2, dims: [2, 2, 2] });
  const p = core.parseFc2(syn.text);
  assert.equal(p.n, 16);
  assert.equal(p.nBlocks, 256);
  assert.equal(p.fc.size, 256);
  assert.ok(p.fc.get(2 * 1e6 + 2)[4] !== 0);

  const lines = syn.text.split("\n");
  const dup = lines.slice(0, 5).concat(lines.slice(1, 5), lines.slice(5)).join("\n");
  assertThrowsCode(() => core.parseFc2(dup), "E_DUP_BLOCK");
  const truncated = lines.slice(0, -2).join("\n");
  assertThrowsCode(() => core.parseFc2(truncated), "E_TRUNCATED");
  const missing = lines.slice(0, 1).join("\n") + "\n";
  assertThrowsCode(() => core.parseFc2(missing), "E_MISSING_BLOCK");
  const mismatch = lines.slice();
  mismatch[0] = "16 15";
  assertThrowsCode(() => core.parseFc2(mismatch.join("\n")), "E_VALUE");
});

test("samples directory is consistent with core constants and parseable", () => {
  const fc2 = fs.readFileSync(path.join(ROOT, "samples", "sample_fc2_2atom_2x2x2.txt"), "utf8");
  const hdr = fs.readFileSync(path.join(ROOT, "samples", "sample_ifc2_header_2atom.txt"), "utf8");
  const hdrT = fs.readFileSync(
    path.join(ROOT, "samples", "sample_ifc2_header_wurtzite4_T.txt"),
    "utf8"
  );
  const hdr0 = fs.readFileSync(path.join(ROOT, "samples", "sample_ifc2_header_ibrav0.txt"), "utf8");
  const ifc = fs.readFileSync(path.join(ROOT, "samples", "sample_ifc2_2atom_2x2x2.fc"), "utf8");
  assert.equal(fc2, core.generateSyntheticFc2({ nat: 2, dims: [2, 2, 2] }).text);
  assert.equal(hdr, core.SAMPLE_HEADER_2ATOM);
  assert.equal(hdrT, core.SAMPLE_HEADER);
  assert.equal(hdr0, core.SAMPLE_HEADER_IBRAV0);
  assert.equal(ifc, core.generateSampleIfc2());
  assert.equal(core.parseFc2(fc2).n, 16);
  assert.equal(core.parseIfc2(ifc).nBlocks, 36);
  assert.equal(core.parseIfc2Header(hdr0).latticeLines.length, 3);
});

test("forward conversion: auto dims, convention detection and low-confidence warning", () => {
  const syn2 = core.generateSyntheticFc2({ nat: 2, dims: [2, 2, 2] });
  const r2 = core.convertFc2ToIfc2(syn2.text, core.SAMPLE_HEADER_2ATOM, { dims: null });
  assert.deepEqual(r2.info.dims, [2, 2, 2]);
  assert.equal(r2.info.dimsAuto, true);
  assert.equal(r2.info.lowConfidence, true);
  assert.ok(r2.info.warnings.some((w) => /Low confidence/.test(w)));
  assert.equal(r2.info.hermiticityError < 1e-12, true);

  const syn3 = core.generateSyntheticFc2({ nat: 2, dims: [3, 3, 3] });
  const r3 = core.convertFc2ToIfc2(syn3.text, core.SAMPLE_HEADER_2ATOM, { dims: [3, 3, 3] });
  assert.equal(r3.info.convention, "basis-outer");
  assert.equal(r3.info.lowConfidence, false);
  assert.ok(r3.info.conventionErrors["cell-outer"] > 1e-3);
  assert.ok(r3.info.conventionErrors["basis-outer"] < 1e-12);

  const rCell = core.convertFc2ToIfc2(syn3.text, core.SAMPLE_HEADER_2ATOM, {
    dims: [3, 3, 3],
    convention: "cell-outer",
  });
  assert.equal(rCell.info.convention, "cell-outer");
  assert.ok(rCell.info.hermiticityError > 1e-3);
});

test("forward conversion: ibrav=0 header round trip preserves lattice rows", () => {
  const syn = core.generateSyntheticFc2({ nat: 2, dims: [2, 2, 2] });
  const r = core.convertFc2ToIfc2(syn.text, core.SAMPLE_HEADER_IBRAV0, { dims: [2, 2, 2] });
  assert.equal(r.info.ibrav, 0);
  assert.equal(r.info.latticeRows, 3);
  const p = core.parseIfc2(r.text);
  assert.equal(p.ibrav, 0);
  assert.equal(p.latticeLines.length, 3);
  const back = core.convertIfc2ToFc2(r.text, { convention: "basis-outer" });
  const a = core.parseFc2(syn.text);
  const b = core.parseFc2(back.text);
  const cmp = core.compareFc2(a.fc, b.fc, 16);
  assert.ok(cmp.maxDiff < 1e-8);
});

test("ASR symmetric projection preserves Hermiticity and enforces ASR exactly", () => {
  const nat = 3;
  const dims = [2, 2, 2];
  const Phi = makeHermitianPhi(nat, dims, 7);
  assert.equal(core.hermiticityErrorPhi(Phi, nat, 2, 2, 2) < 1e-12, true);
  assert.ok(core.maxAsrPhi(Phi, nat, 8) > 1e-3);
  core.applyAsrSymmetric(Phi, nat, 2, 2, 2);
  assert.ok(core.hermiticityErrorPhi(Phi, nat, 2, 2, 2) < 1e-12);
  assert.ok(core.maxAsrPhi(Phi, nat, 8) < 1e-10);
});

test("ASR methods through forward converter: symmetric preserves, simple can break Hermiticity", () => {
  const syn = core.generateSyntheticFc2({ nat: 2, dims: [2, 2, 2] });
  const lines = syn.text.split("\n");
  const blk = lines.findIndex((l, k) => k > 0 && l.trim() === "1 1");
  const row = lines[blk + 1].trim().split(/\s+/).map(Number);
  row[0] += 0.05;
  lines[blk + 1] = row.map((x) => x.toFixed(15).padStart(22)).join(" ");
  const drifted = lines.join("\n");
  const rNo = core.convertFc2ToIfc2(drifted, core.SAMPLE_HEADER_2ATOM, {
    dims: [2, 2, 2],
    enforceAsr: false,
  });
  assert.ok(rNo.info.maxAsr > 1e-4);
  const rSym = core.convertFc2ToIfc2(drifted, core.SAMPLE_HEADER_2ATOM, {
    dims: [2, 2, 2],
    enforceAsr: true,
  });
  assert.equal(rSym.info.asrMethod, "symmetric");
  assert.ok(rSym.info.maxAsr < 1e-12);
  assert.ok(rSym.info.hermiticityError < 1e-12);
  const rSimple = core.convertFc2ToIfc2(drifted, core.SAMPLE_HEADER_2ATOM, {
    dims: [2, 2, 2],
    enforceAsr: true,
    asrMethod: "simple",
  });
  assert.ok(rSimple.info.maxAsr < 1e-12);
  assert.equal(rSimple.info.asrMethod, "simple");
});

test("forward conversion warns when input FC2 is not Hermitian and uses Hermitian part", () => {
  const syn = core.generateSyntheticFc2({ nat: 2, dims: [2, 2, 2] });
  const lines = syn.text.split("\n");
  const blk = lines.findIndex((l, k) => k > 0 && l.trim() === "1 1");
  const row = lines[blk + 2].trim().split(/\s+/).map(Number);
  row[0] += 0.2;
  lines[blk + 2] = row.map((x) => x.toFixed(15).padStart(22)).join(" ");
  const r = core.convertFc2ToIfc2(lines.join("\n"), core.SAMPLE_HEADER_2ATOM, {
    dims: [2, 2, 2],
    enforceAsr: true,
    asrMethod: "symmetric",
  });
  assert.ok(r.info.warnings.some((w) => /not Hermitian/.test(w)));
  assert.ok(r.info.hermiticityError < 1e-12);
  assert.ok(r.info.maxAsr < 1e-12);
});

test("bidirectional round trips: FC2 -> IFC2 -> FC2 and IFC2 -> FC2 -> IFC2", () => {
  const syn = core.generateSyntheticFc2({ nat: 2, dims: [2, 2, 2] });
  const ifc = core.convertFc2ToIfc2(syn.text, core.SAMPLE_HEADER_2ATOM, { dims: [2, 2, 2] });
  const back = core.convertIfc2ToFc2(ifc.text, { convention: "basis-outer" });
  const cmp = core.compareFc2(core.parseFc2(syn.text).fc, core.parseFc2(back.text).fc, 16);
  assert.ok(cmp.maxDiff < 1e-8, `FC2 round trip diff ${cmp.maxDiff}`);

  const sample = core.generateSampleIfc2();
  const fc2 = core.convertIfc2ToFc2(sample, { convention: "basis-outer" });
  const ifc2 = core.convertFc2ToIfc2(fc2.text, core.SAMPLE_HEADER_2ATOM, {
    dims: [2, 2, 2],
    convention: "basis-outer",
  });
  const p1 = core.parseIfc2(sample);
  const p2 = core.parseIfc2(ifc2.text);
  let maxd = 0;
  for (let a = 0; a < 3; a++) {
    for (let b = 0; b < 3; b++) {
      for (let s = 0; s < p1.nat; s++) {
        for (let sp = 0; sp < p1.nat; sp++) {
          for (let c = 0; c < p1.ncell; c++) {
            maxd = Math.max(maxd, Math.abs(p1.Phi[a][b][s][sp][c] - p2.Phi[a][b][s][sp][c]));
          }
        }
      }
    }
  }
  assert.ok(maxd < 1e-6, `IFC2 round trip diff ${maxd}`);
});

test("T header (epsilon + Born) round trip and BORN export", () => {
  const syn = core.generateSyntheticFc2({ nat: 4, dims: [2, 2, 2] });
  const r = core.convertFc2ToIfc2(syn.text, core.SAMPLE_HEADER, { dims: [2, 2, 2] });
  assert.equal(r.info.hasZ, true);
  assert.equal(r.info.hermiticityError < 1e-12, true);
  const back = core.convertIfc2ToFc2(r.text, { convention: "basis-outer" });
  assert.equal(back.info.hasZ, true);
  assert.ok(back.bornText);
  const bornLines = back.bornText.trim().split("\n");
  assert.equal(bornLines.length, 2 + 4); // factor + epsilon + nat Born rows
  assert.equal(bornLines[0], "default");
  assert.equal(bornLines[1].split(/\s+/).length, 9);
  for (let i = 2; i < bornLines.length; i++) {
    assert.equal(bornLines[i].split(/\s+/).length, 9);
  }
  assert.ok(back.info.warnings.some((w) => /BORN/.test(w)));
  const cmp = core.compareFc2(core.parseFc2(syn.text).fc, core.parseFc2(back.text).fc, 32);
  assert.ok(cmp.maxDiff < 1e-8);
  // lrigid=F cannot export BORN
  assertThrowsCode(() => core.buildPhonopyBorn(core.parseIfc2(core.generateSampleIfc2())), "E_NAC");
});

test("reverse conversion: default is basis-outer; auto warns; includeNacMeta=false omits BORN", () => {
  const sample = core.generateSampleIfc2();
  const r = core.convertIfc2ToFc2(sample, {});
  assert.equal(r.info.convention, "basis-outer");
  const rAuto = core.convertIfc2ToFc2(sample, { convention: "auto" });
  assert.equal(rAuto.info.convention, "basis-outer");
  assert.ok(rAuto.info.warnings.some((w) => /auto/.test(w)));
  const rNoNac = core.convertIfc2ToFc2(
    core.convertFc2ToIfc2(
      core.generateSyntheticFc2({ nat: 4, dims: [2, 2, 2] }).text,
      core.SAMPLE_HEADER,
      { dims: [2, 2, 2] }
    ).text,
    { includeNacMeta: false }
  );
  assert.equal(rNoNac.bornText, null);
  assert.ok(rNoNac.info.warnings.some((w) => /not written into FC2/.test(w)));
});

test("parseIfc2Header accepts a complete ifc2 file and exposes remaining lines", () => {
  const sample = core.generateSampleIfc2();
  const h = core.parseIfc2Header(sample);
  assert.equal(h.headerLines.length, 6);
  assert.equal(h.remainingLines[0].trim().split(/\s+/).join(" "), "2 2 2");
});

test("factorize picks the most isotropic decomposition", () => {
  assert.deepEqual(core.factorize(8).best, [2, 2, 2]);
  assert.deepEqual(core.factorize(16).best, [2, 2, 4]);
  assert.deepEqual(core.factorize(27).best, [3, 3, 3]);
});
