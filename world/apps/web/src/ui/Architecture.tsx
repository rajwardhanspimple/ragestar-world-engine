/**
 * @purpose Architecture workspace: file explorer, dependency graph, data flow, conventions and downloads.
 */
import { useMemo, useState } from "react";
import { SCENE_JSON_SCHEMA } from "../../../../packages/shared/src";
import { manifestJson, moduleEdges, moduleOf, REPO, repoFile, repoZip } from "../repo/repo";
import type { RepoFile } from "../repo/repo";
import { CopyButton, download, Markdown } from "./common";

interface Node {
  name: string;
  path: string;
  children: Map<string, Node>;
  file?: RepoFile;
}

function buildTree(files: RepoFile[]): Node {
  const root: Node = { name: "auric-road", path: "", children: new Map() };
  for (const f of files) {
    let node = root;
    f.path.split("/").forEach((part, i, all) => {
      if (!node.children.has(part)) node.children.set(part, { name: part, path: all.slice(0, i + 1).join("/"), children: new Map() });
      node = node.children.get(part)!;
    });
    node.file = f;
  }
  return root;
}

const ORDER = ["packages", "apps", "tools", "docs", "tests"];
const sortNodes = (a: Node, b: Node) =>
  Number(!!a.file) - Number(!!b.file) || (ORDER.indexOf(a.name) + 1 || 99) - (ORDER.indexOf(b.name) + 1 || 99) || a.name.localeCompare(b.name);

function Tree({ node, depth, open, toggle, selected, pick }: { node: Node; depth: number; open: Set<string>; toggle: (p: string) => void; selected: string; pick: (p: string) => void }) {
  return (
    <>
      {[...node.children.values()].sort(sortNodes).map((n) => {
        const expanded = open.has(n.path);
        return (
          <div key={n.path}>
            <button
              className={`block w-full truncate rounded py-0.5 pr-1 text-left font-mono text-xs ${n.path === selected ? "bg-gold/30 text-white" : "hover:bg-white/5"} ${n.file ? "" : "text-gold-bright"}`}
              style={{ paddingLeft: depth * 12 + 6 }}
              aria-expanded={n.file ? undefined : expanded}
              onClick={() => (n.file ? pick(n.path) : toggle(n.path))}
            >
              {n.file ? "· " : expanded ? "▾ " : "▸ "}{n.name}
            </button>
            {!n.file && expanded && <Tree node={n} depth={depth + 1} open={open} toggle={toggle} selected={selected} pick={pick} />}
          </div>
        );
      })}
    </>
  );
}

function FileDetail({ file, pick }: { file: RepoFile; pick: (p: string) => void }) {
  const [full, setFull] = useState(false);
  const usedBy = REPO.filter((f) => f.imports.includes(file.path));
  const lines = file.content.split("\n");
  // skip the header comment in the excerpt
  const start = file.content.startsWith("/**") ? lines.findIndex((l) => l.trim() === "*/") + 1 : 0;
  const excerpt = full ? file.content : lines.slice(start, start + 40).join("\n");
  const links = (paths: string[]) =>
    paths.length ? (
      <div className="flex flex-wrap gap-1">
        {paths.map((p) => <button key={p} className="rounded border border-gold/25 px-1.5 py-0.5 font-mono text-[11px] hover:bg-gold/20" onClick={() => pick(p)}>{p}</button>)}
      </div>
    ) : <p className="text-sm text-parch/50">None</p>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="break-all font-mono text-sm text-gold-bright">{file.path}</p>
          <p className="text-xs text-parch/50">{file.lines} lines · {(file.bytes / 1024).toFixed(1)} KB{file.generated ? " · scaffold generated for the lifted repo" : ""}</p>
        </div>
        <div className="flex gap-1">
          <CopyButton text={() => file.content} label="Copy file" />
          <button className="btn" onClick={() => download(file.path.split("/").pop()!, file.content)}>Download</button>
        </div>
      </div>
      <section><p className="eyebrow">Purpose</p><p className="text-lg leading-snug">{file.purpose}</p></section>
      <section>
        <p className="eyebrow">Public API</p>
        {file.api.length ? <ul className="font-mono text-xs leading-6 text-[#bfe3ff]">{file.api.slice(0, 24).map((a, i) => <li key={i} className="break-all">{a}</li>)}</ul> : <p className="text-sm text-parch/50">No exports</p>}
      </section>
      <div className="grid gap-3 lg:grid-cols-2">
        <section>
          <p className="eyebrow mb-1">Depends on</p>
          {links(file.imports)}
          {file.externals.length > 0 && <p className="mt-1 font-mono text-[11px] text-parch/60">external: {file.externals.join(", ")}</p>}
        </section>
        <section><p className="eyebrow mb-1">Used by</p>{links(usedBy.map((f) => f.path))}</section>
      </div>
      <section>
        <div className="flex items-center justify-between">
          <p className="eyebrow">{full ? "Full source" : "Representative excerpt"}</p>
          {lines.length > 40 && <button className="btn text-sm" onClick={() => setFull(!full)}>{full ? "Show excerpt" : "Show full file"}</button>}
        </div>
        <pre className="scroll mt-1 max-h-[55vh] rounded-lg border border-gold/20 bg-black/50 p-3 font-mono text-[11.5px] leading-[1.55] text-[#e8dfc8]">{excerpt}</pre>
      </section>
    </div>
  );
}

