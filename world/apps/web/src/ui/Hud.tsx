/**
 * @purpose In-game HUD: vitals, compass, quest tracker, abilities, dialogue, pause and touch controls.
 */
import { useEffect, useRef, useState } from "react";
import { COOLDOWNS } from "../../../../packages/runtime/src";
import type { Ability } from "../../../../packages/runtime/src";
import { LANDMARKS } from "../../../../packages/world/src";
import type { Studio } from "../studio";
import type { ModalName } from "./TopBar";
import { useChannel } from "./common";
import { Minimap } from "./Minimap";

function Bar({ value, label, from, to }: { value: number; label: string; from: string; to: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-14 text-right font-display text-[10px] tracking-widest text-parch/80">{label}</span>
      <div className="h-2.5 w-32 overflow-hidden rounded-full border border-gold/40 bg-black/50 sm:w-52" role="meter" aria-label={label} aria-valuenow={Math.round(value)}>
        <div className="h-full transition-[width] duration-150" style={{ width: `${value}%`, background: `linear-gradient(90deg, ${from}, ${to})` }} />
      </div>
    </div>
  );
}

function Compass({ studio }: { studio: Studio }) {
  const { player } = studio.session;
  const heading = (-player.camYaw * 180) / Math.PI;
  const bearing = (x: number, z: number) => (Math.atan2(x - player.position.x, -(z - player.position.z)) * 180) / Math.PI;
  const place = (deg: number) => {
    const d = ((((deg - heading) % 360) + 540) % 360) - 180;
    return Math.abs(d) > 80 ? null : 50 + (d / 80) * 50;
  };
  const marks = [["N", 0], ["NE", 45], ["E", 90], ["SE", 135], ["S", 180], ["SW", 225], ["W", 270], ["NW", 315]] as const;
  const target = studio.session.objectiveTarget();
  const targetLeft = target ? place(bearing(target.x, target.z)) : null;
  const dist = target ? Math.round(Math.hypot(target.x - player.position.x, target.z - player.position.z)) : 0;
  const tx = target ? ((((bearing(target.x, target.z) - heading) % 360) + 540) % 360) - 180 : 0;
  return (
    <div className="panel relative h-11 w-[min(380px,44vw)] overflow-hidden" aria-label="Compass">
      {marks.map(([l, d]) => {
        const left = place(d);
        return left === null ? null : (
          <span key={l} className={`absolute top-1 -translate-x-1/2 font-display ${l.length === 1 ? "text-sm text-gold-bright" : "text-[10px] text-parch/55"}`} style={{ left: `${left}%` }}>{l}</span>
        );
      })}
      {LANDMARKS.map((l) => {
        const left = place(bearing(l.x, l.z));
        return left === null ? null : <span key={l.id} title={l.name} className="absolute bottom-1.5 h-1.5 w-1.5 -translate-x-1/2 rotate-45" style={{ left: `${left}%`, background: l.color }} />;
      })}
      {target && (
        <span className="absolute bottom-0 -translate-x-1/2 whitespace-nowrap text-[11px] font-bold text-[#fff2b0]" style={{ left: `${targetLeft ?? (tx < 0 ? 6 : 94)}%` }}>
          {targetLeft === null && tx < 0 ? "◀ " : "◆ "}{dist}m{targetLeft === null && tx > 0 ? " ▶" : ""}
        </span>
      )}
      <span className="absolute left-1/2 top-0 h-2 w-px bg-gold-bright" />
    </div>
  );
}

const ABILITIES: Array<{ id: Ability; name: string; key: string; icon: string; cost?: number }> = [
  { id: "attack", name: "Strike", key: "J", icon: "⚔️" },
  { id: "dash", name: "Dash", key: "Q", icon: "💨" },
  { id: "heal", name: "Mend", key: "R", icon: "✚", cost: 30 },
  { id: "ultimate", name: "Dawnburst", key: "F", icon: "☀️", cost: 60 },
];

