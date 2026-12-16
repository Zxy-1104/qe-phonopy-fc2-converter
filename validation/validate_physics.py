#!/usr/bin/env python3
"""Independent physical validation of the FC2 <-> IFC2 conversion.

Reads the public synthetic sample files (phonopy FORCE_CONSTANTS and QE ifc2),
reconstructs the primitive-cell force constants from each file with an
independent Python parser, builds mass-weighted dynamical matrices at several
q-points, and checks that both formats yield the same spectrum.

Only numpy is required.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import numpy as np

EV_PER_RY = 13.605693122994
ANG_PER_BOHR = 0.529177210903
EV_A2_TO_RY_BOHR2 = (1.0 / EV_PER_RY) / (1.0 / ANG_PER_BOHR) ** 2

ROOT = Path(__file__).resolve().parent.parent
FC2_PATH = ROOT / "samples" / "sample_fc2_2atom_2x2x2.txt"
IFC2_PATH = ROOT / "samples" / "sample_ifc2_2atom_2x2x2.fc"


def parse_ifc2(path: Path):
    raw = path.read_text(encoding="utf-8").splitlines()
    lines = [ln.strip() for ln in raw if ln.strip() and not ln.strip().startswith(("#", "!"))]
    t0 = lines[0].split()
    ntyp, nat, ibrav = int(t0[0]), int(t0[1]), int(t0[2])
    idx = 1
    lattice = None
    if ibrav == 0:
        lattice = np.array([[float(x) for x in lines[idx + i].split()[:3]] for i in range(3)])
        idx += 3
    species = []
    for _ in range(ntyp):
        m = re.match(r"^\s*(\d+)\s+'([^']*)'\s+([0-9.eE+-]+)", lines[idx])
        if not m:
            raise ValueError(f"cannot parse species line: {lines[idx]!r}")
        species.append({"name": m.group(2).strip(), "mass": float(m.group(3))})
        idx += 1
    atoms = []
    for _ in range(nat):
        p = lines[idx].split()
        atoms.append({"index": int(p[0]), "type": int(p[1]), "tau": [float(x) for x in p[2:5]]})
        idx += 1
    flag = lines[idx].strip().upper().replace(" ", "")
    has_z = flag in ("T", ".TRUE.", ".T.", "TRUE")
    idx += 1
    if has_z:
        idx += 3 + nat * 4
    n1, n2, n3 = [int(x) for x in lines[idx].split()[:3]]
    idx += 1
    ncell = n1 * n2 * n3
    phi = np.zeros((3, 3, nat, nat, ncell), dtype=float)
    seen = set()
    while idx < len(lines):
        a, b, s, sp = [int(x) for x in lines[idx].split()[:4]]
        idx += 1
        key = (a, b, s, sp)
        if key in seen:
            raise ValueError(f"duplicate block {key}")
        seen.add(key)
        for _ in range(ncell):
            p = lines[idx].split()
            idx += 1
            r1, r2, r3 = int(p[0]), int(p[1]), int(p[2])
            cell = (r1 - 1) + n1 * (r2 - 1) + n1 * n2 * (r3 - 1)
            phi[a - 1, b - 1, s - 1, sp - 1, cell] = float(p[3])
    if len(seen) != 9 * nat * nat:
        raise ValueError(f"expected {9 * nat * nat} blocks, got {len(seen)}")
    return {
        "nat": nat,
        "mesh": (n1, n2, n3),
        "ncell": ncell,
        "phi": phi,
        "masses": np.array([species[a["type"] - 1]["mass"] for a in atoms]),
        "atoms": atoms,
        "lattice": lattice,
    }


def parse_fc2(path: Path):
    lines = [ln.strip() for ln in path.read_text(encoding="utf-8").splitlines() if ln.strip()]
    n = int(lines[0].split()[0])
    fc = np.zeros((n, n, 3, 3), dtype=float)
    idx = 1
    seen = 0
    while idx < len(lines):
        i, j = [int(x) for x in lines[idx].split()[:2]]
        idx += 1
        for r in range(3):
            vals = [float(x) for x in lines[idx].split()[:3]]
            idx += 1
            fc[i - 1, j - 1, r, :] = vals
        seen += 1
    if seen != n * n:
        raise ValueError(f"expected {n * n} FC2 blocks, got {seen}")
    return n, fc


def phi_from_fc2(fc: np.ndarray, nat: int, mesh, scale: float):
    n1, n2, n3 = mesh
    ncell = n1 * n2 * n3
    phi = np.zeros((3, 3, nat, nat, ncell), dtype=float)
    for s in range(nat):
        ia = s * ncell  # basis-outer, cell 0
        for sp in range(nat):
            for l0 in range(n1):
                for l1 in range(n2):
                    for l2 in range(n3):
                        cell = l0 + n1 * l1 + n1 * n2 * l2
                        jb = sp * ncell + cell
                        phi[:, :, s, sp, cell] = fc[ia, jb] * scale
    return phi


def dynamical_matrix(phi: np.ndarray, nat: int, mesh, masses, q):
    n1, n2, n3 = mesh
    dm = np.zeros((3 * nat, 3 * nat), dtype=complex)
    for s in range(nat):
        for sp in range(nat):
            block = np.zeros((3, 3), dtype=complex)
            for l0 in range(n1):
                for l1 in range(n2):
                    for l2 in range(n3):
                        cell = l0 + n1 * l1 + n1 * n2 * l2
                        phase = np.exp(2j * np.pi * (q[0] * l0 + q[1] * l1 + q[2] * l2))
                        block += phi[:, :, s, sp, cell] * phase
            block /= np.sqrt(masses[s] * masses[sp])
            dm[3 * s : 3 * s + 3, 3 * sp : 3 * sp + 3] = block
    return dm


def main():
    ifc = parse_ifc2(IFC2_PATH)
    n, fc = parse_fc2(FC2_PATH)
    nat = ifc["nat"]
    mesh = ifc["mesh"]
    if n != nat * ifc["ncell"]:
        raise SystemExit(f"FC2 N={n} != nat*ncell={nat * ifc['ncell']}")

    phi_ifc = ifc["phi"]
    phi_fc = phi_from_fc2(fc, nat, mesh, EV_A2_TO_RY_BOHR2)

    max_phi_diff = float(np.max(np.abs(phi_ifc - phi_fc)))

    # Commensurate with the 2x2x2 supercell mesh (q_i * n_i is an integer):
    # a finite-supercell FC2 only defines Hermitian D(q) at these q-points.
    qpoints = [
        (0.0, 0.0, 0.0),
        (0.5, 0.0, 0.0),
        (0.0, 0.5, 0.0),
        (0.5, 0.5, 0.0),
        (0.5, 0.5, 0.5),
    ]
    max_dm_diff = 0.0
    max_eig_diff = 0.0
    max_herm_err = 0.0
    gamma_acoustic = None
    for q in qpoints:
        dm_ifc = dynamical_matrix(phi_ifc, nat, mesh, ifc["masses"], q)
        dm_fc = dynamical_matrix(phi_fc, nat, mesh, ifc["masses"], q)
        max_dm_diff = max(max_dm_diff, float(np.max(np.abs(dm_ifc - dm_fc))))
        max_herm_err = max(
            max_herm_err,
            float(np.max(np.abs(dm_ifc - dm_ifc.conj().T))),
            float(np.max(np.abs(dm_fc - dm_fc.conj().T))),
        )
        eig_ifc = np.linalg.eigvalsh((dm_ifc + dm_ifc.conj().T) / 2)
        eig_fc = np.linalg.eigvalsh((dm_fc + dm_fc.conj().T) / 2)
        max_eig_diff = max(max_eig_diff, float(np.max(np.abs(eig_ifc - eig_fc))))
        if q == (0.0, 0.0, 0.0):
            gamma_acoustic = float(np.max(np.abs(eig_ifc[:3])))

    # ifc2-only Hermiticity check: Phi_ab(s,sp;R) = Phi_ba(sp,s;-R)
    n1, n2, n3 = mesh
    herm_phi = 0.0
    for s in range(nat):
        for sp in range(nat):
            for l0 in range(n1):
                for l1 in range(n2):
                    for l2 in range(n3):
                        cell = l0 + n1 * l1 + n1 * n2 * l2
                        cneg = ((n1 - l0) % n1) + n1 * ((n2 - l1) % n2) + n1 * n2 * ((n3 - l2) % n3)
                        herm_phi = max(
                            herm_phi,
                            float(np.max(np.abs(phi_ifc[:, :, s, sp, cell] - phi_ifc[:, :, sp, s, cneg].T))),
                        )

    report = {
        "files": {"fc2": str(FC2_PATH), "ifc2": str(IFC2_PATH)},
        "nat": nat,
        "mesh": list(mesh),
        "n_atoms_supercell": n,
        "qpoints": [list(q) for q in qpoints],
        "max_phi_difference_Ry_bohr2": max_phi_diff,
        "max_dynamical_matrix_difference": max_dm_diff,
        "max_eigenvalue_difference": max_eig_diff,
        "max_hermiticity_error_dynamical_matrix": max_herm_err,
        "max_hermiticity_error_phi": herm_phi,
        "gamma_acoustic_eigenvalues_max_abs": gamma_acoustic,
    }
    checks = {
        "phi_roundtrip": max_phi_diff < 1e-8,
        "dynamical_matrix": max_dm_diff < 1e-8,
        "eigenvalues": max_eig_diff < 1e-8,
        "dm_hermiticity": max_herm_err < 1e-10,
        "phi_hermiticity": herm_phi < 1e-10,
        "gamma_acoustic_zero": gamma_acoustic is not None and gamma_acoustic < 1e-8,
    }
    report["checks"] = checks
    report["passed"] = all(checks.values())
    print(json.dumps(report, indent=2))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
