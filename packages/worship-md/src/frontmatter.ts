/**
 * Frontmatter fence handling shared by the validator (node) and the parser
 * (pure). This module is PURE — no node builtins — so parse/serialize/analyze
 * can run in any JavaScript environment (SPEC §1.2: plain text, forever).
 */

/**
 * A worship.md document begins with a YAML frontmatter block between `---`
 * fences, starting at byte 0 (SPEC §2). Line endings are `\n` or `\r\n`.
 */
export const FRONTMATTER_FENCE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

/** The frontmatter region of a document, split from the body byte-faithfully. */
export interface FrontmatterSplit {
  /** Exact source of the frontmatter region, fences included. */
  raw: string;
  /** The raw YAML text between the fences. */
  yaml: string;
  /** Everything after the frontmatter region — the Markdown body. */
  body: string;
}

/**
 * Split a document into its frontmatter region and body, or return null when
 * the document has no frontmatter fence at byte 0 (`E-NO-FRONTMATTER`).
 * `raw + body` is always byte-identical to the input.
 */
export function splitFrontmatter(documentText: string): FrontmatterSplit | null {
  const match = FRONTMATTER_FENCE.exec(documentText);
  if (!match) return null;
  const raw = match[0];
  return { raw, yaml: match[1] ?? "", body: documentText.slice(raw.length) };
}

/** Returns the raw YAML between the frontmatter fences, or null if unfenced. */
export function extractFrontmatter(documentText: string): string | null {
  return splitFrontmatter(documentText)?.yaml ?? null;
}
