# Architecture

One document, the `SceneDocument`, is the contract between the editor and the runtime.

## Dependency rule

```
shared  <-  engine  <-  world  <-  runtime
                             ^  <-  editor
apps/web composes all of them
```

Runtime and editor never import each other. `shared` has no dependency on three.js or the DOM.

## Data flow

- The seed generator builds a deterministic base scene.
- `SceneStore` holds the document and emits `reset`, `entities`, `terrain` and `env` events.
- `GameWorld` subscribes and mirrors the document into three.js objects.
- The editor writes through `History`, so every change is reversible.
- The simulation reads the document and only moves live objects. Progress is saved separately; only the explicit sky controls write `env`.
- `diffScene` against the base scene, deflate and base64url produce the share link.

## Rendering

- Static entities are drawn as one `InstancedMesh` per prefab (plus one for its glow parts).
- NPCs, wraiths and shards are individual objects so they can animate.
- Forests and boulders are instanced in 100 m chunks for frustum culling.
- Grass is a single patch that follows the camera and reads height and density from a data texture.
- Post-processing is bloom, then tone mapping, then a grade pass with god-rays and vignette.

## Physics

2.5D. Ground height comes from the heightfield (or a bridge deck). Obstacles are circles and oriented boxes in a spatial hash.

## Quality and degradation

- Four presets control resolution, shadows, post-processing, grass, foliage and particles.
- Software renderers start on Low; sustained low frame rate steps quality down automatically.
- If WebGL is unavailable, the documentation workspaces still load.
- Blocked storage, clipboard, audio or pointer lock never stop the app.

## Performance budgets

- Draw calls: 450
- Triangles: 2.5 million
- Entities: 700
