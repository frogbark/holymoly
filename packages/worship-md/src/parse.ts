/**
 * S-04 reference parser for worship.md (SPEC §2, §4, §9.1, §12).
 *
 * PURE — no node builtins, no process, no filesystem. Runs anywhere JavaScript
 * runs (the jsdom conformance test pins this). The parser is line-based and
 * byte-faithful: every construct keeps its exact source text so that
 * `serializeDocument(parseDocument(text).document) === text` (SPEC §5).
 *
 * Diagnostics produced here (SPEC §12.1): E-NO-FRONTMATTER, E-DUP-ID,
 * E-UNKNOWN-TYPE (including a missing `type=`), E-BAD-ROLE, W-UNKNOWN-ATTR.
 * Cross-checks that need the whole document (E-BAD-CUE, E-BAD-MEDIA-REF) live
 * in analyze.ts; frontmatter schema/§6 enforcement stays in validate.ts.
 */
import { parse as parseYaml } from "yaml";

import type { Diagnostic } from "./diagnostics.js";
import { splitFrontmatter } from "./frontmatter.js";
import {
  blockTypesForPacks,
  packOfType,
  type Block,
  type ContentNode,
  type InfoTag,
  type LangLine,
  type Section,
  type WorshipDocument,
} from "./model.js";

export interface ParseResult {
  document: WorshipDocument;
  diagnostics: Diagnostic[];
}

/** Block types whose blockquote lines are attributed lines (SPEC §4.3). */
const ATTRIBUTED_TYPES = new Set(["dialogue", "psalm", "confession", "creed", "prayer"]);

/** Block types with stanza breaks (SPEC §4.3). */
const STANZA_TYPES = new Set(["hymn", "psalm", "song"]);

/** Un-namespaced attrs known on every block (SPEC §7.3, §10.2). */
const COMMON_BLOCK_ATTRS = new Set(["background", "motion"]);

/** Block-type-specific attrs (SPEC §4.2). */
const TYPE_BLOCK_ATTRS: Record<string, readonly string[]> = {
  song: ["ref", "ccli"],
  reading: ["citation", "translation"],
  message: ["minutes"],
  media: ["ref"],
  "music-slot": ["performer"],
  "custom-text": ["label"],
  hymn: ["ref"],
  psalm: ["antiphon", "convention"],
  "sermon-slot": ["minutes"],
};

/** Extension attrs are namespaced `x-<vendor>-<name>` and pass silently (SPEC §12). */
const EXTENSION_ATTR = /^x-[a-z0-9]+-[a-z0-9][a-z0-9_-]*$/;

const LANG_PREFIX = /^@([a-z]{2,3}):[ \t]?(.*)$/;
const ATTRIBUTED_LINE = /^>[ \t]*\*\*([^*]+)\*\*[ \t]*(.*)$/;
const BLOCKQUOTE_LINE = /^>[ \t]?(.*)$/;
const EMPHASIS_ONLY = /^(?:\*([^*].*?)\*|_([^_].*?)_)[ \t]*$/;
const HEADING = /^(#{2,3})[ \t]+(.*)$/;

/** Split text into lines, each keeping its terminator (last line may lack one). */
function splitLines(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+/g) ?? [];
}

/** A line's content without its terminator (`\n`, `\r\n`, or a stray trailing `\r`). */
function lineContent(rawLine: string): string {
  return rawLine.replace(/\r?\n$/, "").replace(/\r$/, "");
}

function parseLangLine(text: string): LangLine {
  const m = LANG_PREFIX.exec(text);
  return m ? { lang: m[1] as string, text: m[2] as string } : { text };
}

/**
 * Tokenize an info tag body per SPEC §4.1: `#id`, `.class`, `key=value`,
 * `key="quoted value"` (double or single quotes; quoted values may contain
 * spaces and braces). A bare token becomes an attr with value `""`.
 */
