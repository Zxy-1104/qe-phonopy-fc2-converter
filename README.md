# FC2_to_ifc2

[English](README.md) | [简体中文](README.zh-CN.md)

**Bidirectional FC2 ⇄ IFC2 converter**: a local-only browser tool that converts between **phonopy / finite-difference FC2** (`FORCE_CONSTANTS`, `FORCE_CONSTANTS_2ND`) and **Quantum ESPRESSO ifc2** real-space second-order force constants (`.fc` / q2r format).

## Features

- **Both directions in one repository**:
  - `FC2 → IFC2`: upload phonopy FC2 + paste an ifc2 header, generate a complete ifc2 file
  - `IFC2 → FC2`: upload a complete ifc2 file, expand it to phonopy `FORCE_CONSTANTS`
- **FC2 input**: file upload only (large matrices; no paste)
- **IFC2 input**: complete ifc2 (header + `n1 n2 n3` + all force-constant blocks)
- Unit conversion (CODATA):
  - `eV/Å² → Ry/bohr²`: `(1/13.60569)/(1/0.529177)² ≈ 0.0205817`
  - `Ry/bohr² → eV/Å²`: `13.60569/(0.529177)² ≈ 48.5868`
- Supercell factorization: `N / nat → n1×n2×n3` (editable)
- Atom-order auto-detect via **Hermiticity** (`basis-outer` / `cell-outer`)
- Optional **ASR** correction in the forward direction: only modifies the on-site `R=0` block (equivalent to QE `asr='simple'`) and preserves Hermiticity
- Hermiticity / ASR diagnostics shown before saving; local-only (no server upload)

## Files

| File | Role |
|------|------|
| `index.html` | FC2 → IFC2 page (with physics notes) |
| `ifc2_to_fc2.html` | IFC2 → FC2 page |
| `converter.js` | FC2 → IFC2 core |
| `app.js` | FC2 → IFC2 UI wiring |
| `ifc2_to_fc2.js` | IFC2 → FC2 core |
| `ifc2_to_fc2_app.js` | IFC2 → FC2 UI wiring |
| `styles.css` | Shared styles |
| `test_header_ibrav.js` | Forward tests (header parser, synthetic conversion, ASR) |
| `test_ifc2_to_fc2.js` | Reverse tests and two-way round-trip tests |
| `samples/` | Tiny synthetic FC2 and header examples |

## Usage

Both pages have a direction switcher in the top navigation.

### FC2 → IFC2

1. Open `index.html` in a modern browser (double-click or drag it into the browser).
2. Upload a phonopy **FC2** text file.
3. Paste the **ifc2 header** (everything before `n1 n2 n3` and the force-constant blocks).
4. If auto-detected supercell dimensions are wrong, enter them manually (e.g. `4 4 4`).
5. Click **Convert**, then **Download**.

A bundled synthetic sample (2 atoms × 2×2×2) is available on the page for a quick demo.

### IFC2 → FC2

1. Open `ifc2_to_fc2.html`.
2. Upload a **complete ifc2 file** (or click “Load synthetic sample ifc2”).
3. Choose the output FC2 atom ordering (default `auto`, decided by Hermiticity; usually `basis-outer`).
4. Click **Convert**, then **Download FORCE_CONSTANTS**.

## Conversion logic (short)

Forward — reduce supercell FC2 to primitive cells \((\kappa,R)\):

\[
\Phi_{\alpha\beta}(\kappa,\kappa';R)
=
\Phi^{\rm sc}\big((0\kappa),(R\kappa')\big)
\times
\frac{(1/13.60569)}{(1/0.529177)^2}
\]

Reverse — expand the same mapping into the full \(N\times N\) supercell:

\[
\Phi^{\rm sc}\big((0\kappa),(R\kappa')\big)
=
\Phi_{\alpha\beta}(\kappa,\kappa';R)
\times
\frac{13.60569}{(0.529177)^2}
\]

- Masses are **not** folded into \(\Phi\); they enter only when building \(D(q)\) (phonopy / matdyn).
- ε∞ and Born effective charges in the ifc2 header are passed through for matdyn NAC (forward) and are not written into FC2 (reverse); the short-range format conversion corresponds to the `lrigid=F` physical content.
- Point-group-independent format mapping; supercell atom ordering is detected by Hermiticity and can be fixed manually.
- Forward `enforceAsr` only modifies the `R=0` on-site 3×3 block for each κ: `Φ(κ,κ;0) -= Σ_{κ',R} Φ(κ,κ';R)`, making the acoustic sum rule exact.

## Tests

```bash
node test_header_ibrav.js
node test_ifc2_to_fc2.js
```

- Forward: TaN / GaN header parsing (`ibrav≠0` without lattice rows, `F`/`T` branches, ε∞ + Born blocks), synthetic conversion, ASR correction and Hermiticity preservation;
- Reverse: synthetic ifc2 parsing and conversion, block/line counts;
- Round trip: `FC2 → IFC2 → FC2` max difference ≈ `1.6×10⁻¹⁰ eV/Å²` (ifc2 text precision); `IFC2 → FC2 → IFC2` max difference ≈ `2×10⁻⁹ Ry/bohr²` (formatting precision);
- Also checked on real data: GaN 256-atom and TaN 432-atom ifc2 round trips ≈ `5×10⁻¹² Ry/bohr²`; GaN MACE 256-atom FC2 round trip ≈ `2×10⁻¹⁰ eV/Å²`.

## Notes

- For comparison with **no LO–TO** phonopy results: use header `F`, or disable NAC consistently on the matdyn side (`loto_disable`).
- Γ-point **LO–TO** requires a `T` header with Z* + ε; if the short-range part comes from MACE, this is a hybrid scheme (MACE short-range + DFT long-range).
- Forward auto supercell factorization picks the most isotropic decomposition; if the actual supercell is anisotropic (e.g. `2×2×4`), specify `n1 n2 n3` manually.
- Reverse requires a complete ifc2 file; the `T/F` flag, ε∞, and Born blocks must follow the QE `q2r.x` output format.
- Binary formats such as phonopy HDF5 `FORCE_CONSTANTS_2ND` are not supported; text format only.

## License

MIT — see [LICENSE](LICENSE).
