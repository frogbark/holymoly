/**
 * S-04 parser unit tests: info-tag tokenization (SPEC §4.1), section/block
 * structure (§4), attributed lines and @lang variants (§4.4, §9.1), stanza
 * breaks (§4.3), body diagnostics (§12.1), and the purity guarantee (the
 * parse/serialize/analyze modules never touch node APIs).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { parseDocument, parseInfoTag } from "./parse.js";
import type { AttributedLineNode, ParagraphNode, RubricTextNode } from "./model.js";

const FM = `---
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
---
`;

const doc = (body: string, frontmatter = FM) => parseDocument(frontmatter + body);
const errorCodes = (body: string, frontmatter = FM) =>
  doc(body, frontmatter).diagnostics.filter((d) => d.severity !== "warning").map((d) => d.code);

describe("info tags (SPEC §4.1)", () => {
  it("tokenizes id, classes, and bare attrs", () => {
    expect(parseInfoTag("#psalm type=psalm .responsive antiphon=v7 convention=elw")).toEqual({
      id: "psalm",
      classes: ["responsive"],
      attrs: { type: "psalm", antiphon: "v7", convention: "elw" },
    });
  });

  it("handles double-quoted values with spaces", () => {
    expect(parseInfoTag('#r type=reading citation="Isaiah 64:1-9"').attrs["citation"]).toBe(
      "Isaiah 64:1-9",
    );
  });

  it("handles quoted values containing braces and single quotes", () => {
    const tag = parseInfoTag(`#gathering .section title="{ es: 'Reunión', en: 'Gathering' }"`);
    expect(tag.attrs["title"]).toBe("{ es: 'Reunión', en: 'Gathering' }");
  });

  it("handles single-quoted values symmetrically", () => {
    expect(parseInfoTag("#b type=custom-text label='Synthetic Moment'").attrs["label"]).toBe(
      "Synthetic Moment",
    );
  });

  it("treats a bare token as a flag attr with an empty value", () => {
    expect(parseInfoTag("#b type=rubric standalone").attrs["standalone"]).toBe("");
  });
});

describe("document structure (SPEC §4)", () => {
  it("## opens sections, ### opens blocks; type/id/classes are lifted", () => {
    const { document } = doc(
      "\n## Word {#word .section}\n\n### Psalm {#psalm type=psalm .responsive antiphon=v7}\n\ntext\n",
    );
    expect(document.sections).toHaveLength(1);
    const section = document.sections[0]!;
    expect(section.id).toBe("word");
    expect(section.classes).toEqual(["section"]);
    const block = section.blocks[0]!;
    expect(block.id).toBe("psalm");
    expect(block.type).toBe("psalm");
    expect(block.classes).toEqual(["responsive"]);
    expect(block.attrs).toEqual({ antiphon: "v7" }); // type is lifted out of attrs
  });

  it("a block before any ## lands in an implicit heading-less section", () => {
    const { document } = doc("\n### Orphan {#orphan type=rubric}\n\nSit.\n");
    expect(document.sections).toHaveLength(1);
    expect(document.sections[0]!.headingRaw).toBe("");
    expect(document.sections[0]!.blocks[0]!.id).toBe("orphan");
  });

  it("content before the first heading is preserved as document preamble", () => {
    const { document } = doc("\nA stray preamble line.\n\n## Word {#word .section}\n");
    expect(document.preamble.length).toBeGreaterThan(0);
    expect(document.sections).toHaveLength(1);
  });

  it("records heading line numbers counting from the top of the file", () => {
    const { document } = doc("\n## Word {#word .section}\n");
    // FM spans lines 1-12; the blank body line is 13; the heading is line 14.
    expect(document.sections[0]!.line).toBe(14);
  });
});

describe("attributed lines and language variants (SPEC §4.4, §9.1)", () => {
  it("parses `> **LABEL** text` and `> **LABEL** @lang: text`", () => {
    const { document, diagnostics } = doc(
      "\n## S {#s .section}\n\n### G {#g type=dialogue}\n\n> **P** @en: The Lord be with you.\n> **C** And also with you.\n",
    );
    const [p, c] = document.sections[0]!.blocks[0]!.content.filter(
      (n): n is AttributedLineNode => n.kind === "attributedLine",
    );
    expect(p).toMatchObject({ roleLabel: "P", lang: "en", text: "The Lord be with you." });
    expect(c).toMatchObject({ roleLabel: "C", text: "And also with you." });
    expect(c!.lang).toBeUndefined();
    expect(diagnostics.filter((d) => d.severity !== "warning")).toEqual([]);
  });

  it("folds unattributed continuation lines into the preceding attribution", () => {
    const { document } = doc(
      "\n## S {#s .section}\n\n### Creed {#creed type=creed}\n\n> **C** I believe in God,\n> maker of all things seen and unseen.\n",
    );
    const nodes = document.sections[0]!.blocks[0]!.content.filter(
      (n): n is AttributedLineNode => n.kind === "attributedLine",
    );
    expect(nodes).toHaveLength(1);
    expect(nodes[0]!.text).toBe("I believe in God,\nmaker of all things seen and unseen.");
  });

  it("blockquotes outside the attributed block types stay raw — no E-BAD-ROLE", () => {
    const codes = errorCodes(
      "\n## S {#s .section}\n\n### A {#a type=announcement}\n\n> **Not A Role** a plain markdown quote\n",
    );
    expect(codes).toEqual([]);
  });

  it("resolves list-form roles by slug", () => {
    const fm = FM.replace(/roles:\n  presider: P\n  assembly: C/, "roles: [presider, assembly]");
    expect(
      errorCodes("\n## S {#s .section}\n\n### G {#g type=dialogue}\n\n> **presider** Peace.\n", fm),
    ).toEqual([]);
    expect(
      errorCodes("\n## S {#s .section}\n\n### G {#g type=dialogue}\n\n> **P** Peace.\n", fm),
    ).toEqual(["E-BAD-ROLE"]);
  });

  it("resolves map-form roles by display label, not slug (SPEC §3.3)", () => {
    expect(
      errorCodes("\n## S {#s .section}\n\n### G {#g type=dialogue}\n\n> **P** Peace.\n"),
    ).toEqual([]);
    expect(
      errorCodes("\n## S {#s .section}\n\n### G {#g type=dialogue}\n\n> **presider** Peace.\n"),
    ).toEqual(["E-BAD-ROLE"]);
  });

  it("skips role resolution when roles are missing (E-SCHEMA territory, no cascade)", () => {
    const fm = FM.replace(/roles:\n  presider: P\n  assembly: C\n/, "");
    expect(
      errorCodes("\n## S {#s .section}\n\n### G {#g type=dialogue}\n\n> **Z** Anything.\n", fm),
    ).toEqual([]);
  });
});

describe("stanza breaks and rubric text (SPEC §4.3)", () => {
  it("a line containing only ~ splits stanzas in hymn blocks", () => {
    const { document } = doc(
      "\n## S {#s .section}\n\n### H {#h type=hymn}\n\nstanza one line\n~\nstanza two line\n",
    );
    const kinds = document.sections[0]!.blocks[0]!.content.map((n) => n.kind);
    expect(kinds).toContain("stanzaBreak");
    expect(kinds.filter((k) => k === "paragraph")).toHaveLength(2);
  });

  it("a ~ line outside hymn/psalm blocks stays raw", () => {
    const { document } = doc("\n## S {#s .section}\n\n### R {#r type=reading}\n\n~\n");
    const kinds = document.sections[0]!.blocks[0]!.content.map((n) => n.kind);
    expect(kinds).not.toContain("stanzaBreak");
  });

  it("emphasis-only paragraphs become rubricText, with @lang variants", () => {
    const { document } = doc(
      "\n## S {#s .section}\n\n### R {#r type=reading}\n\n*@en: The lector reads.*\n*@es: El lector lee.*\n",
    );
    const rubric = document.sections[0]!.blocks[0]!.content.find(
      (n): n is RubricTextNode => n.kind === "rubricText",
    );
    expect(rubric?.lines).toEqual([
      { lang: "en", text: "The lector reads." },
      { lang: "es", text: "El lector lee." },
    ]);
  });

  it("plain paragraphs carry @lang line variants (SPEC §9.1)", () => {
    const { document } = doc(
      "\n## S {#s .section}\n\n### T {#t type=custom-text label=x}\n\n@en: Common text.\n@es: Texto común.\n",
    );
    const para = document.sections[0]!.blocks[0]!.content.find(
      (n): n is ParagraphNode => n.kind === "paragraph",
    );
    expect(para?.lines).toEqual([
      { lang: "en", text: "Common text." },
      { lang: "es", text: "Texto común." },
    ]);
  });
});

describe("pack-registry vocabulary (SPEC §3.4, §4.2)", () => {
  // FM without a packs: key — only core types are active.
  const CORE_FM = FM.replace("packs: [liturgy]\n", "");

  it("core types are valid with no packs declared", () => {
    expect(
      errorCodes(
        "\n## Worship {#w .section}\n\n### Opening {#opening type=song ccli=9990101}\n\n### Talk {#talk type=message minutes=20}\n\n### Loop {#loop type=media ref=pre-roll}\n",
        CORE_FM,
      ),
    ).toEqual([]);
  });

  it("a liturgy-pack type without the pack declared is E-UNKNOWN-TYPE naming the pack", () => {
    const result = doc("\n## Word {#w .section}\n\n### Psalm {#psalm type=psalm}\n", CORE_FM);
    const diag = result.diagnostics.find((d) => d.code === "E-UNKNOWN-TYPE");
    expect(diag?.severity).toBe("error");
    expect(diag?.message).toContain("'liturgy'");
    expect(diag?.message).toContain("packs: [liturgy]");
  });

  it("the same document with packs: [liturgy] declared is valid — bare type=, no prefix", () => {
    expect(errorCodes("\n## Word {#w .section}\n\n### Psalm {#psalm type=psalm}\n")).toEqual([]);
  });

  it("song blocks split stanzas/verse groups on ~ like hymn and psalm", () => {
    const { document } = doc(
      "\n## W {#w .section}\n\n### S {#s type=song ref=pd-synth}\n\nverse one line\n~\nverse two line\n",
      CORE_FM,
    );
    const kinds = document.sections[0]!.blocks[0]!.content.map((n) => n.kind);
    expect(kinds).toContain("stanzaBreak");
  });

  it("song ccli=/ref=, message minutes=, and media ref= draw no W-UNKNOWN-ATTR", () => {
    const result = doc(
      "\n## W {#w .section}\n\n### A {#a type=song ccli=9990101 ref=pd-synth}\n\n### B {#b type=message minutes=25}\n\n### C {#c type=media ref=loop}\n",
      CORE_FM,
    );
    expect(result.diagnostics.filter((d) => d.code === "W-UNKNOWN-ATTR")).toEqual([]);
  });

  it("an unregistered pack contributes no types — its types stay E-UNKNOWN-TYPE", () => {
    const fm = FM.replace("packs: [liturgy]", "packs: [synthpack]");
    const result = doc("\n## W {#w .section}\n\n### X {#x type=skit}\n", fm);
    const diag = result.diagnostics.find((d) => d.code === "E-UNKNOWN-TYPE");
    expect(diag?.message).toContain("custom-text");
  });
});

describe("body diagnostics (SPEC §12.1)", () => {
  it("E-DUP-ID on duplicate ids, across sections and blocks", () => {
    expect(
      errorCodes("\n## A {#same .section}\n\n### B {#same type=rubric}\n\nSit.\n"),
    ).toEqual(["E-DUP-ID"]);
  });

  it("E-UNKNOWN-TYPE on a type outside the active vocabulary", () => {
    const result = doc("\n## S {#s .section}\n\n### X {#x type=skit}\n");
    const diag = result.diagnostics.find((d) => d.code === "E-UNKNOWN-TYPE");
    expect(diag?.severity).toBe("error");
    expect(diag?.message).toContain("skit");
    expect(diag?.line).toBe(16); // FM lines 1-12, blank 13, ## 14, blank 15, ### 16
  });

  it("E-UNKNOWN-TYPE with a missing-type message when type= is absent", () => {
    const result = doc("\n## S {#s .section}\n\n### X {#x .corporate}\n");
    const diag = result.diagnostics.find((d) => d.code === "E-UNKNOWN-TYPE");
    expect(diag?.message).toContain("missing type=");
  });

  it("W-UNKNOWN-ATTR on un-namespaced unknown attrs; x-<vendor>-<name> passes silently", () => {
    const result = doc(
      "\n## S {#s .section}\n\n### H {#h type=hymn ref=synth-01 mystery=1 x-acme-glow=on}\n",
    );
    const warnings = result.diagnostics.filter((d) => d.code === "W-UNKNOWN-ATTR");
    expect(warnings).toHaveLength(1);
    expect(warnings[0]!.message).toContain("'mystery'");
    expect(result.diagnostics.filter((d) => d.severity !== "warning")).toEqual([]);
  });

  it("known common attrs (background, motion) and per-type attrs draw no warning", () => {
    const result = doc(
      "\n## S {#s .section}\n\n### C {#c type=creed motion=none background=bg-x}\n",
    );
    expect(result.diagnostics.filter((d) => d.code === "W-UNKNOWN-ATTR")).toEqual([]);
  });

  it("E-NO-FRONTMATTER is fatal but the body still parses", () => {
    const { document, diagnostics } = parseDocument("## S {#s .section}\n\n### R {#r type=rubric}\n");
    expect(diagnostics.map((d) => d.code)).toContain("E-NO-FRONTMATTER");
    expect(document.frontmatter).toBeNull();
    expect(document.sections).toHaveLength(1);
  });
});

describe("purity: the parser stack never touches node APIs", () => {
  const PURE_MODULES = [
    "core.ts",
    "parse.ts",
    "serialize.ts",
    "analyze.ts",
    "model.ts",
    "frontmatter.ts",
    "diagnostics.ts",
    "person-data.ts",
    "emit-bulletin.ts",
  ];

  /**
   * Read a module with comments stripped, so these assertions are about CODE
   * and not about prose. Without this, a docstring that merely NAMES a node API
   * in order to explain why the module avoids it would fail the scan — the
   * regexes cannot tell an import from a sentence about imports.
   */
  const readModuleCode = (name: string): string =>
    readFileSync(fileURLToPath(new URL(name, import.meta.url)), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "") // block and JSDoc comments
      .replace(/^\s*\/\/.*$/gm, ""); // whole-line comments

  const expectPure = (name: string, code: string): void => {
    expect(code, `src/${name}`).not.toMatch(/from "node:/);
    expect(code, `src/${name}`).not.toMatch(/require\(/);
    expect(code, `src/${name}`).not.toMatch(/\bprocess\./);
    expect(code, `src/${name}`).not.toMatch(/import\.meta/);
  };

  it.each(PURE_MODULES)("src/%s has no node builtins or process access", (name) => {
    expectPure(name, readModuleCode(name));
  });

  /**
   * The per-module check above is necessary but not sufficient for an ENTRY
   * POINT: core.ts is a barrel, so a node builtin one hop away would leave its
   * own source spotless while still breaking every browser consumer. Walk the
   * relative-import graph and prove the whole reachable set is pure — this is
   * the test that would have caught `./core` re-exporting the validator.
   */
  it("the ./core entry's whole import graph is pure, transitively", () => {
    // Every way one module can name another: `import|export ... from "x"`, a
    // bare side-effect `import "x"`, and a dynamic `import("x")`. Matching only
    // ` from "` would walk right past a side-effect import — which is precisely
    // how a node builtin could enter the graph without this test noticing.
    const RELATIVE_SPECIFIER = /(?:\bfrom|\bimport)\s*\(?\s*"(\.[^"]+)"/g;
    const seen = new Set<string>();

    const walk = (name: string): void => {
      if (seen.has(name)) return;
      seen.add(name);
      const code = readModuleCode(name);
      expectPure(name, code);
      for (const match of code.matchAll(RELATIVE_SPECIFIER)) {
        walk(match[1]!.replace(/^\.\//, "").replace(/\.js$/, ".ts"));
      }
    };

    walk("core.ts");

    // Sanity: the walk really did reach the leaves, and really did stop short
    // of the node-only modules.
    expect([...seen]).toEqual(expect.arrayContaining(PURE_MODULES));
    expect([...seen]).not.toContain("validate.ts");
    expect([...seen]).not.toContain("bundle.ts");
    expect([...seen]).not.toContain("index.ts");
  });
});
