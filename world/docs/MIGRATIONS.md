# Versioning and migrations

## Scene schema

Every document carries `schemaVersion`. `parseScene()` runs `migrate()` before validating.

- **v2 (current)**: `rotation` and `scale` are 3-vectors; entities have `group`, `visible`, `locked`; terrain edits are sparse maps `h` (height delta) and `p` (paint id).
- **v1**: `rotation` was a single yaw in degrees and `scale` a number. Migrated automatically.

## Adding version 3

- Increase `SCHEMA_VERSION`.
- Add a step in `migrate()` that upgrades v2 to v3. Never edit an older step.
- Add a fixture test with a real v2 document.
- Update `SCENE_JSON_SCHEMA`.

## Share links

A link stores a diff against the scene generated from its seed. **Changing the generator changes what old links look like.** Before a public release, either freeze the generator per version or embed a generator version in the diff.

## Releases

Semantic versioning. Major: incompatible schema or link format. Minor: features. Patch: fixes.
