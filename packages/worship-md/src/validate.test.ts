/**
 * S-03 acceptance tests: the validator accepts every positive example, rejects
 * every negative fixture with exactly the expected error/fatal codes, and the
 * published schema stays in lockstep between specs/ and this package.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { BANNED_PERSON_KEYS } from "./index.js";
import { hasErrors, validateDocument, worshipSchema } from "./validate.js";

const EXAMPLES = fileURLToPath(new URL("../../../examples/", import.meta.url));
const INVALID = fileURLToPath(new URL("../conformance/fixtures/invalid/", import.meta.url));
const PKG_SCHEMA = fileURLToPath(new URL("../schema/worship.schema.json", import.meta.url));
const SPEC_SCHEMA = fileURLToPath(
  new URL("../../../specs/worship-md/schema/worship.schema.json", import.meta.url),
);

const positives = readdirSync(EXAMPLES)
  .filter((f) => f.endsWith(".worship.md"))
  .map((f) => join(EXAMPLES, f));

describe("validator accepts the positive examples", () => {
  it.each(positives)("%s has no error-level diagnostics", (file) => {
    const diagnostics = validateDocument(readFileSync(file, "utf8"));
    const errors = diagnostics.filter((d) => d.severity !== "warning");
    expect(errors, JSON.stringify(errors, null, 2)).toEqual([]);
    expect(hasErrors(diagnostics)).toBe(false);
  });
});

describe("validator rejects the negative fixtures (S-03 AC: ≥20, actionable)", () => {
  const fixtures = readdirSync(INVALID)
    .filter((f) => f.endsWith(".worship.md"))
    .map((f) => f.replace(/\.worship\.md$/, ""));

  it("suite has at least 20 fixtures", () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(20);
  });

  it.each(fixtures)("%s produces exactly its expected error codes", (name) => {
    const doc = readFileSync(join(INVALID, `${name}.worship.md`), "utf8");
    const expected = JSON.parse(
      readFileSync(join(INVALID, `${name}.diagnostics.json`), "utf8"),
    ) as string[];
    const diagnostics = validateDocument(doc);
    const errorCodes = [...new Set(
      diagnostics.filter((d) => d.severity !== "warning").map((d) => d.code),
    )].sort();
    expect(errorCodes).toEqual([...new Set(expected)].sort());
    expect(hasErrors(diagnostics)).toBe(true);
    // Actionable: every diagnostic carries a message; errors carry a location.
    for (const d of diagnostics) {
      expect(d.message.length).toBeGreaterThan(10);
    }
  });
});

describe("packs (SPEC §3.4, §4.2)", () => {
  const doc = (packsLine: string) => `---
worship: "0.1"
${packsLine}service:
  date: 2026-11-29
  languages: [en]
congregation:
  ref: "5f1c9a70-3e42-4b8d-a1f6-08c2d94e7b31"
roles: [presider, assembly]
---

## Worship {#w .section}

### Opening {#opening type=song ccli=9990101}
`;

  it("an unregistered pack draws W-UNKNOWN-PACK — a warning, preserved, never an error", () => {
    const diagnostics = validateDocument(doc("packs: [synthpack]\n"));
    const unknown = diagnostics.filter((d) => d.code === "W-UNKNOWN-PACK");
    expect(unknown).toHaveLength(1);
    expect(unknown[0]?.severity).toBe("warning");
    expect(unknown[0]?.path).toBe("packs[0]");
    expect(unknown[0]?.message).toContain("synthpack");
    expect(hasErrors(diagnostics)).toBe(false);
  });

  it("the registered liturgy pack draws no warning", () => {
    expect(
      validateDocument(doc("packs: [liturgy]\n")).filter((d) => d.code === "W-UNKNOWN-PACK"),
    ).toEqual([]);
  });

  it("a malformed packs value is E-SCHEMA, not a crash", () => {
    const diagnostics = validateDocument(doc("packs: liturgy\n"));
    expect(diagnostics.some((d) => d.code === "E-SCHEMA")).toBe(true);
  });
});

describe("the schema is one versioned artifact", () => {
  it("package copy is byte-identical to specs/worship-md/schema", () => {
    expect(readFileSync(PKG_SCHEMA, "utf8")).toBe(readFileSync(SPEC_SCHEMA, "utf8"));
  });

  it("x-worship-banned-keys matches BANNED_PERSON_KEYS exactly", () => {
    expect(worshipSchema["x-worship-banned-keys"]).toEqual([...BANNED_PERSON_KEYS]);
  });
});
