/**
 * S-04 cross-check tests: E-BAD-CUE (cue references resolve to real blocks,
 * SPEC §7.2) and E-BAD-MEDIA-REF (background= names a declared media id,
 * SPEC §10.2).
 */
import { describe, expect, it } from "vitest";

import { analyzeDocument } from "./analyze.js";
import { parseDocument } from "./parse.js";

const BODY = `
## Gathering {#gathering .section}

### Opening Hymn {#opening-hymn type=hymn}

A synthetic stanza written only for tests.
~
A second synthetic stanza, equally unreal.

### Greeting {#greeting type=dialogue}

> **P** Peace to this synthetic assembly.
> **C** And peace to you.
`;

const docWith = (frontmatterExtras: string) =>
  parseDocument(
    `---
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
${frontmatterExtras}---
${BODY}`,
  ).document;

const MEDIA = `media:
  - id: bg-declared
    kind: image
    hash: "sha256:1f4e0c6b9a2d8e7f3c5a0b1d2e4f6a8c9b0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f"
    source: "library:synthetic/example/01"
`;

describe("E-BAD-CUE (SPEC §7.2)", () => {
  it("accepts sequence entries and go-targets that reference existing blocks", () => {
    const document = docWith(
      "cues:\n  sequence: [block:opening-hymn, block:greeting]\n  on:\n    service-start: { go: block:opening-hymn }\n",
    );
    expect(analyzeDocument(document)).toEqual([]);
  });

  it("rejects a well-formed sequence entry whose block does not exist", () => {
    const document = docWith("cues:\n  sequence: [block:no-such-block]\n");
    const diagnostics = analyzeDocument(document);
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({
      code: "E-BAD-CUE",
      severity: "error",
      path: "cues.sequence[0]",
    });
  });

  it("rejects an on-trigger go-target whose block does not exist", () => {
    const document = docWith("cues:\n  on:\n    service-start: { go: block:missing }\n");
    expect(analyzeDocument(document)).toMatchObject([
      { code: "E-BAD-CUE", path: "cues.on.service-start.go" },
    ]);
  });

  it("resolves stanza sub-cues (block:<id>#s<n>) by their base block id", () => {
    expect(analyzeDocument(docWith("cues:\n  sequence: [block:opening-hymn#s2]\n"))).toEqual([]);
    expect(analyzeDocument(docWith("cues:\n  sequence: [block:missing#s2]\n"))).toMatchObject([
      { code: "E-BAD-CUE" },
    ]);
  });

  it("accepts an in-range stanza sub-cue on a stanza-bearing block", () => {
    // opening-hymn is a hymn with two stanzas (one `~` separator) — #s2 is in range.
    expect(analyzeDocument(docWith("cues:\n  sequence: [block:opening-hymn#s2]\n"))).toEqual([]);
  });

  it("rejects a stanza sub-cue on a block type that carries no stanzas (SPEC §7.1)", () => {
    // greeting is a dialogue block — dialogue is not in hymn/psalm/song, so it has no sub-cues.
    const diagnostics = analyzeDocument(docWith("cues:\n  sequence: [block:greeting#s1]\n"));
    expect(diagnostics).toMatchObject([
      { code: "E-BAD-CUE", severity: "error", path: "cues.sequence[0]" },
    ]);
  });

  it("rejects a stanza sub-cue whose number is out of range for the block (SPEC §7.1, §4.3)", () => {
    // opening-hymn only has 2 stanzas — #s5 does not exist.
    const diagnostics = analyzeDocument(docWith("cues:\n  sequence: [block:opening-hymn#s5]\n"));
    expect(diagnostics).toMatchObject([
      { code: "E-BAD-CUE", severity: "error", path: "cues.sequence[0]" },
    ]);
  });

  it("gives distinct, specific messages for the non-stanza-type and out-of-range cases", () => {
    const nonStanza = analyzeDocument(docWith("cues:\n  sequence: [block:greeting#s1]\n"));
    const outOfRange = analyzeDocument(docWith("cues:\n  sequence: [block:opening-hymn#s5]\n"));
    const nonStanzaMessage = nonStanza[0]!.message;
    const outOfRangeMessage = outOfRange[0]!.message;
    expect(nonStanzaMessage).not.toEqual(outOfRangeMessage);
    // Each message names its own specific problem, not the other's.
    expect(nonStanzaMessage).toMatch(/dialogue/);
    expect(nonStanzaMessage).toMatch(/stanza/);
    expect(outOfRangeMessage).toMatch(/s5|5/);
    expect(outOfRangeMessage).toMatch(/2/); // the actual stanza count
  });

  it("applies the same stanza sub-cue checks to cues.on.<trigger>.go targets", () => {
    expect(
      analyzeDocument(docWith("cues:\n  on:\n    service-start: { go: block:opening-hymn#s2 }\n")),
    ).toEqual([]);
    expect(
      analyzeDocument(docWith("cues:\n  on:\n    service-start: { go: block:greeting#s1 }\n")),
    ).toMatchObject([
      { code: "E-BAD-CUE", severity: "error", path: "cues.on.service-start.go" },
    ]);
    expect(
      analyzeDocument(
        docWith("cues:\n  on:\n    service-start: { go: block:opening-hymn#s5 }\n"),
      ),
    ).toMatchObject([
      { code: "E-BAD-CUE", severity: "error", path: "cues.on.service-start.go" },
    ]);
  });

  it("leaves entries outside the block: namespace to the structural schema (S-03)", () => {
    const document = docWith("cues:\n  sequence: [opening-hymn]\n");
    expect(analyzeDocument(document)).toEqual([]);
  });
});

