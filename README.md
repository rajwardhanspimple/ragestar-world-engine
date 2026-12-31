# RageStar World Engine

AAA-quality browser world-making engine — merge hub for parallel Sonnet 5.6 WebDev sessions.

> Status: placeholder / merge codebase. World and architecture codebases land here to be merged into one engine. Do not claim AAA until verified in browser.

## Why this repo exists

Rajwardhan's plan (2026-12-31): don't keep sessions idle.
- One WebDev session makes the **world** (playable scene, terrain, water, sky, weather, character).
- Another WebDev session makes the **whole architecture** (editor, ECS/runtime, asset pipeline, save/load).
- A third WebDev session **merges both** by cloning this repo, sharing this codebase, and integrating world + architecture into one engine.

This repo is the shared codebase all three clone into normal persistent storage (not /tmp).

## Architecture

```
ragestar-world-engine/
  world/          # World session output: scene, terrain, biomes, weather, playable character
  architecture/   # Architecture session output: editor UI, hierarchy/inspector, gizmos, undo/redo
  engine/         # Merged runtime: renderer, ECS, physics-lite, audio, save/load/export
  README.md       # This file — merge contract
```

### Merge contract
1. Clone this repo into normal storage, not /tmp. Read this README first.
2. World code goes in `world/`, architecture/editor code in `architecture/`, shared runtime in `engine/`.
3. No dead UI, no placeholders in final merge, no invented asset downloads — credit every Sketchfab/PolyHaven/open-source asset with license.
4. Verify: build/run, screenshot first frame + zones, console errors = 0, FPS meter, quality presets.
5. Self-scrutiny 0-100 in 1-digit steps; fix weakest category before final score.

### Target engine (Clay Engine-like)
- Real-time 3D editor + runtime in full website: hierarchy, inspector, procedural clay asset library
- Terrain sculpt/paint, scatter/paths/rivers, gizmos, undo/redo, save/load/export/import JSON, shareable seed
- Playable preset worlds + Play mode: character, collectibles, HUD
- Procedural seeded worlds, biomes, weather, day/night, particles, physics-lite, audio
- Camera modes: orbit / walk / fly / cinematic; quality presets Ultra/High/Medium/Low
- Ideas only from legal open sources (Three.js/WebGPU, Blender, Godot, editor-UX patterns, MengTo 3D skills); licenses respected and credited

## Sessions feeding this repo
- Clay-like AAA world engine: https://arena.ai/c/01a2ca85-ea6b-7320-8307-d380b562e51e
- Rust WASM game world (crashed, remade by Rajwardhan): https://arena.ai/c/01a2ca51-b376-76ca-8356-149349193cec
- Gold Road exact replica: https://arena.ai/c/01a2cae9-0613-7009-9374-a331077dc165

## Owner
Rajwardhan Pimple / RageStar — https://github.com/rajwardhanspimple
