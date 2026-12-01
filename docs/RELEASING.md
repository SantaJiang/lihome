# Releasing

## Local build

```bash
pnpm install
pnpm check
pnpm lint
pnpm test:parity:smoke
pnpm test:electron:smoke
pnpm package:mac     # dmg + zip (arm64 + x64)
pnpm package:win     # NSIS + portable (x64; typically run on Windows/CI)
pnpm package:linux   # AppImage + deb (x64; typically run on Linux/CI)
```

Artifacts are written to `release/`. Configuration lives in `electron-builder.yml`;
`appId` is `com.lihome.desktop`, the product name is `Lihome`, and every artifact is
named `lihome-*` regardless of the in-app language. The in-app display name follows
the UI language: 立家 for 简体/繁體中文 and Lihome for English. On macOS the bundle
name is localized via `scripts/after-pack.cjs` (`zh-Hans`/`zh-Hant`/`en`).

`scripts/after-pack.cjs` also copies the license files into every packaged app:
`LICENSE`, `THIRD_PARTY_NOTICES.md`, `LICENSE.electron.txt` and
`LICENSES.chromium.html` (macOS: `Contents/Resources`, Windows/Linux:
`resources`). CI runs `node scripts/check-licenses.mjs --packaged` after
`electron-builder` to assert they are present. The web build copies `LICENSE`
and `THIRD_PARTY_NOTICES.md` into `out/web`.

## CI

`.github/workflows/ci.yml` runs:

- baseline hash + parity-map coverage
- lint, typecheck, unit tests
- Web build + default 2D parity smoke test (Chromium)
- Electron build + three desktop smoke tests (Linux under `xvfb`)
- installer builds on macOS, Windows and Ubuntu as artifacts

`.github/workflows/release.yml` builds installers for all three platforms on a tag
`v*` and attaches them to a draft GitHub release. No remote is pushed automatically.

## Signing and notarization

This initial release is intentionally unsigned and has no auto-updater. The
configuration supports later signing:

- macOS: set `CSC_LINK` / `CSC_KEY_PASSWORD`, remove `mac.identity: null`, enable
  notarization with `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`.
- Windows: set `CSC_LINK` / `CSC_KEY_PASSWORD` for an Authenticode certificate.
- Linux packages are unsigned by default.

Until signing is configured, macOS Gatekeeper and Windows SmartScreen will warn on
first launch. Document the exact warning in release notes.

## Versioning

Update `package.json` version and `CHANGELOG.md` and run the quick checks above.
Use `pnpm test:parity` and `pnpm test:electron` for broader regression coverage when
a release changes Web parity or desktop behavior. Tag locally (`git tag v1.0.0`) and push only when explicitly requested.