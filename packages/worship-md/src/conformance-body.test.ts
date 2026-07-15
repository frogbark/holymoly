/**
 * S-04 acceptance tests for the body-level conformance fixtures: the upgraded
 * validateDocument (frontmatter + parser + cross-checks) rejects every
 * invalid-body fixture with exactly the expected error codes, while the S-03
 * frontmatter contract stays intact (validate.test.ts pins it unchanged).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { hasErrors, validateDocument } from "./validate.js";

const INVALID_BODY = fileURLToPath(
  new URL("../conformance/fixtures/invalid-body/", import.meta.url),
);

describe("validator rejects the body-level fixtures (S-04 AC: ≥6, actionable)", () => {
  const fixtures = readdirSync(INVALID_BODY)
    .filter((f) => f.endsWith(".worship.md"))
    .map((f) => f.replace(/\.worship\.md$/, ""));

  it("suite has at least 6 fixtures", () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(6);
  });

  it.each(fixtures)("%s produces exactly its expected error codes", (name) => {
    const doc = readFileSync(join(INVALID_BODY, `${name}.worship.md`), "utf8");
    const expected = JSON.parse(
      readFileSync(join(INVALID_BODY, `${name}.diagnostics.json`), "utf8"),
    ) as string[];
    const diagnostics = validateDocument(doc);
    const errorCodes = [...new Set(
      diagnostics.filter((d) => d.severity !== "warning").map((d) => d.code),
    )].sort();
    expect(errorCodes).toEqual([...new Set(expected)].sort());
    expect(hasErrors(diagnostics)).toBe(true);
    // Actionable: every diagnostic carries a message; body errors carry a location.
    for (const d of diagnostics) {
      expect(d.message.length).toBeGreaterThan(10);
      if (d.severity !== "warning") {
        expect(d.line !== undefined || d.path !== undefined).toBe(true);
      }
    }
  });
});
