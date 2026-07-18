/**
 * S-02-level conformance: until the parser lands, the spec's examples are checked
 * at the frontmatter layer — YAML parses, the required top-level keys exist, and
 * the roles-not-people scan (SPEC §6) passes on every positive example and fires
 * on the adversarial one. The full parser test suite supersedes this later;
 * the §6 assertions never go away.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { parse } from "yaml";
import { describe, expect, it } from "vitest";

import { findPersonDataKeys } from "./index.js";

const EXAMPLES = fileURLToPath(new URL("../../../examples/", import.meta.url));

function frontmatterOf(file: string): Record<string, unknown> {
  const text = readFileSync(file, "utf8");
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!match?.[1]) throw new Error(`${file}: no frontmatter fence found`);
  return parse(match[1]) as Record<string, unknown>;
}

const positives = readdirSync(EXAMPLES)
  .filter((f) => f.endsWith(".worship.md"))
  .map((f) => join(EXAMPLES, f));

describe("positive examples", () => {
  it("exist (three liturgical per S-02, plus the S-08 setlist and bilingual-flow shapes)", () => {
    expect(positives.length).toBeGreaterThanOrEqual(5);
  });

  it.each(positives)("%s has parseable, complete frontmatter", (file) => {
    const fm = frontmatterOf(file);
    expect(fm["worship"]).toBe("0.1");
    for (const key of ["service", "congregation", "roles"]) {
      expect(fm[key], `missing required key: ${key}`).toBeDefined();
    }
    const service = fm["service"] as Record<string, unknown>;
    expect(Array.isArray(service["languages"])).toBe(true);
    expect((service["languages"] as unknown[]).length).toBeGreaterThan(0);
    const congregation = fm["congregation"] as Record<string, unknown>;
    expect(String(congregation["ref"])).toMatch(/^[0-9a-f-]{36}$/);
  });

  it.each(positives)("%s carries no personal data (SPEC §6)", (file) => {
    expect(findPersonDataKeys(frontmatterOf(file))).toEqual([]);
  });
});

describe("adversarial example", () => {
  it("examples/invalid/person-data.worship.md trips the §6 scan at every violation", () => {
    const fm = frontmatterOf(join(EXAMPLES, "invalid/person-data.worship.md"));
    const findings = findPersonDataKeys(fm);
    const paths = findings.map((f) => f.path);
    expect(paths).toContain("roles.lector.name");
    expect(paths).toContain("roles.lector.email");
    expect(paths).toContain("meta.attendance");
  });
});
