#!/usr/bin/env node
/**
 * Fixture integrity check (zero-dependency). This does NOT run a parser —
 * implementations do that on their side. It guarantees the suite itself is
 * well-formed: every canonical has an AST, every adversarial input has a
 * canonical, all JSON parses, diagnostics are code arrays, and nothing is
 * orphaned or misnamed.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const FIXTURES = fileURLToPath(new URL("../conformance/fixtures/", import.meta.url));
const entries = readdirSync(FIXTURES).sort();
const problems = [];

const names = new Set();
for (const entry of entries) {
  const canonical = entry.match(/^(.+?)(?:\.input)?\.bulletin\.md$/);
  const json = entry.match(/^(.+?)\.(ast|diagnostics)\.json$/);
  if (canonical) names.add(canonical[1]);
  else if (json) names.add(json[1]);
  else problems.push(`unrecognized file: ${entry}`);
}

for (const name of [...names].sort()) {
  const has = (suffix) => entries.includes(`${name}${suffix}`);

  if (!has(".bulletin.md")) problems.push(`${name}: missing canonical .bulletin.md`);
  if (!has(".ast.json")) problems.push(`${name}: missing .ast.json`);

  for (const suffix of [".ast.json", ".diagnostics.json"]) {
    if (!has(suffix)) continue;
    try {
      const parsed = JSON.parse(readFileSync(join(FIXTURES, `${name}${suffix}`), "utf8"));
      if (suffix === ".diagnostics.json") {
        const codes = Array.isArray(parsed) ? parsed : parsed.codes;
        if (!Array.isArray(codes) || codes.some((c) => typeof (c.code ?? c) !== "string")) {
          problems.push(`${name}.diagnostics.json: expected an array of diagnostic codes`);
        }
      }
    } catch (err) {
      problems.push(`${name}${suffix}: invalid JSON (${err.message})`);
    }
  }

  if (has(".input.bulletin.md") && !has(".diagnostics.json")) {
    problems.push(`${name}: adversarial input without expected diagnostics`);
  }

  const canonical = readFileSync(join(FIXTURES, `${name}.bulletin.md`), "utf8");
  if (!/^---\n[\s\S]*?bulletin_spec:/m.test(canonical)) {
    problems.push(`${name}.bulletin.md: canonical file missing bulletin_spec frontmatter`);
  }
}

if (problems.length > 0) {
  console.error(`fixture integrity FAILED:\n  - ${problems.join("\n  - ")}`);
  process.exit(1);
}
console.log(`fixture integrity OK: ${names.size} fixtures, ${entries.length} files`);
