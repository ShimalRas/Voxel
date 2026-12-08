# External controllers

Status: design only. No external controller interface, controller permissions, decision queue or model integration has been implemented in this increment.

Future optional adapters should reuse validated application commands and the generic CommandResult contract. They should consume compact immutable observations with observation ID/tick, relevant entities/resources/events, available actions and explicit controller scope.

A gateway must validate controller permissions, parameters, targets, entity capability, resource rules and observation freshness before submitting existing commands. Administrators and restricted agents need distinct observation scopes. Current Fantasy services validate gameplay but do not implement controller authorization.

Asynchronous decisions must have bounded pending requests, timeouts, cancellation/disposal and stale-decision rejection. No network or inference call may block the authoritative simulation tick. Conventional simulation continues without a provider.

Record observation ID, controller/configuration, decision, validated command, result and execution tick for future replay. A deterministic mock controller should verify these contracts before any live model adapter is added; no such mock currently exists.

This extension is optional for v0.3.1. See [AI roadmap](AI_INTEGRATION_ROADMAP.md).
