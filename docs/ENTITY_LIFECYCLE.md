# Entity ownership and lifecycle

## Authority audit

| State | Fantasy authority | Generic projection / other owner |
| --- | --- | --- |
| ID and species/kind | SpawnManager / EntityRegistry | EntityWorld record |
| Position and yaw | Legacy behavior/physics through WorldEntity | Transform and spatial index |
| Velocity and movement | WorldEntity and behavior logic | Velocity/Movement projection |
| Health and death | Legacy damage/heal/behavior helpers | Health projection |
| Attributes, progression, traits | WorldEntity and EntityStats | Registration exists; complete component projection absent |
| Behavior state and orders | WorldEntity via validated services/behaviors | Behaviour projection |
| Faction/settlement/role | WorldEntity plus faction/settlement managers | Faction component; record tags are creation-time labels |
| Carried resources/inventory | WorldEntity carry fields and faction stockpiles | Inventory is a generic contract, not the full Fantasy authority |
| Status effects/cooldowns | WorldEntity plus SpellSystem | Generic status-effect schema pending |
| Spawn/despawn/corpse lifetime | SpawnManager/EntityRegistry | Event-driven EntityWorld membership |
| Generic entities/components | EntityWorld caller | No plugin model; currently not persisted |

Do not independently edit both a legacy field and its projected component. Projection is one-way data synchronization except removal reconciliation. Services mutate legacy authority, then project changes. Some nested projection values are shared references; read them as observations, not editable models.

## Lifecycle

1. Registry creation projects a record with ownerId ecology:wildlife.
2. Each legacy behavior update projects movement; cleanup projects all survivors after spells.
3. Death retains the body in the legacy registry for visual lifetime, removes Transform/spatial participation and projects Health.
4. Legacy unregister removes EntityWorld state. EntityWorld removal unregisters the legacy entity; repeated removal is harmless.
5. World reset/load disposes prior plugin world state and clears EntityWorld before restoration. Missing plugin payloads do not retain the previous world's entities.
6. Wildlife disposal unsubscribes registry callbacks and clears its models; owner-tagged listeners/systems are removed by PluginManager.

ownerId is diagnostic metadata, not an authorization mechanism or generic dispose-by-owner policy. Record tags do not yet update on role changes; use Faction/legacy snapshots for current membership.

Fantasy saves contain plugin-owned entities, not duplicate component snapshots. Generic component persistence and extension-component ownership still need the [registry increment](COMPONENT_REGISTRY.md).

Lifecycle regressions cover despawn, direct generic removal, corpse expiration, 100 repeated spawn/removes, plugin disposal, missing payloads and world reset. Long-running browser GPU/memory growth remains unmeasured.