function Abilities({ studio }: { studio: Studio }) {
  const s = studio.session;
  return (
    <div className="pointer-events-auto flex gap-1.5 sm:gap-2" onMouseDown={(e) => e.preventDefault()}>
      {ABILITIES.map((a) => {
        const cd = s.cooldown[a.id];
        const poor = a.cost !== undefined && s.player.mana < a.cost;
        return (
          <button key={a.id} onClick={() => s.use(a.id)} title={`${a.name} (${a.key}${a.id === "attack" ? " or click" : ""})${a.cost ? ` · ${a.cost} spirit` : ""}`} className={`panel relative h-14 w-14 overflow-hidden text-xl transition hover:-translate-y-1 sm:h-16 sm:w-16 ${a.id === "ultimate" && !poor && cd === 0 ? "pulse-gold" : ""}`}>
            <span className={poor ? "opacity-35 grayscale" : ""}>{a.icon}</span>
            <span className="absolute bottom-0 left-0 right-0 bg-black/55 font-display text-[9px] tracking-wider text-parch">{a.name}</span>
            <span className="kbd absolute right-0.5 top-0.5">{a.key}</span>
            {cd > 0 && <span className="absolute inset-x-0 bottom-0 bg-black/70" style={{ height: `${(cd / COOLDOWNS[a.id]) * 100}%` }} />}
            {cd > 1 && <span className="absolute inset-0 flex items-center justify-center font-display text-base text-white">{Math.ceil(cd)}</span>}
          </button>
        );
      })}
      <button onClick={() => s.drink()} title="Sunleaf Draught (H)" className="panel relative h-14 w-14 text-xl transition hover:-translate-y-1 sm:h-16 sm:w-16">
        🧪
        <span className="kbd absolute right-0.5 top-0.5">H</span>
        <span className="absolute bottom-0 left-0 right-0 bg-black/55 font-display text-[10px] text-parch">× {s.save.draughts}</span>
      </button>
    </div>
  );
}

function Stick({ studio }: { studio: Studio }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const move = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
    let y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const len = Math.max(1, Math.hypot(x, y));
    x /= len;
    y /= len;
    studio.input.stickX = x;
    studio.input.stickY = y;
    setKnob({ x, y });
  };
  const end = () => {
    studio.input.stickX = studio.input.stickY = 0;
    setKnob({ x: 0, y: 0 });
  };
  return (
    <div className="pointer-events-auto absolute bottom-24 left-4 h-28 w-28 touch-none rounded-full border border-gold/50 bg-black/30" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={(e) => e.buttons && move(e)} onPointerUp={end} onPointerCancel={end}>
      <div className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full bg-gold/70" style={{ transform: `translate(calc(-50% + ${knob.x * 34}px), calc(-50% + ${knob.y * 34}px))` }} />
    </div>
  );
}

