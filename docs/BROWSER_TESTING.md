# Browser verification

[Playwright configuration](../playwright.config.ts) starts a local Vite server on 127.0.0.1:4173 and uses one worker with fresh isolated headless browser profiles. It does not attach to signed-in user windows.

Projects: Chromium (software WebGL flags for CI) and installed Microsoft Edge. Select the project supported by the host. CI installs Chromium with OS dependencies and runs only that project.

## Executed coverage

On 2026-12-08 the Edge suite passed two tests in 31.8 seconds (Edge 158.0.4370.61):

1. Start actual Fantasy WebGL, create a fixed-seed micro flat world, pause, wait for 100% desired-chunk generation, edit terrain and undo/redo. Save v3 to real IndexedDB, restore into the real headless Fantasy factory, compare edits/entity/settlement payloads, advance five ticks, inject an unknown plugin payload, restore through graphical load, re-save and verify ticks/population/unknown data. Download JSON and capture a completed viewport.
2. Switch Fantasy -> Terrain Sandbox -> Fantasy, assert one engine canvas and no page exceptions.

The first strengthened completion wait timed out at 41% after 30 seconds; the final fixed-seed scenario allows bounded 120-second worker waits and passed. The integration test ceiling is five minutes. This is condition polling, not a fixed delay or hardware timing assertion.

A local Chromium installation was attempted but its official CDN download repeatedly timed out. That project has not run locally. The expanded remote CI workflow is configured but unexecuted for this increment.

## Artifacts and gaps

HTML report: playwright-report/index.html. Completed screenshot: test-results/fantasy-runtime.png. Failed tests retain screenshots and traces; CI uploads reports/test-results even after failures. These generated directories are ignored by Git.

The screenshot was inspected: rendered terrain, wildlife/outpost UI, 32 ready/visible chunks, zero pending jobs and Gen 100%. This establishes a real rendered checkpoint, not complete visual parity.

Still needed: camera modes/input, spawn/name/inspection, group commands, construction, god powers, Studio startup, v1/v2 graphical fixtures, generic components/material remap/scheduler checkpoints, worker-count comparisons and repeated disposal/GPU/memory stress. Service/unit tests cover some underlying rules but cannot substitute for those GUI paths.
