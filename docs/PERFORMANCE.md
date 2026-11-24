# Performance

## Principles

- Three.js is bundled locally and the 3D chunk is loaded on idle after first paint.
- Production rendering parameters are unchanged from the reference: DPR capped at 2,
  4096/2048 shadow maps, ACES tone mapping, original texture sizes and geometry counts.
- No behavior-preserving visual shortcuts were taken during the port; the parity suite
  would reject visual drift.
- The renderer is a normal Chromium page in Electron, so 2D SVG and WebGL behavior is
  identical across Windows/macOS/Linux.

## Benchmark

Run `node tools/bench.mjs` after `pnpm build:web && pnpm build`. It reports:

- packaged Electron startup to first plan render
- 2D drag frame intervals/reference comparison
- 3D orbit frame rate in headless Chromium (SwiftShader; GPU results will be higher)
- renderer memory (where exposed by Electron)

Record the results of the release machine below. The reference environment is an
Apple-silicon macOS machine; use the same machine for reference comparisons.

Measured on 2026-11-24, macOS 27.2.1, Apple silicon (M-series), Electron 45.4.1,
1440×900 DPR 1, Chromium headless with SwiftShader for the Web comparison. Raw output:
`docs/performance.json`.

| Metric | Reference (web) | Floorcraft | Target |
| --- | --- | --- | --- |
| DOM ready | 106 ms | 74 ms | ≤ reference |
| Electron cold start → plan rendered | n/a | **417 ms** | < 2 s |
| 2D drag frame median | 16.7 ms | 16.7 ms | ≤ reference |
| 2D drag p95 | 66.6 ms | 66.7 ms | within noise |
| Electron 2D frames | n/a | 16.7 ms median / 17.5 ms p95 | 60 fps |
| Electron 3D orbit | n/a | **16.7 ms median / 17.1 ms p95 (60 fps)** | ≥ 58 fps |
| Renderer tab RSS | n/a | **286 MB** | < 600 MB |
| All-process working set | n/a | ~708 MB (incl. GPU + shared pages) | < 1 GB |
| 2D screenshot parity | baseline | **0 px diff** | exact |
| 3D screenshot parity | baseline | **0 px diff** | ≤ 0.75 % |

Headless Chromium's software WebGL runs the 3D scene at ~6 fps for both the reference
and the port; that number measures SwiftShader, not the product. The Electron hardware
run above is the relevant 3D result: a steady 60 fps.

> The automated 3D parity currently reports **0 differing pixels** at 1440×900 for the
> default view in headless Chromium, which is stronger than the 0.75 % release gate.