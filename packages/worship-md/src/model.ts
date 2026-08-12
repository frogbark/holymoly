/**
 * The worship.md document model (SPEC §2, §4). PURE types — no node builtins.
 *
 * Design rule: every construct the parser produces keeps its exact source text
 * (`raw`, `headingRaw`), so a parsed-then-unmodified document re-serializes
 * byte-identically (SPEC §5). Semantic fields (ids, classes, attrs, node text)
 * are the machine view; the raw fields are the round-trip contract. Raw fields
 * are optional in the types so documents can also be built programmatically —
 * the serializer synthesizes canonical text when raw is absent.
 */

/**
 * The tradition-neutral core block types (SPEC §4.2.1) — always valid, with no
 * pack declared and no pack installed.
 */
export const CORE_BLOCK_TYPES = [
  "song",
  "reading",
  "message",
  "announcement",
  "media",
  "music-slot",
  "rubric",
  "custom-text",
] as const;

/**
 * The v0.1 pack registry (SPEC §4.2): pack id → the block types that pack
 * contributes. Registered only by spec revision — the vocabulary stays closed
 * per document (core + declared packs). v0.1 registers one pack: `liturgy`.
 */
export const PACK_REGISTRY = {
  liturgy: [
    "hymn",
    "psalm",
    "dialogue",
    "prayer",
    "confession",
    "creed",
    "institution",
    "sermon-slot",
  ],
} as const satisfies Record<string, readonly string[]>;

export type PackId = keyof typeof PACK_REGISTRY;

/** Every block type the v0.1 registry knows: core plus all registered packs. */
export const BLOCK_TYPES = [...CORE_BLOCK_TYPES, ...PACK_REGISTRY.liturgy] as const;

export type BlockType = (typeof BLOCK_TYPES)[number];
export type CoreBlockType = (typeof CORE_BLOCK_TYPES)[number];

const CORE_SET: ReadonlySet<string> = new Set(CORE_BLOCK_TYPES);

/**
 * The registered pack that contributes `type`, or undefined for core types and
 * types no registered pack contributes (SPEC §4.2 — the E-UNKNOWN-TYPE message
 * names the missing pack when there is one to name).
 */
export function packOfType(type: string): PackId | undefined {
  for (const [pack, types] of Object.entries(PACK_REGISTRY)) {
    if ((types as readonly string[]).includes(type)) return pack as PackId;
  }
  return undefined;
}

/**
 * The block types valid for a document declaring `packs` (SPEC §3.4, §4.2):
 * the core, plus every declared pack's contribution. Unknown pack ids
 * contribute nothing (they draw W-UNKNOWN-PACK at the validator layer).
 */
export function blockTypesForPacks(packs: readonly string[]): Set<string> {
  const types = new Set<string>(CORE_SET);
  for (const pack of packs) {
    for (const type of (PACK_REGISTRY as Record<string, readonly string[]>)[pack] ?? []) {
      types.add(type);
    }
  }
  return types;
}

/**
 * Block types that carry stanza/verse-group sub-cues (SPEC §7.1: "Stanza/verse-group
 * `n` of a `hymn`, `psalm`, or `song` block has sub-cue `block:<id>#s<n>`"). Every
 * other type has no stanza sub-cues at all, regardless of its content.
 */
export const STANZA_BLOCK_TYPES: ReadonlySet<string> = new Set(["hymn", "psalm", "song"]);

/** One human-readable line, optionally scoped to a language via `@<lang>:` (SPEC §9.1). */
export interface LangLine {
  /** Language code when the line carries an `@<lang>:` prefix; absent = all languages. */
  lang?: string;
  text: string;
}

/** A run of plain content lines (one paragraph). */
export interface ParagraphNode {
  kind: "paragraph";
  lines: LangLine[];
  raw?: string;
}

/**
 * A line spoken by a role: `> **LABEL** text` or `> **LABEL** @lang: text`
 * (SPEC §4.4, §9.1). Unattributed blockquote continuation lines are folded
 * into the preceding attribution (`text` becomes multi-line).
 */
export interface AttributedLineNode {
  kind: "attributedLine";
  /** The bolded display label as written; resolves to a role slug via `roles` (§3.3). */
  roleLabel: string;
  lang?: string;
  text: string;
  raw?: string;
}

/** A stanza/verse-group break: a line containing only `~` (SPEC §4.3). */
export interface StanzaBreakNode {
  kind: "stanzaBreak";
  raw?: string;
}

/** An emphasis-only paragraph — rubric/direction text, e.g. `*The lector reads.*`. */
export interface RubricTextNode {
  kind: "rubricText";
  lines: LangLine[];
  raw?: string;
}

/**
 * The graceful-degradation node (SPEC §12): any content the model does not
 * specialize — blank runs, lists, deeper headings, fences — keeps its exact
 * source text and survives the round trip untouched.
 */
export interface RawNode {
  kind: "raw";
  raw: string;
}

export type ContentNode =
  | ParagraphNode
  | AttributedLineNode
  | StanzaBreakNode
  | RubricTextNode
  | RawNode;

/** A parsed info tag `{#id .class key=value key2="quoted value"}` (SPEC §4.1). */
export interface InfoTag {
  id?: string;
  classes: string[];
  /** Attribute keys in source order. Values of bare flags are `""`. */
  attrs: Record<string, string>;
}

/** A `###` block (SPEC §4). `type` is lifted out of `attrs`; so are `id`/classes. */
export interface Block {
  /** REQUIRED by SPEC §4.1; optional here so malformed documents still parse. */
  id?: string;
  /** The declared `type=` value, verbatim — may be outside the taxonomy (E-UNKNOWN-TYPE). */
  type?: string;
  classes: string[];
  attrs: Record<string, string>;
  /** Heading text with the info tag removed. */
  title: string;
  content: ContentNode[];
  /** Exact source of the heading line, terminator included. */
  headingRaw?: string;
  /** 1-based line number of the heading in the source document. */
  line?: number;
}

/**
 * The number of stanzas/verse-groups in `block`: its `~` separators plus one
 * (SPEC §4.3 — "a line containing only `~` splits stanzas/verse-groups;
 * stanzas number from 1 in document order"). Callers MUST check
 * `STANZA_BLOCK_TYPES` first — for a block whose type carries no stanzas
 * (e.g. `dialogue`), the count returned here is meaningless, not wrong: a
 * stray `~` in a non-stanza block is ordinary content, not a separator.
 */
export function stanzaCount(block: Block): number {
  return block.content.filter((n) => n.kind === "stanzaBreak").length + 1;
}

/** A `##` section (SPEC §4). A block before any `##` gets an implicit section (`headingRaw: ""`). */
export interface Section {
  id?: string;
  classes: string[];
  attrs: Record<string, string>;
  title: string;
  /** Content between the section heading and its first block. */
  leading: ContentNode[];
  blocks: Block[];
  /** Exact source of the heading line; `""` for an implicit section. */
  headingRaw?: string;
  line?: number;
}

/** The machine spine (SPEC §2): parsed YAML value plus its exact source region. */
export interface Frontmatter {
  /** The parsed YAML value; undefined when the YAML failed to parse. */
  data: unknown;
  /** Raw YAML text between the fences. */
  yaml: string;
  /** Exact source of the whole frontmatter region, fences included. */
  raw: string;
}

/** One worship service, in one portable structure (SPEC §2). */
export interface WorshipDocument {
  /** null when the document has no frontmatter fence (E-NO-FRONTMATTER). */
  frontmatter: Frontmatter | null;
  /** Body content before the first heading (usually a single blank line). */
  preamble: ContentNode[];
  sections: Section[];
}
