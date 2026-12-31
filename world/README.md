# The Auric Road

A browser fantasy world, world editor and small engine in one TypeScript repository. All art is procedural geometry and all audio is synthesized, so there are no third-party assets to license.

## Quick start

```
npm install
npm run dev
npm run build
npm test
```

## What is inside

- **Runtime**: third-person exploration, a five-step main quest, side quests, NPC dialogue, combat against wraiths, inventory and achievements.
- **Editor**: hierarchy, asset palette, inspector, placement, drag-move, sculpt and paint brushes, undo/redo, validation, play-in-editor.
- **Sharing**: seed + edits + time and weather compressed into the URL hash; JSON project import and export.

## Layout

- `packages/shared` — types, schema, serialization, seeded RNG, scene store
- `packages/engine` — loop, ECS, renderer, physics, input, audio, materials
- `packages/world` — terrain, biomes, town, ruins, road, vegetation, prefabs
- `packages/runtime` — player, quests, combat, NPC AI, dialogue
- `packages/editor` — controller, brushes, history, validation, thumbnails
- `apps/web` — React UI and composition root
- `tools`, `docs`, `tests`

## Scripts and tools

- `node tools/validate-scene.mjs project.json` checks an exported project from the command line.
- `tools/ci.yml` is a GitHub Actions workflow; the repository zip places it in `.github/workflows/`.

## Known limits

- Packages import each other by relative path. Switching to npm workspaces is Phase 0 of the merge plan.
- No multiplayer, asset import or world streaming yet (Phases 4 and 5).
