/* Shared core for qe-phonopy-fc2-converter — browser, Web Worker and Node. */
(function (global) {
  "use strict";

  const EV_PER_RY = 13.605693122994;
  const ANG_PER_BOHR = 0.529177210903;
  /** eV/Å² → Ry/bohr² */
  const FC_EV_A2_TO_RY_BOHR2 = 1 / EV_PER_RY / (1 / ANG_PER_BOHR) ** 2;
  /** Ry/bohr² → eV/Å² */
  const FC_RY_BOHR2_TO_EV_A2 = 1 / FC_EV_A2_TO_RY_BOHR2;

  const IBRAV_VALUES = new Set([
    0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, -3, -5, -9, -12, -13, 91,
  ]);

  class ConverterError extends Error {
    constructor(code, message, line) {
      super(line ? `[${code}] ${message} (line ${line})` : `[${code}] ${message}`);
      this.name = "ConverterError";
      this.code = code;
      this.line = line === undefined ? null : line;
    }
  }

  function fail(code, message, line) {
    throw new ConverterError(code, message, line);
  }

  const INT_RE = /^[+-]?\d+$/;
  const FLOAT_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eEdD][+-]?\d+)?$/;

  function parseIntStrict(token, what, lineNo) {
    if (typeof token !== "string" || !INT_RE.test(token)) {
      fail("E_INT", `${what} must be an integer, got "${token}"`, lineNo);
    }
    const value = Number(token);
    if (!Number.isSafeInteger(value)) {
      fail("E_INT", `${what} is out of range: "${token}"`, lineNo);
    }
    return value;
  }

  function parseFloatStrict(token, what, lineNo) {
    if (typeof token !== "string" || !FLOAT_RE.test(token)) {
      fail("E_FLOAT", `${what} must be a number, got "${token}"`, lineNo);
    }
    const value = Number(token.replace(/[dD]/, "e"));
    if (!Number.isFinite(value)) {
      fail("E_FLOAT", `${what} is not finite: "${token}"`, lineNo);
    }
    return value;
  }

  function now() {
    return typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
  }

  function prepareLines(text, label) {
    if (typeof text !== "string") fail("E_INPUT", `${label} must be a string`);
    const raw = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
    const lines = [];
    raw.forEach((lineText, index) => {
      const trimmed = lineText.trim();
      if (!trimmed) return;
      if (trimmed.startsWith("#") || trimmed.startsWith("!")) return;
      lines.push({ text: lineText.replace(/\s+$/, ""), trimmed, no: index + 1 });
    });
    return lines;
  }

  function tokensOf(line) {
    return line.trimmed.split(/\s+/);
  }

  function requireTokens(line, minCount, what) {
    const tokens = tokensOf(line);
    if (tokens.length < minCount) {
      fail(
        "E_FORMAT",
        `${what} expects at least ${minCount} fields, got ${tokens.length}`,
        line.no
      );
    }
    return tokens;
  }

  // ---------------------------------------------------------------------------
  // ifc2 header parser
  // ---------------------------------------------------------------------------

  function parseLrigidFlag(line) {
    const f = line.trimmed.toUpperCase().replace(/\s+/g, "");
    if (f === "T" || f === ".TRUE." || f === ".T." || f === "TRUE") return true;
    if (f === "F" || f === ".FALSE." || f === ".F." || f === "FALSE") return false;
    return null;
  }

  function parseIfc2HeaderFromLines(lines) {
    if (!lines.length) fail("E_EMPTY", "ifc2 header is empty");
    const first = requireTokens(lines[0], 9, "header line 1 (ntyp nat ibrav celldm(1:6))");
    if (first.length !== 9) {
      fail("E_FORMAT", `header line 1 expects exactly 9 fields, got ${first.length}`, lines[0].no);
    }
    const ntyp = parseIntStrict(first[0], "ntyp", lines[0].no);
    const nat = parseIntStrict(first[1], "nat", lines[0].no);
    const ibrav = parseIntStrict(first[2], "ibrav", lines[0].no);
    const celldm = [];
    for (let i = 0; i < 6; i++) {
      celldm.push(parseFloatStrict(first[3 + i], `celldm(${i + 1})`, lines[0].no));
    }
    if (ntyp < 1) fail("E_VALUE", `ntyp must be >= 1, got ${ntyp}`, lines[0].no);
    if (nat < 1) fail("E_VALUE", `nat must be >= 1, got ${nat}`, lines[0].no);
    if (!IBRAV_VALUES.has(ibrav)) {
      fail("E_IBRAV", `unsupported ibrav=${ibrav}`, lines[0].no);
    }

    let idx = 1;
    const latticeLines = [];
    if (ibrav === 0) {
      if (idx + 3 > lines.length) {
        fail(
          "E_TRUNCATED",
          "ibrav=0 requires 3 explicit lattice-vector lines after line 1",
          lines[0].no
        );
      }
      for (let r = 0; r < 3; r++) {
        const line = lines[idx++];
        const t = requireTokens(line, 3, `ibrav=0 lattice line ${r + 1}`);
        if (t.length !== 3) {
          fail("E_FORMAT", `ibrav=0 lattice line ${r + 1} expects 3 fields`, line.no);
        }
        for (let c = 0; c < 3; c++) {
          parseFloatStrict(t[c], `lattice[${r + 1}][${c + 1}]`, line.no);
        }
        latticeLines.push(line.text);
      }
    }

    if (idx + ntyp > lines.length) {
      fail("E_TRUNCATED", `header truncated: expected ${ntyp} species line(s)`, lines[0].no);
    }
    const species = [];
    for (let i = 0; i < ntyp; i++) {
      const line = lines[idx++];
      const t = tokensOf(line);
      if (t.length < 3) {
        fail("E_FORMAT", `species line ${i + 1} expects: index 'name' mass`, line.no);
      }
      const speciesIndex = parseIntStrict(t[0], "species index", line.no);
      if (speciesIndex !== i + 1) {
        fail("E_VALUE", `species index must be ${i + 1}, got ${speciesIndex}`, line.no);
      }
      parseFloatStrict(t[t.length - 1], `species ${i + 1} mass`, line.no);
      species.push({ index: speciesIndex, line: line.text });
    }

    if (idx + nat > lines.length) {
      fail("E_TRUNCATED", `header truncated: expected ${nat} atom line(s)`, lines[0].no);
    }
    const atoms = [];
    for (let i = 0; i < nat; i++) {
      const line = lines[idx++];
      const t = tokensOf(line);
      if (t.length !== 5) {
        fail("E_FORMAT", `atom line ${i + 1} expects 5 fields: index type tau(1:3)`, line.no);
      }
      const atomIndex = parseIntStrict(t[0], "atom index", line.no);
      const type = parseIntStrict(t[1], "atom type", line.no);
      if (atomIndex !== i + 1) {
        fail("E_VALUE", `atom index must be ${i + 1}, got ${atomIndex}`, line.no);
      }
      if (type < 1 || type > ntyp) {
        fail("E_VALUE", `atom ${i + 1} type ${type} is outside 1..${ntyp}`, line.no);
      }
      const tau = [0, 1, 2].map((c) =>
        parseFloatStrict(t[2 + c], `atom ${i + 1} tau(${c + 1})`, line.no)
      );
      atoms.push({ index: atomIndex, type, tau, line: line.text });
    }

    // lrigid flag is mandatory in a complete ifc2 header.
    if (idx >= lines.length) {
      fail(
        "E_LRIGID",
        "missing lrigid flag line (T or F) after atom lines",
        lines[lines.length - 1].no
      );
    }
    const flagLine = lines[idx];
    const hasZ = parseLrigidFlag(flagLine);
    if (hasZ === null) {
      fail("E_LRIGID", `expected lrigid flag T or F, got "${flagLine.trimmed}"`, flagLine.no);
    }
    idx += 1;

    let eps = null;
    let born = null;
    if (hasZ) {
      if (idx + 3 > lines.length) {
        fail("E_TRUNCATED", "lrigid=T requires 3 dielectric tensor lines", flagLine.no);
      }
      eps = [];
      for (let r = 0; r < 3; r++) {
        const line = lines[idx++];
        const t = tokensOf(line);
        if (t.length !== 3) {
          fail("E_FORMAT", `dielectric tensor line ${r + 1} expects 3 fields`, line.no);
        }
        eps.push(
          [0, 1, 2].map((c) => parseFloatStrict(t[c], `epsilon[${r + 1}][${c + 1}]`, line.no))
        );
      }
      if (idx + nat * 4 > lines.length) {
        fail(
          "E_TRUNCATED",
          "lrigid=T requires nat Born effective charge blocks (1 index + 3 lines each)",
          flagLine.no
        );
      }
      born = new Array(nat);
      const seenBorn = new Set();
      for (let b = 0; b < nat; b++) {
        const indexLine = lines[idx++];
        const it = tokensOf(indexLine);
        if (it.length !== 1) {
          fail("E_FORMAT", "Born block expects an atom-index line with one integer", indexLine.no);
        }
        const atomIndex = parseIntStrict(it[0], "Born atom index", indexLine.no);
        if (atomIndex < 1 || atomIndex > nat) {
          fail("E_VALUE", `Born atom index ${atomIndex} is outside 1..${nat}`, indexLine.no);
        }
        if (seenBorn.has(atomIndex)) {
          fail("E_DUP_BLOCK", `duplicate Born block for atom ${atomIndex}`, indexLine.no);
        }
        seenBorn.add(atomIndex);
        const matrix = [];
        for (let r = 0; r < 3; r++) {
          const line = lines[idx++];
          const t = tokensOf(line);
          if (t.length !== 3) {
            fail(
              "E_FORMAT",
              `Born Z* line ${r + 1} for atom ${atomIndex} expects 3 fields`,
              line.no
            );
          }
          matrix.push(
            [0, 1, 2].map((c) =>
              parseFloatStrict(t[c], `Z*(${atomIndex})[${r + 1}][${c + 1}]`, line.no)
            )
          );
        }
        born[atomIndex - 1] = matrix;
      }
    }

    return {
      headerLines: lines.slice(0, idx).map((l) => l.text),
      latticeLines,
      nat,
      ntyp,
      ibrav,
      celldm,
      hasZ,
      species,
      atoms,
      eps,
      born,
      headerLineCount: idx,
      idx,
    };
  }

  /**
   * Parse the header part of a QE ifc2 file.
   * @param {string} text Header text (or a complete ifc2 file; trailing body is ignored).
   * @returns {object} Parsed header metadata including headerLines, remainingLines, nat, ntyp, ibrav, hasZ, eps, born.
   */
  function parseIfc2Header(text) {
    const lines = prepareLines(text, "ifc2 header");
    const parsed = parseIfc2HeaderFromLines(lines);
    const result = Object.assign({}, parsed);
    delete result.idx;
    result.remainingLines = lines.slice(parsed.idx).map((l) => l.text);
    return result;
  }

  // ---------------------------------------------------------------------------
  // Full ifc2 parser
  // ---------------------------------------------------------------------------

  /**
   * Parse a complete QE ifc2 file (header + mesh + all force-constant blocks).
   * @param {string} text Complete ifc2 text.
   * @returns {object} Header metadata plus mesh, ncell, N, Phi[a][b][s][sp][cell], nBlocks.
   */
  function parseIfc2(text) {
    const lines = prepareLines(text, "ifc2 file");
    const header = parseIfc2HeaderFromLines(lines);
    let idx = header.idx;

    if (idx >= lines.length) {
      fail(
        "E_TRUNCATED",
        "missing mesh line (n1 n2 n3) after ifc2 header",
        lines[lines.length - 1].no
      );
    }
    const meshLine = lines[idx++];
    const mt = tokensOf(meshLine);
    if (mt.length !== 3) {
      fail("E_FORMAT", `mesh line expects 3 integers, got ${mt.length} fields`, meshLine.no);
    }
    const n1 = parseIntStrict(mt[0], "n1", meshLine.no);
    const n2 = parseIntStrict(mt[1], "n2", meshLine.no);
    const n3 = parseIntStrict(mt[2], "n3", meshLine.no);
    if (n1 < 1 || n2 < 1 || n3 < 1) {
      fail("E_VALUE", `mesh dimensions must be positive, got ${n1} ${n2} ${n3}`, meshLine.no);
    }
    const ncell = n1 * n2 * n3;
    const N = header.nat * ncell;

    const { nat } = header;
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

    const expected = 9 * nat * nat;
    const seenBlocks = new Set();
    const seenKeys = [];
    let nBlocks = 0;

    while (idx < lines.length) {
      if (nBlocks >= expected) {
        fail(
          "E_EXTRA_DATA",
          `unexpected extra data after ${expected} force-constant blocks`,
          lines[idx].no
        );
      }
      const headLine = lines[idx++];
      const p = tokensOf(headLine);
      if (p.length !== 4) {
        fail(
          "E_FORMAT",
          `force-constant block header expects 4 integers (a b s s'), got ${p.length} fields`,
          headLine.no
        );
      }
      const a = parseIntStrict(p[0], "block index a", headLine.no);
      const b = parseIntStrict(p[1], "block index b", headLine.no);
      const s = parseIntStrict(p[2], "block index s", headLine.no);
      const sp = parseIntStrict(p[3], "block index s'", headLine.no);
      if (a < 1 || a > 3 || b < 1 || b > 3 || s < 1 || s > nat || sp < 1 || sp > nat) {
        fail("E_VALUE", `block header out of range: ${a} ${b} ${s} ${sp}`, headLine.no);
      }
      const key = `${a},${b},${s},${sp}`;
      if (seenBlocks.has(key)) {
        fail("E_DUP_BLOCK", `duplicate force-constant block: ${key}`, headLine.no);
      }
      seenBlocks.add(key);
      seenKeys.push(key);

      if (idx + ncell > lines.length) {
        fail("E_TRUNCATED", `block ${key} is truncated: expected ${ncell} R-lines`, headLine.no);
      }
      const seenR = new Set();
      for (let k = 0; k < ncell; k++) {
        const line = lines[idx++];
        const q = tokensOf(line);
        if (q.length !== 4) {
          fail(
            "E_FORMAT",
            `force-constant data line expects 4 fields (R1 R2 R3 value), got ${q.length}`,
            line.no
          );
        }
        const r1 = parseIntStrict(q[0], "R1", line.no);
        const r2 = parseIntStrict(q[1], "R2", line.no);
        const r3 = parseIntStrict(q[2], "R3", line.no);
        const val = parseFloatStrict(q[3], "force constant value", line.no);
        if (r1 < 1 || r1 > n1 || r2 < 1 || r2 > n2 || r3 < 1 || r3 > n3) {
          fail("E_VALUE", `R index (${r1} ${r2} ${r3}) is outside mesh ${n1}x${n2}x${n3}`, line.no);
        }
        const l0 = r1 - 1;
        const l1 = r2 - 1;
        const l2 = r3 - 1;
        const cell = l0 + n1 * l1 + n1 * n2 * l2;
        if (seenR.has(cell)) {
          fail("E_DUP_R", `duplicate R index (${r1} ${r2} ${r3}) in block ${key}`, line.no);
        }
        seenR.add(cell);
        Phi[a - 1][b - 1][s - 1][sp - 1][cell] = val;
      }
      nBlocks += 1;
    }

    if (nBlocks !== expected) {
      const missing = [];
      for (let a = 1; a <= 3; a++) {
        for (let b = 1; b <= 3; b++) {
          for (let s = 1; s <= nat; s++) {
            for (let sp = 1; sp <= nat; sp++) {
              const key = `${a},${b},${s},${sp}`;
              if (!seenBlocks.has(key)) missing.push(key);
            }
          }
        }
      }
      const preview = missing.slice(0, 8).join("; ");
      fail(
        "E_MISSING_BLOCK",
        `found ${nBlocks} of ${expected} force-constant blocks; missing ${missing.length}: ${preview}${missing.length > 8 ? " ..." : ""}`
      );
    }

    const result = Object.assign({}, header);
    delete result.idx;
    return Object.assign(result, {
      mesh: [n1, n2, n3],
      ncell,
      N,
      Phi,
      nBlocks,
      meshLineNo: meshLine.no,
    });
  }

  // ---------------------------------------------------------------------------
  // FC2 (phonopy text) parser / store
  // ---------------------------------------------------------------------------

  class FcStore {
    constructor(n, data) {
      this.n = n;
      this.data = data;
      this._size = n * n;
    }
    get size() {
      return this._size;
    }
    _offsetIJ(i, j) {
      return ((i - 1) * this.n + (j - 1)) * 9;
    }
    getBlock(i, j) {
      if (i < 1 || i > this.n || j < 1 || j > this.n) return undefined;
      const off = this._offsetIJ(i, j);
      return this.data.subarray(off, off + 9);
    }
    setBlock(i, j, mat) {
      const off = this._offsetIJ(i, j);
      for (let k = 0; k < 9; k++) this.data[off + k] = mat[k];
    }
    /** Compatibility with Map-like key = ia * 1e6 + ib (1-based). */
    get(key) {
      const ia = Math.floor(key / 1e6);
      const ib = key - ia * 1e6;
      return this.getBlock(ia, ib);
    }
    has(i, j) {
      return i >= 1 && i <= this.n && j >= 1 && j <= this.n;
    }
  }

  /**
   * Parse a phonopy text FC2 file (FORCE_CONSTANTS / FORCE_CONSTANTS_2ND).
   * @param {string} text Complete FC2 text.
   * @returns {{n:number, fc:FcStore, nBlocks:number, maxAbs:number}}
   */
  function parseFc2(text) {
    if (typeof text !== "string") fail("E_INPUT", "FC2 file must be a string");
    const head = text.slice(0, 64).replace(/^\uFEFF/, "");
    if (
      head.includes("\u0000") ||
      head.includes("\uFFFD") ||
      head.charCodeAt(0) > 127 ||
      /^HDF/.test(head.trimStart())
    ) {
      fail(
        "E_FORMAT",
        "binary/HDF5 FC2 is not supported; export a phonopy text FORCE_CONSTANTS file first"
      );
    }
    if (head.trimStart().startsWith("<")) {
      fail(
        "E_FORMAT",
        "XML FC2 is not supported; export a phonopy text FORCE_CONSTANTS file first"
      );
    }
    const lines = prepareLines(text, "FC2 file");
    if (!lines.length) fail("E_EMPTY", "FC2 file is empty");
    const first = tokensOf(lines[0]);
    if (first.length < 1 || first.length > 2) {
      fail("E_FORMAT", `FC2 line 1 expects "N N", got ${first.length} fields`, lines[0].no);
    }
    const n1 = parseIntStrict(first[0], "FC2 N", lines[0].no);
    const n2 = first.length > 1 ? parseIntStrict(first[1], "FC2 N", lines[0].no) : n1;
    if (n1 !== n2) {
      fail("E_VALUE", `FC2 first line dimensions differ: ${n1} vs ${n2}`, lines[0].no);
    }
    const n = n1;
    if (n < 1) fail("E_VALUE", `FC2 atom count must be >= 1, got ${n}`, lines[0].no);
    if (n >= 1000000) fail("E_VALUE", `FC2 atom count too large: ${n}`, lines[0].no);

    const data = new Float64Array(n * n * 9);
    const store = new FcStore(n, data);
    const seen = new Set();
    let i = 1;
    let parsed = 0;
    let maxAbs = 0;

    while (i < lines.length) {
      const headLine = lines[i];
      const p = tokensOf(headLine);
      if (p.length !== 2) {
        fail(
          "E_FORMAT",
          `FC2 block header expects 2 integers (i j), got ${p.length} fields`,
          headLine.no
        );
      }
      const ia = parseIntStrict(p[0], "FC2 atom index i", headLine.no);
      const ib = parseIntStrict(p[1], "FC2 atom index j", headLine.no);
      if (ia < 1 || ia > n || ib < 1 || ib > n) {
        fail("E_VALUE", `FC2 atom pair (${ia}, ${ib}) is outside 1..${n}`, headLine.no);
      }
      const key = (ia - 1) * n + (ib - 1);
      if (seen.has(key)) {
        fail("E_DUP_BLOCK", `duplicate FC2 block (${ia}, ${ib})`, headLine.no);
      }
      seen.add(key);
      if (i + 3 >= lines.length) {
        fail(
          "E_TRUNCATED",
          `FC2 block (${ia}, ${ib}) is truncated: expected 3 matrix rows`,
          headLine.no
        );
      }
      const mat = new Float64Array(9);
      for (let r = 0; r < 3; r++) {
        const rowLine = lines[i + 1 + r];
        const row = tokensOf(rowLine);
        if (row.length !== 3) {
          fail(
            "E_FORMAT",
            `FC2 matrix row expects 3 numbers, got ${row.length} fields`,
            rowLine.no
          );
        }
        for (let c = 0; c < 3; c++) {
          const v = parseFloatStrict(row[c], `FC2 matrix[${r + 1}][${c + 1}]`, rowLine.no);
          mat[r * 3 + c] = v;
          const av = Math.abs(v);
          if (av > maxAbs) maxAbs = av;
        }
      }
      store.setBlock(ia, ib, mat);
      parsed += 1;
      i += 4;
    }

    if (parsed !== n * n) {
      fail("E_MISSING_BLOCK", `FC2 has ${parsed} blocks, expected ${n * n} (N^2)`);
    }
    return { n, fc: store, nBlocks: parsed, maxAbs };
  }

  // ---------------------------------------------------------------------------
  // Supercell index conventions
  // ---------------------------------------------------------------------------

  function factorize(ncell) {
    const cands = [];
    for (let n1 = 1; n1 <= ncell; n1++) {
      if (ncell % n1) continue;
      const rest = ncell / n1;
      for (let n2 = 1; n2 <= rest; n2++) {
        if (rest % n2) continue;
        const n3 = rest / n2;
        cands.push([n1, n2, n3]);
      }
    }
    cands.sort((a, b) => {
      const sa = Math.max(...a) - Math.min(...a);
      const sb = Math.max(...b) - Math.min(...b);
      if (sa !== sb) return sa - sb;
      return Math.min(...b) - Math.min(...a);
    });
    return cands.length ? { best: cands[0], all: cands } : null;
  }

  /** basis-outer: phonopy ordering, atom index = s*ncell + cell + 1 */
  function idxBasisOuter(l0, l1, l2, s0, n1, n2, n3) {
    return s0 * (n1 * n2 * n3) + (l0 + n1 * l1 + n1 * n2 * l2) + 1;
  }

  /** cell-outer: cell index outer, basis atom inner */
  function idxCellOuter(l0, l1, l2, s0, n1, n2, n3, nat) {
    return ((l2 * n2 + l1) * n1 + l0) * nat + s0 + 1;
  }

  const CONVENTIONS = {
    "basis-outer": idxBasisOuter,
    "cell-outer": idxCellOuter,
  };

  // ---------------------------------------------------------------------------
  // Hermiticity / ASR diagnostics
  // ---------------------------------------------------------------------------

  function hermiticityErrorFc2(fc, nat, n1, n2, n3, idxFn) {
    let maxerr = 0;
    for (let s = 0; s < nat; s++) {
      const ia = idxFn(0, 0, 0, s, n1, n2, n3, nat);
      for (let sp = 0; sp < nat; sp++) {
        const ia2 = idxFn(0, 0, 0, sp, n1, n2, n3, nat);
        for (let l0 = 0; l0 < n1; l0++) {
          for (let l1 = 0; l1 < n2; l1++) {
            for (let l2 = 0; l2 < n3; l2++) {
              const jb = idxFn(l0, l1, l2, sp, n1, n2, n3, nat);
              const m = fc.getBlock(ia, jb);
              const r0 = (n1 - l0) % n1;
              const r1 = (n2 - l1) % n2;
              const r2 = (n3 - l2) % n3;
              const jb2 = idxFn(r0, r1, r2, s, n1, n2, n3, nat);
              const m2 = fc.getBlock(ia2, jb2);
              if (!m || !m2) continue;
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

  function hermiticityErrorPhi(Phi, nat, n1, n2, n3) {
    let maxerr = 0;
    for (let s = 0; s < nat; s++) {
      for (let sp = 0; sp < nat; sp++) {
        for (let l0 = 0; l0 < n1; l0++) {
          for (let l1 = 0; l1 < n2; l1++) {
            for (let l2 = 0; l2 < n3; l2++) {
              const cell = l0 + n1 * l1 + n1 * n2 * l2;
              const r0 = (n1 - l0) % n1;
              const r1 = (n2 - l1) % n2;
              const r2 = (n3 - l2) % n3;
              const cellNeg = r0 + n1 * r1 + n1 * n2 * r2;
              for (let a = 0; a < 3; a++) {
                for (let b = 0; b < 3; b++) {
                  const err = Math.abs(Phi[a][b][s][sp][cell] - Phi[b][a][sp][s][cellNeg]);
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

  function maxAsrPhi(Phi, nat, ncell) {
    let max = 0;
    for (let s = 0; s < nat; s++) {
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) {
          let tot = 0;
          for (let sp = 0; sp < nat; sp++) {
            const arr = Phi[a][b][s][sp];
            for (let c = 0; c < ncell; c++) tot += arr[c];
          }
          const av = Math.abs(tot);
          if (av > max) max = av;
        }
      }
    }
    return max;
  }

  function hermitianPartPhi(Phi, nat, n1, n2, n3) {
    const ncell = n1 * n2 * n3;
    const H = [];
    for (let a = 0; a < 3; a++) {
      H[a] = [];
      for (let b = 0; b < 3; b++) {
        H[a][b] = [];
        for (let s = 0; s < nat; s++) {
          H[a][b][s] = [];
          for (let sp = 0; sp < nat; sp++) {
            H[a][b][s][sp] = new Float64Array(ncell);
          }
        }
      }
    }
    for (let s = 0; s < nat; s++) {
      for (let sp = 0; sp < nat; sp++) {
        for (let l0 = 0; l0 < n1; l0++) {
          for (let l1 = 0; l1 < n2; l1++) {
            for (let l2 = 0; l2 < n3; l2++) {
              const cell = l0 + n1 * l1 + n1 * n2 * l2;
              const r0 = (n1 - l0) % n1;
              const r1 = (n2 - l1) % n2;
              const r2 = (n3 - l2) % n3;
              const cellNeg = r0 + n1 * r1 + n1 * n2 * r2;
              for (let a = 0; a < 3; a++) {
                for (let b = 0; b < 3; b++) {
                  H[a][b][s][sp][cell] = 0.5 * (Phi[a][b][s][sp][cell] + Phi[b][a][sp][s][cellNeg]);
                }
              }
            }
          }
        }
      }
    }
    return H;
  }

  /**
   * Symmetric ASR projection: F' = P F P with P = I - (1/N) 11^T.
   * Works on the Hermitian part of Phi so both ASR and Hermiticity hold exactly.
   * In primitive (s, sp, R) representation:
   *   F'_{s,sp,R} = F_{s,sp,R} - (R_s + R_sp^T)/N + T/(nat*N)
   */
  /**
   * Symmetric acoustic-sum-rule projection F' = P F P on the Hermitian part.
   * Modifies Phi in place; preserves Hermiticity and enforces ASR exactly.
   */
  function applyAsrSymmetric(Phi, nat, n1, n2, n3) {
    const ncell = n1 * n2 * n3;
    const N = nat * ncell;
    const Rsum = new Array(nat);
    for (let s = 0; s < nat; s++) {
      Rsum[s] = new Float64Array(9);
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) {
          let tot = 0;
          for (let sp = 0; sp < nat; sp++) {
            const arr = Phi[a][b][s][sp];
            for (let c = 0; c < ncell; c++) tot += arr[c];
          }
          Rsum[s][a * 3 + b] = tot;
        }
      }
    }
    const T = new Float64Array(9);
    for (let s = 0; s < nat; s++) {
      for (let k = 0; k < 9; k++) T[k] += Rsum[s][k];
    }
    for (let s = 0; s < nat; s++) {
      for (let sp = 0; sp < nat; sp++) {
        for (let a = 0; a < 3; a++) {
          for (let b = 0; b < 3; b++) {
            const arr = Phi[a][b][s][sp];
            const corr = (Rsum[s][a * 3 + b] + Rsum[sp][b * 3 + a]) / N - T[a * 3 + b] / (nat * N);
            for (let c = 0; c < ncell; c++) arr[c] -= corr;
          }
        }
      }
    }
  }

  /** QE asr='simple' equivalent: subtract row sums from the on-site R=0 block. */
  function applyAsrSimple(Phi, nat, ncell) {
    for (let s = 0; s < nat; s++) {
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) {
          let tot = 0;
          for (let sp = 0; sp < nat; sp++) {
            const arr = Phi[a][b][s][sp];
            for (let c = 0; c < ncell; c++) tot += arr[c];
          }
          Phi[a][b][s][s][0] -= tot;
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Formatting
  // ---------------------------------------------------------------------------

  function padNum(x, width) {
    return String(x).padStart(width);
  }

  function fortE(x, width, prec) {
    if (!Number.isFinite(x)) return "NaN".padStart(width);
    if (x === 0) {
      const body = "0." + "0".repeat(prec) + "E+00";
      return body.padStart(width, " ");
    }
    const s = x.toExponential(prec - 1).toUpperCase();
    const m = s.match(/^(-?\d+\.\d+)E([+-]\d+)$/);
    if (!m) return String(x).padStart(width, " ");
    const exp = parseInt(m[2], 10);
    const expStr = (exp < 0 ? "-" : "+") + String(Math.abs(exp)).padStart(2, "0");
    const parts = m[1].split(".");
    const fp = ((parts[1] || "") + "0".repeat(prec)).slice(0, prec);
    const out = parts[0] + "." + fp + "E" + expStr;
    return out.length < width ? out.padStart(width, " ") : out;
  }

  function fortEIfc2(x) {
    return fortE(x, 19, 11);
  }

  function fortEFc2(x) {
    if (!Number.isFinite(x)) return "NaN".padStart(24);
    const ax = Math.abs(x);
    if (ax === 0) return (0).toFixed(15).padStart(24, " ");
    if (ax >= 1e-6 && ax < 1e6) {
      return x.toFixed(15).padStart(24, " ");
    }
    return x.toExponential(14).toUpperCase().padStart(24, " ");
  }

  // ---------------------------------------------------------------------------
  // Forward: FC2 -> IFC2
  // ---------------------------------------------------------------------------

  function extractPhi(fc, nat, n1, n2, n3, idxFn, conv) {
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
    for (let s = 0; s < nat; s++) {
      const ia = idxFn(0, 0, 0, s, n1, n2, n3, nat);
      for (let sp = 0; sp < nat; sp++) {
        for (let l0 = 0; l0 < n1; l0++) {
          for (let l1 = 0; l1 < n2; l1++) {
            for (let l2 = 0; l2 < n3; l2++) {
              const jb = idxFn(l0, l1, l2, sp, n1, n2, n3, nat);
              const m = fc.getBlock(ia, jb);
              if (!m) {
                fail("E_INTERNAL", `missing FC2 block (${ia}, ${jb})`);
              }
              const cell = l0 + n1 * l1 + n1 * n2 * l2;
              for (let a = 0; a < 3; a++) {
                for (let b = 0; b < 3; b++) {
                  Phi[a][b][s][sp][cell] = m[a * 3 + b] * conv;
                }
              }
            }
          }
        }
      }
    }
    return Phi;
  }

  /**
   * Convert phonopy FC2 text to QE ifc2 text.
   * @param {string} fc2Text FC2 text (eV/Å²).
   * @param {string} headerText ifc2 header (or complete ifc2) text.
   * @param {object} [options] dims, convention, unitFactor, enforceAsr, asrMethod.
   * @returns {{text:string, info:object}}
   */
  function convertFc2ToIfc2(fc2Text, headerText, options) {
    const t0 = now();
    const opts = Object.assign(
      {
        dims: null,
        convention: "auto",
        unitFactor: FC_EV_A2_TO_RY_BOHR2,
        enforceAsr: false,
        asrMethod: "symmetric",
      },
      options || {}
    );
    if (!Number.isFinite(opts.unitFactor) || opts.unitFactor <= 0) {
      fail("E_VALUE", "unitFactor must be a positive finite number");
    }
    const header = parseIfc2Header(headerText);
    const parsedFc = parseFc2(fc2Text);
    const { n: nSup, fc, maxAbs } = parsedFc;
    const nat = header.nat;
    if (nSup % nat !== 0) {
      fail("E_VALUE", `FC2 atom count ${nSup} is not divisible by primitive nat=${nat}`);
    }
    const ncell = nSup / nat;

    const warnings = [];
    let dims = opts.dims;
    let dimsAuto = false;
    let dimsCandidates = null;
    let dimsAmbiguous = false;
    if (dims === null || dims === undefined || (Array.isArray(dims) && dims.length === 0)) {
      const fac = factorize(ncell);
      if (!fac) fail("E_VALUE", `cannot factor supercell multiplicity ${ncell}`);
      dims = fac.best;
      dimsAuto = true;
      dimsCandidates = fac.all;
      if (fac.all.length > 1) {
        const sameScore = fac.all.filter((d) => {
          const s = Math.max(...d) - Math.min(...d);
          const sb = Math.max(...fac.best) - Math.min(...fac.best);
          return s === sb && Math.min(...d) === Math.min(...fac.best);
        });
        dimsAmbiguous = sameScore.length > 1;
      }
    }
    if (!Array.isArray(dims) || dims.length !== 3) {
      fail("E_VALUE", "dims must be [n1, n2, n3]");
    }
    dims = dims.map((x) => {
      if (!Number.isInteger(x) || x < 1) {
        fail(
          "E_VALUE",
          `supercell dimensions must be positive integers, got ${JSON.stringify(dims)}`
        );
      }
      return x;
    });
    const [n1, n2, n3] = dims;
    if (n1 * n2 * n3 !== ncell) {
      fail(
        "E_VALUE",
        `supercell dimensions ${n1}x${n2}x${n3} x nat=${nat} do not match FC2 atom count ${nSup}`
      );
    }

    let convention = opts.convention || "auto";
    const autoRequested = convention === "auto";
    const errMap = {};
    if (autoRequested) {
      for (const name of Object.keys(CONVENTIONS)) {
        errMap[name] =
          hermiticityErrorFc2(fc, nat, n1, n2, n3, CONVENTIONS[name]) * opts.unitFactor;
      }
      convention = errMap["basis-outer"] <= errMap["cell-outer"] ? "basis-outer" : "cell-outer";
    } else {
      if (!CONVENTIONS[convention]) {
        fail("E_VALUE", `unknown atom ordering convention: ${convention}`);
      }
      errMap[convention] =
        hermiticityErrorFc2(fc, nat, n1, n2, n3, CONVENTIONS[convention]) * opts.unitFactor;
    }

    const scale = Math.max(1, maxAbs * opts.unitFactor);
    const tol = 1e-6 * scale;
    const bestErr = errMap[convention];
    let lowConfidence = false;
    if (autoRequested && nat > 1 && ncell > 1) {
      const other = convention === "basis-outer" ? "cell-outer" : "basis-outer";
      const otherErr = errMap[other];
      if (bestErr > tol) lowConfidence = true;
      else if (otherErr <= Math.max(bestErr * 100, tol * 1e-3)) lowConfidence = true;
    }
    if (lowConfidence) {
      warnings.push(
        `Low confidence in automatic atom-ordering detection (errors: basis-outer=${errMap["basis-outer"].toExponential(3)}, cell-outer=${errMap["cell-outer"].toExponential(3)}). Specify the ordering manually if the result looks wrong.`
      );
    }
    if (dimsAuto && dimsAmbiguous) {
      warnings.push(
        `Multiple supercell factorizations fit N/nat=${ncell}; chose ${n1}x${n2}x${n3}. Specify n1 n2 n3 manually if the actual supercell is anisotropic.`
      );
    }

    const idxFn = CONVENTIONS[convention];
    let Phi = extractPhi(fc, nat, n1, n2, n3, idxFn, opts.unitFactor);
    const hermiticityInput = hermiticityErrorPhi(Phi, nat, n1, n2, n3);

    let asrMethod = null;
    if (opts.enforceAsr) {
      asrMethod = opts.asrMethod || "symmetric";
      if (asrMethod === "symmetric") {
        if (hermiticityInput > 1e-8 * scale) {
          warnings.push(
            `Input FC2 is not Hermitian (max error ${hermiticityInput.toExponential(3)}); symmetric ASR projection was applied to its Hermitian part.`
          );
        }
        Phi = hermitianPartPhi(Phi, nat, n1, n2, n3);
        applyAsrSymmetric(Phi, nat, n1, n2, n3);
      } else if (asrMethod === "simple") {
        applyAsrSimple(Phi, nat, ncell);
        const hermAfter = hermiticityErrorPhi(Phi, nat, n1, n2, n3);
        if (hermAfter > Math.max(1e-10 * scale, hermiticityInput * 10)) {
          warnings.push(
            `ASR method "simple" changed Hermiticity error from ${hermiticityInput.toExponential(3)} to ${hermAfter.toExponential(3)}; use "symmetric" to preserve Hermiticity.`
          );
        }
      } else {
        fail("E_VALUE", `unknown asrMethod: ${asrMethod}`);
      }
    }

    const hermiticityError = hermiticityErrorPhi(Phi, nat, n1, n2, n3);
    const maxAsr = maxAsrPhi(Phi, nat, ncell);

    const out = [];
    for (const ln of header.headerLines) out.push(ln);
    out.push(`${padNum(n1, 4)}${padNum(n2, 4)}${padNum(n3, 4)}`);
    for (let a = 1; a <= 3; a++) {
      for (let b = 1; b <= 3; b++) {
        for (let s = 1; s <= nat; s++) {
          for (let sp = 1; sp <= nat; sp++) {
            out.push(`${padNum(a, 5)}${padNum(b, 5)}${padNum(s, 5)}${padNum(sp, 5)}`);
            const arr = Phi[a - 1][b - 1][s - 1][sp - 1];
            for (let l3 = 0; l3 < n3; l3++) {
              for (let l2 = 0; l2 < n2; l2++) {
                for (let l1 = 0; l1 < n1; l1++) {
                  const cell = l1 + n1 * l2 + n1 * n2 * l3;
                  out.push(
                    `${padNum(l1 + 1, 5)}${padNum(l2 + 1, 5)}${padNum(l3 + 1, 5)}${fortEIfc2(arr[cell])}`
                  );
                }
              }
            }
          }
        }
      }
    }

    return {
      text: out.join("\n") + "\n",
      info: {
        nSup,
        nat,
        ntyp: header.ntyp,
        ibrav: header.ibrav,
        dims: [n1, n2, n3],
        dimsAuto,
        dimsCandidates: dimsCandidates ? dimsCandidates.length : 1,
        dimsAmbiguous,
        ncell,
        convention,
        conventionErrors: errMap,
        lowConfidence,
        hermiticityInput,
        hermiticityError,
        maxAsr,
        asrApplied: !!opts.enforceAsr,
        asrMethod,
        unitFactor: opts.unitFactor,
        hasZ: header.hasZ,
        latticeRows: header.latticeLines.length,
        onsiteXX: Phi[0][0][0][0][0],
        elapsedMs: Math.round(now() - t0),
        nLines: out.length,
        warnings,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Reverse: IFC2 -> FC2
  // ---------------------------------------------------------------------------

  function buildSupercellFcStore(ifc, convention, factor) {
    const { nat, mesh, N, Phi } = ifc;
    const [n1, n2, n3] = mesh;
    const idxFn = CONVENTIONS[convention];
    if (!idxFn) fail("E_VALUE", `unknown atom ordering convention: ${convention}`);

    const data = new Float64Array(N * N * 9);
    const store = new FcStore(N, data);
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
    if (list.length !== N) fail("E_INTERNAL", "supercell atom list length mismatch");

    for (let a = 0; a < N; a++) {
      const [s, i0, i1, i2, ia] = list[a];
      for (let b = 0; b < N; b++) {
        const [sp, j0, j1, j2, jb] = list[b];
        const r0 = (((j0 - i0) % n1) + n1) % n1;
        const r1 = (((j1 - i1) % n2) + n2) % n2;
        const r2 = (((j2 - i2) % n3) + n3) % n3;
        const cell = r0 + n1 * r1 + n1 * n2 * r2;
        const off = ((ia - 1) * N + (jb - 1)) * 9;
        for (let al = 0; al < 3; al++) {
          for (let be = 0; be < 3; be++) {
            data[off + al * 3 + be] = Phi[al][be][s][sp][cell] * factor;
          }
        }
      }
    }
    return store;
  }

  function formatFc2Text(store, N) {
    const out = [`${N}  ${N}`];
    for (let i = 1; i <= N; i++) {
      for (let j = 1; j <= N; j++) {
        out.push(`${i} ${j}`);
        const m = store.getBlock(i, j);
        for (let r = 0; r < 3; r++) {
          out.push([0, 1, 2].map((c) => fortEFc2(m[r * 3 + c])).join(" "));
        }
      }
    }
    return out.join("\n") + "\n";
  }

  /**
   * Build a phonopy BORN file from parsed ifc2 NAC data (ε∞ + Z*).
   * @param {object} ifc Parsed ifc2 object with hasZ=true.
   * @param {string|number} [factor="default"] First-line unit conversion factor.
   * @returns {string}
   */
  function buildPhonopyBorn(ifc, factor) {
    if (!ifc.hasZ || !ifc.eps || !ifc.born) {
      fail("E_NAC", "ifc2 header has no dielectric tensor / Born effective charges (lrigid=F)");
    }
    const fmt = (v) => v.toFixed(10).trim();
    const lines = [];
    lines.push(factor === undefined || factor === null ? "default" : String(factor));
    lines.push(ifc.eps.flat().map(fmt).join(" "));
    for (let i = 0; i < ifc.nat; i++) {
      const b = ifc.born[i];
      if (!b) fail("E_NAC", `missing Born block for atom ${i + 1}`);
      lines.push(b.flat().map(fmt).join(" "));
    }
    return lines.join("\n") + "\n";
  }

  /**
   * Convert complete QE ifc2 text to phonopy FC2 text.
   * @param {string} ifc2Text Complete ifc2 text (Ry/bohr²).
   * @param {object} [options] convention, unitFactor, includeNacMeta, bornFactor.
   * @returns {{text:string, bornText:string|null, info:object}}
   */
  function convertIfc2ToFc2(ifc2Text, options) {
    const t0 = now();
    const opts = Object.assign(
      {
        convention: "basis-outer",
        unitFactor: FC_RY_BOHR2_TO_EV_A2,
        includeNacMeta: true,
        bornFactor: "default",
      },
      options || {}
    );
    if (!Number.isFinite(opts.unitFactor) || opts.unitFactor <= 0) {
      fail("E_VALUE", "unitFactor must be a positive finite number");
    }
    const ifc = parseIfc2(ifc2Text);
    const { nat, mesh, N, ncell } = ifc;
    const [n1, n2, n3] = mesh;
    const warnings = [];

    let convention = opts.convention || "basis-outer";
    if (convention === "auto") {
      // For reverse conversion the output ordering is our choice. Phonopy uses
      // basis-outer, and Hermiticity of the generated supercell FC2 is
      // convention-independent, so "auto" resolves to basis-outer.
      convention = "basis-outer";
    }
    if (!CONVENTIONS[convention]) {
      fail("E_VALUE", `unknown atom ordering convention: ${convention}`);
    }
    if (nat > 1 && ncell > 1 && opts.convention === "auto") {
      warnings.push(
        'Reverse conversion "auto" uses phonopy basis-outer ordering; choose cell-outer manually if your code expects that ordering.'
      );
    }

    const store = buildSupercellFcStore(ifc, convention, opts.unitFactor);
    const hermiticityError = hermiticityErrorPhi(ifc.Phi, nat, n1, n2, n3);
    const maxAsr = maxAsrPhi(ifc.Phi, nat, ncell) * opts.unitFactor;
    const text = formatFc2Text(store, N);
    const onsite = store.getBlock(1, 1)[0];

    let bornText = null;
    if (ifc.hasZ && opts.includeNacMeta) {
      bornText = buildPhonopyBorn(ifc, opts.bornFactor);
      warnings.push(
        "NAC metadata (epsilon and Z*) is not part of FC2. A phonopy BORN file was generated with all atoms in ifc2 order; phonopy expects only symmetry-independent atoms, so reduce the rows if your cell has symmetry."
      );
    } else if (ifc.hasZ) {
      warnings.push("ifc2 contains lrigid=T NAC data; it is not written into FC2.");
    }

    return {
      text,
      bornText,
      info: {
        nat,
        ntyp: ifc.ntyp,
        ibrav: ifc.ibrav,
        mesh: [n1, n2, n3],
        ncell,
        N,
        nBlocksIfc: ifc.nBlocks,
        convention,
        conventionErrors: {},
        hermiticityError,
        maxAsr,
        unitFactor: opts.unitFactor,
        hasZ: ifc.hasZ,
        bornExported: !!bornText,
        onsiteXX: onsite,
        nLines: text.split("\n").length - 1,
        elapsedMs: Math.round(now() - t0),
        species: ifc.species,
        warnings,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Synthetic samples
  // ---------------------------------------------------------------------------

  function generateSyntheticFc2({
    nat = 2,
    dims = [2, 2, 2],
    kOnsite = 8.0,
    kOff = -1.0,
    seed = 42,
  } = {}) {
    const [n1, n2, n3] = dims;
    const ncell = n1 * n2 * n3;
    const N = nat * ncell;
    let st = seed >>> 0;
    const rnd = () => {
      st = (st * 1664525 + 1013904223) >>> 0;
      return st / 4294967296 - 0.5;
    };
    const neg = (x, n) => (n - x) % n;
    const cellOf = (l0, l1, l2) => l0 + n1 * l1 + n1 * n2 * l2;
    const keyOf = (s, l0, l1, l2) => ((s * n1 + l0) * n2 + l1) * n3 + l2;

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

    const symBlock = (scale) => {
      const a00 = scale * (0.8 + 0.2 * rnd());
      const a11 = scale * (0.8 + 0.2 * rnd());
      const a22 = scale * (0.8 + 0.2 * rnd());
      const a01 = scale * 0.15 * rnd();
      const a02 = scale * 0.12 * rnd();
      const a12 = scale * 0.14 * rnd();
      return [a00, a01, a02, a01, a11, a12, a02, a12, a22];
    };

    for (let s = 0; s < nat; s++) {
      for (let sp = 0; sp < nat; sp++) {
        for (let l0 = 0; l0 < n1; l0++) {
          for (let l1 = 0; l1 < n2; l1++) {
            for (let l2 = 0; l2 < n3; l2++) {
              if (s === sp && l0 === 0 && l1 === 0 && l2 === 0) continue;
              const nl0 = neg(l0, n1);
              const nl1 = neg(l1, n2);
              const nl2 = neg(l2, n3);
              if (keyOf(s, l0, l1, l2) > keyOf(sp, nl0, nl1, nl2)) continue;
              const cell = cellOf(l0, l1, l2);
              const cneg = cellOf(nl0, nl1, nl2);
              const scale = kOff * (0.25 + 0.55 * Math.abs(rnd() * 2));
              const M = symBlock(scale);
              for (let a = 0; a < 3; a++) {
                for (let b = 0; b < 3; b++) {
                  const v = M[a * 3 + b];
                  Phi[a][b][s][sp][cell] = v;
                  Phi[b][a][sp][s][cneg] = v;
                }
              }
            }
          }
        }
      }
    }

    for (let s = 0; s < nat; s++) {
      for (let a = 0; a < 3; a++) {
        for (let b = a; b < 3; b++) {
          const add = a === b ? kOnsite * (1.0 + 0.02 * rnd()) : 0.01 * kOnsite * rnd();
          Phi[a][b][s][s][0] += add;
          if (a !== b) Phi[b][a][s][s][0] += add;
        }
      }
    }
    applyAsrSymmetric(Phi, nat, n1, n2, n3);

    const atoms = [];
    for (let s = 0; s < nat; s++) {
      for (let l2 = 0; l2 < n3; l2++) {
        for (let l1 = 0; l1 < n2; l1++) {
          for (let l0 = 0; l0 < n1; l0++) {
            atoms.push([s, l0, l1, l2]);
          }
        }
      }
    }
    if (atoms.length !== N) fail("E_INTERNAL", "synthetic atom list mismatch");

    const lines = [`${N}  ${N}`];
    for (let ii = 0; ii < N; ii++) {
      const [si, i0, i1, i2] = atoms[ii];
      for (let jj = 0; jj < N; jj++) {
        const [sj, j0, j1, j2] = atoms[jj];
        const r0 = (((j0 - i0) % n1) + n1) % n1;
        const r1 = (((j1 - i1) % n2) + n2) % n2;
        const r2 = (((j2 - i2) % n3) + n3) % n3;
        const cell = cellOf(r0, r1, r2);
        lines.push(`${ii + 1} ${jj + 1}`);
        for (let a = 0; a < 3; a++) {
          const row = [];
          for (let b = 0; b < 3; b++) {
            row.push(Phi[a][b][si][sj][cell].toFixed(15).padStart(22));
          }
          lines.push(row.join(" "));
        }
      }
    }
    return { text: lines.join("\n") + "\n", n: N, nat, dims };
  }

  const SAMPLE_HEADER =
    [
      "2    4   4  6.0901580  0.0000000  1.6289100  0.0000000  0.0000000  0.0000000",
      "           1  'A '    63548.6269622649",
      "           2  'B '    12766.3260799500",
      "    1    2     -0.0000000050      0.5773502721      0.6122393531",
      "    2    1      0.5000000050      0.2886751317      0.8130568969",
      "    3    2      0.5000000050      0.2886751317      1.4266943531",
      "    4    1     -0.0000000050      0.5773502721      1.6275118969",
      " T",
      "          6.435147750739          0.000000000000          0.000000000000",
      "          0.000000000000          6.435147750739          0.000000000000",
      "          0.000000000000          0.000000000000          6.293269609498",
      "    1",
      "     -2.6760895      0.0000000      0.0000000",
      "      0.0000000     -2.6760895      0.0000000",
      "      0.0000000      0.0000000     -2.7876465",
      "    2",
      "      2.6760895      0.0000000      0.0000000",
      "      0.0000000      2.6760895      0.0000000",
      "      0.0000000      0.0000000      2.7876465",
      "    3",
      "     -2.6760895      0.0000000      0.0000000",
      "      0.0000000     -2.6760895      0.0000000",
      "      0.0000000      0.0000000     -2.7876465",
      "    4",
      "      2.6760895      0.0000000      0.0000000",
      "      0.0000000      2.6760895      0.0000000",
      "      0.0000000      0.0000000      2.7876465",
    ].join("\n") + "\n";

  const SAMPLE_HEADER_2ATOM =
    [
      "2    2   1  5.6700000  0.0000000  1.0000000  0.0000000  0.0000000  0.0000000",
      "           1  'A '    40.0000000000",
      "           2  'B '    20.0000000000",
      "    1    1      0.0000000000      0.0000000000      0.0000000000",
      "    2    1      0.5000000000      0.5000000000      0.5000000000",
      " F",
    ].join("\n") + "\n";

  const SAMPLE_HEADER_IBRAV0 =
    [
      "2    2   0  5.6700000  0.0000000  0.0000000  0.0000000  0.0000000  0.0000000",
      "    5.6700000000    0.0000000000    0.0000000000",
      "    0.0000000000    5.6700000000    0.0000000000",
      "    0.0000000000    0.0000000000    5.6700000000",
      "           1  'A '    40.0000000000",
      "           2  'B '    20.0000000000",
      "    1    1      0.0000000000      0.0000000000      0.0000000000",
      "    2    1      0.5000000000      0.5000000000      0.5000000000",
      " F",
    ].join("\n") + "\n";

  function generateSampleIfc2() {
    const syn = generateSyntheticFc2({ nat: 2, dims: [2, 2, 2], kOnsite: 8, kOff: -1 });
    return convertFc2ToIfc2(syn.text, SAMPLE_HEADER_2ATOM, {
      dims: [2, 2, 2],
      convention: "basis-outer",
    }).text;
  }

  function compareFc2(fcA, fcB, n) {
    const get = (fc, i, j) =>
      typeof fc.getBlock === "function" ? fc.getBlock(i, j) : fc.get(i * 1e6 + j);
    let maxd = 0;
    let maxdHermA = 0;
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= n; j++) {
        const a = get(fcA, i, j);
        const b = get(fcB, i, j);
        if (!a || !b) continue;
        for (let k = 0; k < 9; k++) {
          maxd = Math.max(maxd, Math.abs(a[k] - b[k]));
        }
        const c = get(fcA, j, i);
        if (c) {
          for (let a1 = 0; a1 < 3; a1++) {
            for (let b1 = 0; b1 < 3; b1++) {
              maxdHermA = Math.max(maxdHermA, Math.abs(a[a1 * 3 + b1] - c[b1 * 3 + a1]));
            }
          }
        }
      }
    }
    return { maxDiff: maxd, hermA: maxdHermA };
  }

  const api = {
    EV_PER_RY,
    ANG_PER_BOHR,
    FC_EV_A2_TO_RY_BOHR2,
    FC_RY_BOHR2_TO_EV_A2,
    ConverterError,
    parseIntStrict,
    parseFloatStrict,
    parseIfc2Header,
    parseIfc2,
    parseFc2,
    parseFc2Text: parseFc2,
    FcStore,
    factorize,
    CONVENTIONS,
    hermiticityErrorFc2,
    hermiticityErrorPhi,
    maxAsrPhi,
    applyAsrSymmetric,
    applyAsrSimple,
    fortE,
    convertFc2ToIfc2,
    convertIfc2ToFc2,
    buildSupercellFcStore,
    buildPhonopyBorn,
    generateSyntheticFc2,
    generateSampleIfc2,
    compareFc2,
    SAMPLE_HEADER,
    SAMPLE_HEADER_2ATOM,
    SAMPLE_HEADER_IBRAV0,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.Fc2Core = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