export function Hud({ studio, open, exit }: { studio: Studio; open: (m: ModalName) => void; exit: () => void }) {
  useChannel(studio.ui);
  useChannel(studio.frame);
  const s = studio.session;
  const p = s.player;
  const quest = s.quests();
  const talk = s.dialogue();
  const [touch] = useState(() => window.matchMedia?.("(pointer: coarse)").matches);
  const banner = studio.toasts.filter((t) => t.kind === "area").slice(-1)[0];
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus();
  }, [talk?.text]);

  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none">
      <div className="absolute left-3 top-[68px] space-y-1.5 [text-shadow:0_1px_4px_#000]">
        <Bar label="VIGOUR" value={p.hp} from="#8f1f36" to="#ff6a72" />
        <Bar label="STAMINA" value={p.stamina} from="#3c7a28" to="#b6e060" />
        <Bar label="SPIRIT" value={p.mana} from="#2b4f9e" to="#73d0ff" />
        <p className="pl-16 text-sm font-bold text-gold-bright">🔶 {s.save.wallet} · 👻 {s.save.essence}</p>
      </div>

      <div className="absolute left-1/2 top-[66px] hidden -translate-x-1/2 md:block">
        <Compass studio={studio} />
      </div>

      <div className="absolute right-3 top-[68px] flex flex-col items-end gap-2 max-sm:left-3 max-sm:right-auto max-sm:top-[150px] max-sm:items-start">
        <div className="hidden sm:block"><Minimap studio={studio} size={164} /></div>
        <div className="panel w-52 px-3 py-2 sm:w-64" aria-label="Quest tracker">
          <p className="eyebrow">Current quest</p>
          <p className="font-display text-sm text-gold-bright">{quest.title}</p>
          <p className="text-[15px] leading-snug">{quest.objective}</p>
          <ul className="mt-1.5 hidden border-t border-gold/20 pt-1 text-sm text-parch/70 sm:block">
            {quest.side.map((q) => (
              <li key={q.title} className={q.done ? "text-[#a9d67a] line-through" : ""} title={q.text}>{q.done ? "✓" : "◇"} {q.title}</li>
            ))}
          </ul>
        </div>
      </div>

      {banner && (
        <div key={banner.id} className="area-banner absolute inset-x-0 top-[22%] text-center">
          <p className="gold-text font-display text-3xl sm:text-4xl">{banner.title}</p>
          {banner.text && <p className="text-lg italic [text-shadow:0_2px_8px_#000]">{banner.text}</p>}
        </div>
      )}

      {s.prompt && (
        <button className="btn btn-gold pointer-events-auto absolute bottom-32 left-1/2 -translate-x-1/2" onClick={() => s.interact()}>
          <span className="kbd !border-black/40 !text-black">E</span> {s.prompt}
        </button>
      )}

      {talk && (
        <div className="panel rise pointer-events-auto absolute inset-x-0 bottom-4 z-20 mx-auto w-[min(680px,94vw)] p-4">
          <p className="font-display text-lg text-gold-bright">{talk.speaker}</p>
          <p className="my-2 text-lg leading-snug">{talk.text}</p>
          <div className="flex flex-col items-start gap-1.5">
            {talk.options.map((o, i) => (
              <button key={o.label} ref={i === 0 ? first : undefined} className="btn w-full !justify-start !whitespace-normal text-left" onClick={() => { s.choose(o); studio.frame.emit(); }}>
                ❖ {o.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {!talk && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2">
          <Abilities studio={studio} />
        </div>
      )}

      <div className="pointer-events-auto absolute bottom-3 right-3 flex flex-col items-end gap-1.5 max-md:bottom-24">
        <button className="btn" aria-label="Satchel" onClick={() => open("inventory")}>🎒 <span className="hidden sm:inline">Satchel</span> <span className="kbd hidden sm:inline">I</span></button>
        <button
          className="btn capitalize"
          title="Change the weather"
          onClick={(e) => {
            const order = ["clear", "mist", "rain"] as const;
            studio.setEnv({ weather: order[(order.indexOf(studio.store.doc.env.weather) + 1) % order.length] });
            e.currentTarget.blur();
          }}
        >
          {{ clear: "🌤", mist: "🌫", rain: "🌧" }[studio.store.doc.env.weather]} <span className="hidden sm:inline">{studio.store.doc.env.weather}</span>
        </button>
        <button className="btn hidden sm:inline-flex" onClick={() => studio.input.toggleLock()}>🖱 Mouse-look <span className="kbd">P</span></button>
        <button className="btn" aria-label="Pause" onClick={() => studio.setPaused(true)}>⏸ <span className="hidden sm:inline">Pause</span> <span className="kbd hidden sm:inline">Esc</span></button>
      </div>

      {touch && !talk && (
        <>
          <Stick studio={studio} />
          <button className="btn pointer-events-auto absolute bottom-48 right-4 !h-14 !w-14 !rounded-full" onClick={() => studio.input.tap("Space")}>Jump</button>
        </>
      )}

      {p.hp <= 0 && <div className="absolute inset-0 flex items-center justify-center bg-black/60 font-display text-3xl text-[#ff8b95]">You have fallen…</div>}

      {studio.paused && (
        <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-black/55">
          <div className="panel rise flex w-72 flex-col gap-2 p-5 text-center">
            <h2 className="gold-text font-display text-2xl">Paused</h2>
            <button className="btn btn-gold" onClick={() => studio.setPaused(false)}>Resume</button>
            <button className="btn" onClick={() => open("settings")}>Settings</button>
            <button className="btn" onClick={() => open("inventory")}>Satchel &amp; Achievements</button>
            <button className="btn" onClick={() => { s.newGame(); studio.setPaused(false); }}>Restart journey</button>
            <button className="btn" onClick={exit}>Return to title</button>
          </div>
        </div>
      )}
    </div>
  );
}
