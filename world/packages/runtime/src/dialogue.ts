/**
 * @purpose Branching conversations for named NPCs, driven by progression state.
 */
import type { SaveData } from "./progress";

export type DialogueAction = "advance" | "buy" | "errand" | "rest";

export interface DialogueOption {
  label: string;
  next?: string;
  action?: DialogueAction;
}

export interface DialogueNode {
  text: string;
  options: DialogueOption[];
}

const bye: DialogueOption = { label: "Farewell." };

export function dialogueNode(ref: string, id: string, s: SaveData): DialogueNode {
  switch (ref) {
    case "elowen":
      if (id === "road") return { text: "Our forebears paved it with sun-forged stone. While the shards sleep scattered, its light thins — and the Ashen creep closer.", options: [{ label: "I will gather them.", next: "start" }, bye] };
      if (id === "how") return { text: "Strike with a click or J. Q to dash from harm, R to mend, and when your spirit is full, F calls the Dawnburst. Shift to run, Space to leap.", options: [{ label: "Understood.", next: "start" }] };
      return s.stage === 0
        ? { text: "Well met, wayfarer. You stand on the Gilded Road as the sun leans west. Will you walk it to Auremont? Tobin in the market has need of you.", options: [{ label: "I will. (Accept quest)", action: "advance" }, { label: "Why does the road glow?", next: "road" }, { label: "How do I defend myself?", next: "how" }] }
        : { text: "The road knows your step now. Keep to its light when the wraiths stir.", options: [{ label: "How do I fight again?", next: "how" }, { label: "Why does the road glow?", next: "road" }, bye] };
    case "tobin":
      if (id === "bought") return { text: "Sunleaf, brewed this very morn. Drink it with H when your wounds run deep.", options: [{ label: "More, please.", action: "buy", next: "bought" }, bye] };
      if (id === "poor") return { text: "Ah — three shards a flask, friend. Even I must eat.", options: [bye] };
      return {
        text: s.stage === 1
          ? "Elowen sent you? Good. The Spire's lamp is guttering. Gather ten golden shards — they lie along the road and in the old places."
          : s.stage < 1
            ? "Fine wares! Though you look as if the Warden hasn't had her word with you yet."
            : "Welcome back to the finest stall under the Spire. What'll it be?",
        options: [
          ...(s.stage === 1 ? [{ label: "I'll find them. (Accept quest)", action: "advance" as const }] : []),
          { label: `Buy a Sunleaf Draught (3 shards · you hold ${s.wallet})`, action: "buy", next: s.wallet >= 3 ? "bought" : "poor" },
          bye,
        ],
      };
    case "brannoc":
      if (id === "thanks") return { text: "Three essences! The wheat will sleep easy tonight. Take these draughts, and my thanks.", options: [bye] };
      if (s.errandDone) return { text: "Never seen the fields so quiet. Bless you.", options: [bye] };
      return {
        text: "Them wraiths sour my wheat. Bring me three of their essences and I'll see you stocked.",
        options: s.essence >= 3 ? [{ label: "Here — three essences.", action: "errand", next: "thanks" }, bye] : [{ label: `I'll see to it. (${s.essence}/3)` }],
      };
    case "maelis":
      if (id === "lit") return { text: "Look up. The lamp of the Spire wakes, and the whole Highland turns gold. You are Keeper of the Road now.", options: [{ label: "It is beautiful.", action: "rest" }] };
      if (s.stage === 4) return { text: "The shards sing in your satchel and the hollow is hushed. Lay your hand upon the stone, and let the Spire remember its flame.", options: [{ label: "Kindle the Spire. (Complete quest)", action: "advance", next: "lit" }] };
      return { text: s.stage >= 5 ? "The flame holds. Songs will be made of this." : "I keep the histories of the Spire. Return when the light is gathered and the wraiths are quieted.", options: [bye] };
    case "osric":
      return { text: "Sunward Gate stands open till the last lantern fails. Mind the wraiths in the western ruins and by the grove.", options: [{ label: "Any place to rest?", next: "rest" }, bye] };
    default:
      return { text: "May the road rise gold before you.", options: [bye] };
  }
}

export function restNode(): DialogueNode {
  return { text: "Sit by the gate fire a spell.", options: [{ label: "Rest until restored.", action: "rest" }, bye] };
}
