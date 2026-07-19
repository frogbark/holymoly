/**
 * S-06 reference bulletin.md emitter (SPEC Appendix A). PURE — no node
 * builtins, no filesystem; `emitBulletin` is a function of the document model.
 *
 * The emission TARGET is bulletin.md v1.0 **as data**: this module writes
 * documents that conform to the published bulletin.md spec (frontmatter with
 * `bulletin_spec: "1.0"`, `## Title {.section type=…}` sections, responsive
 * `- leader:`/`- people:` lines, canonical §11.4 formatting) without ever
 * importing @holymoly/bulletin-md code — siblings, never parent/child. An
 * eslint no-restricted-imports rule enforces the boundary in CI.
 *
 * Emission is a lossy print projection by design: media, cues, surfaces, and
 * theme are presentation-plane and are NOT emitted (Appendix A).
 *
 * Appendix A leaves gaps; this emitter pins them (fixtures byte-pin each):
 * - A worship `##` section becomes a bulletin `## <title> {.section
 *   type=custom}` grouping header; its blocks follow as their own sections.
 * - `hymn` and `song` → `type=hymn ref=<block id>`: the title lives in the
 *   heading; when the block carries stanza content the body is the stanza
 *   count (`<n> stanzas`; count = stanza breaks + 1), and a reference-only
 *   block (`ccli=`/`ref=` with no stanza content — the common contemporary
 *   shape) is a titled placeholder. Hymn/song text is NOT emitted — bulletins
 *   print licensed songs via their own licensing pipeline, never via this
 *   projection. `ccli=`/`ref=` are references, not print content (Appendix A).
 * - The attributed-line family (`psalm`, `dialogue`, `confession`, `creed`,
 *   `prayer` — the SPEC §4.3 attributed types) maps to `type=responsive` when
 *   the block contains attributed lines. Role mapping: the `assembly` role
 *   slug becomes `people`; every other role is `leader` (bulletin.md knows
 *   only that pair). Stanza breaks inside responsive psalmody are dropped —
 *   bulletin responsive sections are flat.
 * - Without attributed lines: `prayer` → `type=prayer` prose; `psalm`,
 *   `dialogue`, `confession`, `creed` → `type=custom` prose.
 * - `institution` (absent from the Appendix A table, and not an attributed
 *   type per §4.3) maps to `type=custom` — its content is typically rubric
 *   or prose, and its §7.3 motion restriction has no print meaning.
 * - `reading` → `type=scripture`; the body opens with `<citation>
 *   (<translation>)` when the attrs carry them, then any reading text or
 *   rubric lines the document holds.
 * - `sermon-slot` and `message` → `type=sermon`, `music-slot` → `type=music`:
 *   titled placeholders. `minutes=` (a runtime duration hint) and `performer=`
 *   (a role slug, not a printable name) are not emitted.
 * - `media` blocks are NOT emitted — presentation-plane, exactly like the
 *   `media` manifest itself (Appendix A).
 * - `announcement` blocks aggregate into ONE trailing `## Announcements
 *   {.section type=announcements}` section: each block contributes its title
 *   as a bold line, then its content. The heading is "Announcements" in v0
 *   regardless of service language.
 * - `rubric` blocks become italicized lines appended to the previously
 *   emitted section (bulletin's print convention); a leading rubric with no
 *   preceding section falls back to its own `type=custom` section.
 * - `custom-text` → `type=custom` (the `label=` attr, when present, becomes
 *   the title). Unknown/missing block types also fall back to `type=custom` —
 *   the validator owns E-UNKNOWN-TYPE; emission is best-effort.
 *
 * Language (Appendix A: `service.languages` + surface `print.language`):
 * - `opts.language` wins when given; otherwise the `print` surface policy is
 *   consulted; otherwise the service primary language.
 * - `both-side-by-side` and `both-stacked` are not implementable in a single
 *   v0 emission — the emitter falls back to the PRIMARY language only and
 *   reports warning `W-EMIT-LANG` naming the limitation. (A future revision
 *   may emit true side-by-side print layout.)
 * - Content lines tagged `@<lang>:` are emitted only for the selected
 *   language; untagged lines serve all languages (SPEC §9.1).
 */