export function parseInfoTag(body: string): InfoTag {
  const tag: InfoTag = { classes: [], attrs: {} };
  let i = 0;
  const n = body.length;
  const isSpace = (c: string) => c === " " || c === "\t";

  while (i < n) {
    while (i < n && isSpace(body[i] as string)) i++;
    if (i >= n) break;
    const c = body[i] as string;
    if (c === "#" || c === ".") {
      i++;
      let word = "";
      while (i < n && !isSpace(body[i] as string)) word += body[i++] as string;
      if (word === "") continue;
      if (c === "#") tag.id ??= word;
      else tag.classes.push(word);
      continue;
    }
    let key = "";
    while (i < n && !isSpace(body[i] as string) && body[i] !== "=") key += body[i++] as string;
    if (body[i] !== "=") {
      tag.attrs[key] = ""; // bare flag
      continue;
    }
    i++; // consume '='
    let value = "";
    const q = body[i];
    if (q === '"' || q === "'") {
      i++;
      while (i < n && body[i] !== q) value += body[i++] as string;
      i++; // consume closing quote (or run off the end of a malformed tag)
    } else {
      while (i < n && !isSpace(body[i] as string)) value += body[i++] as string;
    }
    tag.attrs[key] = value;
  }
  return tag;
}

/**
 * Split a heading rest-of-line into title and info tag. The info tag is the
 * region from the first `{` to the final `}` at end of line — quoted attribute
 * values inside it may themselves contain braces.
 */
function splitHeadingRest(rest: string): { title: string; tag: InfoTag | null } {
  const open = rest.indexOf("{");
  const trimmed = rest.replace(/[ \t]+$/, "");
  if (open >= 0 && trimmed.endsWith("}")) {
    return {
      title: rest.slice(0, open).replace(/[ \t]+$/, ""),
      tag: parseInfoTag(trimmed.slice(open + 1, -1)),
    };
  }
  return { title: trimmed, tag: null };
}

/** The set of labels attributed lines may use, resolved per SPEC §3.3, or null when unknowable. */
function roleLabelSet(frontmatterData: unknown): Set<string> | null {
  if (frontmatterData === null || typeof frontmatterData !== "object") return null;
  const roles = (frontmatterData as Record<string, unknown>)["roles"];
  if (Array.isArray(roles)) {
    // List form: labels default to the slug.
    return new Set(roles.filter((r): r is string => typeof r === "string"));
  }
  if (roles !== null && typeof roles === "object") {
    // Map form: the VALUES are the display labels.
    return new Set(
      Object.values(roles as Record<string, unknown>).filter(
        (v): v is string => typeof v === "string",
      ),
    );
  }
  return null; // roles missing/malformed — E-SCHEMA territory; don't cascade E-BAD-ROLE
}

/** The pack ids a document declares (SPEC §3.4); malformed entries are E-SCHEMA territory. */
function declaredPacks(frontmatterData: unknown): string[] {
  if (frontmatterData === null || typeof frontmatterData !== "object") return [];
  const packs = (frontmatterData as Record<string, unknown>)["packs"];
  return Array.isArray(packs) ? packs.filter((p): p is string => typeof p === "string") : [];
}

/** How one body line is treated in the current block context. */
type LineKind =
  | "blank"
  | "heading"
  | "stanzaBreak"
  | "attributed"
  | "blockquote" // blockquote line in an attributed context without a label
  | "rubric"
  | "plain"
  | "raw";

