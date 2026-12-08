# Component registry status and next increment

Status: planned, not implemented. EntityWorld currently registers component names and stores arbitrary values. Core names are not versioned namespaced schemas. Transform has finite-coordinate validation; other component values are not comprehensively validated.

The next persistence increment should introduce definitions with namespaced ID, version, validation/schema, defaults, persistent/transient policy, migration and lifecycle hooks. It must support optional component combinations and retain unknown persistent payloads without interpreting them.

Core aliases can preserve existing Transform/Health/etc. call sites while introducing namespaced identities. Entity references need explicit validation/remapping policy. DOM objects, callbacks, render resources and services must remain transient.

Generic entities should serialize through the component registry. Legacy Fantasy entities should restore from their authoritative plugin payload once; projected components must not create a second entity. Persist only independently owned extension components, with explicit precedence and collision validation.

Acceptance tests: generic-only entity round trip, transient exclusion, malformed payload rejection before teardown, schema migration, unknown payload preservation, entity reference restoration, spatial rebuild and deterministic continuation. These are open release gates, not capabilities available today.