import { parse as parseYaml } from "yaml";

import type { Diagnostic } from "./diagnostics.js";
import type {
  Block,
  ContentNode,
  LangLine,
  Section,
  WorshipDocument,
} from "./model.js";

export interface EmitBulletinOptions {
  /** Emit this language (overrides the document's print-surface policy). */
  language?: string;
}

export interface EmitBulletinResult {
  /** A bulletin.md v1.0 document. */
  text: string;
  diagnostics: Diagnostic[];
}

/** The bulletin.md spec version this emitter targets — as data, never as code. */
export const EMITTED_BULLETIN_SPEC = "1.0";

/** The SPEC §4.3 attributed-line block types (institution is NOT one). */
const ATTRIBUTED_FAMILY = new Set(["psalm", "dialogue", "confession", "creed", "prayer"]);

/** YAML scalars we can emit bare without changing their meaning. */
const BARE_YAML_SCALAR = /^[A-Za-z0-9][A-Za-z0-9 .,'&()/·-]*$/;

function yamlScalar(value: string): string {
  return BARE_YAML_SCALAR.test(value) && !/\s$/.test(value)
    ? value
    : `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Resolve a language-parameterized string (SPEC §9.1) to one language. */
function langString(value: unknown, lang: string | undefined, primary: string | undefined): string | undefined {
  if (typeof value === "string") return value;
  const map = record(value);
  const keys = Object.keys(map);
  if (keys.length === 0) return undefined;
  for (const candidate of [lang, primary, ...keys]) {
    if (candidate !== undefined && typeof map[candidate] === "string") return map[candidate] as string;
  }
  return undefined;
}

/** Keep the lines serving the selected language (untagged lines serve all). */
function selectLines(lines: LangLine[], lang: string | undefined): string[] {
  return lines
    .filter((l) => l.lang === undefined || lang === undefined || l.lang === lang)
    .map((l) => l.text);
}

/** Label → role slug, from the document's roles map/list (SPEC §3.3). */
function labelToSlug(rolesValue: unknown): Map<string, string> {
  const map = new Map<string, string>();
  if (Array.isArray(rolesValue)) {
    for (const slug of rolesValue) {
      if (typeof slug === "string") map.set(slug, slug);
    }
    return map;
  }
  for (const [slug, label] of Object.entries(record(rolesValue))) {
    if (typeof label === "string") map.set(label, slug);
  }
  return map;
}

interface EmitContext {
  lang: string | undefined;
  primary: string | undefined;
  labelToSlug: Map<string, string>;
}

/** A bulletin section under construction: heading line + body chunks. */
interface OutSection {
  heading: string;
  chunks: string[];
}

function headingLine(title: string, type: string, ref?: string): string {
  const attrs = ref !== undefined ? `{.section type=${type} ref=${ref}}` : `{.section type=${type}}`;
  return `## ${title || "Untitled"} ${attrs}`;
}

/** bulletin.md responsive role for a worship role label (assembly → people). */
function responsiveRole(label: string, ctx: EmitContext): "leader" | "people" {
  return ctx.labelToSlug.get(label) === "assembly" ? "people" : "leader";
}

/**
 * Emit a block's content as bulletin body chunks. `responsive` switches
 * attributed lines between `- role:` list items and plain text.
 */
function contentChunks(content: ContentNode[], ctx: EmitContext, responsive: boolean): string[] {
  const chunks: string[] = [];
  let listRun: string[] = [];

  const flushList = (): void => {
    if (listRun.length > 0) {
      chunks.push(listRun.join("\n"));
      listRun = [];
    }
  };

  for (const node of content) {
    switch (node.kind) {
      case "attributedLine": {
        if (node.lang !== undefined && ctx.lang !== undefined && node.lang !== ctx.lang) break;
        const text = node.text.split("\n").join(" ").trim();
        if (text === "") break;
        if (responsive) {
          listRun.push(`- ${responsiveRole(node.roleLabel, ctx)}: ${text}`);
        } else {
          flushList();
          chunks.push(text);
        }
        break;
      }
      case "paragraph": {
        flushList();
        const lines = selectLines(node.lines, ctx.lang);
        if (lines.length > 0) chunks.push(lines.join("\n"));
        break;
      }
      case "rubricText": {
        flushList();
        const lines = selectLines(node.lines, ctx.lang);
        if (lines.length > 0) chunks.push(lines.map((l) => `*${l}*`).join("\n"));
        break;
      }
      case "stanzaBreak":
        // Dropped: bulletin sections are flat; hymn stanza counts are
        // computed, not serialized (module header).
        break;
      case "raw": {
        const text = node.raw.trim();
        if (text !== "") {
          flushList();
          chunks.push(text);
        }
        break;
      }
    }
  }
  flushList();
  return chunks;
}

function blockTitle(block: Block, ctx: EmitContext): string {
  const fromAttr = titleFromAttr(block.attrs["title"], ctx);
  if (fromAttr !== undefined) return fromAttr;
  if (block.type === "custom-text" && block.attrs["label"] !== undefined && block.attrs["label"] !== "") {
    return block.attrs["label"];
  }
  return block.title;
}

/** An info-tag `title=` attr may carry a YAML flow language map (SPEC §9.1). */
function titleFromAttr(value: string | undefined, ctx: EmitContext): string | undefined {
  if (value === undefined || value === "") return undefined;
  let parsed: unknown = value;
  if (value.trimStart().startsWith("{")) {
    try {
      parsed = parseYaml(value);
    } catch {
      parsed = value;
    }
  }
  return langString(parsed, ctx.lang, ctx.primary);
}

function hasAttributedLines(block: Block): boolean {
  return block.content.some((n) => n.kind === "attributedLine");
}

function emitBlock(block: Block, ctx: EmitContext): OutSection | null {
  const title = blockTitle(block, ctx);
  const type = block.type ?? "";

  if (type === "hymn" || type === "song") {
    // Reference-only blocks (ccli=/ref= and no stanza content — the common
    // contemporary shape) are titled placeholders; a stanza count of a block
    // that carries no stanzas would be an invention (module header).
    const hasStanzaContent = block.content.some(
      (n) => n.kind !== "raw" || n.raw.trim() !== "",
    );
    if (!hasStanzaContent) {
      return { heading: headingLine(title, "hymn", block.id), chunks: [] };
    }
    const stanzas = block.content.filter((n) => n.kind === "stanzaBreak").length + 1;
    return {
      heading: headingLine(title, "hymn", block.id),
      chunks: [`${stanzas} ${stanzas === 1 ? "stanza" : "stanzas"}`],
    };
  }

  if (type === "media") {
    return null; // presentation-plane, like the media manifest (Appendix A)
  }

  if (type === "reading") {
    const chunks: string[] = [];
    const citation = block.attrs["citation"];
    if (citation !== undefined && citation !== "") {
      const translation = block.attrs["translation"];
      chunks.push(translation !== undefined && translation !== "" ? `${citation} (${translation})` : citation);
    }
    chunks.push(...contentChunks(block.content, ctx, false));
    return { heading: headingLine(title, "scripture"), chunks };
  }

  if (ATTRIBUTED_FAMILY.has(type)) {
    if (hasAttributedLines(block)) {
      return { heading: headingLine(title, "responsive"), chunks: contentChunks(block.content, ctx, true) };
    }
    const fallback = type === "prayer" ? "prayer" : "custom";
    return { heading: headingLine(title, fallback), chunks: contentChunks(block.content, ctx, false) };
  }

  if (type === "sermon-slot" || type === "message") {
    return { heading: headingLine(title, "sermon"), chunks: [] };
  }

  if (type === "music-slot") {
    return { heading: headingLine(title, "music"), chunks: [] };
  }

  // custom-text, unknown, and missing types: best-effort custom section.
  return { heading: headingLine(title, "custom"), chunks: contentChunks(block.content, ctx, false) };
}

function sectionTitle(section: Section, ctx: EmitContext): string {
  return titleFromAttr(section.attrs["title"], ctx) ?? section.title;
}

/**
 * Emit a worship.md document as a bulletin.md v1.0 document (Appendix A).
 * Pure and best-effort: structurally broken documents still emit a valid
 * bulletin skeleton; conformance problems are the validator's to report.
 */
export function emitBulletin(
  document: WorshipDocument,
  opts: EmitBulletinOptions = {},
): EmitBulletinResult {
  const diagnostics: Diagnostic[] = [];
  const fm = record(document.frontmatter?.data);
  const service = record(fm["service"]);
  const languagesValue = service["languages"];
  const languages = Array.isArray(languagesValue)
    ? languagesValue.filter((l): l is string => typeof l === "string")
    : [];
  const primary = languages[0];

  // Language selection: opts.language, else the print surface policy, else primary.
  let lang = opts.language;
  if (lang === undefined) {
    const printPolicy = record(record(fm["surfaces"])["print"])["language"];
    if (printPolicy === "secondary" && languages.length > 1) {
      lang = languages[1];
    } else if (printPolicy === "both-side-by-side" || printPolicy === "both-stacked") {
      lang = primary;
      diagnostics.push({
        code: "W-EMIT-LANG",
        severity: "warning",
        path: "surfaces.print.language",
        message: `print language policy '${String(printPolicy)}' is not yet supported by the reference bulletin emitter — emitting the primary language ('${primary ?? "?"}') only (SPEC Appendix A)`,
      });
    } else {
      lang = primary;
    }
  }

  const ctx: EmitContext = { lang, primary, labelToSlug: labelToSlug(fm["roles"]) };

  // Frontmatter, in bulletin.md's canonical §4.1 key order.
  const fmLines = ["---", `bulletin_spec: "${EMITTED_BULLETIN_SPEC}"`];
  const church = langString(record(fm["congregation"])["display_name"], lang, primary);
  if (church !== undefined) fmLines.push(`church: ${yamlScalar(church)}`);
  const date = service["date"];
  if (typeof date === "string" && date !== "") fmLines.push(`service_date: ${date}`);
  const time = service["time"];
  if (typeof time === "string" && time !== "") fmLines.push(`service_time: "${time}"`);
  fmLines.push("---");

  const out: OutSection[] = [];
  const announcements: Block[] = [];

  for (const section of document.sections) {
    const title = sectionTitle(section, ctx);
    if (title !== "") {
      out.push({ heading: headingLine(title, "custom"), chunks: contentChunks(section.leading, ctx, false) });
    }
    for (const block of section.blocks) {
      if (block.type === "announcement") {
        announcements.push(block);
        continue;
      }
      if (block.type === "rubric") {
        // Italicized rubric lines attached to the preceding section
        // (bulletin's print convention); leading rubric falls back to its
        // own custom section (module header).
        const chunks = contentChunks(block.content, ctx, false).map((chunk) =>
          chunk
            .split("\n")
            .map((line) => (line.startsWith("*") && line.endsWith("*") ? line : `*${line}*`))
            .join("\n"),
        );
        const previous = out[out.length - 1];
        if (previous !== undefined) previous.chunks.push(...chunks);
        else out.push({ heading: headingLine(blockTitle(block, ctx), "custom"), chunks });
        continue;
      }
      const emitted = emitBlock(block, ctx);
      if (emitted !== null) out.push(emitted);
    }
  }

  if (announcements.length > 0) {
    const chunks: string[] = [];
    for (const block of announcements) {
      const title = blockTitle(block, ctx);
      if (title !== "") chunks.push(`**${title}**`);
      chunks.push(...contentChunks(block.content, ctx, false));
    }
    out.push({ heading: headingLine("Announcements", "announcements"), chunks });
  }

  const body = out
    .map((s) => (s.chunks.length > 0 ? `${s.heading}\n${s.chunks.join("\n\n")}` : s.heading))
    .join("\n\n");

  const text = body === "" ? `${fmLines.join("\n")}\n` : `${fmLines.join("\n")}\n\n${body}\n`;
  return { text, diagnostics };
}
