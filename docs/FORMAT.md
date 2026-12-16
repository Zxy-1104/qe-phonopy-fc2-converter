# File formats and validation rules

This document describes the exact input/output formats accepted by `qe-phonopy-fc2-converter` and the checks performed by `core.js`.

## 1. phonopy FC2 (`FORCE_CONSTANTS` / `FORCE_CONSTANTS_2ND`, text)

```text
N  N
1 1
Φ_xx Φ_xy Φ_xz
Φ_yx Φ_yy Φ_yz
Φ_zx Φ_zy Φ_zz
1 2
...
N N
...
```

- Line 1: `N N` (two equal positive integers; a single integer is accepted for convenience).
- Then exactly `N×N` blocks. Each block is a line `i j` (1-based) followed by 3 matrix rows of 3 numbers.
- Every block `(i, j)` must appear exactly once; duplicate, missing, truncated, or extra blocks are rejected with line numbers.
- Values are usually in `eV/Å²`; no masses are stored.
- Only the plain text format is supported. HDF5 / XML / binary formats are rejected explicitly.

## 2. Quantum ESPRESSO ifc2 (`.fc`, `q2r` output)

```text
ntyp nat ibrav celldm(1:6)
[ibrav=0 only] 3 lines of explicit lattice vectors
ntyp species lines:  index 'name' mass
nat atom lines:      index type tau(1) tau(2) tau(3)   (tau in alat units)
T | F | .TRUE. | .FALSE. | .T. | .F.
[if T] 3 lines dielectric tensor ε∞
[if T] nat Born blocks: atom-index line + 3 lines of Z*
n1 n2 n3
a b s s'
R1 R2 R3 value
...   (9 × nat × nat blocks, each with n1×n2×n3 R-lines)
```

### Rules

- Line 1 must contain exactly 9 fields: `ntyp nat ibrav celldm(1..6)`.
- Supported `ibrav`: `0..14` plus variants `-3, -5, -9, -12, -13, 91`.
- `ibrav = 0` requires 3 explicit lattice-vector lines immediately after line 1, before the species lines.
- Species indices must be `1..ntyp` in order; atom indices must be `1..nat` in order; atom types must be `1..ntyp`.
- The `lrigid` flag line is mandatory. Missing or unrecognized flags raise `E_LRIGID`.
- With `T`, the dielectric tensor is 3×3 and each Born block has an atom index followed by a 3×3 matrix; duplicate or missing Born blocks are rejected.
- The mesh line must have 3 positive integers.
- Block header `a b s s'`: `a,b ∈ 1..3`, `s,s' ∈ 1..nat`. Every `(a,b,s,s')` block must appear exactly once.
- Each block contains exactly `n1×n2×n3` R-lines with `R1 ∈ 1..n1`, `R2 ∈ 1..n2`, `R3 ∈ 1..n3`, each R point exactly once.
- Force constants are in `Ry/bohr²`.

### Parsing tolerance

- UTF-8 BOM is stripped.
- CRLF, CR, and LF line endings are accepted.
- Blank lines are ignored.
- Lines starting with `#` or `!` are treated as comments and ignored (line numbers in errors still refer to the original file).
- Numbers must match strict decimal or scientific notation (`1.0`, `.5`, `1e-3`, `1.0D+00`); trailing garbage such as `1abc` is rejected.

## 3. Unit conversion (CODATA 2018)

```text
EV_PER_RY    = 13.605693122994
ANG_PER_BOHR = 0.529177210903

eV/Å² → Ry/bohr² = (1 / EV_PER_RY) / (1 / ANG_PER_BOHR)² = 0.020581716639325204
Ry/bohr² → eV/Å² = EV_PER_RY / ANG_PER_BOHR²             = 48.58681214614109
```

## 4. Supercell atom ordering

With primitive atom index `s` (0-based), cell index `l = l0 + n1·l1 + n1·n2·l2`, and `ncell = n1·n2·n3`:

- `basis-outer` (phonopy): `idx = s·ncell + l + 1`
- `cell-outer`: `idx = l·nat + s + 1`

`auto` evaluates the Hermiticity error of both conventions on the FC2 input, picks the smaller one, and reports both errors. If the best error exceeds `10⁻⁶ × max(1, max|FC2|)` or the second-best error is close to the best one, `lowConfidence` is set and a warning is emitted.

## 5. Phonopy `BORN` export

```text
default
ε_xx ε_xy ε_xz ε_yx ε_yy ε_yz ε_zx ε_zy ε_zz
Z*_xx Z*_xy Z*_xz Z*_yx Z*_yy Z*_yz Z*_zx Z*_zy Z*_zz   (one line per atom)
```

- Line 1 is the unit conversion factor (`default` lets phonopy choose its interface default).
- Line 2 contains the 9 Cartesian components of the dielectric tensor.
- Following lines contain the 9 Cartesian components of each Born charge tensor.
- `qe-phonopy-fc2-converter` writes **all atoms in ifc2 order**. Phonopy only reads symmetry-independent atoms; reduce the rows according to `phonopy -v` when the primitive cell has symmetry.

## 6. Error codes

| Code                                      | Trigger                                  |
| ----------------------------------------- | ---------------------------------------- |
| `E_INPUT`                                 | Non-string input                         |
| `E_EMPTY`                                 | Empty file/header                        |
| `E_INT`, `E_FLOAT`                        | Malformed number                         |
| `E_FORMAT`                                | Wrong number of fields / malformed line  |
| `E_VALUE`                                 | Out-of-range or inconsistent value       |
| `E_IBRAV`                                 | Unsupported `ibrav`                      |
| `E_LRIGID`                                | Missing/unknown lrigid flag              |
| `E_TRUNCATED`                             | Unexpected end of file                   |
| `E_DUP_BLOCK`, `E_DUP_R`                  | Duplicate block / R point                |
| `E_MISSING_BLOCK`                         | Missing block(s)                         |
| `E_EXTRA_DATA`                            | Extra data after all blocks              |
| `E_NAC`                                   | BORN export requested without `lrigid=T` |
| `E_IO`, `E_CLI`, `E_WORKER`, `E_CANCELED` | CLI / Worker / I/O errors                |
