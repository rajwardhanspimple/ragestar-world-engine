/**
 * @purpose Player progression: inventory, quest chain, side quests, achievements and save data.
 */

export interface SaveData {
  collected: string[];
  wallet: number;
  essence: number;
  draughts: number;
  relics: string[];
  stage: number;
  kills: number;
  visited: string[];
  achievements: string[];
  errandDone: boolean;
  jumps: number;
  walked: number;
}

export const freshSave = (): SaveData => ({
  collected: [], wallet: 0, essence: 0, draughts: 1, relics: [], stage: 0, kills: 0,
  visited: [], achievements: [], errandDone: false, jumps: 0, walked: 0,
});

const KEY = (seed: string) => `auric:save:${seed}`;

export function loadSave(seed: string): SaveData {
  try {
    const raw = localStorage.getItem(KEY(seed));
    if (raw) return { ...freshSave(), ...JSON.parse(raw) };
  } catch {
    /* storage unavailable or corrupt: start fresh */
  }
  return freshSave();
}

export function writeSave(seed: string, data: SaveData) {
  try {
    localStorage.setItem(KEY(seed), JSON.stringify(data));
  } catch {
    /* quota or privacy mode */
  }
}

export interface QuestStep {
  title: string;
  objective: (s: SaveData) => string;
  /** World position or NPC ref the compass should point to. */
  target?: { ref?: string; x?: number; z?: number };
  complete: (s: SaveData) => boolean;
}

export const SHARD_GOAL = 10;
export const KILL_GOAL = 5;

export const MAIN_QUEST: QuestStep[] = [
  { title: "A Warden's Welcome", objective: () => "Speak with Warden Elowen on the rise", target: { ref: "elowen" }, complete: () => false },
  { title: "Across the Lanternstone", objective: () => "Follow the Gilded Road to Tobin in Auremont Market", target: { ref: "tobin" }, complete: () => false },
  { title: "Scattered Light", objective: (s) => `Gather golden shards  ${Math.min(s.collected.length, SHARD_GOAL)} / ${SHARD_GOAL}`, complete: (s) => s.collected.length >= SHARD_GOAL },
  { title: "Hush the Hollow", objective: (s) => `Banish ashen wraiths  ${Math.min(s.kills, KILL_GOAL)} / ${KILL_GOAL}`, target: { x: -92, z: -28 }, complete: (s) => s.kills >= KILL_GOAL },
  { title: "The Spire of Dawn", objective: () => "Climb to Archivist Maelis beneath the Spire", target: { ref: "maelis" }, complete: () => false },
  { title: "Keeper of the Road", objective: () => "The road burns bright. Wander freely.", complete: () => false },
];

export const SIDE_QUESTS = [
  { title: "The Nine Watchers", text: "Visit the standing stones", done: (s: SaveData) => s.visited.includes("stones") },
  { title: "Song of the Grove", text: "Find the crystal grove", done: (s: SaveData) => s.visited.includes("grove") },
  { title: "Brannoc's Errand", text: "Bring Brannoc 3 wraith essence", done: (s: SaveData) => s.errandDone },
];

export const ACHIEVEMENTS: Array<{ id: string; name: string; text: string; test: (s: SaveData) => boolean }> = [
  { id: "steps", name: "First Steps", text: "Walk 50 paces", test: (s) => s.walked >= 50 },
  { id: "shard", name: "Golden Touch", text: "Collect a shard", test: (s) => s.collected.length >= 1 },
  { id: "dawn", name: "Dawnkeeper", text: "Collect 20 shards", test: (s) => s.collected.length >= 20 },
  { id: "banish", name: "First Banishment", text: "Defeat a wraith", test: (s) => s.kills >= 1 },
  { id: "bane", name: "Wraithbane", text: "Defeat 10 wraiths", test: (s) => s.kills >= 10 },
  { id: "bridge", name: "Lantern Crossing", text: "Cross the old bridge", test: (s) => s.visited.includes("bridge") },
  { id: "carto", name: "Cartographer", text: "Discover 7 landmarks", test: (s) => s.visited.length >= 7 },
  { id: "leap", name: "Featherfoot", text: "Jump 15 times", test: (s) => s.jumps >= 15 },
  { id: "friend", name: "Neighbourly", text: "Finish Brannoc's errand", test: (s) => s.errandDone },
  { id: "storm", name: "Sunfire", text: "Unleash Dawnburst", test: () => false },
  { id: "spire", name: "Spirebound", text: "Complete the Gilded Road", test: (s) => s.stage >= 5 },
];
