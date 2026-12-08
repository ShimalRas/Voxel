# Persistence Format Specification (`formatVersion: 2 & 3`)

## 1. Overview

Voxel World Engine stores living worlds locally in **IndexedDB** (`VoxelWorldEngineDB`, store `worlds`, key `id`) and exports portable JSON files (`*.voxelworld.json`).

- **`v0.2` (`SavedWorldRecordV2`, `formatVersion: 2`)**: Full living-world save used cleanly by Reference App A's IndexedDB slots.
- **`v0.3` (`SavedWorldRecordV3`, `formatVersion: 3`)**: Modular plugin-separated schema produced by `EngineRuntime.saveWorld()`, separating core terrain edits, clock, and `materialMapping` (`Record<string, number>`) from per-plugin `enabledPlugins` and `pluginStates`.
- Both schemas bidirectionally interoperate (`migrateV2ToV3` & `convertV3ToV2Bridge`), and legacy `v1` saves automatically migrate upward cleanly.

No Three.js objects, WebGL buffers, workers, or transient closures are serialized; all rendering resources are reconstructed lazily upon load.

---

## 2. Schema Summary (`SavedWorldRecordV2`)

```json
{
  "formatVersion": 2,
  "id": "my-world-m4x2p-a91c",
  "name": "Kingdom of Aurelia",
  "seed": "aethelgard-42",
  "createdAt": 1733640000000,
  "updatedAt": 1733640600000,
  "config": { "...WorldConfig..." },
  "edits": [
    { "key": "0,1,0", "entries": [[128, 33]] }
  ],
  "simulation": {
    "clock": {
      "ticks": 2400,
      "totalSimTimeSeconds": 120,
      "speedMultiplier": 1,
      "paused": false,
      "secondsPerGameDay": 120
    },
    "timeOfDay": 0.42,
    "autoDayNight": false,
    "worldRules": {
      "fluidPhysics": true,
      "autonomousConstruction": true,
      "populationGrowth": true,
      "magicEnabled": true,
      "dragonsEnabled": true,
      "dayNightCycle": false
    },
    "factions": { "nextFactionNum": 2, "factions": [ "..." ] },
    "settlements": {
      "nextSettlementId": 2,
      "nextJobId": 4,
      "settlements": [ "..." ],
      "sites": [ "..." ]
    },
    "entities": {
      "nextId": 19,
      "seed": "aethelgard-42",
      "rngCalls": 412,
      "entities": [ "..." ]
    },
    "fluids": {
      "fluidMeta": [["10,34,5", 0]],
      "waterQueue": [],
      "lavaQueue": [],
      "fallingQueue": []
    },
    "magic": {
      "nextId": 3,
      "projectiles": [],
      "bursts": [],
      "lightningBolts": [],
      "waypoints": []
    }
  }
}
```

### Key Fields
- **`config` + `edits`**: Authoritative world settings and sparse `(chunkKey, [localIdx, voxelId])` overrides covering player edits, constructed buildings, excavated mines, spell craters, and settled fluid changes.
- **`simulation`**: Complete snapshot of simulation clock/calendar, time of day, world rules, factions (including `stockpile` + `reserved` + `relations`), settlements (`buildQueue`, progress, reserved `ConstructionSiteRecord`s), individual entities (stable `id`, kinematics, vitals, faction/settlement/role, stance, `order`, `carryResource`, `cooldowns`), active fluid queues/meta, and active spell effects.

---

## 3. Version Migration & Validation

1. **Legacy v1 IndexedDB / JSON (`formatVersion` missing or `version === 1`):**
   - Automatically migrated via `validateAndMigrateWorldRecord()` into `SavedWorldRecordV2` with `simulation: null` and `migratedFromVersion: 1`.
   - Loading a migrated v1 terrain-only save restores `config` + `edits` cleanly and seeds an initial ecosystem/settlement because no prior simulation snapshot existed.
2. **Full v2 Load:**
   - Restores `simulation` directly without calling `seedInitialEcosystemAndSettlements()`, preventing duplicate starter populations or overwritten buildings.
3. **Corrupted Save & Future Version Protection:**
   - Rejects non-objects, missing/invalid `WorldConfig` fields, malformed `edits` (non-integer indices outside `[0, chunkSize³)` or unknown chunk keys), invalid `simulation` arrays, and unsupported `formatVersion > 2`.
   - When listing IndexedDB saves, unreadable/corrupted entries are ignored gracefully rather than crashing the Open World modal.

---

## 4. Portable File Export Format (`ExportedWorldFileV2`)

```json
{
  "format": "voxel-world-engine",
  "version": 2,
  "exportedAt": "2026-12-08T12:30:00.000Z",
  "record": { "...SavedWorldRecordV2..." }
}
```

Both `version: 1` and `version: 2` `.voxelworld.json` exports are accepted on import.
