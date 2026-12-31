/**
 * @purpose Play session: abilities, interaction, quests, pickups and HUD snapshot.
 */
import * as THREE from "three";
import type { AudioEngine, Input } from "../../engine/src";
import { LANDMARKS, SPAWN } from "../../world/src";
import type { GameWorld } from "../../world/src";
import { Player } from "./player";
import { WraithSystem } from "./ai";
import { Effects } from "./effects";
import { ACHIEVEMENTS, freshSave, loadSave, MAIN_QUEST, SIDE_QUESTS, writeSave } from "./progress";
import type { SaveData } from "./progress";
import { dialogueNode, restNode } from "./dialogue";
import type { DialogueAction, DialogueOption } from "./dialogue";

export interface Toast {
  kind: "info" | "quest" | "achievement" | "area";
  title: string;
  text?: string;
}

export const COOLDOWNS = { attack: 0.42, dash: 0.9, heal: 6, ultimate: 14 };
export type Ability = keyof typeof COOLDOWNS;
const HEAL_COST = 30;
const ULT_COST = 60;

export class GameSession {
  readonly player: Player;
  readonly wraiths: WraithSystem;
  readonly effects = new Effects();
  readonly group = new THREE.Group();
  save: SaveData;
  cooldown: Record<Ability, number> = { attack: 0, dash: 0, heal: 0, ultimate: 0 };
  talking: { id: string; ref: string; name: string; node: string } | null = null;
  prompt: string | null = null;
  flash = 0;
  hurt = 0;
  private nearest: { id: string; ref: string; name: string } | null = null;
  private saveTimer = 0;
  private area = "";
  private pendingHit = -1;
  private sinceHurt = 99;
  private seed: string;

  constructor(private world: GameWorld, private input: Input, private audio: AudioEngine, private onToast: (t: Toast) => void) {
    this.player = new Player(world);
    this.wraiths = new WraithSystem(world);
    this.seed = world.store.doc.seed;
    this.save = loadSave(this.seed);
    this.group.add(this.player.root, this.effects.group, this.wraiths.bars);
    this.group.visible = false;
    this.player.teleport(SPAWN.x, SPAWN.z);
  }

  /** Enter play mode. Scene state is never mutated; only live Object3Ds move. */
  enter(at?: { x: number; z: number }) {
    if (this.world.store.doc.seed !== this.seed) {
      this.seed = this.world.store.doc.seed;
      this.save = loadSave(this.seed);
      this.player.teleport(SPAWN.x, SPAWN.z);
    }
    this.world.prepareForPlay();
    if (at) this.player.teleport(at.x, at.z);
    else this.player.teleport(this.player.position.x, this.player.position.z, this.player.heading);
    this.wraiths.reset();
    this.group.visible = true;
    this.hideCollected();
  }

  exit() {
    this.group.visible = false;
    this.talking = null;
    this.effects.clear();
    this.persist();
    this.world.entities.sync(this.world.store.doc.entities);
  }

  newGame() {
    this.save = freshSave();
    this.persist();
    Object.assign(this.player, { hp: 100, mana: 100, stamina: 100 });
    this.player.teleport(SPAWN.x, SPAWN.z);
    this.world.entities.sync(this.world.store.doc.entities);
    this.wraiths.reset();
    this.hideCollected();
    this.talking = null;
  }

  persist() {
    writeSave(this.seed, this.save);
  }

  private hideCollected() {
    const got = new Set(this.save.collected);
    this.world.entities.actors.forEach((a, id) => {
      if (a.userData.prefab === "shard" && got.has(id)) a.visible = false;
    });
  }

  private unlock(id: string) {
    if (this.save.achievements.includes(id)) return;
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (!a) return;
    this.save.achievements.push(id);
    this.onToast({ kind: "achievement", title: a.name, text: a.text });
    this.audio.play("quest");
  }

  private advance() {
    const done = MAIN_QUEST[this.save.stage];
    this.save.stage = Math.min(MAIN_QUEST.length - 1, this.save.stage + 1);
    this.onToast({ kind: "quest", title: `${done.title} — complete`, text: `New: ${MAIN_QUEST[this.save.stage].title}` });
    this.audio.play("quest");
    this.persist();
  }

