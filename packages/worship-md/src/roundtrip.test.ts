/**
 * S-04 HARD acceptance criterion (SPEC §5): for every example and every
 * conformance fixture in this repository,
 * `serializeDocument(parseDocument(text).document)` is byte-identical to the
 * source — including the non-conforming documents, whose unknowns are
 * preserved, never silently rewritten (SPEC §12). Plus the property test:
 * parse → serialize → parse yields a deeply-equal document.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { parseDocument } from "./parse.js";
import { serializeDocument } from "./serialize.js";

const dir = (url: string) => fileURLToPath(new URL(url, import.meta.url));

const CORPUS_DIRS = [
  dir("../../../examples/"),
  dir("../../../examples/invalid/"),
  dir("../conformance/fixtures/invalid/"),
  dir("../conformance/fixtures/invalid-body/"),
  dir("../conformance/fixtures/emission/"),
];

const corpus = CORPUS_DIRS.flatMap((d) =>
  readdirSync(d)
    .filter((f) => f.endsWith(".worship.md"))
    .map((f) => join(d, f)),
);

describe("round-trip byte stability (SPEC §5)", () => {
  it("the corpus is non-trivial", () => {
    expect(corpus.length).toBeGreaterThanOrEqual(30);
  });

  it.each(corpus)("%s serializes byte-identically", (file) => {
    const text = readFileSync(file, "utf8");
    expect(serializeDocument(parseDocument(text).document)).toBe(text);
  });

  it.each(corpus)("%s: parse → serialize → parse is a fixed point", (file) => {
    const text = readFileSync(file, "utf8");
    const first = parseDocument(text).document;
    const second = parseDocument(serializeDocument(first)).document;
    expect(second).toEqual(first);
  });
});

describe("round-trip edge cases (SPEC §2)", () => {
  const sample = () => readFileSync(join(CORPUS_DIRS[0]!, "01-eucharist-en.worship.md"), "utf8");

  it("accepts and preserves CRLF line endings", () => {
    const crlf = sample().replace(/\n/g, "\r\n");
    const { document, diagnostics } = parseDocument(crlf);
    expect(diagnostics.filter((d) => d.severity !== "warning")).toEqual([]);
    expect(serializeDocument(document)).toBe(crlf);
  });

  it("preserves a missing trailing newline", () => {
    const clipped = sample().replace(/\n$/, "");
    expect(serializeDocument(parseDocument(clipped).document)).toBe(clipped);
  });

  it("preserves a document with no frontmatter at all", () => {
    const bodyOnly = "## S {#s .section}\n\n### R {#r type=rubric}\n\nStand.\n";
    expect(serializeDocument(parseDocument(bodyOnly).document)).toBe(bodyOnly);
  });
});

describe("programmatic serialization (no raw source)", () => {
  it("synthesizes canonical text for a hand-built document", () => {
    const text = serializeDocument({
      frontmatter: null,
      preamble: [],
      sections: [
        {
          id: "word",
          classes: ["section"],
          attrs: {},
          title: "Word",
          leading: [{ kind: "raw", raw: "\n" }],
          blocks: [
            {
              id: "reading",
              type: "reading",
              classes: [],
              attrs: { citation: "Isaiah 64:1-9" },
              title: "First Reading",
              content: [
                { kind: "raw", raw: "\n" },
                { kind: "rubricText", lines: [{ text: "The lector reads." }] },
              ],
            },
          ],
        },
      ],
    });
    expect(text).toBe(
      '## Word {#word .section}\n\n### First Reading {#reading type=reading citation="Isaiah 64:1-9"}\n\n*The lector reads.*\n',
    );
  });
});
