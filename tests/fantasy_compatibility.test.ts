import { afterEach, describe, expect, it, vi } from 'vitest';
import { compatibilityConfig } from './fixtures/fantasyScenario';
import { VoxelEngine } from '../src/engine/core/VoxelEngine';
import { convertV3ToV2Bridge } from '../src/engine/persistence/WorldStorage';
import type { SavedWorldRecordV2, SavedWorldRecordV3 } from '../src/types/persistence';

// A display-only double lets us characterize the actual legacy facade in Node.
// This does not claim WebGL/browser parity and supplies no simulation behavior.
vi.mock('../src/engine/rendering/SceneRenderer', () => ({
  SceneRenderer: class {
    renderer = { domElement: { addEventListener() {}, removeEventListener() {} } };
    entityRenderer = { clear() {} };
    effectsRenderer = { clear() {} };
    clearAllChunks() {}
    applyConfigSettings() {}
    setTimeOfDay() {}
    setSelectedVoxelHighlight() {}
    dispose() {}
  },
}));

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, entry]) => [key, canonical(entry)]));
  }
  return value;
}

async function stateHash(record: SavedWorldRecordV2 | SavedWorldRecordV3) {
  const legacy = record.formatVersion === 3 ? convertV3ToV2Bridge(record) : record;
  const bytes = new TextEncoder().encode(JSON.stringify(canonical({
    edits: legacy.edits, simulation: legacy.simulation,
  })));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('');
}

function legacyRecord(record: SavedWorldRecordV2 | SavedWorldRecordV3): SavedWorldRecordV2 {
  return record.formatVersion === 3 ? convertV3ToV2Bridge(record) : record;
}

afterEach(() => vi.unstubAllGlobals());

describe('Fantasy facade compatibility', () => {
  it('preserves seeded initialization and forty legacy simulation ticks', async () => {
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal('document', { addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const container = { clientWidth: 800, clientHeight: 600 } as HTMLElement;
    const viewport = new VoxelEngine(container, compatibilityConfig());
    try {
      viewport.simulationClock.setPaused(true);
      const initial = viewport.exportWorldRecord();
      const legacy = legacyRecord(initial);
      expect(legacy.simulation?.entities.entities).toHaveLength(24);
      expect(legacy.simulation?.settlements.settlements).toHaveLength(1);
      expect(await stateHash(initial)).toBe('9793eb59e07ad55f7f041eae5ea9902e4a8e27360811c9136eea11f6238c9fc8');
      for (let i = 0; i < 40; i++) viewport.stepSimulationOnce();
      expect(viewport.simulationClock.getTickCount()).toBe(40);
      expect(await stateHash(viewport.exportWorldRecord())).toBe('7b822f3349d73fef2f5e701635be15ce6f7d8c0a63ff463889e22ed09fb698d2');
    } finally {
      viewport.dispose();
    }
  });
});
