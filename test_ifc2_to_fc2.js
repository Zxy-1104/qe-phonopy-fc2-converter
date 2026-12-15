const api = require("./ifc2_to_fc2.js");
const fwd = require("./converter.js");

function assert(c, m) {
  if (!c) {
    console.error("FAIL:", m);
    process.exitCode = 1;
  } else console.log("OK:", m);
}

console.log("unit Ry/bohr2 -> eV/A2 =", api.FC_RY_BOHR2_TO_EV_A2);
assert(
  Math.abs(api.FC_RY_BOHR2_TO_EV_A2 - 48.586812146141) < 1e-8,
  "inverse unit factor"
);
assert(
  Math.abs(api.FC_RY_BOHR2_TO_EV_A2 * fwd.FC_EV_A2_TO_RY_BOHR2 - 1) < 1e-14,
  "forward/reverse unit factors are inverse"
);

// 1) synthetic ifc2 -> FC2
const sample = api.generateSampleIfc2();
const parsedSample = api.parseIfc2(sample);
assert(parsedSample.nat === 2 && parsedSample.N === 16, "sample nat=2, N=16");
assert(parsedSample.mesh.join("x") === "2x2x2", "sample mesh 2x2x2");
assert(parsedSample.nBlocks === 36, "sample has 36 ifc blocks");
const r1 = api.convert(sample, { convention: "basis-outer" });
console.log("sample info", r1.info);
assert(r1.info.N === 16, "sample N=16");
assert(r1.info.hermiticityError < 1e-6, "sample Hermiticity ok");
assert(r1.info.nLines === 1 + 16 * 16 * 4, "sample FC2 line count " + r1.info.nLines);
assert(r1.info.nLines === 1025, "sample line count 1025");

// 2) FC2 -> ifc2 -> FC2 round trip (self-contained synthetic FC2)
const syn = fwd.generateSyntheticFc2({ nat: 2, dims: [2, 2, 2] });
const ifc = fwd.convert(syn.text, fwd.SAMPLE_HEADER_2ATOM, { dims: [2, 2, 2] });
assert(ifc.info.convention === "basis-outer", "forward synthetic convention");
assert(ifc.info.hermiticityError < 1e-12, "forward synthetic Hermiticity");
assert(ifc.info.maxAsr < 1e-12, "forward synthetic ASR");
const back = api.convert(ifc.text, { convention: ifc.info.convention });
assert(back.info.N === 16, "reverse N=16");
const parsedA = api.parseFc2Text(syn.text);
const parsedB = api.parseFc2Text(back.text);
assert(parsedA.fc.size === 16 * 16 && parsedB.fc.size === 16 * 16, "full N×N FC2 blocks");
const cmp = api.compareFc2(parsedA.fc, parsedB.fc, back.info.N);
console.log("round-trip max|d| =", cmp.maxDiff);
assert(cmp.maxDiff < 1e-8, "round-trip FC2->ifc2->FC2 max diff");

// 3) ifc2 -> FC2 -> ifc2 round trip
const ifcHeader = parsedSample.headerLines.join("\n");
const fc2FromIfc = api.convert(sample, { convention: "basis-outer" });
const ifcAgain = fwd.convert(fc2FromIfc.text, ifcHeader, {
  dims: parsedSample.mesh,
  convention: "basis-outer",
});
const parsedAgain = api.parseIfc2(ifcAgain.text);
let maxPhi = 0;
for (let a = 0; a < 3; a++) {
  for (let b = 0; b < 3; b++) {
    for (let s = 0; s < parsedSample.nat; s++) {
      for (let sp = 0; sp < parsedSample.nat; sp++) {
        for (let c = 0; c < parsedSample.ncell; c++) {
          const d = Math.abs(
            parsedSample.Phi[a][b][s][sp][c] - parsedAgain.Phi[a][b][s][sp][c]
          );
          if (d > maxPhi) maxPhi = d;
        }
      }
    }
  }
}
console.log("ifc2->FC2->ifc2 max|d| =", maxPhi);
assert(maxPhi < 1e-6, "round-trip ifc2->FC2->ifc2 max diff (formatting precision)");

console.log(process.exitCode ? "TESTS FAILED" : "ALL TESTS PASSED");
