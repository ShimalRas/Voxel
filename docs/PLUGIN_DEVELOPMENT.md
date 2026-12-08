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
