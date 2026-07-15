/**
 * S-04 reference serializer for worship.md (SPEC §5). PURE — no node builtins.
 *
 * Contract: a parsed-then-unmodified document re-emits byte-identically. Every
 * construct the parser produces carries its exact source text, so serialization
 * is concatenation. For programmatically built documents (no raw fields) the
 * serializer synthesizes canonical text instead.
 */
import type {
  Block,
  ContentNode,
  LangLine,
  Section,
  WorshipDocument,
} from "./model.js";

const BARE_ATTR_VALUE = /^[^\s"'{}]+$/;

function renderAttrValue(value: string): string {
  if (value === "") return '""';
  return BARE_ATTR_VALUE.test(value) ? value : `"${value}"`;
}

function renderInfoTag(id: string | undefined, classes: string[], attrs: Record<string, string>, type?: string): string {
  const parts: string[] = [];
  if (id !== undefined) parts.push(`#${id}`);
  if (type !== undefined) parts.push(`type=${renderAttrValue(type)}`);
  for (const cls of classes) parts.push(`.${cls}`);
  for (const [key, value] of Object.entries(attrs)) {
    parts.push(value === "" ? key : `${key}=${renderAttrValue(value)}`);
  }
  return parts.length === 0 ? "" : ` {${parts.join(" ")}}`;
}

function renderLangLine(line: LangLine, wrap?: (text: string) => string): string {
  const text = line.lang !== undefined ? `@${line.lang}: ${line.text}` : line.text;
  return wrap ? wrap(text) : text;
}

function renderNode(node: ContentNode): string {
  if (node.raw !== undefined) return node.raw;
  switch (node.kind) {
    case "paragraph":
      return node.lines.map((l) => `${renderLangLine(l)}\n`).join("");
    case "attributedLine": {
      const lang = node.lang !== undefined ? `@${node.lang}: ` : "";
      // Folded continuation lines re-emit as unattributed blockquote lines (§4.4).
      const [first, ...rest] = node.text.split("\n");
      return [
        `> **${node.roleLabel}** ${lang}${first ?? ""}\n`,
        ...rest.map((t) => (t === "" ? ">\n" : `> ${t}\n`)),
      ].join("");
    }
    case "stanzaBreak":
      return "~\n";
    case "rubricText":
      return node.lines.map((l) => `${renderLangLine(l, (t) => `*${t}*`)}\n`).join("");
    case "raw":
      return node.raw;
  }
}

function renderSection(section: Section): string {
  let out: string;
  if (section.headingRaw !== undefined) {
    out = section.headingRaw;
  } else {
    out = `## ${section.title}${renderInfoTag(section.id, section.classes, section.attrs)}\n`;
  }
  out += section.leading.map(renderNode).join("");
  for (const block of section.blocks) out += renderBlock(block);
  return out;
}

function renderBlock(block: Block): string {
  let out: string;
  if (block.headingRaw !== undefined) {
    out = block.headingRaw;
  } else {
    out = `### ${block.title}${renderInfoTag(block.id, block.classes, block.attrs, block.type)}\n`;
  }
  out += block.content.map(renderNode).join("");
  return out;
}

/**
 * Serialize a worship.md document. For any document produced by
 * `parseDocument` and not modified since, the output is byte-identical to the
 * parsed text (SPEC §5) — the round-trip conformance tests pin this for every
 * example and fixture in the repository.
 */
export function serializeDocument(document: WorshipDocument): string {
  let out = document.frontmatter?.raw ?? "";
  out += document.preamble.map(renderNode).join("");
  for (const section of document.sections) out += renderSection(section);
  return out;
}
