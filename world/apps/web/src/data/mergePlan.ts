/**
 * @purpose Phased engine / editor / runtime merge roadmap, ownership and process rules.
 */

export type Status = "Prototype in repo" | "Partial" | "Not started";

export interface Phase {
  n: number;
  title: string;
  status: Status;
  effort: string;
  weeks: number;
  goals: string[];
  deliverables: string[];
  files: string[];
  acceptance: string[];
  risks: Array<[string, string]>;
}

export const PHASES: Phase[] = [
  {
    n: 0, title: "Repo scaffolding & shared schema", status: "Prototype in repo", effort: "8 engineer-days", weeks: 1,
    goals: ["One Git repository with clear package boundaries", "A versioned scene schema every module agrees on"],
    deliverables: ["npm workspaces with path aliases replacing relative imports", "Scene schema v2 published as JSON Schema", "Lint rules that forbid upward imports"],
    files: ["package.json", "tsconfig.json", "packages/shared/src/types.ts", "packages/shared/src/schema.ts"],
    acceptance: ["Fresh clone installs and builds with two commands", "Schema round-trip test passes", "CI fails on an upward import"],
    risks: [["Schema churn breaks saved links", "Bump schemaVersion and add a migrate() step with a fixture test"], ["Alias setup differs between Vite, tsc and Vitest", "Define aliases once and derive the others"]],
  },
  {
    n: 1, title: "Engine core extraction", status: "Partial", effort: "18 engineer-days", weeks: 2,
    goals: ["Engine usable without world or game code", "Deterministic update order"],
    deliverables: ["Fixed-timestep option in GameLoop", "Renderer, input, audio and physics behind interfaces", "ECS promoted from actors-only to all dynamic objects"],
    files: ["packages/engine/src/core/loop.ts", "packages/engine/src/core/ecs.ts", "packages/engine/src/render/renderer.ts", "packages/engine/src/physics/physics.ts"],
    acceptance: ["An empty-scene sample boots using only engine + shared", "Physics unit tests cover circle and box resolution", "No DOM access outside input/audio/renderer"],
    risks: [["Over-abstracting before a second consumer exists", "Extract only what world, runtime or editor already call"], ["Frame-rate dependent behaviour", "Fixed-step simulation with interpolation"]],
  },
  {
    n: 2, title: "Editor on shared ECS", status: "Partial", effort: "25 engineer-days", weeks: 3,
    goals: ["Editor and runtime operate on the same component data", "Every edit is a reversible command"],
    deliverables: ["Entities expressed as components (Transform, Renderable, Collider, Dialogue)", "Multi-select and axis gizmos", "Scene settings and regenerate under undo"],
    files: ["packages/editor/src/controller.ts", "packages/editor/src/history.ts", "packages/shared/src/sceneStore.ts", "apps/web/src/ui/EditorUI.tsx"],
    acceptance: ["100 random edits followed by 100 undos yields a byte-identical document", "Editing 500 entities stays above 45 fps on a mid-range laptop", "Keyboard-only selection and transform works"],
    risks: [["Undo desync with terrain edits", "Commands store before/after values, never deltas"], ["Instanced batches rebuild too often", "Update single instance matrices during drags"]],
  },
  {
    n: 3, title: "Runtime play-in-editor", status: "Prototype in repo", effort: "15 engineer-days", weeks: 2,
    goals: ["Instant test loop", "Authored state is never touched by play"],
    deliverables: ["Play / Play-here from editor", "Data-driven quests and dialogue (JSON) instead of code", "Debug overlay for colliders and AI state"],
    files: ["packages/runtime/src/session.ts", "packages/runtime/src/progress.ts", "packages/runtime/src/dialogue.ts", "apps/web/src/studio.ts"],
    acceptance: ["Editor → Play takes under 500 ms", "Scene document hash is unchanged after a play session", "A designer adds a quest without editing TypeScript"],
    risks: [["Runtime state leaking into the scene", "Read-only document view in runtime; hash assertion in tests"], ["Collision out of date after edits", "Rebuild lazily on entering play (already implemented)"]],
  },
  {
    n: 4, title: "Asset pipeline & streaming", status: "Not started", effort: "30 engineer-days", weeks: 4,
    goals: ["Authored glTF assets alongside procedural prefabs", "World larger than memory"],
    deliverables: ["glTF import with meshopt + KTX2 compression", "Asset manifest with content hashes", "Chunked terrain and entity streaming with LOD"],
    files: ["packages/world/src/prefabs/index.ts", "packages/world/src/terrain.ts", "packages/world/src/entityRenderer.ts", "tools/ (new asset-build script)"],
    acceptance: ["First playable frame under 3 s on 20 Mbit", "4× world area within the same memory budget", "Missing asset shows a placeholder and a validation error"],
    risks: [["Visible pop-in", "Impostors and cross-fade between LODs"], ["Licensing of imported art", "Manifest requires a licence field; CI rejects blanks"]],
  },
  {
    n: 5, title: "Multiplayer & save-sync readiness", status: "Not started", effort: "35 engineer-days", weeks: 5,
    goals: ["Cloud saves", "Co-op groundwork with an authoritative server"],
    deliverables: ["Serializable input commands and simulation snapshots", "Save service with conflict resolution", "Presence prototype: two players see each other"],
    files: ["packages/shared/src/serialization.ts", "packages/runtime/src/session.ts", "apps/server (new)"],
    acceptance: ["Replaying recorded inputs reproduces the same outcome", "Two devices reconcile a save without data loss", "Server validates every scene with parseScene()"],
    risks: [["Non-deterministic AI (Math.random)", "Route all gameplay randomness through seeded RNG"], ["Untrusted scene uploads", "Size limits, schema validation and rate limiting"]],
  },
  {
    n: 6, title: "CI, tests, performance budgets & release", status: "Partial", effort: "14 engineer-days", weeks: 2,
    goals: ["Every merge is shippable", "Performance regressions are caught automatically"],
    deliverables: ["CI: typecheck, unit tests, build", "Playwright smoke and screenshot tests", "Budget gate: draw calls, triangles, bundle size", "Semantic version tags and changelog"],
    files: ["tools/ci.yml", "tests/", "tools/validate-scene.mjs", "docs/CONVENTIONS.md"],
    acceptance: ["Main is always green", "Budgets: ≤450 draw calls, ≤2.5M triangles, ≤700 KB gzipped", "Rollback is a single redeploy"],
    risks: [["Flaky GPU tests in CI", "Software GL with tolerant image diffs; assert on stats, not pixels"], ["Bundle growth", "Code-split editor and docs from the runtime"]],
  },
];