describe("E-BAD-MEDIA-REF (SPEC §10.2)", () => {
  const withBackground = (media: string, ref: string) =>
    parseDocument(
      `---
worship: "0.1"
packs: [liturgy]
service:
  date: 2026-11-29
  languages: [en]
congregation:
  ref: "5f1c9a70-3e42-4b8d-a1f6-08c2d94e7b31"
roles: [presider, assembly]
${media}---

## S {#s .section}

### H {#h type=hymn background=${ref}}

One synthetic line.
`,
    ).document;

  it("accepts background= that names a declared media id", () => {
    expect(analyzeDocument(withBackground(MEDIA, "bg-declared"))).toEqual([]);
  });

  it("rejects background= naming an undeclared media id", () => {
    const diagnostics = analyzeDocument(withBackground(MEDIA, "bg-undeclared"));
    expect(diagnostics).toMatchObject([{ code: "E-BAD-MEDIA-REF", severity: "error" }]);
    expect(diagnostics[0]!.message).toContain("bg-undeclared");
    expect(diagnostics[0]!.line).toBeGreaterThan(0);
  });

  it("rejects background= when the document declares no media at all", () => {
    expect(analyzeDocument(withBackground("", "bg-anything"))).toMatchObject([
      { code: "E-BAD-MEDIA-REF" },
    ]);
  });

  const withMediaBlock = (media: string, blockLine: string) =>
    parseDocument(
      `---
worship: "0.1"
service:
  date: 2026-08-02
  languages: [en]
congregation:
  ref: "5f1c9a70-3e42-4b8d-a1f6-08c2d94e7b31"
roles: [host, assembly]
${media}---

## Pre-Service {#p .section}

${blockLine}
`,
    ).document;

  it("a media block's ref= must name a declared media id (SPEC §4.2.1)", () => {
    expect(
      analyzeDocument(withMediaBlock(MEDIA, "### Loop {#loop type=media ref=bg-declared}")),
    ).toEqual([]);
    expect(
      analyzeDocument(withMediaBlock(MEDIA, "### Loop {#loop type=media ref=bg-undeclared}")),
    ).toMatchObject([{ code: "E-BAD-MEDIA-REF" }]);
  });

  it("ref= on non-media blocks is a corpus/CCLI reference, never checked as a media id", () => {
    expect(
      analyzeDocument(withMediaBlock(MEDIA, "### Song {#song type=song ref=pd-not-a-media-id}")),
    ).toEqual([]);
  });
});
