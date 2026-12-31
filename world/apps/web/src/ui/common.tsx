/**
 * @purpose Shared UI primitives: channel hooks, modal, clipboard, downloads and a tiny Markdown view.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

export function useChannel(ch: { subscribe: (fn: () => void) => () => void; get: () => number }) {
  return useSyncExternalStore(ch.subscribe, ch.get);
}

export function download(name: string, content: string | Uint8Array, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([content as BlobPart], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

export function CopyButton({ text, label = "Copy", className = "btn" }: { text: () => string; label?: string; className?: string }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      className={className}
      onClick={async () => {
        setState((await copyText(text())) ? "ok" : "fail");
        timer.current = window.setTimeout(() => setState("idle"), 1800);
      }}
    >
      {state === "ok" ? "✓ Copied" : state === "fail" ? "Copy blocked" : label}
    </button>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`panel rise flex max-h-[92vh] w-full flex-col outline-none ${wide ? "max-w-3xl" : "max-w-lg"}`}>
        <div className="flex items-center justify-between border-b border-gold/25 px-5 py-3">
          <h2 className="font-display text-lg tracking-wide text-gold-bright">{title}</h2>
          <button className="btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="scroll min-h-0 px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("`") ? <code key={i}>{part.slice(1, -1)}</code> : part.startsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
  );
}

export function Markdown({ source }: { source: string }) {
  const lines = source.split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith("```")) {
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i].startsWith("```"); i++) code.push(lines[i]);
      out.push(<pre key={i}><code>{code.join("\n")}</code></pre>);
    } else if (line.startsWith("### ")) out.push(<h3 key={i}>{inline(line.slice(4))}</h3>);
    else if (line.startsWith("## ")) out.push(<h2 key={i}>{inline(line.slice(3))}</h2>);
    else if (line.startsWith("# ")) out.push(<h1 key={i}>{inline(line.slice(2))}</h1>);
    else if (line.startsWith("- ")) {
      const items: ReactNode[] = [];
      for (; i < lines.length && lines[i].startsWith("- "); i++) items.push(<li key={i}>{inline(lines[i].slice(2))}</li>);
      i--;
      out.push(<ul key={`u${i}`}>{items}</ul>);
    } else if (line.trim()) out.push(<p key={i}>{inline(line)}</p>);
    i++;
  }
  return <div className="md">{out}</div>;
}