function classify(content: string, block: Block | null): LineKind {
  if (content.trim() === "") return "blank";
  if (HEADING.test(content)) return "heading";
  const inStanzaType = block?.type !== undefined && STANZA_TYPES.has(block.type);
  if (content.trim() === "~") return inStanzaType ? "stanzaBreak" : "raw";
  const inAttributedType = block?.type !== undefined && ATTRIBUTED_TYPES.has(block.type);
  if (content.startsWith(">")) {
    if (!inAttributedType) return "raw";
    return ATTRIBUTED_LINE.test(content) ? "attributed" : "blockquote";
  }
  if (EMPHASIS_ONLY.test(content)) return "rubric";
  if (/^#/.test(content)) return "raw"; // h1/h4+ or unspaced hashes
  if (/^(```|~~~)/.test(content)) return "raw"; // fences
  if (/^ {4,}/.test(content) || content.startsWith("\t")) return "raw"; // indented code
  const t = content.trim();
  if (/^[-*+][ \t]/.test(t) || /^\d+[.)][ \t]/.test(t)) return "raw"; // lists
  if (/^\|/.test(t) || /^([-*_])(\s*\1){2,}\s*$/.test(t)) return "raw"; // tables / thematic breaks
  return "plain";
}

/**
 * Parse a worship.md document into the canonical model plus body diagnostics.
 * Best-effort: structurally broken documents still yield a document that
 * round-trips byte-identically (unknowns are preserved, never dropped — §12).
 */
export function parseDocument(text: string): ParseResult {
  const diagnostics: Diagnostic[] = [];
  const document: WorshipDocument = { frontmatter: null, preamble: [], sections: [] };

  const fm = splitFrontmatter(text);
  let body = text;
  let lineOffset = 0; // lines consumed by the frontmatter region
  if (fm === null) {
    diagnostics.push({
      code: "E-NO-FRONTMATTER",
      severity: "fatal",
      line: 1,
      message:
        "no YAML frontmatter fence found — a worship.md document begins with `---` at byte 0 (SPEC §2)",
    });
  } else {
    let data: unknown;
    try {
      data = parseYaml(fm.yaml);
    } catch (err) {
      diagnostics.push({
        code: "E-NO-FRONTMATTER",
        severity: "fatal",
        line: 1,
        message: `frontmatter is not parseable YAML: ${(err as Error).message}`,
      });
    }
    document.frontmatter = { data, yaml: fm.yaml, raw: fm.raw };
    body = fm.body;
    lineOffset = (fm.raw.match(/\n/g) ?? []).length;
  }

  const labels = roleLabelSet(document.frontmatter?.data);
  // The document's active vocabulary (SPEC §4.2): core + declared packs.
  const activeTypes = blockTypesForPacks(declaredPacks(document.frontmatter?.data));
  const seenIds = new Map<string, number>(); // id → line of first declaration

  const declareId = (id: string | undefined, line: number): void => {
    if (id === undefined) return;
    const first = seenIds.get(id);
    if (first !== undefined) {
      diagnostics.push({
        code: "E-DUP-ID",
        severity: "error",
        line,
        message: `duplicate id '#${id}' — ids are unique per document (first declared on line ${first}; SPEC §4.1)`,
      });
    } else {
      seenIds.set(id, line);
    }
  };

  const checkBlock = (b: Block, line: number): void => {
    const where = b.id !== undefined ? `block '#${b.id}'` : `block '${b.title}'`;
    if (b.type === undefined) {
      diagnostics.push({
        code: "E-UNKNOWN-TYPE",
        severity: "error",
        line,
        message: `${where} is missing type= — every block declares one of the v0.1 block types (SPEC §4.1, §4.2)`,
      });
    } else if (!activeTypes.has(b.type)) {
      const pack = packOfType(b.type);
      diagnostics.push({
        code: "E-UNKNOWN-TYPE",
        severity: "error",
        line,
        message:
          pack !== undefined
            ? `${where} has type '${b.type}', which the '${pack}' pack contributes — this document does not declare that pack; add \`packs: [${pack}]\` to the frontmatter (SPEC §3.4, §4.2)`
            : `${where} has unknown type '${b.type}' — no core type or registered pack contributes it; use custom-text as the escape hatch (SPEC §4.2, §12)`,
      });
    }
    const typed = new Set(b.type !== undefined ? (TYPE_BLOCK_ATTRS[b.type] ?? []) : []);
    for (const key of Object.keys(b.attrs)) {
      if (COMMON_BLOCK_ATTRS.has(key) || typed.has(key) || EXTENSION_ATTR.test(key)) continue;
      diagnostics.push({
        code: "W-UNKNOWN-ATTR",
        severity: "warning",
        line,
        message: `${where} has unknown attribute '${key}' — preserved on round-trip; namespace extensions as x-<vendor>-<name> (SPEC §12)`,
      });
    }
  };

  let section: Section | null = null;
  let block: Block | null = null;

  const currentContent = (): ContentNode[] =>
    block ? block.content : section ? section.leading : document.preamble;

  const lines = splitLines(body);
  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i] as string;
    const content = lineContent(rawLine);
    const lineNo = lineOffset + i + 1;
    const kind = classify(content, block);

    if (kind === "heading") {
      const heading = HEADING.exec(content) as RegExpExecArray;
      const level = (heading[1] as string).length;
      const { title, tag } = splitHeadingRest(heading[2] as string);
      if (level === 2) {
        block = null;
        section = {
          ...(tag?.id !== undefined ? { id: tag.id } : {}),
          classes: tag?.classes ?? [],
          attrs: tag?.attrs ?? {},
          title,
          leading: [],
          blocks: [],
          headingRaw: rawLine,
          line: lineNo,
        };
        document.sections.push(section);
        declareId(tag?.id, lineNo);
      } else {
        const attrs = { ...(tag?.attrs ?? {}) };
        const type = attrs["type"];
        delete attrs["type"];
        block = {
          ...(tag?.id !== undefined ? { id: tag.id } : {}),
          ...(type !== undefined ? { type } : {}),
          classes: tag?.classes ?? [],
          attrs,
          title,
          content: [],
          headingRaw: rawLine,
          line: lineNo,
        };
        if (section === null) {
          // A block before any `##` opens an implicit, heading-less section.
          section = { classes: [], attrs: {}, title: "", leading: [], blocks: [], headingRaw: "" };
          document.sections.push(section);
        }
        section.blocks.push(block);
        declareId(tag?.id, lineNo);
        checkBlock(block, lineNo);
      }
      i++;
      continue;
    }

    if (kind === "stanzaBreak") {
      currentContent().push({ kind: "stanzaBreak", raw: rawLine });
      i++;
      continue;
    }

    if (kind === "attributed") {
      const m = ATTRIBUTED_LINE.exec(content) as RegExpExecArray;
      const roleLabel = m[1] as string;
      const { lang, text: lineText } = parseLangLine(m[2] as string);
      if (labels !== null && !labels.has(roleLabel)) {
        diagnostics.push({
          code: "E-BAD-ROLE",
          severity: "error",
          line: lineNo,
          message: `attributed-line label '${roleLabel}' does not resolve to a declared role — labels come from the roles map/list (SPEC §3.3, §4.4)`,
        });
      }
      currentContent().push({
        kind: "attributedLine",
        roleLabel,
        ...(lang !== undefined ? { lang } : {}),
        text: lineText,
        raw: rawLine,
      });
      i++;
      continue;
    }

    if (kind === "blockquote") {
      const nodes = currentContent();
      const prev = nodes[nodes.length - 1];
      if (prev?.kind === "attributedLine") {
        // Unattributed continuation belongs to the preceding attribution (§4.4).
        const cont = BLOCKQUOTE_LINE.exec(content);
        prev.text += `\n${(cont?.[1] ?? "") as string}`;
        prev.raw = (prev.raw ?? "") + rawLine;
      } else {
        nodes.push({ kind: "raw", raw: rawLine });
      }
      i++;
      continue;
    }

    if (kind === "rubric") {
      const nodeLines: LangLine[] = [];
      let raw = "";
      while (i < lines.length) {
        const c = lineContent(lines[i] as string);
        if (classify(c, block) !== "rubric") break;
        const m = EMPHASIS_ONLY.exec(c) as RegExpExecArray;
        nodeLines.push(parseLangLine((m[1] ?? m[2] ?? "") as string));
        raw += lines[i] as string;
        i++;
      }
      currentContent().push({ kind: "rubricText", lines: nodeLines, raw });
      continue;
    }

    if (kind === "plain") {
      const nodeLines: LangLine[] = [];
      let raw = "";
      while (i < lines.length) {
        const c = lineContent(lines[i] as string);
        if (classify(c, block) !== "plain") break;
        nodeLines.push(parseLangLine(c));
        raw += lines[i] as string;
        i++;
      }
      currentContent().push({ kind: "paragraph", lines: nodeLines, raw });
      continue;
    }

    // blank | raw — byte-preserved, merged into one raw node per run (§12).
    {
      let raw = "";
      while (i < lines.length) {
        const c = lineContent(lines[i] as string);
        const k = classify(c, block);
        if (k !== "blank" && k !== "raw") break;
        raw += lines[i] as string;
        i++;
      }
      currentContent().push({ kind: "raw", raw });
    }
  }

  return { document, diagnostics };
}