const POS: Record<string, [number, number]> = {
  "apps/web": [400, 45], "packages/editor": [225, 150], "packages/runtime": [575, 150], "packages/world": [400, 255],
  "packages/engine": [225, 360], "packages/shared": [575, 360], tests: [70, 255], tools: [730, 255], docs: [730, 45],
};

function Graph({ onOpen }: { onOpen: (module: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const edges = useMemo(moduleEdges, []);
  return (
    <div>
      <p className="mb-2 text-lg">Edges are computed from the real import statements. Hover to isolate a module; click to open it in the explorer.</p>
      <svg viewBox="-10 0 820 420" className="w-full max-w-4xl" role="img" aria-label="Module dependency graph">
        <defs>
          <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#e2b75a" /></marker>
        </defs>
        {edges.map((e) => {
          const a = POS[e.from];
          const b = POS[e.to];
          if (!a || !b) return null;
          const dx = b[0] - a[0], dy = b[1] - a[1];
          const k = Math.min(78 / Math.abs(dx || 1), 26 / Math.abs(dy || 1));
          const on = !hover || hover === e.from || hover === e.to;
          return (
            <g key={e.from + e.to} opacity={on ? 1 : 0.08}>
              <line x1={a[0] + dx * k} y1={a[1] + dy * k} x2={b[0] - dx * k} y2={b[1] - dy * k} stroke="#e2b75a" strokeWidth={Math.min(3.5, 0.8 + e.count / 8)} strokeOpacity={0.6} markerEnd="url(#arr)" />
              {hover && on && <text x={(a[0] + b[0]) / 2} y={(a[1] + b[1]) / 2} fill="#fff3cc" fontSize="12" textAnchor="middle">{e.count}</text>}
            </g>
          );
        })}
        {Object.entries(POS).map(([name, [x, y]]) => (
          <g key={name} className="cursor-pointer" onMouseEnter={() => setHover(name)} onMouseLeave={() => setHover(null)} onClick={() => onOpen(name)} tabIndex={0} role="button" aria-label={name} onKeyDown={(e) => e.key === "Enter" && onOpen(name)}>
            <rect x={x - 72} y={y - 22} width="144" height="44" rx="8" fill={hover === name ? "#4a3a18" : "#1a1724"} stroke="#e2b75a" />
            <text x={x} y={y - 2} textAnchor="middle" fill="#ffe3a1" fontSize="13" fontFamily="Cinzel, serif">{name}</text>
            <text x={x} y={y + 14} textAnchor="middle" fill="#b8ad94" fontSize="10">{REPO.filter((f) => moduleOf(f.path) === name).length} files</text>
          </g>
        ))}
      </svg>
      <p className="mt-2 text-sm text-parch/70">Rule: arrows only point down — <code>shared ← engine ← world ← runtime / editor ← apps/web</code>. Runtime and editor never import each other.</p>
    </div>
  );
}

function DataFlow() {
  const box = (x: number, y: number, w: number, title: string, sub: string, accent = "#e2b75a") => (
    <g key={title}>
      <rect x={x} y={y} width={w} height="62" rx="9" fill="#1a1724" stroke={accent} />
      <text x={x + w / 2} y={y + 26} textAnchor="middle" fill="#ffe3a1" fontSize="14" fontFamily="Cinzel, serif">{title}</text>
      <text x={x + w / 2} y={y + 46} textAnchor="middle" fill="#c9bfa8" fontSize="11">{sub}</text>
    </g>
  );
  const arrow = (d: string, label: string, x: number, y: number) => (
    <g key={d}>
      <path d={d} fill="none" stroke="#e2b75a" strokeWidth="1.6" strokeDasharray="6 4" markerEnd="url(#flow)">
        <animate attributeName="stroke-dashoffset" from="20" to="0" dur="1.2s" repeatCount="indefinite" />
      </path>
      <text x={x} y={y} fill="#d9cfb6" fontSize="11" textAnchor="middle">{label}</text>
    </g>
  );
  return (
    <div>
      <svg viewBox="0 0 820 400" className="w-full max-w-4xl" role="img" aria-label="Data flow from editor through scene schema to runtime">
        <defs><marker id="flow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#e2b75a" /></marker></defs>
        {box(20, 30, 190, "Editor", "tools · gizmos · brushes")}
        {box(20, 170, 190, "History", "undo / redo commands")}
        {box(310, 100, 200, "SceneStore", "SceneDocument · schema v2", "#fff0b8")}
        {box(610, 30, 190, "GameWorld", "instancing · terrain · sky")}
        {box(610, 170, 190, "Runtime", "player · AI · quests")}
        {box(20, 310, 190, "Seed generator", "seed → base scene")}
        {box(310, 310, 200, "Serialization", "diff · deflate · base64url")}
        {box(610, 310, 190, "Share / Save", "URL hash · JSON · storage")}
        {arrow("M115 92 L115 168", "commit()", 150, 134)}
        {arrow("M210 195 L308 145", "apply changes", 250, 154)}
        {arrow("M510 115 L608 70", "change events", 548, 80)}
        {arrow("M510 148 L608 195", "read only", 570, 164)}
        {arrow("M705 170 L705 94", "live transforms", 752, 136)}
        {arrow("M150 310 L330 164", "base scene", 222, 260)}
        {arrow("M410 162 L410 308", "diffScene(base, doc)", 476, 242)}
        {arrow("M510 341 L608 341", "encode", 560, 332)}
        {arrow("M610 365 C 560 392, 520 392, 480 374", "decode + applyDiff", 560, 398)}
      </svg>
      <div className="md mt-2">
        <ul>
          <li>The <strong>editor is the only writer</strong> of the document. Every write goes through <code>History</code> or a recorded drag/brush command.</li>
          <li>The <strong>runtime never mutates the scene</strong>: it moves live objects and stores progress separately, so returning from Play restores the authored state exactly.</li>
          <li>Share links store only the <strong>difference</strong> from the seed-generated base, which keeps URLs short.</li>
        </ul>
      </div>
    </div>
  );
}

const TABS = ["Repository", "Dependency graph", "Data flow", "Versioning", "Conventions", "Architecture doc", "Scene schema"] as const;

export function Architecture() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Repository");
  const [selected, setSelected] = useState("packages/shared/src/types.ts");
  const [open, setOpen] = useState(() => new Set(["packages", "packages/shared", "packages/shared/src", "apps"]));
  const [query, setQuery] = useState("");
  const q = query.toLowerCase();
  const files = q ? REPO.filter((f) => `${f.path} ${f.purpose}`.toLowerCase().includes(q)) : REPO;
  const tree = useMemo(() => buildTree(files), [query]);
  const expanded = q ? new Set(files.flatMap((f) => f.path.split("/").map((_, i, a) => a.slice(0, i + 1).join("/")))) : open;
  const pick = (path: string) => {
    setSelected(path);
    setTab("Repository");
    setOpen((o) => {
      const next = new Set(o);
      path.split("/").slice(0, -1).forEach((_, i, a) => next.add(a.slice(0, i + 1).join("/")));
      return next;
    });
  };
  const file = REPO.find((f) => f.path === selected) ?? REPO[0];
  const schema = JSON.stringify(SCENE_JSON_SCHEMA, null, 2);
  const doc = (path: string) => <Markdown source={repoFile(path)} />;

  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-[#0c0b12]/85 pt-[60px] backdrop-blur-md">
      <div className="flex flex-wrap items-end justify-between gap-2 px-3 pt-2">
        <div>
          <p className="eyebrow">Repo-ready architecture</p>
          <h1 className="font-display text-xl text-gold-bright">{REPO.length} files · {REPO.reduce((n, f) => n + f.lines, 0).toLocaleString()} lines · this running build</h1>
        </div>
        <div className="flex flex-wrap gap-1">
          <button className="btn btn-gold" onClick={() => download("auric-road-repo.zip", repoZip(), "application/zip")}>⬇ Repository .zip</button>
          {([["README.md", () => repoFile("README.md")], ["ARCHITECTURE.md", () => repoFile("docs/ARCHITECTURE.md")], ["scene.schema.json", () => schema], ["file-manifest.json", manifestJson]] as const).map(([name, get]) => (
            <span key={name} className="inline-flex">
              <button className="btn !rounded-r-none text-sm" title={`Download ${name}`} onClick={() => download(name, get())}>⬇ {name}</button>
              <CopyButton text={get} label="⧉" className="btn !rounded-l-none !border-l-0 text-sm" />
            </span>
          ))}
        </div>
      </div>
      <nav className="scroll mt-2 flex shrink-0 gap-1 px-3 pb-2" aria-label="Architecture views">
        {TABS.map((t) => <button key={t} className={`btn ${tab === t ? "on" : ""}`} onClick={() => setTab(t)}>{t}</button>)}
      </nav>
      <div className="min-h-0 flex-1 px-3 pb-3">
        {tab === "Repository" ? (
          <div className="flex h-full flex-col gap-2 md:flex-row">
            <div className="panel flex max-h-[34vh] shrink-0 flex-col md:max-h-none md:w-72">
              <input className="field m-2 !w-auto" placeholder="Search files and purposes…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search files" />
              <div className="scroll min-h-0 flex-1 px-1 pb-2">
                <p className="px-1.5 font-mono text-xs text-parch/60">auric-road/</p>
                <Tree node={tree} depth={0} open={expanded} selected={selected} pick={pick} toggle={(p) => setOpen((o) => { const n = new Set(o); if (!n.delete(p)) n.add(p); return n; })} />
              </div>
            </div>
            <div className="panel scroll min-h-0 flex-1 p-4"><FileDetail key={file.path} file={file} pick={pick} /></div>
          </div>
        ) : (
          <div className="panel scroll h-full p-5">
            {tab === "Dependency graph" && <Graph onOpen={(m) => pick(REPO.find((f) => f.path === `${m}/src/index.ts`)?.path ?? REPO.find((f) => moduleOf(f.path) === m)!.path)} />}
            {tab === "Data flow" && <DataFlow />}
            {tab === "Versioning" && doc("docs/MIGRATIONS.md")}
            {tab === "Conventions" && doc("docs/CONVENTIONS.md")}
            {tab === "Architecture doc" && doc("docs/ARCHITECTURE.md")}
            {tab === "Scene schema" && (
              <div>
                <CopyButton text={() => schema} label="Copy schema" />
                <pre className="mt-2 rounded-lg bg-black/50 p-3 font-mono text-xs">{schema}</pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
