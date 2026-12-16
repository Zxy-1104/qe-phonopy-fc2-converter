# Contributing

Thank you for considering a contribution to `qe-phonopy-fc2-converter`.

## Development setup

```bash
npm install
npm test                    # Node unit tests
npm run lint                # ESLint
npm run format:check        # Prettier check
npm run test:e2e            # Playwright end-to-end tests
npm run validate:physics    # Python + NumPy physics validation
npm run bench               # Quick benchmark
```

- Node.js >= 18 is required.
- For browser tests, install Chromium once: `npx playwright install chromium`.
- For physics validation, install NumPy: `python -m pip install numpy`.

## Guidelines

1. **Open an issue first** for substantial changes (new formats, API changes, UI redesign).
2. **Keep `core.js` dependency-free** so it continues to work in browsers, Web Workers, and Node.
3. **Add tests** for every bug fix or feature:
   - parser / conversion logic → `tests/core.test.js`
   - CLI behavior → `tests/cli.test.js`
   - browser UI → `tests/e2e/app.spec.js`
4. **Do not weaken validation.** New format variants should be parsed explicitly, with clear error codes and line numbers.
5. **Update documentation** (`README.md`, `docs/FORMAT.md`, `docs/PHYSICS.md`, `CHANGELOG.md`) when behavior changes.
6. **Run `npm run format` and `npm run lint`** before submitting a PR.
7. **Never commit large research datasets or private files.** Use tiny synthetic samples in `samples/`.

## Commit messages

Use concise imperative messages, e.g.:

```text
Add duplicate-block check to parseIfc2
Fix ASR projection for multi-atom cells
Document BORN export limitations
```

## Pull requests

Please fill in the PR template and describe:

- what changed and why,
- how it was tested,
- any behavior or compatibility implications.

## Reporting bugs

Use the issue templates and include:

- minimal input snippet (or synthetic reproduction),
- exact error code/message,
- browser/Node version,
- expected vs actual behavior.

## Code of conduct

By participating you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
