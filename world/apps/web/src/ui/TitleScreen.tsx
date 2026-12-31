/**
 * @purpose Cinematic title overlay over the live golden-hour vista.
 */
import type { Mode, Studio } from "../studio";
import type { ModalName } from "./TopBar";
import { useChannel } from "./common";

export function TitleScreen({ studio, setMode, open }: { studio: Studio; setMode: (m: Mode) => void; open: (m: ModalName) => void }) {
  useChannel(studio.ui);
  const hasProgress = studio.session.save.stage > 0 || studio.session.save.collected.length > 0;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between px-4 pb-5 pt-[72px]">
      <div className="rise text-center">
        <p className="eyebrow !text-gold-bright drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">Chapter I · The Gilded Highlands</p>
        <h1 className="gold-text font-display text-[clamp(2.3rem,6vw,4.6rem)] font-bold leading-[1.05] tracking-[0.08em]">THE AURIC ROAD</h1>
        <p className="mx-auto max-w-xl font-serif text-[clamp(1rem,2vw,1.35rem)] italic text-parch [text-shadow:0_2px_10px_rgba(20,8,0,0.95)]">
          Where the sun-forged road still remembers the way to the Spire of Dawn.
        </p>
      </div>
      <div className="rise flex flex-col items-center gap-3" style={{ animationDelay: "0.25s" }}>
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 [&>.btn:not(.btn-gold)]:bg-ink/65 [&>.btn:not(.btn-gold)]:backdrop-blur-md">
          <button className="btn btn-gold pulse-gold !px-8 !py-3 text-base" onClick={() => setMode("play")}>
            {hasProgress ? "Continue Journey" : "Enter the Realm"}
          </button>
          {hasProgress && (
            <button className="btn !py-3" onClick={() => { studio.session.newGame(); setMode("play"); }}>New Journey</button>
          )}
          <button className="btn !px-5 !py-3" onClick={() => setMode("editor")}>Open World Editor</button>
          <button className="btn !py-3" onClick={() => setMode("architecture")}>Architecture</button>
          <button className="btn !py-3" onClick={() => setMode("plan")}>Merge Plan</button>
          <button className="btn !py-3" onClick={() => open("share")}>Seed &amp; Share</button>
        </div>
        <p className="text-center text-sm text-parch/85 [text-shadow:0_1px_6px_#000]">
          Seed <span className="font-mono text-gold-bright">{studio.store.doc.seed}</span> · <span className="kbd">Tab</span> world ⇄ editor · <span className="kbd">?</span> shortcuts
        </p>
      </div>
    </div>
  );
}
