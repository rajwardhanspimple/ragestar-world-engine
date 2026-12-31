/**
 * @purpose Canonical data contracts shared by the engine, editor and runtime.
 */

export type Vec3 = [number, number, number];

export type Weather = "clear" | "mist" | "rain";

export interface EnvironmentState {
  /** Hours, 0–24. */
  time: number;
  weather: Weather;
  /** When true the clock advances during play. */
  dayCycle: boolean;
}

export interface SceneEntity {
  id: string;
  name: string;
  /** Prefab registry key, e.g. "house" or "npc". */
  prefab: string;
  /** Hierarchy folder. */
  group: string;
  /** x, height above the anchor surface, z — so terrain edits keep objects grounded. */
  position: Vec3;
  /** Euler rotation in degrees. */
  rotation: Vec3;
  scale: Vec3;
  /** Optional tint multiplied over the prefab colours. */
  color?: string;
  visible: boolean;
  locked: boolean;
  /** External reference (dialogue id for NPCs). */
  ref?: string;
}

/** Sparse terrain edits keyed by vertex index. */
export interface TerrainEdits {
  h: Record<string, number>;
  p: Record<string, number>;
}

export interface SceneDocument {
  schemaVersion: number;
  name: string;
  seed: string;
  env: EnvironmentState;
  entities: SceneEntity[];
  terrain: TerrainEdits;
}

/** Edits relative to the procedurally generated base scene. Used by share links and autosave. */
export interface SceneDiff {
  v: number;
  name?: string;
  seed: string;
  env: EnvironmentState;
  add: SceneEntity[];
  mod: SceneEntity[];
  del: string[];
  terrain: TerrainEdits;
}

export const WORLD_SIZE = 400;
export const TERRAIN_RES = 257;
export const WORLD_LIMIT = 185;
export const WATER_LEVEL = 2.2;
