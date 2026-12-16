# Changelog

All notable changes to this project are documented here.  
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project adheres to [Semantic Versioning](https://semver.org/).

## [2.0.0] - 2026-12-16

### Added

- Shared `core.js` module with strict parsers, line-numbered error codes, and JSDoc-friendly structure.
- Full `ibrav=0` support (3 explicit lattice rows after line 1) in both header and complete-file parsers.
- Mandatory `lrigid` flag validation and support for `.TRUE.` / `.FALSE.` / `.T.` / `.F.`.
- Duplicate block, duplicate R-point, missing block, extra data, and truncation detection.
- Strict integer/float validation with original file line numbers (including blank/comment lines).
- `symmetric` ASR projection preserving both Hermiticity and the acoustic sum rule for general multi-atom cells; `simple` QE-equivalent method retained as an option.
- Low-confidence warning and both candidate errors for automatic `basis-outer` / `cell-outer` detection.
- Phonopy `BORN` export (ε∞ + `Z*`) from `lrigid=T` ifc2 files.
- Flat `Float64Array` FC2 storage and single-pass conversion; removed redundant map construction.
- Web Worker execution with cancel support and synchronous fallback for offline `file://` use.
- Bilingual (Chinese / English) UI with language toggle, drag-and-drop upload, complete-ifc2 header extraction, stale-result invalidation, custom output filename, copy/download, and BORN download.
- Command-line interface `cli.js` with JSON diagnostics and `qe-fc2-convert` bin entry.
- Node unit tests (29), Playwright end-to-end tests (5), ESLint/Prettier configuration, and GitHub Actions CI.
- Independent Python physics validation script and performance benchmark script.
- GitHub Pages deployment workflow and online demo.
- Documentation: `docs/FORMAT.md`, `docs/PHYSICS.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `CITATION.cff`, issue/PR templates.
- Reproducible synthetic samples under `samples/`.

### Fixed

- `SAMPLE_HEADER_2ATOM` no longer contains inconsistent lattice rows after the `F` flag.
- Auto convention detection no longer loses the `auto` state before the confidence check.
- Hermiticity errors reported by the forward converter are now consistently in output units (`Ry/bohr²`).
- Browser download filenames without an extension (`FORCE_CONSTANTS`, `BORN`) are preserved.
- README no longer contains internal project-specific material names or data references.

### Removed

- Legacy manual test scripts (`test_header_ibrav.js`, `test_ifc2_to_fc2.js`) replaced by `node --test` suites.
- Dead code (`fmtSci`, unimplemented options) and unused legacy sample file.

## [1.0.0]

- Initial bidirectional browser converter between phonopy FC2 and QE ifc2.
