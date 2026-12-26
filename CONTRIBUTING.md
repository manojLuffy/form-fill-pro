# Contributing to Form Fill Pro

A useful first contribution is a small HTML example where a label, locale, validation rule or form control produces an unexpected fill. Use fictional data. Keep reports about credential exposure or other security problems [private](SECURITY.md).

## Run locally

Use Node.js 22.14 or later and npm. The browser test uses an isolated Chromium profile.

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm run check
```

On Linux, `npx playwright install --with-deps chromium` can install the system libraries required by the browser. The tests use a local fixture and simulated AI provider responses. They need no paid account.

- `npm test` runs the unit tests. Page layout and visibility are exercised separately in Chromium.
- `npm run check` runs ESLint, unit tests, TypeScript, the production build and the browser test.
- [Extension checks](docs/extension-checks.yml) is an example GitHub Actions workflow. To use it in your own repository, copy it to `.github/workflows/ci.yml`.
- `npm run dev` watches extension sources. Load `dist/` as an unpacked extension and reload it on `chrome://extensions` after a rebuild. Refresh your test page.
- `npm run demo` serves the [sample form](http://127.0.0.1:4178/) and the [standalone preview](http://127.0.0.1:4178/replay/) on loopback. Restart it after changes. Stop it with Ctrl+C.
- `npm run build:demo` bundles the preview into `artifacts/replay-demo/index.html`. Serve that folder over HTTP or HTTPS. Replay requires a web origin, so opening the file directly will not work. The demo is separate from the extension package.

## Where to make changes

| Area | Files |
| --- | --- |
| Finding and filling controls | `src/content/element-detector.ts` and `element-filler.ts` |
| Save and replay | `src/popup/SavedForms.tsx`, `src/content/replay.ts` and `src/common/saved-forms.ts` |
| Undo and Playwright actions | `src/content/history.ts` |
| Matching and fake data | `src/data/` |
| Messaging and permissions | `src/background/` and `src/manifest.json` |
| Popup and settings | `src/popup/` and `src/options/` |
| Storage, validation and exports | `src/common/` |

For a bug fix, add a regression test in `tests/core.test.ts` or `tests/extension.spec.ts`. Include expected behavior, the smallest reproduction and the checks you ran in your pull request. Describe any new permission or data transfer. Avoid unrelated formatting and generated files.

## Release checks

Headless Chromium cannot click the real toolbar button in the test harness. The browser test first checks the shipped manifest, then grants a disposable copy access to `127.0.0.1` only. It drives the real popup, worker and injected script against the sample. It parses and replays the generated Playwright actions without evaluating page-provided code. A separate walkthrough saves manually entered answers, reopens the popup, checks page matching, replays, undoes edits and deletes the saved entry.

Before publishing, load the unmodified build in Chrome and run the [sample walkthrough](README.md#try-the-sample-in-one-minute). Check the toolbar grant, context menu, shortcut and clipboard. Test optional AI separately if a release changes its behavior.

Run `npm run package` to build an extension ZIP and SHA-256 checksum under `artifacts/`. The ZIP must have `manifest.json` at the root. Keep the license and third-party notices. Review the staged file list for local settings, credentials, development plans, build output and unrelated repositories before committing.
