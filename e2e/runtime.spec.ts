import { expect, test, type Page } from '@playwright/test';
import { createFantasyApplication } from '../src/apps/fantasy/FantasyApplication';
import type { SavedWorldRecordV3 } from '../src/types/persistence';

async function savedWorld(page: Page): Promise<SavedWorldRecordV3 | undefined> {
  return page.evaluate(() => new Promise<SavedWorldRecordV3 | undefined>((resolve, reject) => {
    const open = indexedDB.open('VoxelWorldEngineDB', 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const request = db.transaction('worlds', 'readonly').objectStore('worlds').getAll();
      request.onsuccess = () => { db.close(); resolve(request.result.find((world) => world.name === 'Phase III browser world')); };
      request.onerror = () => { db.close(); reject(request.error); };
    };
  }));
}

test('Fantasy WebGL, terrain edits, v3 IndexedDB and real graphical/headless interchange', async ({ page }) => {
  // This integration test waits for real worker generation twice, including CI software rendering.
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('canvas[data-engine]')).toBeVisible();
  await page.getByTitle('Create New World').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('World Name').fill('Phase III browser world');
  await dialog.getByLabel('Seed', { exact: true }).fill('phase3-browser-runtime');
  await dialog.getByLabel('World Size Preset').selectOption('micro');
  await dialog.getByLabel('Generation Archetype').selectOption('flat');
  await page.getByRole('button', { name: 'Create & Generate' }).click();
  await expect.poll(() => page.locator('footer').innerText()).toMatch(/Draw Calls:\s*[1-9]/);
  await page.getByTitle('Pause or Resume Simulation').click();
  await expect(page.locator('footer')).toContainText(/Gen:\s*100%/, { timeout: 120_000 });
  await page.getByTitle('Place (Key 2)').click();
  const canvas = page.locator('canvas[data-engine]');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Viewport canvas is unavailable.');
  await canvas.click({ position: { x: box.width * 0.5, y: box.height * 0.55 } });
  await expect(page.getByTitle('Undo (Ctrl+Z)')).toBeEnabled();
  await page.getByTitle('Undo (Ctrl+Z)').click();
  await expect(page.getByTitle('Redo (Ctrl+Y)')).toBeEnabled();
  await page.getByTitle('Redo (Ctrl+Y)').click();
  await page.getByTitle('Save Living World Locally (IndexedDB v3)').click();
  await expect.poll(async () => (await savedWorld(page))?.formatVersion).toBe(3);
  const graphical = (await savedWorld(page))!;
  expect(graphical.clock.paused).toBe(true);
  expect(graphical.pluginStates['ecology:wildlife']).toBeDefined();

  const headless = createFantasyApplication({ config: graphical.config });
  let fromHeadless: SavedWorldRecordV3;
  try {
    headless.runtime.loadWorld(graphical);
    const roundTrip = headless.runtime.saveWorld();
    expect(roundTrip.edits).toEqual(graphical.edits);
    expect(roundTrip.pluginStates['ecology:wildlife']).toEqual(graphical.pluginStates['ecology:wildlife']);
    expect(roundTrip.pluginStates['fantasy:civilization']).toEqual(graphical.pluginStates['fantasy:civilization']);
    headless.runtime.step(5);
    fromHeadless = headless.runtime.saveWorld();
    fromHeadless.pluginStates['unknown:browser-roundtrip'] = { retained: true, version: 4 };
  } finally { headless.runtime.dispose(); }

  await page.evaluate((record) => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('VoxelWorldEngineDB', 1);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('worlds', 'readwrite');
      tx.objectStore('worlds').put(record);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
    open.onerror = () => reject(open.error);
  }), fromHeadless);
  await page.getByTitle('Open Saved World or Import JSON').click();
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await page.getByTitle('Save Living World Locally (IndexedDB v3)').click();
  await expect.poll(async () => (await savedWorld(page))?.clock.ticks).toBe(fromHeadless.clock.ticks);
  const restored = (await savedWorld(page))!;
  expect(restored.pluginStates['unknown:browser-roundtrip']).toEqual({ retained: true, version: 4 });
  expect(restored.pluginStates['ecology:wildlife']).toEqual(fromHeadless.pluginStates['ecology:wildlife']);
  const download = page.waitForEvent('download');
  await page.getByTitle('Export World JSON').click();
  expect((await download).suggestedFilename()).toMatch(/\.voxelworld\.json$/);
  await expect(page.locator('footer')).toContainText(/Gen:\s*100%/, { timeout: 120_000 });
  await page.screenshot({ path: 'test-results/fantasy-runtime.png' });
  expect(errors).toEqual([]);
});

test('switches between Fantasy and the independent terrain runtime without browser exceptions', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByTitle('Open Reference App B: Terrain-Only Core Engine Sandbox').click();
  await expect(page.getByText(/Terrain-Only Sandbox \(App B/)).toBeVisible();
  await expect(page.locator('canvas[data-engine]')).toHaveCount(1);
  await page.getByRole('button', { name: /Fantasy Studio/ }).click();
  await expect(page.getByTitle('Create New World')).toBeVisible();
  await expect(page.locator('canvas[data-engine]')).toHaveCount(1);
  expect(errors).toEqual([]);
});
