#!/usr/bin/env node
/**
 * @purpose Command-line structural check for exported project or scene JSON files.
 */
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("usage: node tools/validate-scene.mjs <project.json>");
  process.exit(2);
}

const errors = [];
try {
  const raw = JSON.parse(readFileSync(file, "utf8"));
  const doc = raw.scene ?? raw;
  if (doc.schemaVersion !== 2) errors.push(`unsupported schemaVersion ${doc.schemaVersion}`);
  if (!doc.seed) errors.push("missing seed");
  const ids = new Set();
  for (const [i, e] of (doc.entities ?? []).entries()) {
    const label = e.id ?? `#${i}`;
    if (ids.has(e.id)) errors.push(`${label}: duplicate id`);
    ids.add(e.id);
    for (const key of ["position", "rotation", "scale"]) {
      if (!Array.isArray(e[key]) || e[key].length !== 3 || !e[key].every(Number.isFinite)) errors.push(`${label}: bad ${key}`);
    }
    if (Math.abs(e.position?.[0]) > 185 || Math.abs(e.position?.[2]) > 185) errors.push(`${label}: out of bounds`);
  }
  if (!errors.length) console.log(`OK  ${ids.size} entities, seed "${doc.seed}"`);
} catch (error) {
  errors.push(error.message);
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
