/**
 * S-06 emitter tests (SPEC Appendix A): the three repository examples emit
 * byte-identically to their pinned fixtures; the output is structurally sound
 * bulletin.md v1.0 (asserted against bulletin.md's published SPEC as data —
 * never against bulletin-md code); language selection follows the print
 * surface policy with opts.language as the override.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { emitBulletin } from "./emit-bulletin.js";
import { parseDocument } from "./parse.js";

const FIXTURES = fileURLToPath(new URL("../conformance/fixtures/emission/", import.meta.url));
const EXAMPLES = fileURLToPath(new URL("../../../examples/", import.meta.url));

const FIXTURE_NAMES = [
  "01-eucharist-en",
  "02-servicio-es",
  "03-bilingual",
  "04-setlist-en",
] as const;

const emitFixture = (name: string) => {
  const source = readFileSync(join(FIXTURES, `${name}.worship.md`), "utf8");
  return emitBulletin(parseDocument(source).document);
};

describe("emission fixtures (byte-pinned)", () => {
  it.each(FIXTURE_NAMES)("%s emits byte-identically to its expected bulletin", (name) => {
    const expected = readFileSync(join(FIXTURES, `${name}.expected.bulletin.md`), "utf8");
    expect(emitFixture(name).text).toBe(expected);
  });

  it.each(FIXTURE_NAMES)("%s.worship.md stays in sync with examples/", (name) => {
    expect(readFileSync(join(FIXTURES, `${name}.worship.md`), "utf8")).toBe(
      readFileSync(join(EXAMPLES, `${name}.worship.md`), "utf8"),
    );
  });
});

/**
 * Structural sanity, written against bulletin.md SPEC §3–§7 and §11.4 as
 * data: required versioned frontmatter, well-formed typed section headings
 * drawn from the closed v1.0 type set, well-formed responsive lines, exactly
 * one blank line between sections, and no unresolved merge tags.
 */
