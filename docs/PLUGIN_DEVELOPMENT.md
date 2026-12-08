# Plugin Development Guide (`EnginePlugin`)

Plugins allow game-specific mechanics (fluids, wildlife ecosystems, fantasy races, magic, RPG stats, civilizations, God powers) to be enabled or omitted cleanly on top of the core `EngineRuntime`.

---

## `EnginePlugin<TConfig, TState>` Contract

```ts
export interface EnginePlugin<TConfig = Record<string, unknown>, TState = unknown> {
  readonly id: string;
  readonly version: string;
  readonly dependencies?: ReadonlyArray<string>;
  validateConfig?(config: TConfig): { valid: boolean; errors: string[] };
  initialize(ctx: EnginePluginContext, pluginConfig?: TConfig): void;
  onWorldCreated?(ctx: EnginePluginContext, worldConfig: WorldConfig): void;
  onWorldLoaded?(ctx: EnginePluginContext, worldConfig: WorldConfig): void;
  onWorldDisposed?(ctx: EnginePluginContext): void;
  serialize?(): TState;
  deserialize?(state: TState, ctx: EnginePluginContext): void;
  dispose?(ctx: EnginePluginContext): void;
}
```

## Current composition and persistence limits

The Fantasy application factory composes this pack outside EngineRuntime. Its policy preserves 20 wildlife, a starter settlement and 20 Hz settlements ordered before wildlife and magic. Standalone plugin defaults may differ. getTimeOfDay supplies runtime lighting time to behavior; it is no longer fixed at 0.4.

Use public engine contracts and owner IDs for cleanup. The ecology adapter in modules/ecology projects legacy models; generic EntityWorld no longer imports WorldEntity. Some optional domain implementations still live physically under engine and use internal imports.

Unknown pluginStates survive re-save and are cleared on new world creation. Loading missing known payloads clears previous-world data. Full plugin configuration/version metadata retention and plugin schema migration are not implemented. Do not assume arbitrary custom component/material references are persisted or remapped.

---

## Built-In Reference Plugins (`src/plugins/`)

| Plugin ID | Dependencies | Responsibilities |
|---|---|---|
| `core:standard-materials` | *(none)* | Maps 36 voxels to namespaced IDs (`core:air`, `standard:grass`, `fantasy:glow_crystal`) |
| `core:fluid-physics` | `core:standard-materials` | Schedules `FluidSimulator` in `physics` phase and persists fluid queues |
| `ecology:wildlife` | `core:standard-materials` | Runs `SpawnManager`, seeds biome fauna, syncs `EntityWorld` + `EntitySpatialIndex` |
| `fantasy:species` | `ecology:wildlife` | Registers `human`, `elf`, `orc`, `dwarf`, `dragonoid`, `golem`, and 3 `dragon` species |
| `fantasy:rpg-progression` | `fantasy:species` | Registers `Attributes`, `Mana`, `Skills`, `Spellbook`, and `Faction` components |
| `fantasy:magic` | `fantasy:species` | Schedules `SpellSystem` projectiles, bursts, lightning bolts & damage popups |
| `fantasy:civilization` | `fantasy:species`, `fantasy:rpg-progression`, `fantasy:magic` | Runs `FactionManager` & `SettlementManager`, seeds starter Human outpost |
| `fantasy:god-mode` | `fantasy:civilization`, `fantasy:magic` | Exposes the 17 divine powers (`applyGodPower`) as `fantasy:god-mode` service |

---

## Dependency Validation & Lifecycle Guarantees

- **Topological Resolution:** `PluginManager.resolveOrder()` initializes dependencies strictly before dependents regardless of registration array order, and disposes plugins in reverse order.
- **Error Protection:** Rejects empty IDs, duplicate registrations, missing dependencies, invalid plugin configs, and circular chains (reporting exact cycle `a -> b -> a`).
- **Resource Cleanup:** When calling `disposePlugin(id, ctx)` or `disposeAll(ctx)`, the engine automatically removes every `SystemScheduler` system and `EngineEventBus` listener tagged with `ownerId: plugin.id`.
- **Missing Plugin Save Safety:** When loading a save file containing `pluginStates` for plugins not currently loaded (e.g., loading a fantasy world into a terrain-only app), `PluginManager` retains those unknown entries in `preservedUnknownStates` and re-emits them intact on save.
