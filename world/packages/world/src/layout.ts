/**
 * @purpose Authored geography of the realm: the Gilded Road, the Aurelle river and named landmarks.
 */
import { smoothLine } from "../../shared/src";
import type { Point2 } from "../../shared/src";

export const ROAD = smoothLine(
  [[18, 196], [14, 156], [-4, 126], [2, 100], [0, 74], [0, 55], [0, 36], [5, 18], [0, 2], [0, -8], [0, -45], [0, -82], [7, -96], [10, -109]],
  10,
);
export const RIVER = smoothLine(
  [[-205, 30], [-150, 46], [-95, 72], [-48, 62], [0, 55], [44, 49], [90, 64], [134, 84], [170, 76], [205, 90]],
  10,
);
export const STREAM = smoothLine([[66, -78], [74, -52], [62, -20], [70, 18], [92, 46], [96, 66]], 10);

/** Waterfall runs from the mesa lip down to the plunge pool. */
export const FALL = { top: [86, -99] as Point2, bottom: [66, -78] as Point2 };
export const TOWN = { x: 0, z: -45, r: 40 };
export const SPIRE = { x: 10, z: -124 };
export const MESA = { x: 99, z: -113 };
export const SPAWN = { x: 2.5, z: 108 };
export const BRIDGE = { x: 0, z: 55 };

export interface Landmark {
  id: string;
  name: string;
  x: number;
  z: number;
  r: number;
  color: string;
}

export const LANDMARKS: Landmark[] = [
  { id: "vale", name: "Wayfarer's Rise", x: 2, z: 108, r: 18, color: "#e8c873" },
  { id: "bridge", name: "Lanternstone Bridge", x: 0, z: 55, r: 17, color: "#cfd6e0" },
  { id: "town", name: "Auremont Market", x: 0, z: -45, r: 40, color: "#f0a860" },
  { id: "spire", name: "Spire of Dawn", x: 10, z: -110, r: 22, color: "#ffe28a" },
  { id: "ruins", name: "Ithrennel Ruins", x: -92, z: -28, r: 30, color: "#dfe8e2" },
  { id: "grove", name: "Singing Crystal Grove", x: 128, z: -8, r: 28, color: "#8fe3ff" },
  { id: "stones", name: "The Nine Watchers", x: -76, z: 112, r: 20, color: "#b9a6ff" },
  { id: "farm", name: "Honeyfield Farms", x: 66, z: 116, r: 30, color: "#c9d86a" },
  { id: "falls", name: "Veilmist Falls", x: 68, z: -78, r: 20, color: "#9fd8ff" },
];
