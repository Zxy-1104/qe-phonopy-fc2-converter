# Physics notes

## 1. Mapping between supercell FC2 and primitive ifc2

Let `κ` label a primitive-cell basis atom and `R = (l0, l1, l2)` a lattice vector inside the finite supercell mesh `n1×n2×n3`. The primitive force constants are

```text
Φ_{αβ}(κ, κ′; R) = Φ_sc((0κ), (Rκ′)) × c
c = (1 / 13.605693122994) / (1 / 0.529177210903)²
```

and the inverse expansion is

```text
Φ_sc((0κ), (Rκ′)) = Φ_{αβ}(κ, κ′; R) / c
```

Masses are not part of either force-constant array. They appear only when building the dynamical matrix:

```text
D_{κα,κ′β}(q) = 1 / sqrt(m_κ m_κ′) · Σ_R Φ_{αβ}(κ, κ′; R) exp(2π i q·R)
```

Because the supercell FC2 contains only one representative per pair modulo the supercell mesh, `D(q)` is strictly Hermitian at q-points commensurate with the mesh (`q_i · n_i ∈ ℤ`). This is why the validation script uses commensurate q-points.

## 2. Hermiticity and acoustic sum rule

Real-space force constants satisfy

```text
Φ_{αβ}(κ, κ′; R) = Φ_{βα}(κ′, κ; −R)          (Hermiticity)
Σ_{κ′,R} Φ_{αβ}(κ, κ′; R) = 0                  (acoustic sum rule, ASR)
```

The converter reports the maximum absolute violation of both. The forward `auto` ordering check uses the Hermiticity error.

## 3. ASR correction methods

### `symmetric` (default)

The full supercell force-constant matrix `F` is projected onto the subspace orthogonal to uniform translation:

```text
P = I − (1/N) 11ᵀ
F′ = P F P
```

In the primitive `(κ, κ′, R)` representation this becomes

```text
Φ′_{κκ′R} = Φ_{κκ′R} − (S_κ + S_κ′ᵀ)/N + T/(nat·N)
S_κ = Σ_{κ′,R} Φ_{κκ′R},   T = Σ_κ S_κ,   N = nat · ncell
```

The projection is applied to the Hermitian part of the input. For a Hermitian input it preserves Hermiticity exactly and makes the ASR hold to machine precision, for arbitrary multi-atom cells. If the input is not Hermitian, a warning is emitted.

### `simple`

Equivalent to Quantum ESPRESSO `asr='simple'`: only the on-site `R=0` block is modified:

```text
Φ_{αβ}(κ, κ; 0) ← Φ_{αβ}(κ, κ; 0) − Σ_{κ′,R} Φ_{αβ}(κ, κ′; R)
```

This enforces the ASR but can change Hermiticity for general multi-atom cells when the ASR residual is not symmetric. The converter computes the Hermiticity error after correction and warns if it degrades.

## 4. Independent validation

`validation/validate_physics.py` is a standalone NumPy implementation that does not call the JavaScript core. It:

1. Parses `samples/sample_fc2_2atom_2x2x2.txt` and `samples/sample_ifc2_2atom_2x2x2.fc` independently.
2. Reconstructs primitive force constants from both files.
3. Builds mass-weighted dynamical matrices at five q-points commensurate with the `2×2×2` mesh.
4. Checks:
   - `max |Φ_FC2 − Φ_ifc2| < 1e-8 Ry/bohr²`
   - `max |D_FC2(q) − D_ifc2(q)| < 1e-8`
   - `max |eigenvalue_FC2 − eigenvalue_ifc2| < 1e-8`
   - Hermiticity of `D(q)` and of `Φ`
   - three acoustic eigenvalues at Γ are zero (`< 1e-8`)

Current sample output: `max |Φ diff| ≈ 4.7×10⁻¹²`, `max |D diff| ≈ 1.3×10⁻¹³`, `max eigenvalue diff ≈ 7.9×10⁻¹⁴`, Γ acoustic modes `≈ 2.0×10⁻¹⁴`.

## 5. Limitations

- Only `basis-outer` and `cell-outer` supercell orderings are supported; arbitrary supercell matrices and atom permutations are not.
- `FORCE_CONSTANTS` HDF5/XML formats are not supported.
- NAC metadata (`ε∞`, `Z*`) is not part of FC2; it can only be exported separately as a phonopy `BORN` file, which must be reduced to symmetry-independent atoms by the user.
