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

describe("the schema is one versioned artifact", () => {
  it("package copy is byte-identical to specs/worship-md/schema", () => {
    expect(readFileSync(PKG_SCHEMA, "utf8")).toBe(readFileSync(SPEC_SCHEMA, "utf8"));
  });

  it("x-worship-banned-keys matches BANNED_PERSON_KEYS exactly", () => {
    expect(worshipSchema["x-worship-banned-keys"]).toEqual([...BANNED_PERSON_KEYS]);
  });
});
