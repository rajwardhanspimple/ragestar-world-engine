/**
 * @purpose Indexes the real source tree at build time: purpose, public API, dependencies and export bundle.
 */
import { strToU8, zipSync } from "fflate";
import rootPackage from "../../../../package.json";
import selfSource from "./repo.ts?raw";

/* Relative patterns resolve identically in this app and in the exported repository. */
const sources = import.meta.glob(
  [
    "../../../../packages/**/*.{ts,tsx,json}",
    "../../../../apps/**/*.{ts,tsx,css,html,json}",
    "../../../../docs/**/*.md",
    "../../../../tests/**/*.ts",
    "../../../../tools/**/*.{mjs,yml}",
    "../../../../README.md",
  ],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

/** Turn a glob key (relative to this folder) into a repository path. */
function repoPath(key: string): string {
  const parts = ["apps", "web", "src", "repo"];
  for (const seg of key.split("/")) {
    if (seg === "..") parts.pop();
    else if (seg !== ".") parts.push(seg);
  }
  return parts.join("/");
}

const deps = rootPackage.dependencies as Record<string, string>;
const devDeps = rootPackage.devDependencies as Record<string, string>;

/** Root scaffolding the lifted repository needs; generated from this app's real dependency versions. */
const scaffold: Record<string, string> = {
  "package.json": JSON.stringify(
    {
      name: "auric-road",
      private: true,
      version: "0.1.0",
      type: "module",
      scripts: {
        dev: "vite",
        build: "vite build",
        preview: "vite preview",
        typecheck: "tsc --noEmit",
        test: "vitest run --root .",
        "scene:validate": "node tools/validate-scene.mjs",
      },
      dependencies: deps,
      devDependencies: devDeps,
    },
    null,
    2,
  ),
  "vite.config.ts": `import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: "apps/web",
  plugins: [react(), tailwindcss()],
  server: { fs: { allow: ["../.."] } },
  build: { outDir: "../../dist", emptyOutDir: true },
});
`,
  "tsconfig.json": JSON.stringify(
    {
      compilerOptions: {
        target: "ES2022", lib: ["ES2022", "DOM", "DOM.Iterable"], module: "ESNext", moduleResolution: "bundler",
        jsx: "react-jsx", strict: true, noEmit: true, isolatedModules: true, resolveJsonModule: true, skipLibCheck: true,
        types: ["vite/client"],
      },
      include: ["apps", "packages", "tests"],
    },
    null,
    2,
  ),
  ".gitignore": "node_modules\ndist\n*.log\n.DS_Store\n",
};

export interface RepoFile {
  path: string;
  content: string;
  lines: number;
  bytes: number;
  purpose: string;
  api: string[];
  imports: string[];
  externals: string[];
  generated: boolean;
}

function resolve(from: string, spec: string, known: Set<string>): string | null {
  const parts = from.split("/").slice(0, -1);
  for (const seg of spec.split("/")) {
    if (seg === "..") parts.pop();
    else if (seg !== ".") parts.push(seg);
  }
  const base = parts.join("/");
  return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((p) => known.has(p)) ?? null;
}

function describe(path: string, content: string): string {
  const tag = content.match(/@purpose\s+([^\n*]+)/);
  if (tag) return tag[1].trim();
  if (path.endsWith(".md")) return content.split("\n").find((l) => l.trim() && !l.startsWith("#"))?.trim() ?? "Documentation";
  if (path.endsWith("package.json")) {
    try {
      return JSON.parse(content).description ?? "Package manifest and scripts.";
    } catch {
      return "Package manifest.";
    }
  }
  const known: Record<string, string> = {
    "vite.config.ts": "Builds apps/web and allows imports from sibling packages.",
    "tsconfig.json": "Strict TypeScript settings shared by every package.",
    ".gitignore": "Keeps build output and dependencies out of Git.",
    "apps/web/index.html": "HTML shell for the web application.",
  };
  return known[path] ?? "Project file.";
}

function analyse(): RepoFile[] {
  const all: Record<string, string> = { ...scaffold };
  for (const [key, text] of Object.entries(sources)) all[repoPath(key)] = text;
  all["apps/web/src/repo/repo.ts"] = selfSource;
  const known = new Set(Object.keys(all));
  return Object.entries(all)
    .map(([path, content]) => {
      const imports = new Set<string>();
      const externals = new Set<string>();
      const api: string[] = [];
      if (/\.(tsx?|mjs|css)$/.test(path)) {
        for (const m of content.matchAll(/^(?:import|export)\s[^;'"]*?from\s+["']([^"']+)["']|^@?import\s+["']([^"']+)["']/gm)) {
          const spec = m[1] ?? m[2];
          if (spec.startsWith(".")) {
            const hit = resolve(path, spec, known);
            if (hit) imports.add(hit);
          } else externals.add(spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]);
        }
        for (const line of content.split("\n")) {
          const m = line.match(/^export\s+(?:default\s+)?(?:async\s+)?(class|function|const|interface|type)\s+[A-Za-z0-9_]+[^={]*/);
          if (m) api.push(m[0].replace(/^export\s+(default\s+)?/, "").trim().replace(/[:(]$/, "").slice(0, 110));
          const re = line.match(/^export \* from ["']([^"']+)["']/);
          if (re) api.push(`re-exports ${re[1]}`);
        }
      }
      return {
        path,
        content,
        lines: content.split("\n").length,
        bytes: new TextEncoder().encode(content).length,
        purpose: describe(path, content),
        api,
        imports: [...imports],
        externals: [...externals],
        generated: path in scaffold,
      };
    })
    .sort((a, b) => a.path.localeCompare(b.path));
}

export const REPO: RepoFile[] = analyse();

export const repoFile = (path: string) => REPO.find((f) => f.path === path)?.content ?? "";

export const MODULES = ["apps/web", "packages/editor", "packages/runtime", "packages/world", "packages/engine", "packages/shared", "tests", "tools", "docs"] as const;

export const moduleOf = (path: string) => MODULES.find((m) => path.startsWith(`${m}/`)) ?? "root";

/** Package-level edges computed from the actual import statements. */
export function moduleEdges() {
  const edges = new Map<string, number>();
  for (const f of REPO) {
    for (const to of f.imports) {
      const a = moduleOf(f.path);
      const b = moduleOf(to);
      if (a !== b) edges.set(`${a}>${b}`, (edges.get(`${a}>${b}`) ?? 0) + 1);
    }
  }
  return [...edges].map(([key, count]) => ({ from: key.split(">")[0], to: key.split(">")[1], count }));
}

export const manifestJson = () =>
  JSON.stringify(
    {
      name: "auric-road",
      generatedFrom: "live source index",
      files: REPO.map(({ path, lines, bytes, purpose, imports, externals }) => ({ path, lines, bytes, purpose, imports, externals })),
    },
    null,
    2,
  );

export function repoZip(): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const f of REPO) entries[`auric-road/${f.path}`] = strToU8(f.content);
  const ci = repoFile("tools/ci.yml");
  if (ci) entries["auric-road/.github/workflows/ci.yml"] = strToU8(ci);
  return zipSync(entries, { level: 6 });
}
