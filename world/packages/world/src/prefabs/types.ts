/**
 * @purpose Prefab definition contract used by the generator, renderer and editor palette.
 */
import type * as THREE from "three";
import { GeoBuilder } from "../../../engine/src";

export type Category = "Trees" | "Nature" | "Buildings" | "Town" | "Towers" | "Ruins" | "Lamps" | "Crystals" | "NPCs" | "Enemies" | "Props";

export type LocalCollider = { x?: number; z?: number } & ({ r: number } | { hx: number; hz: number });

export interface PrefabDef {
  key: string;
  label: string;
  category: Category;
  icon: string;
  /** Fill the builders: solid geometry, emissive geometry and (actors only) tintable geometry. */
  build: (solid: GeoBuilder, glow: GeoBuilder, tint: GeoBuilder) => void;
  colliders?: LocalCollider[];
  /** Actors get their own animated Object3D instead of being instanced. */
  actor?: boolean;
  /** "water" anchors Y to the water plane (bridges). */
  anchor?: "ground" | "water";
  /** Walkable deck in local space. */
  deck?: { hx: number; hz: number; y: (localZ: number) => number };
  defaultColor?: string;
}

export interface PrefabGeometry {
  solid: THREE.BufferGeometry;
  glow: THREE.BufferGeometry | null;
  tint: THREE.BufferGeometry | null;
}

export const PALETTE = {
  marble: "#e6dfce",
  marbleShade: "#c9c1b0",
  gold: "#d8a63a",
  slate: "#34425e",
  terracotta: "#a0472c",
  thatch: "#b8913f",
  timber: "#43291a",
  wood: "#7a5230",
  plaster: "#e6d5ae",
  stone: "#9b9284",
  darkStone: "#6e675f",
  banner: "#8e1f33",
  leafGold: "#d59a1f",
  leafAmber: "#c4641a",
  leafGreen: "#2f6b2a",
  leafEmerald: "#1f7a45",
  pine: "#1f4a32",
  bark: "#4e3524",
  window: "#c5832c",
};
