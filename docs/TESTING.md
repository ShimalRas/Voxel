# Testing and verification

Run from the canonical Git checkout (the nested Voxel directory in the supplied workspace). Package/engine version remains 0.3.0.

```sh
npm ci
npm run typecheck
npm run test
npm run build
npm run benchmark -- benchmarks/results/local-world.json
npm run benchmark:entities -- benchmarks/results/local-entities.json
npx playwright install chromium
npm run test:browser -- --project=chromium
# Windows alternative, using installed Edge in a fresh isolated test profile:
npm run test:browser -- --project=msedge
```

## Actual local results - 2026-12-08

Base commit 33d3f97 plus uncommitted Phase III boundary changes; Windows x64, Node 26.14.0. TypeScript 5.9.3, Vitest 3.2.7, Vite 7.3.8 and Playwright 1.63.0.

| Check | Observed result |
| --- | --- |
| Clean locked dependency installation | Passed via official npm registry and Node system CA trust |
| Strict TypeScript | Passed; includes src, tests, e2e and Playwright configuration |
| Unit/integration | 104 tests across 25 files passed (13.19 s) |
| Production build | Passed; existing bundle-size warning remains |
| World/query benchmark | Executed; checksum 1298955 and four hashes match Phase II |
| Entity benchmark | Executed; passive 100/250/500/1,000 and real wildlife 20/60/100 |
| Isolated Edge browser suite | Two tests passed in 31.8 s; Edge 158.0.4370.61, real WebGL and workers |
| Playwright Chromium | Download timed out repeatedly from official CDN; local Chromium project not executed |

New architecture checks cover engine-to-UI imports, headless SDK/runtime value graphs, zero-DOM initialization and independent registry definitions. Existing compatibility/service suites preserve exact seeded Fantasy snapshots, validate commands/resources and exercise spatial lifecycle and seeded restoration. See [parity](FEATURE_PARITY.md) for gaps.

The first strengthened browser attempt failed its 30-second generation-completion wait at 41%; app switching passed. The final test fixes the world seed and uses bounded 120-second worker-completion waits (five-minute integration-test ceiling). Both tests then passed, including generation at 100%, and the completed screenshot was visually inspected. No assertion was removed.

## CI status

The [workflow at base commit 33d3f97](https://github.com/ShimalRas/Voxel/actions/runs/48081640784) succeeded for dependency installation, typecheck, tests, build and world benchmarks. It did not run browser or entity benchmarks.

The current uncommitted workflow adds dedicated entity benchmark and Chromium jobs, browser installation/software WebGL settings, HTML reports, screenshots/traces and JSON artifact uploads. A new remote run is still pending. Local Edge success does not establish Linux Chromium success.

## Limits and dependency audit

Local Vitest/Vite/Playwright require permission to spawn their installed helper/browser processes outside the restrictive process sandbox. Isolated automated browser profiles were used; no signed-in user window was accessed. Heavy verification commands were run sequentially; Vitest uses two workers.

npm audit reported three alerts in development tooling: @vitest/mocker (moderate), tinypool (critical) and vitest (critical through dependencies). Reported advisories include [mocker](https://github.com/advisories/GHSA-82fw-gwwq-j7x9), [manual mock registration](https://github.com/advisories/GHSA-qxg6-89mg-rqv8), [tinypool worker options](https://github.com/advisories/GHSA-5gmw-xhrv-c9v3) and [tinypool run options](https://github.com/advisories/GHSA-85c8-ppgw-ccpr). npm proposes a major Vitest upgrade (5.1.2); it was not force-applied in this boundary increment. This is an open toolchain remediation task, not a claim of production exploitation.

Universal determinism, arbitrary component persistence, remapped materials, every GUI feature, browser worker-count parity and long-duration memory/GPU behavior have not been verified. [Benchmarks](BENCHMARKS.md) are measured reports, not timing gates.
