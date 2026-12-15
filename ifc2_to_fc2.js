/* IFC2 (QE .fc) -> FC2 (phonopy FORCE_CONSTANTS) core logic */
(function (global) {
  "use strict";

  const EV_PER_RY = 13.605693122994;
  const ANG_PER_BOHR = 0.529177210903;
  /** Ry/bohr² → eV/Å² = (1 Ry in eV) / (1 bohr in Å)² */
  const FC_RY_BOHR2_TO_EV_A2 = EV_PER_RY / (ANG_PER_BOHR * ANG_PER_BOHR);
  /** eV/Å² → Ry/bohr² (for reference / round-trip) */
  const FC_EV_A2_TO_RY_BOHR2 = 1 / FC_RY_BOHR2_TO_EV_A2;

  function parseIfc2(text) {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+$/, ""))
      .filter((l) => l.trim() !== "");
    if (!lines.length) throw new Error("ifc2 文件为空");

    const need = (n, what) => {
      if (idx + n > lines.length) throw new Error(`${what} 不完整（需要 ${n} 行）`);
    };

    const t0 = lines[0].trim().split(/\s+/);
    if (t0.length < 9) throw new Error("首行应为 ntyp nat ibrav celldm(1:6)");
    const ntyp = parseInt(t0[0], 10);
    const nat = parseInt(t0[1], 10);
    const ibrav = parseInt(t0[2], 10);
    const celldm = t0.slice(3, 9).map(Number);
    if (!Number.isFinite(ntyp) || !Number.isFinite(nat) || ntyp < 1 || nat < 1) {
      throw new Error("无法解析 ntyp/nat");
    }
    if (!Number.isFinite(ibrav)) throw new Error("无法解析 ibrav");
    if (celldm.some((x) => !Number.isFinite(x))) throw new Error("celldm(1:6) 含非法数值");

    let idx = 1;
    const species = [];
    need(ntyp, "物种行");
    for (let i = 0; i < ntyp; i++) species.push(lines[idx++]);

    const atoms = [];
    need(nat, "原子行");
    for (let i = 0; i < nat; i++) atoms.push(lines[idx++]);

    // Optional lrigid flag. QE writes T/F; accept .TRUE./.FALSE. too.
    let hasZ = false;
    let eps = null;
    let born = null;
    if (idx < lines.length) {
      const f = lines[idx].trim().toUpperCase();
      if (f === "T" || f === "F" || f === ".TRUE." || f === ".FALSE." ||
          f === ".T." || f === ".F.") {
        hasZ = f === "T" || f.startsWith(".T");
        idx += 1;
      }
    }
    if (hasZ) {
      need(3, "lrigid=T 的介电张量 ε∞");
      eps = [];
      for (let r = 0; r < 3; r++) {
        const row = lines[idx++].trim().split(/\s+/).map(Number);
        if (row.length < 3 || row.slice(0, 3).some((x) => !Number.isFinite(x))) {
          throw new Error("ε∞ 行格式无效");
        }
        eps.push(row.slice(0, 3));
      }
      need(nat * 4, "lrigid=T 的 Born 有效电荷 Z*");
      born = [];
      for (let a = 0; a < nat; a++) {
        idx += 1; // atom index line
        const m = [];
        for (let r = 0; r < 3; r++) {
          const row = lines[idx++].trim().split(/\s+/).map(Number);
          if (row.length < 3 || row.slice(0, 3).some((x) => !Number.isFinite(x))) {
            throw new Error(`Born 矩阵行格式无效（原子 ${a + 1}）`);
          }
          m.push(row.slice(0, 3));
        }
        born.push(m);
      }
    }

    const headerEnd = idx;
    need(1, "n1 n2 n3 网格行");
    const meshLine = lines[idx++].trim().split(/\s+/).map(Number);
    if (meshLine.length < 3 || meshLine.slice(0, 3).some((x) => !Number.isFinite(x))) {
      throw new Error("网格行无效：" + lines[idx - 1]);
    }
    const n1 = Math.round(meshLine[0]);
    const n2 = Math.round(meshLine[1]);
    const n3 = Math.round(meshLine[2]);
    if (n1 < 1 || n2 < 1 || n3 < 1) throw new Error(`网格尺寸非法：${n1} ${n2} ${n3}`);
    const ncell = n1 * n2 * n3;
    const N = nat * ncell;

    /** Phi[a][b][s][sp][cell] = value; cell = l0 + n1*l1 + n1*n2*l2, R-index = l+1 */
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

    let nBlocks = 0;
    while (idx < lines.length) {
      const p = lines[idx].trim().split(/\s+/);
      if (p.length < 4) {
        throw new Error(`力常数块头格式无效（行 ${idx + 1}）：${lines[idx]}`);
      }
      const a = parseInt(p[0], 10);
      const b = parseInt(p[1], 10);
      const s = parseInt(p[2], 10);
      const sp = parseInt(p[3], 10);
      if (![a, b, s, sp].every(Number.isFinite) ||
          a < 1 || a > 3 || b < 1 || b > 3 || s < 1 || s > nat || sp < 1 || sp > nat) {
        throw new Error(`力常数块头越界（行 ${idx + 1}）：${lines[idx]}`);
      }
      idx += 1;
      need(ncell, `块 ${a}${b}${s}${sp}`);
      for (let k = 0; k < ncell; k++) {
        const q = lines[idx++].trim().split(/\s+/);
        if (q.length < 4) throw new Error(`力常数数据行格式无效：${lines[idx - 1]}`);
        const r1 = parseInt(q[0], 10);
        const r2 = parseInt(q[1], 10);
        const r3 = parseInt(q[2], 10);
        const val = parseFloat(q[3]);
        if (!Number.isFinite(r1) || !Number.isFinite(r2) || !Number.isFinite(r3) ||
            !Number.isFinite(val)) {
          throw new Error(`非法 IFC 行：${lines[idx - 1]}`);
        }
        const l0 = r1 - 1;
        const l1 = r2 - 1;
        const l2 = r3 - 1;
        if (l0 < 0 || l0 >= n1 || l1 < 0 || l1 >= n2 || l2 < 0 || l2 >= n3) {
          throw new Error(`R 指标越界: ${r1} ${r2} ${r3} (mesh ${n1}x${n2}x${n3})`);
        }
        const cell = l0 + n1 * l1 + n1 * n2 * l2;
        Phi[a - 1][b - 1][s - 1][sp - 1][cell] = val;
      }
      nBlocks += 1;
    }

    const expected = 3 * 3 * nat * nat;
    if (nBlocks !== expected) {
      throw new Error(`IFC 块数 ${nBlocks} ≠ 期望 ${expected} (3×3×nat×nat)`);
    }

    return {
      ntyp,
      nat,
      ibrav,
      celldm,
      species,
      atoms,
      hasZ,
      eps,
      born,
      mesh: [n1, n2, n3],
      ncell,
      N,
      Phi,
      nBlocks,
      headerLines: lines.slice(0, headerEnd),
    };
  }

  /** basis-outer: s*ncell + (l0 + n1*l1 + n1*n2*l2) + 1 */
  function idxBasisOuter(l0, l1, l2, s0, n1, n2, n3, nat) {
    return s0 * (n1 * n2 * n3) + (l0 + n1 * l1 + n1 * n2 * l2) + 1;
  }

  function idxCellOuter(l0, l1, l2, s0, n1, n2, n3, nat) {
    return ((l2 * n2 + l1) * n1 + l0) * nat + s0 + 1;
  }

  const CONVENTIONS = {
    "basis-outer": idxBasisOuter,
    "cell-outer": idxCellOuter,
  };

  function hermiticityErrorFc(fc, nat, n1, n2, n3, idxFn) {
    let maxerr = 0;
    for (let s = 0; s < nat; s++) {
      const ia = idxFn(0, 0, 0, s, n1, n2, n3, nat);
      for (let sp = 0; sp < nat; sp++) {
        for (let l0 = 0; l0 < n1; l0++) {
          for (let l1 = 0; l1 < n2; l1++) {
            for (let l2 = 0; l2 < n3; l2++) {
              const jb = idxFn(l0, l1, l2, sp, n1, n2, n3, nat);
              const m = fc.get(ia * 1e6 + jb);
              const r0 = (n1 - l0) % n1;
              const r1 = (n2 - l1) % n2;
              const r2 = (n3 - l2) % n3;
              const ia2 = idxFn(0, 0, 0, sp, n1, n2, n3, nat);
              const jb2 = idxFn(r0, r1, r2, s, n1, n2, n3, nat);
              const m2 = fc.get(ia2 * 1e6 + jb2);
              for (let a = 0; a < 3; a++) {
                for (let b = 0; b < 3; b++) {
                  const err = Math.abs(m[a * 3 + b] - m2[b * 3 + a]);
                  if (err > maxerr) maxerr = err;
                }
              }
            }
          }
        }
      }
    }
    return maxerr;
  }

  function buildSupercellFcMap(ifc, convention, factor) {
    const { nat, mesh, ncell, N, Phi } = ifc;
    const [n1, n2, n3] = mesh;
    const idxFn = CONVENTIONS[convention];
    if (!idxFn) throw new Error("未知原子排序：" + convention);

    const fc = new Map();
    // Enumerate every supercell atom as I and J (full N×N, not only home-cell I)
    const list = [];
    for (let s = 0; s < nat; s++) {
      for (let l2 = 0; l2 < n3; l2++) {
        for (let l1 = 0; l1 < n2; l1++) {
          for (let l0 = 0; l0 < n1; l0++) {
            list.push([s, l0, l1, l2, idxFn(l0, l1, l2, s, n1, n2, n3, nat)]);
          }
        }
      }
    }
    if (list.length !== N) throw new Error("atom list length mismatch");

    for (let a = 0; a < N; a++) {
      const [s, i0, i1, i2, ia] = list[a];
      for (let b = 0; b < N; b++) {
        const [sp, j0, j1, j2, jb] = list[b];
        const r0 = (((j0 - i0) % n1) + n1) % n1;
        const r1 = (((j1 - i1) % n2) + n2) % n2;
        const r2 = (((j2 - i2) % n3) + n3) % n3;
        const cell = r0 + n1 * r1 + n1 * n2 * r2;
        const mat = new Float64Array(9);
        for (let al = 0; al < 3; al++) {
          for (let be = 0; be < 3; be++) {
            mat[al * 3 + be] = Phi[al][be][s][sp][cell] * factor;
          }
        }
        fc.set(ia * 1e6 + jb, mat);
      }
    }
    if (fc.size !== N * N) {
      throw new Error(`超胞 FC 块数 ${fc.size} ≠ N²=${N * N}`);
    }
    return fc;
  }

  function fortE(x, width = 24, prec = 15) {
    if (!Number.isFinite(x)) return "NaN".padStart(width);
    if (x === 0) return (0).toFixed(prec).padStart(width, " ");
    // phonopy text FC2 uses plain decimals; keep scientific WITH exponent for small/large
    const ax = Math.abs(x);
    if (ax >= 1e-6 && ax < 1e6) {
      return x.toFixed(prec).padStart(width, " ");
    }
    // JS exponential already contains e±XX
    return x.toExponential(prec - 1).toUpperCase().padStart(width, " ");
  }

  function formatFc2(fc, N) {
    const out = [`${N}  ${N}`];
    for (let i = 1; i <= N; i++) {
      for (let j = 1; j <= N; j++) {
        out.push(`${i} ${j}`);
        const m = fc.get(i * 1e6 + j);
        for (let r = 0; r < 3; r++) {
          out.push([0, 1, 2].map((c) => fortE(m[r * 3 + c])).join(" "));
        }
      }
    }
    return out.join("\n") + "\n";
  }

  function convert(ifc2Text, options = {}) {
    const t0 =
      typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
    const opts = Object.assign(
      {
        convention: "auto",
        unitFactor: FC_RY_BOHR2_TO_EV_A2,
        includeNacMeta: false,
      },
      options
    );

    const ifc = parseIfc2(ifc2Text);
    const factor = opts.unitFactor;
    const { nat, mesh, N, Phi, ncell } = ifc;
    const [n1, n2, n3] = mesh;

    // Build both convention maps for auto-detect (or one if fixed)
    let convention = opts.convention;
    const errMap = {};
    if (convention === "auto") {
      for (const name of Object.keys(CONVENTIONS)) {
        const fc = buildSupercellFcMap(ifc, name, factor);
        errMap[name] = hermiticityErrorFc(fc, nat, n1, n2, n3, CONVENTIONS[name]);
      }
      convention = Object.keys(errMap).reduce((a, b) => (errMap[a] <= errMap[b] ? a : b));
    }
    const fc = buildSupercellFcMap(ifc, convention, factor);
    const hermErr =
      errMap[convention] !== undefined
        ? errMap[convention]
        : hermiticityErrorFc(fc, nat, n1, n2, n3, CONVENTIONS[convention]);

    // ASR diagnostic on supercell FC
    let maxAsr = 0;
    for (let i = 1; i <= N; i++) {
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) {
          let tot = 0;
          for (let j = 1; j <= N; j++) {
            tot += fc.get(i * 1e6 + j)[a * 3 + b];
          }
          if (Math.abs(tot) > maxAsr) maxAsr = Math.abs(tot);
        }
      }
    }

    const text = formatFc2(fc, N);
    const onsite = fc.get(1 * 1e6 + 1)[0];

    const elapsed =
      (typeof performance !== "undefined" && performance.now ? performance.now() : Date.now()) -
      t0;

    return {
      text,
      info: {
        nat,
        ntyp: ifc.ntyp,
        ibrav: ifc.ibrav,
        mesh: [n1, n2, n3],
        ncell,
        N,
        nBlocksIfc: ifc.nBlocks,
        convention,
        conventionErrors: errMap,
        hermiticityError: hermErr,
        maxAsr,
        unitFactor: factor,
        hasZ: ifc.hasZ,
        onsiteXX: onsite,
        nLines: text.split("\n").length - 1,
        elapsedMs: Math.round(elapsed),
        species: ifc.species,
      },
    };
  }

  function parseFc2Text(text) {
    const lines = text.split(/\r?\n/);
    let i = 0;
    while (i < lines.length && lines[i].trim() === "") i++;
    const first = lines[i].trim().split(/\s+/);
    const n = parseInt(first[0], 10);
    const fc = new Map();
    i += 1;
    while (i < lines.length) {
      const p = lines[i].trim().split(/\s+/);
      if (p.length < 2) {
        i += 1;
        continue;
      }
      const ia = parseInt(p[0], 10);
      const ib = parseInt(p[1], 10);
      if (!Number.isFinite(ia) || !Number.isFinite(ib)) {
        i += 1;
        continue;
      }
      const mat = new Float64Array(9);
      for (let r = 0; r < 3; r++) {
        const row = lines[i + 1 + r].trim().split(/\s+/).map(Number);
        mat[r * 3] = row[0];
        mat[r * 3 + 1] = row[1];
        mat[r * 3 + 2] = row[2];
      }
      fc.set(ia * 1e6 + ib, mat);
      i += 4;
    }
    return { n, fc };
  }

  /** Round-trip: FC2 text -> (conceptually same units) compare after ifc2->FC2 */
  function compareFc2(fcA, fcB, n) {
    let maxd = 0;
    let maxdHermA = 0;
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= n; j++) {
        const a = fcA.get(i * 1e6 + j);
        const b = fcB.get(i * 1e6 + j);
        if (!a || !b) continue;
        for (let k = 0; k < 9; k++) {
          maxd = Math.max(maxd, Math.abs(a[k] - b[k]));
        }
        const c = fcA.get(j * 1e6 + i);
        if (c) {
          for (let a1 = 0; a1 < 3; a1++) {
            for (let b1 = 0; b1 < 3; b1++) {
              maxdHermA = Math.max(
                maxdHermA,
                Math.abs(a[a1 * 3 + b1] - c[b1 * 3 + a1])
              );
            }
          }
        }
      }
    }
    return { maxDiff: maxd, hermA: maxdHermA };
  }

  // Minimal ifc2 sample (2-atom cubic, mesh 2x2x2) — built to be Hermitian+ASR-friendly
  function generateSampleIfc2() {
    const nat = 2;
    const n1 = 2, n2 = 2, n3 = 2;
    const ncell = 8;
    const header = [
      "2    2   1  5.6700000  0.0000000  1.0000000  0.0000000  0.0000000  0.0000000",
      "           1  'A '    40.0000000000",
      "           2  'B '    20.0000000000",
      "    1    1      0.0000000000      0.0000000000      0.0000000000",
      "    2    1      0.5000000000      0.5000000000      0.5000000000",
      // lrigid=F → next line is mesh (no epsil/Born block)
      " F",
      `   ${n1}   ${n2}   ${n3}`,
    ];
    // simple: on-site diag + small off-site; ensure Herm + approximate ASR
    const Phi = {};
    const cellOf = (a, b, c) => a + n1 * b + n1 * n2 * c;
    const kOn = 8.0 / FC_EV_A2_TO_RY_BOHR2; // store in Ry/bohr²
    const kOff = -1.0 / FC_EV_A2_TO_RY_BOHR2;
    for (let a = 0; a < 3; a++) {
      for (let b = 0; b < 3; b++) {
        for (let s = 0; s < nat; s++) {
          for (let sp = 0; sp < nat; sp++) {
            for (let l0 = 0; l0 < n1; l0++) {
              for (let l1 = 0; l1 < n2; l1++) {
                for (let l2 = 0; l2 < n3; l2++) {
                  const key = `${a},${b},${s},${sp},${cellOf(l0, l1, l2)}`;
                  let v = 0;
                  if (a === b && s === sp && l0 === 0 && l1 === 0 && l2 === 0) v = kOn;
                  else if (a === b && l0 + l1 + l2 === 1) v = kOff * (s === sp ? 1 : 0.5);
                  Phi[key] = v;
                }
              }
            }
          }
        }
      }
    }
    // ASR on diagonal (s,s)
    for (let a = 0; a < 3; a++) {
      for (let b = a; b < 3; b++) {
        for (let s = 0; s < nat; s++) {
          let tot = 0;
          for (let sp = 0; sp < nat; sp++) {
            for (let l0 = 0; l0 < n1; l0++) {
              for (let l1 = 0; l1 < n2; l1++) {
                for (let l2 = 0; l2 < n3; l2++) {
                  tot += Phi[`${a},${b},${s},${sp},${cellOf(l0, l1, l2)}`] || 0;
                }
              }
            }
          }
          Phi[`${a},${b},${s},${s},${cellOf(0, 0, 0)}`] -= tot;
          // Herm on-site
          Phi[`${b},${a},${s},${s},${cellOf(0, 0, 0)}`] =
            Phi[`${a},${b},${s},${s},${cellOf(0, 0, 0)}`];
        }
      }
    }

    const body = [];
    const neg = (x, n) => (n - x) % n;
    for (let a = 1; a <= 3; a++) {
      for (let b = 1; b <= 3; b++) {
        for (let s = 1; s <= nat; s++) {
          for (let sp = 1; sp <= nat; sp++) {
            body.push(
              `${String(a).padStart(5)}${String(b).padStart(5)}${String(s).padStart(5)}${String(sp).padStart(5)}`
            );
            for (let l3 = 0; l3 < n3; l3++) {
              for (let l2 = 0; l2 < n2; l2++) {
                for (let l1 = 0; l1 < n1; l1++) {
                  const cell = cellOf(l1, l2, l3);
                  const v = Phi[`${a - 1},${b - 1},${s - 1},${sp - 1},${cell}`] || 0;
                  body.push(
                    `${String(l1 + 1).padStart(5)}${String(l2 + 1).padStart(5)}${String(l3 + 1).padStart(5)}${fortE(v, 19, 11)}`
                  );
                }
              }
            }
          }
        }
      }
    }
    return header.concat(body).join("\n") + "\n";
  }

  const SAMPLE_HEADER_NOTE = "本程序输入为完整 ifc2 文件（表头 + n1 n2 n3 + 力常数块）";

  const api = {
    EV_PER_RY,
    ANG_PER_BOHR,
    FC_RY_BOHR2_TO_EV_A2,
    FC_EV_A2_TO_RY_BOHR2,
    parseIfc2,
    convert,
    parseFc2Text,
    compareFc2,
    generateSampleIfc2,
    CONVENTIONS,
    SAMPLE_HEADER_NOTE,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.Ifc2Fc2 = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