  use(ability: Ability) {
    const p = this.player;
    if (this.cooldown[ability] > 0 || p.hp <= 0 || this.talking) return;
    if (ability === "attack") {
      p.attackTime = 0.34;
      this.pendingHit = 0.12;
      this.audio.play("swing");
    } else if (ability === "dash") {
      if (!p.dash()) return;
      this.effects.ring(p.position, 2.2, "#8fd8ff", 0.35);
      this.audio.play("dash");
    } else if (ability === "heal") {
      if (p.mana < HEAL_COST || p.hp >= 100) return this.onToast({ kind: "info", title: p.hp >= 100 ? "Already at full vigour" : "Not enough spirit" });
      p.mana -= HEAL_COST;
      p.hp = Math.min(100, p.hp + 38);
      this.effects.ring(p.position, 3, "#8dffb0", 0.8);
      this.effects.burst(p.position.clone().setY(p.position.y + 1), "#8dffb0", 30, 4);
      this.effects.text(p.position, "+38", "#9dffbb");
      this.audio.play("heal");
    } else {
      if (p.mana < ULT_COST) return this.onToast({ kind: "info", title: "Dawnburst needs 60 spirit" });
      p.mana -= ULT_COST;
      this.flash = 0.4;
      this.effects.ring(p.position, 14, "#ffd25a", 0.9);
      this.effects.ring(p.position, 9, "#fff0b0", 0.7);
      this.effects.pillar(p.position, "#ffbe3c");
      this.effects.burst(p.position.clone().setY(p.position.y + 1), "#ffd25a", 80, 11);
      this.wraiths.strike(p.position, 13, 95, null, this.onHit);
      this.audio.play("ultimate");
      this.unlock("storm");
    }
    this.cooldown[ability] = COOLDOWNS[ability];
  }

  drink() {
    if (this.save.draughts <= 0) return this.onToast({ kind: "info", title: "No draughts left", text: "Tobin sells them in the market." });
    if (this.player.hp >= 100) return this.onToast({ kind: "info", title: "Already at full vigour" });
    this.save.draughts--;
    this.player.hp = Math.min(100, this.player.hp + 55);
    this.effects.text(this.player.position, "+55", "#9dffbb");
    this.audio.play("heal");
    this.persist();
  }

  private onHit = (at: THREE.Vector3, dmg: number, killed: boolean) => {
    this.effects.text(at, String(dmg), "#ffd76a");
    this.effects.burst(at.clone().setY(at.y + 1.5), killed ? "#b47aff" : "#ffcf6a", killed ? 50 : 12, killed ? 8 : 5);
    this.audio.play("hit");
    if (killed) {
      this.save.kills++;
      this.save.essence++;
      this.player.mana = Math.min(100, this.player.mana + 18);
      this.effects.ring(at, 3, "#a070ff", 0.6);
      this.onToast({ kind: "info", title: "Wraith banished", text: "+1 essence" });
    }
  };

  interact() {
    if (this.talking) {
      this.talking = null;
      return;
    }
    if (!this.nearest) return;
    this.talking = { ...this.nearest, node: "start" };
    const obj = this.world.entities.actors.get(this.nearest.id);
    if (obj) {
      obj.rotation.y = Math.atan2(this.player.position.x - obj.position.x, this.player.position.z - obj.position.z);
      this.player.heading = obj.rotation.y + Math.PI;
    }
    this.audio.play("ui");
  }

  dialogue() {
    if (!this.talking) return null;
    const node = this.talking.node === "rest" ? restNode() : dialogueNode(this.talking.ref, this.talking.node, this.save);
    return { speaker: this.talking.name, ...node };
  }

  choose(option: DialogueOption) {
    if (!this.talking) return;
    this.audio.play("ui");
    if (option.action) this.act(option.action);
    if (option.next && this.talking) this.talking.node = option.next;
    else this.talking = null;
    this.persist();
  }

  private act(action: DialogueAction) {
    const s = this.save;
    if (action === "advance") this.advance();
    else if (action === "buy" && s.wallet >= 3) {
      s.wallet -= 3;
      s.draughts++;
      this.onToast({ kind: "info", title: "Sunleaf Draught acquired" });
    } else if (action === "errand" && s.essence >= 3 && !s.errandDone) {
      s.essence -= 3;
      s.draughts += 3;
      s.errandDone = true;
      this.onToast({ kind: "quest", title: "Brannoc's Errand — complete", text: "+3 Sunleaf Draughts" });
      this.audio.play("quest");
    } else if (action === "rest") {
      this.player.hp = this.player.mana = this.player.stamina = 100;
    }
  }

