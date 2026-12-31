# Coding conventions

## TypeScript

- Strict mode, no unused locals or parameters.
- Each source file starts with a `@purpose` comment. The Architecture workspace reads it.
- Cross-package imports go through the package `src/index.ts`.
- `PascalCase` for classes and types, `camelCase` for values, `UPPER_CASE` for constants.

## Runtime

- Avoid per-frame work proportional to the whole scene unless the scene is small and budgeted.
- Dispose geometries, materials and textures when replacing them.
- World generation must use the seeded RNG, never `Math.random`.

## UI

- Every control does something, has a label and is reachable by keyboard.
- Editor mutations go through `History`.

## Tests

- Pure logic (shared, history, validation, physics, generation) is covered by Vitest in `tests/`.