export const ROLES = ["Tech Lead", "Engine", "Tools", "Gameplay", "Art / Design", "QA / DevOps"];
/** R responsible · A accountable · C consulted · I informed — one row per phase. */
export const RACI: string[][] = [
  ["A", "R", "R", "C", "I", "C"],
  ["A", "R", "C", "C", "I", "C"],
  ["A", "C", "R", "C", "C", "I"],
  ["A", "C", "C", "R", "C", "C"],
  ["A", "R", "R", "I", "R", "C"],
  ["A", "R", "I", "R", "I", "C"],
  ["A", "C", "C", "C", "I", "R"],
];

export const BRANCHING = [
  "**Trunk-based**: `main` is protected and always releasable.",
  "Short-lived branches `feat/<package>-<topic>`, `fix/<topic>`, merged within 3 days.",
  "Squash merge with Conventional Commits, e.g. `feat(editor): multi-select`.",
  "One approval from the owning package; schema changes need Tech Lead approval.",
  "Unfinished features ship behind flags, not long branches.",
  "Releases are tags `vX.Y.Z` from `main`; hotfixes branch from the tag.",
];

export const DONE = [
  "Typecheck, unit tests and build pass in CI",
  "Public API changes documented in the package index and ARCHITECTURE.md",
  "Schema changes include a migration and fixture test",
  "No performance budget regressions on the reference scene",
  "Keyboard accessible; no dead controls",
  "Reviewed by the owning package and verified in play-in-editor",
];

export function mergePlanMarkdown(checked: Record<string, boolean>) {
  const list = (items: string[]) => items.map((i) => `- ${i}`).join("\n");
  return [
    "# Engine / Editor / Runtime Merge Plan",
    ...PHASES.map(
      (p) => `## Phase ${p.n} — ${p.title}
Status: ${p.status} · Effort: ${p.effort} · ~${p.weeks} week(s)

### Goals
${list(p.goals)}

### Deliverables
${list(p.deliverables)}

### Files touched
${list(p.files.map((f) => `\`${f}\``))}

### Acceptance criteria
${p.acceptance.map((a, i) => `- [${checked[`${p.n}.${i}`] ? "x" : " "}] ${a}`).join("\n")}

### Risks and mitigations
${list(p.risks.map(([r, m]) => `**${r}** — ${m}`))}`,
    ),
    `## RACI
| Phase | ${ROLES.join(" | ")} |
|${"---|".repeat(ROLES.length + 1)}
${RACI.map((row, i) => `| ${i} | ${row.join(" | ")} |`).join("\n")}`,
    `## Branching strategy\n${list(BRANCHING)}`,
    `## Definition of done\n${list(DONE)}`,
  ].join("\n\n");
}