  update(dt: number, elapsed: number, paused: boolean) {
    const p = this.player;
    const input = this.input;
    if (paused) return;
    const alive = p.hp > 0;
    if (input.consume("KeyE")) this.interact();
    if (input.consume("KeyJ") || input.consume("Mouse0")) this.use("attack");
    if (input.consume("KeyQ")) this.use("dash");
    if (input.consume("KeyR")) this.use("heal");
    if (input.consume("KeyF")) this.use("ultimate");
    if (input.consume("KeyH")) this.drink();

    for (const k of Object.keys(this.cooldown) as Ability[]) this.cooldown[k] = Math.max(0, this.cooldown[k] - dt);
    const { walked, jumped } = p.update(dt, elapsed, input, alive && !this.talking);
    this.save.walked += walked;
    if (jumped) {
      this.save.jumps++;
      this.audio.play("jump");
    }

    if (this.pendingHit >= 0) {
      this.pendingHit -= dt;
      if (this.pendingHit < 0) {
        this.effects.slash(p.position, p.heading);
        this.wraiths.strike(p.position, 3.6, 23, p.heading, this.onHit);
      }
    }

    const damage = this.talking ? 0 : this.wraiths.update(dt, p.position, alive, this.world.atmosphere.night);
    this.sinceHurt += dt;
    if (damage && p.dashTime <= 0 && alive) {
      p.hp = Math.max(0, p.hp - damage);
      this.sinceHurt = 0;
      this.hurt = 0.7;
      this.effects.text(p.position, `-${damage}`, "#ff7a86");
      this.audio.play("hurt");
      if (p.hp <= 0) {
        this.audio.play("die");
        this.onToast({ kind: "area", title: "You have fallen", text: "The road carries you back…" });
        this.saveTimer = -1;
      }
    }
    if (p.hp <= 0) {
      this.saveTimer -= dt;
      if (this.saveTimer < -4) {
        p.hp = p.mana = p.stamina = 100;
        p.teleport(SPAWN.x, SPAWN.z);
        this.wraiths.reset();
        this.saveTimer = 0;
      }
    } else {
      p.mana = Math.min(100, p.mana + 3 * dt);
      if (this.sinceHurt > 6) p.hp = Math.min(100, p.hp + 1.5 * dt);
    }

    // pickups and nearby NPCs
    this.nearest = null;
    let best = 3.6;
    const entities = this.world.store.doc.entities;
    for (const e of entities) {
      if (!e.visible || (e.prefab !== "shard" && e.prefab !== "npc")) continue;
      const d = Math.hypot(e.position[0] - p.position.x, e.position[2] - p.position.z);
      if (e.prefab === "npc" && d < best) {
        best = d;
        this.nearest = { id: e.id, ref: e.ref ?? "", name: e.name };
      } else if (e.prefab === "shard" && d < 1.7 && !this.save.collected.includes(e.id)) {
        this.save.collected.push(e.id);
        this.save.wallet++;
        const obj = this.world.entities.actors.get(e.id);
        if (obj) {
          obj.visible = false;
          this.effects.burst(obj.position.clone().setY(obj.position.y + 1), "#ffd25a", 26, 5);
          this.effects.text(obj.position, "+1 shard", "#ffdd7a");
        }
        this.audio.play("shard");
      }
    }
    this.prompt = this.nearest && !this.talking ? `Speak with ${this.nearest.name}` : null;

    // landmarks
    const here = LANDMARKS.find((l) => Math.hypot(l.x - p.position.x, l.z - p.position.z) < l.r);
    if (here && here.id !== this.area) {
      this.area = here.id;
      const fresh = !this.save.visited.includes(here.id);
      if (fresh) this.save.visited.push(here.id);
      this.onToast({ kind: "area", title: here.name, text: fresh ? "Discovered" : undefined });
    } else if (!here) this.area = "";

    if (MAIN_QUEST[this.save.stage].complete(this.save)) this.advance();
    for (const a of ACHIEVEMENTS) if (a.test(this.save)) this.unlock(a.id);

    this.effects.update(dt);
    this.flash = Math.max(0, this.flash - dt * 1.8);
    this.hurt = Math.max(0, this.hurt - dt * 1.6);
    if (p.hp > 0) {
      this.saveTimer += dt;
      if (this.saveTimer > 3) {
        this.saveTimer = 0;
        this.persist();
      }
    }
  }

  /** Position the compass should guide toward. */
  objectiveTarget(): { x: number; z: number } | null {
    const step = MAIN_QUEST[this.save.stage];
    if (this.save.stage === 2) {
      let best: { x: number; z: number } | null = null;
      let dist = Infinity;
      for (const e of this.world.store.doc.entities) {
        if (e.prefab !== "shard" || !e.visible || this.save.collected.includes(e.id)) continue;
        const d = Math.hypot(e.position[0] - this.player.position.x, e.position[2] - this.player.position.z);
        if (d < dist) {
          dist = d;
          best = { x: e.position[0], z: e.position[2] };
        }
      }
      return best;
    }
    if (step.target?.ref) {
      const npc = this.world.store.doc.entities.find((e) => e.ref === step.target!.ref);
      return npc ? { x: npc.position[0], z: npc.position[2] } : null;
    }
    return step.target?.x !== undefined ? { x: step.target.x, z: step.target.z! } : null;
  }

  quests() {
    const step = MAIN_QUEST[this.save.stage];
    return {
      title: step.title,
      objective: step.objective(this.save),
      side: SIDE_QUESTS.map((q) => ({ title: q.title, text: q.text, done: q.done(this.save) })),
    };
  }
}
