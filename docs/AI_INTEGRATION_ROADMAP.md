# Optional AI integration roadmap

No live LLM inference, paid API dependency, Ollama dependency or Vanessa integration is present.

Proposed future flow:

```text
Vanessa Hub / script / research controller
  -> optional local or remote provider adapter
  -> scoped observations and asynchronous decision queue
  -> validated command gateway
  -> authoritative Voxel simulation
```

First stabilize component/persistence ownership, deterministic continuation and application commands. Then implement provider-independent [controller contracts](EXTERNAL_CONTROLLERS.md), bounded asynchronous lifecycle, permissions and recorded decision replay, verified with a deterministic script.

A later optional AI Lab can add Ollama/Qwen/local providers, Vanessa adapters, agent memory, organizations, comparative headless experiments and decision inspection. Live inference is not assumed deterministic; replay uses recorded decisions.

Providers propose objectives/actions. The engine applies simulation rules and consequences. Ordinary Fantasy, Terrain, Studio and headless operation must work without external intelligence.
