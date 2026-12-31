/**
 * @purpose Scene validation: missing references, bounds, duplicates and performance budgets.
 */
import { WATER_LEVEL, WORLD_LIMIT } from "../../shared/src";
import type { SceneDocument } from "../../shared/src";

export interface Issue {
  level: "error" | "warn";
  message: string;
  id?: string;
}

export interface Budgets {
  entities: number;
  drawCalls: number;
  triangles: number;
  lamps: number;
  wraiths: number;
}

export const BUDGETS: Budgets = { entities: 700, drawCalls: 450, triangles: 2_500_000, lamps: 80, wraiths: 30 };

export const DIALOGUE_REFS = ["elowen", "tobin", "maelis", "brannoc", "osric"];

export function validateScene(
  doc: SceneDocument,
  isPrefab: (key: string) => boolean,
  heightAt?: (x: number, z: number) => number,
  stats?: { drawCalls: number; triangles: number },
): Issue[] {
  const issues: Issue[] = [];
  const ids = new Set<string>();
  const counts: Record<string, number> = {};
  for (const e of doc.entities) {
    counts[e.prefab] = (counts[e.prefab] ?? 0) + 1;
    if (ids.has(e.id)) issues.push({ level: "error", message: `Duplicate id “${e.id}”`, id: e.id });
    ids.add(e.id);
    if (!isPrefab(e.prefab)) issues.push({ level: "error", message: `${e.name}: missing prefab “${e.prefab}”`, id: e.id });
    if (Math.abs(e.position[0]) > WORLD_LIMIT || Math.abs(e.position[2]) > WORLD_LIMIT) {
      issues.push({ level: "error", message: `${e.name} is out of bounds`, id: e.id });
    } else if (heightAt && e.prefab !== "bridge" && e.visible && heightAt(e.position[0], e.position[2]) + e.position[1] < WATER_LEVEL - 0.3) {
      issues.push({ level: "warn", message: `${e.name} is submerged`, id: e.id });
    }
    if (e.scale.some((s) => s <= 0)) issues.push({ level: "error", message: `${e.name} has a non-positive scale`, id: e.id });
    if (e.prefab === "npc" && (!e.ref || !DIALOGUE_REFS.includes(e.ref))) {
      issues.push({ level: "warn", message: `${e.name}: no dialogue ref (uses a generic greeting)`, id: e.id });
    }
  }
  for (const ref of ["elowen", "tobin", "maelis"]) {
    if (!doc.entities.some((e) => e.ref === ref && e.visible)) {
      issues.push({ level: "error", message: `Main quest broken: NPC with ref “${ref}” is missing or hidden` });
    }
  }
  const shards = doc.entities.filter((e) => e.prefab === "shard" && e.visible).length;
  if (shards < 10) issues.push({ level: "error", message: `Only ${shards} shards — quest “Scattered Light” needs 10` });
  if ((counts.wraith ?? 0) < 1) issues.push({ level: "warn", message: "No wraiths — combat quest cannot progress" });

  if (doc.entities.length > BUDGETS.entities) issues.push({ level: "warn", message: `Entity budget exceeded (${doc.entities.length}/${BUDGETS.entities})` });
  if ((counts.lamp ?? 0) > BUDGETS.lamps) issues.push({ level: "warn", message: `Lantern budget exceeded (${counts.lamp}/${BUDGETS.lamps})` });
  if ((counts.wraith ?? 0) > BUDGETS.wraiths) issues.push({ level: "warn", message: `Enemy budget exceeded (${counts.wraith}/${BUDGETS.wraiths})` });
  if (stats && stats.drawCalls > BUDGETS.drawCalls) issues.push({ level: "warn", message: `Draw calls over budget (${stats.drawCalls}/${BUDGETS.drawCalls})` });
  if (stats && stats.triangles > BUDGETS.triangles) issues.push({ level: "warn", message: `Triangles over budget (${(stats.triangles / 1e6).toFixed(1)}M) — try Medium quality` });
  return issues;
}
