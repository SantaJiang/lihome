# Reference baseline provenance

- Upstream repository: https://github.com/wy51ai/floorplan-3d
- Upstream commit: `730ec09` (`update`)
- File: `reference/index.html`
- Lines: 2,674
- SHA-256: `66432359c7043ca35f2318c33a4b81bcb179df968d0e94b235d323881d2ca353`
- License: MIT, Copyright (c) 2026 wuyi (see `reference/LICENSE`)

This file is a byte-for-byte copy of the upstream single-file application and is
intentionally never edited. It is the behavioral and visual baseline for the
desktop port and the source of `docs/parity-map.json`.

Git marks `reference/**` as `-text` in `.gitattributes` so line endings are never
normalized. `pnpm check:reference` verifies the hash and fails CI if it drifts.