describe("emitted documents are plausible bulletin.md v1.0", () => {
  const BULLETIN_TYPES = "music|hymn|scripture|prayer|responsive|sermon|announcements|table|custom";
  const HEADING = new RegExp(`^## .+ \\{\\.section type=(?:${BULLETIN_TYPES})(?: ref=[a-z][a-z0-9_-]{0,63})?\\}$`);

  it.each(FIXTURE_NAMES)("%s: frontmatter, headings, responsive lines, spacing", (name) => {
    const { text } = emitFixture(name);
    expect(text.startsWith('---\nbulletin_spec: "1.0"\n')).toBe(true);
    expect(text.endsWith("\n")).toBe(true);
    expect(text).not.toContain("{{"); // no merge tags — content is literal
    expect(text).not.toMatch(/\n\n\n/); // exactly one blank line between sections (§11.4)

    const body = text.split(/\n---\n/)[1] ?? "";
    for (const line of body.split("\n")) {
      if (line.startsWith("## ")) expect(line).toMatch(HEADING);
      if (line.startsWith("- ")) expect(line).toMatch(/^- (?:leader|people): \S/);
    }
    expect(body).toMatch(/^\n## /); // one blank line after frontmatter, then a section
  });

  it("presentation-plane data (media, cues, surfaces, theme) is not emitted", () => {
    const { text } = emitFixture("01-eucharist-en");
    for (const needle of ["media", "cues", "surfaces", "theme", "sha256", "bg-advent1"]) {
      expect(text).not.toContain(needle);
    }
  });
});

describe("language selection (Appendix A + SPEC §9)", () => {
  it("emits the service primary language by default (Spanish example emits Spanish)", () => {
    const { text, diagnostics } = emitFixture("02-servicio-es");
    expect(diagnostics).toEqual([]);
    expect(text).toContain("- people: Demos gracias a Dios.");
    expect(text).toContain("*El lector proclama la lectura designada.*");
    expect(text).not.toContain("Thanks be to God");
  });

  it("both-side-by-side pairs adjacent counterpart lines with a middot", () => {
    const { text, diagnostics } = emitFixture("03-bilingual");
    expect(diagnostics).toEqual([]);
    expect(text).toContain(
      "- leader: La gracia de nuestro Señor Jesucristo sea con todos ustedes. · The grace of our Lord Jesus Christ be with you all.",
    );
    expect(text).toContain("- people: Y también contigo. · And also with you.");
    // Counterpart rubric lines pair inside one italic line.
    expect(text).toContain(
      "*El lector proclama el evangelio de la Natividad. · The lector proclaims the Nativity gospel.*",
    );
    // Language-mapped titles render both languages.
    expect(text).toContain("## Reunión · Gathering {.section type=custom}");
  });

  it("both-stacked keeps every language's line, in authored order, unpaired", () => {
    const source = readFileSync(join(FIXTURES, "03-bilingual.worship.md"), "utf8").replace(
      "both-side-by-side",
      "both-stacked",
    );
    const { text, diagnostics } = emitBulletin(parseDocument(source).document);
    expect(diagnostics).toEqual([]);
    expect(text).toContain("- leader: La gracia de nuestro Señor Jesucristo sea con todos ustedes.");
    expect(text).toContain("- leader: The grace of our Lord Jesus Christ be with you all.");
    expect(text).toContain("- people: Y también contigo.");
    expect(text).toContain("- people: And also with you.");
    expect(text).not.toContain("contigo. · And");
  });

  it("a both policy on a monolingual service emits the primary language, no warning", () => {
    const { text, diagnostics } = emitBulletin(
      parseDocument(`---
worship: "0.1"
service:
  date: 2026-08-09
  languages: [es]
surfaces:
  print: { language: both-side-by-side }
roles:
  presider: P
  assembly: C
---

## Palabra {.section}

### Saludo {#saludo type=dialogue}

> **P** El Señor esté con ustedes.
> **C** Y también contigo.
`).document,
    );
    expect(diagnostics).toEqual([]);
    expect(text).toContain("- people: Y también contigo.");
  });

  it("side-by-side pairs only true counterparts: same role, complementary languages", () => {
    const { text, diagnostics } = emitBulletin(
      parseDocument(`---
worship: "0.1"
service:
  date: 2026-08-09
  languages: [es, en]
surfaces:
  print: { language: both-side-by-side }
roles:
  presider: P
  assembly: C
---

## Palabra {.section}

### Saludo {#saludo type=dialogue}

> **P** @es: Sólo en español.
> **C** @en: Only in English.
> **C** Amen.
`).document,
    );
    expect(diagnostics).toEqual([]);
    // Different roles: never paired.
    expect(text).toContain("- leader: Sólo en español.");
    expect(text).toContain("- people: Only in English.");
    // Untagged lines serve all languages and emit exactly once.
    expect(text.match(/Amen\./g)).toHaveLength(1);
    expect(text).not.toContain("·");
  });

  it("opts.language overrides the print policy (bilingual example in English)", () => {
    const source = readFileSync(join(FIXTURES, "03-bilingual.worship.md"), "utf8");
    const { text, diagnostics } = emitBulletin(parseDocument(source).document, { language: "en" });
    expect(diagnostics).toEqual([]);
    expect(text).toContain("- people: And also with you.");
    expect(text).toContain("*The lector proclaims the Nativity gospel.*");
    expect(text).not.toContain("Y también contigo.");
    // The section title attr carries a language map (SPEC §9.1) — resolved per language.
    expect(text).toContain("## Gathering {.section type=custom}");
  });
});

describe("mapping decisions pinned beyond the fixtures", () => {
  const FM = `---
worship: "0.1"
packs: [liturgy]
service:
  date: 2026-11-29
  languages: [en]
congregation:
  ref: "5f1c9a70-3e42-4b8d-a1f6-08c2d94e7b31"
roles: [presider, assembly]
---
`;
  const emit = (body: string, frontmatter = FM) =>
    emitBulletin(parseDocument(frontmatter + body).document);

  it("a document with only unsupported-for-print content emits a valid skeleton", () => {
    const skeletonFm = `---
worship: "0.1"
service:
  date: 2026-11-29
  languages: [en]
congregation:
  ref: "5f1c9a70-3e42-4b8d-a1f6-08c2d94e7b31"
roles: [presider, assembly]
media:
  - id: bg-x
    kind: image
    hash: "sha256:1f4e0c6b9a2d8e7f3c5a0b1d2e4f6a8c9b0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f"
    source: "library:synthetic/x"
cues:
  motion_defaults:
    hymn: reveal
theme:
  id: winter
---
`;
    const { text, diagnostics } = emit("", skeletonFm);
    expect(diagnostics).toEqual([]);
    expect(text).toBe('---\nbulletin_spec: "1.0"\nservice_date: 2026-11-29\n---\n');
  });

  it("announcement blocks aggregate into one trailing announcements section", () => {
    const { text } = emit(
      `
## Gathering {#g .section}

### Bake Sale {#a1 type=announcement}

Synthetic bake sale, Saturday.

## Sending {#s .section}

### Choir Rehearsal {#a2 type=announcement}

Synthetic rehearsal, Wednesday.
`,
    );
    const occurrences = text.match(/\{\.section type=announcements\}/g) ?? [];
    expect(occurrences).toHaveLength(1);
    const tail = text.slice(text.indexOf("## Announcements"));
    expect(tail).toContain("**Bake Sale**\n\nSynthetic bake sale, Saturday.");
    expect(tail).toContain("**Choir Rehearsal**\n\nSynthetic rehearsal, Wednesday.");
  });

  it("rubric blocks become italic lines on the preceding section", () => {
    const { text } = emit(
      `
## Word {#w .section}

### Reading {#r type=reading citation="Isaiah 64:1-9"}

### Stand {#st type=rubric}

The assembly stands.
`,
    );
    expect(text).toContain("## Reading {.section type=scripture}\nIsaiah 64:1-9\n\n*The assembly stands.*");
    expect(text).not.toContain("## Stand");
  });

  it("hymns emit a singular stanza count", () => {
    const { text } = emit("\n## G {#g .section}\n\n### One Verse {#h type=hymn}\n\nOnly stanza here.\n");
    expect(text).toContain("## One Verse {.section type=hymn ref=h}\n1 stanza\n");
  });

  it("institution (absent from the Appendix A table) maps to a custom prose section", () => {
    const prose = emit("\n## M {#m .section}\n\n### Institution {#i type=institution}\n\n*Spoken over bread and cup.*\n");
    expect(prose.text).toContain("## Institution {.section type=custom}\n*Spoken over bread and cup.*");
  });

  it("prayer without attributed lines maps to a prose prayer section", () => {
    const { text } = emit("\n## W {#w .section}\n\n### Collect {#c type=prayer}\n\nSynthetic collect text.\n");
    expect(text).toContain("## Collect {.section type=prayer}\nSynthetic collect text.");
  });

  it("folded attributed continuations join into one responsive line", () => {
    const { text } = emit(
      "\n## W {#w .section}\n\n### Litany {#l type=prayer}\n\n> **assembly** Line one,\n> line two.\n",
    );
    expect(text).toContain("- people: Line one, line two.");
  });

  it("list-form roles use slugs as labels; assembly maps to people", () => {
    const { text } = emit(
      "\n## W {#w .section}\n\n### D {#d type=dialogue}\n\n> **presider** Peace.\n> **assembly** Amen.\n",
    );
    expect(text).toContain("- leader: Peace.");
    expect(text).toContain("- people: Amen.");
  });

  it("custom-text uses its label= as the section title", () => {
    const { text } = emit(
      '\n## W {#w .section}\n\n### X {#x type=custom-text label="Synthetic Moment"}\n\nFreeform.\n',
    );
    expect(text).toContain("## Synthetic Moment {.section type=custom}\nFreeform.");
  });

  it("sermon- and music-slots emit titled placeholders without runtime hints", () => {
    const { text } = emit(
      "\n## W {#w .section}\n\n### Sermon {#s type=sermon-slot minutes=15}\n\n### Anthem {#a type=music-slot performer=cantor}\n",
    );
    expect(text).toContain("## Sermon {.section type=sermon}\n\n## Anthem {.section type=music}");
    expect(text).not.toContain("minutes");
    expect(text).not.toContain("cantor");
  });

  it("a song with stanza content emits hymn-style with a stanza count", () => {
    const { text } = emit(
      "\n## W {#w .section}\n\n### Original Placeholder {#song type=song ref=pd-synth}\n\nverse one\n~\nverse two\n",
    );
    expect(text).toContain("## Original Placeholder {.section type=hymn ref=song}\n2 stanzas");
  });

  it("a reference-only song (ccli=, no lyrics) is a titled placeholder — no invented stanza count, no ccli in print", () => {
    const { text } = emit(
      "\n## W {#w .section}\n\n### Synthetic Anthem {#song type=song ccli=9990101}\n",
    );
    expect(text).toContain("## Synthetic Anthem {.section type=hymn ref=song}");
    expect(text).not.toContain("stanza");
    expect(text).not.toContain("9990101");
    expect(text).not.toContain("ccli");
  });

  it("message emits a sermon-style titled placeholder (Appendix A)", () => {
    const { text } = emit("\n## W {#w .section}\n\n### Open Hands {#m type=message minutes=25}\n");
    expect(text).toContain("## Open Hands {.section type=sermon}");
    expect(text).not.toContain("minutes");
  });

  it("media blocks are not emitted — presentation-plane like the manifest", () => {
    const { text } = emit(
      "\n## Pre-Service {#p .section}\n\n### Pre-Roll {#loop type=media ref=pre-roll}\n\n*Loop runs until start.*\n",
    );
    expect(text).not.toContain("Pre-Roll");
    expect(text).not.toContain("Loop runs");
    expect(text).toContain("## Pre-Service {.section type=custom}");
  });
});
