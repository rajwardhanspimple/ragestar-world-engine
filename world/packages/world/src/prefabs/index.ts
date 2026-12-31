/**
 * @purpose Prefab registry and geometry factory.
 */
import { bakeFacets, GeoBuilder } from "../../../engine/src";
import { naturePrefabs } from "./nature";
import { architecturePrefabs } from "./architecture";
import { propPrefabs } from "./props";
import type { PrefabDef, PrefabGeometry } from "./types";

export * from "./types";

export const PREFABS: PrefabDef[] = [...naturePrefabs, ...architecturePrefabs, ...propPrefabs];

const resolved = new Map(PREFABS.map((def) => [def.key, { ...def, geometry: (): PrefabGeometry => buildGeometry(def) }]));

export const getPrefab = (key: string) => resolved.get(key);

export function buildGeometry(def: PrefabDef): PrefabGeometry {
  const solid = new GeoBuilder();
  const glow = new GeoBuilder();
  const tint = new GeoBuilder();
  def.build(solid, glow, tint);
  return {
    solid: solid.build(),
    glow: glow.empty ? null : bakeFacets(glow.build()),
    tint: tint.empty ? null : tint.build(),
  };
}
