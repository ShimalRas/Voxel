# Testing

Run from the project root:

```sh
npm ci
npm run typecheck
npm run test
npm run build
npm run benchmark
```

The added GitHub workflow performs those commands on Node 22 and uploads benchmark JSON. The workflow has not been run remotely. The existing local dependency installation was used for this increment; `npm ci` was not executed locally.

On 2026-12-08, the pre-change baseline passed 72 tests in 19 files, strict typecheck and production build. The implemented increment passed **86 tests in 21 files** and production build (which includes strict typechecking). New suites are `procedural_queries.test.ts` and `surface_queries.test.ts`. The vegetation parity test has an explicit timeout for its exhaustive workload, not a performance assertion.

Coverage includes every voxel in representative chunks for six archetypes; all vegetation materials; original chunk hashes; multiple surfaces and cave floors; registry overrides; invalid transactions; per-column caching; brush undo/redo; unloaded simulation writes; clear, restore and reset. The original headless, plugin, persistence, construction, behavior, physics and worker lifecycle suites also pass.

Local Vitest/Vite first failed with `spawn EPERM` under the restricted process sandbox. Both succeeded when permitted to launch their installed local esbuild/worker processes. The production build still reports its existing bundle-size warning.

A later concurrent full-suite/build run hit the five-second timeout in two existing CPU-heavy meshing/chunk tests. Test worker concurrency is now capped at two to avoid CPU/memory oversubscription, and final verification runs separately from the build. Assertions and their existing timeouts were retained.

Real browser feature parity, graphical/headless persistence round trips, multiple actual browser worker counts, extended memory/GPU behavior and Linux CI execution remain unverified. A successful headless or fake-render test does not establish WebGL parity.
