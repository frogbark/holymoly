// @vitest-environment jsdom
/**
 * Purity pin: parse, analyze, and serialize are PURE modules — they run under
 * jsdom (a browser-like environment) with no node:fs, node:url, or process
 * access. The document below is embedded as a constant precisely so this test
 * needs no filesystem: the modules under test never touch node APIs.
 * (parse.test.ts additionally scans the module sources for node imports, and
 * walks the ./core.js import graph transitively.)
 *
 * The second describe block below imports the PUBLIC `./core.js` entry point —
 * the module behind the `@holymoly/worship-md/core` export — rather than the
 * individual modules. That is the difference that matters to a downstream
 * bundler: the individual modules being pure is worth nothing if the only door
 * into the package drags the schema loader in with it.
 */
import { describe, expect, it } from "vitest";

import { analyzeDocument } from "./analyze.js";
import * as core from "./core.js";
import { emitBulletin } from "./emit-bulletin.js";
import { parseDocument } from "./parse.js";
import { serializeDocument } from "./serialize.js";

const DOCUMENT = `---
worship: "0.1"
packs: [liturgy]
service:
  date: 2026-11-29
  languages: [en]
congregation:
  ref: "5f1c9a70-3e42-4b8d-a1f6-08c2d94e7b31"
roles:
  presider: P
  assembly: C
cues:
  sequence: [block:opening-hymn, block:greeting]
media:
  - id: bg-synthetic
    kind: image
    hash: "sha256:1f4e0c6b9a2d8e7f3c5a0b1d2e4f6a8c9b0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f"
    source: "library:synthetic/example/01"
---

## Gathering {#gathering .section}

### Opening Hymn {#opening-hymn type=hymn background=bg-synthetic}

A synthetic stanza written for this test;
no hymnal holds it, no license is pressed.
~
A second stanza, just as unreal,
to prove the stanza breaks parse and reseal.

### Greeting {#greeting type=dialogue}

> **P** Peace to this synthetic assembly.
> **C** And peace to you.

*The assembly is seated.*
`;

describe("the parser stack runs in a browser-like environment", () => {
  it("is actually running under jsdom", () => {
    expect(typeof window).toBe("object");
    expect(typeof document).toBe("object");
  });

  it("parses, analyzes, and round-trips without touching node APIs", () => {
    const { document: parsed, diagnostics } = parseDocument(DOCUMENT);
    expect(diagnostics.filter((d) => d.severity !== "warning")).toEqual([]);
    expect(analyzeDocument(parsed)).toEqual([]);
    expect(parsed.sections).toHaveLength(1);
    expect(parsed.sections[0]!.blocks.map((b) => b.id)).toEqual(["opening-hymn", "greeting"]);
    expect(serializeDocument(parsed)).toBe(DOCUMENT);
  });

  it("emits bulletin.md without touching node APIs (S-06 is pure too)", () => {
    const { document: parsed } = parseDocument(DOCUMENT);
    const { text, diagnostics } = emitBulletin(parsed);
    expect(diagnostics).toEqual([]);
    expect(text).toContain('bulletin_spec: "1.0"');
    expect(text).toContain("{.section type=hymn ref=opening-hymn}");
  });
});

describe("the ./core entry point runs in a browser-like environment", () => {
  it("drives the whole pure stack through the public entry alone", () => {
    const { document: parsed, diagnostics } = core.parseDocument(DOCUMENT);
    expect(diagnostics.filter((d) => d.severity !== "warning")).toEqual([]);
    expect(core.analyzeDocument(parsed)).toEqual([]);
    expect(core.hasErrors(diagnostics)).toBe(false);
    expect(core.serializeDocument(parsed)).toBe(DOCUMENT);
    expect(core.emitBulletin(parsed).text).toContain('bulletin_spec: "1.0"');
  });

  it("carries the vocabulary a browser consumer needs", () => {
    expect(core.WORSHIP_MD_SPEC_VERSION).toBe("0.1.0-draft");
    expect(core.WORSHIP_MD_EXTENSION).toBe(".worship.md");
    expect(core.CORE_BLOCK_TYPES).toContain("song");
    expect(core.BLOCK_TYPES).toContain("hymn");
    expect(core.packOfType("hymn")).toBe("liturgy");
    expect(core.packOfType("song")).toBeUndefined();
    expect(core.blockTypesForPacks(["liturgy"])).toContain("psalm");
    expect(Object.keys(core.PACK_REGISTRY)).toEqual(["liturgy"]);
    expect(core.parseInfoTag("### T {#t type=hymn}")).not.toBeNull();
    expect(core.splitFrontmatter(DOCUMENT)?.body.startsWith("\n## Gathering")).toBe(true);
  });

  it("enforces roles-not-people (SPEC §6) without the node validator", () => {
    expect(core.findPersonDataKeys({ roles: { lector: { email: "x@y.z" } } })).toEqual([
      { path: "roles.lector.email", key: "email" },
    ]);
    expect(core.findPersonDataKeys({ congregation: { display_name: "Synthetic" } })).toEqual([]);
    expect(core.BANNED_PERSON_KEYS).toContain("roster");
  });

  it("does NOT re-export the node-only validator or bundle tooling", () => {
    // The whole point of the split: reaching validate.js evaluates a
    // readFileSync at module scope, so `./core` must not be a path to it.
    const exported = Object.keys(core);
    expect(exported).toContain("parseDocument"); // the negative below is not vacuous
    for (const name of ["validateDocument", "worshipSchema", "packBundle", "verifyBundle"]) {
      expect(exported).not.toContain(name);
    }
  });
});
