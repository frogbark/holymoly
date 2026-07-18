/**
 * @holymoly/worship-md — reference tooling for the worship.md standard.
 *
 * Status: the v0.1 spec draft lives at specs/worship-md/SPEC.md in this repo;
 * parse/validate/serialize land with the schema and parser tickets. This module
 * currently pins the spec constants and implements the one rule that can never
 * wait: the roles-not-people banned-key scan (SPEC §6).
 */

/** The worship.md spec version this package tracks. Draft until v0.1 review passes. */
export const WORSHIP_MD_SPEC_VERSION = "0.1.0-draft" as const;

/** File extension for worship.md documents. */
export const WORSHIP_MD_EXTENSION = ".worship.md" as const;

/** File extension for worship bundles (zip: document + media + fonts + theme + licenses). */
export const WORSHIP_BUNDLE_EXTENSION = ".worship" as const;

/**
 * Banned personal-data keys (SPEC §6, minimum set). Matching is case-insensitive
 * with separator folding: `First-Name`, `first_name`, and `firstname` all match.
 * Presence of any of these as a KEY anywhere in a document's data is fatal
 * E-PERSON-DATA — there is no conforming mode in which this is a warning.
 */
export const BANNED_PERSON_KEYS = [
  "name",
  "first_name",
  "last_name",
  "full_name",
  "email",
  "phone",
  "address",
  "birthday",
  "member",
  "members",
  "roster",
  "attendance",
  "presence",
  "giving",
  "donor",
] as const;

export {
  extractFrontmatter,
  hasErrors,
  validateDocument,
  worshipSchema,
  type Diagnostic,
  type Severity,
} from "./validate.js";

export { splitFrontmatter, type FrontmatterSplit } from "./frontmatter.js";
export { parseDocument, parseInfoTag, type ParseResult } from "./parse.js";
export { serializeDocument } from "./serialize.js";
export { analyzeDocument } from "./analyze.js";
export {
  packBundle,
  unpackBundle,
  verifyBundle,
  BUNDLE_DOCUMENT_PATH,
  BUNDLE_MANIFEST_PATH,
  WORSHIP_BUNDLE_VERSION,
  type BundleManifest,
  type PackBundleOptions,
  type UnpackedBundle,
} from "./bundle.js";
export {
  emitBulletin,
  EMITTED_BULLETIN_SPEC,
  type EmitBulletinOptions,
  type EmitBulletinResult,
} from "./emit-bulletin.js";
export {
  BLOCK_TYPES,
  CORE_BLOCK_TYPES,
  PACK_REGISTRY,
  blockTypesForPacks,
  packOfType,
  type AttributedLineNode,
  type Block,
  type BlockType,
  type ContentNode,
  type CoreBlockType,
  type PackId,
  type Frontmatter,
  type InfoTag,
  type LangLine,
  type ParagraphNode,
  type RawNode,
  type RubricTextNode,
  type Section,
  type StanzaBreakNode,
  type WorshipDocument,
} from "./model.js";

const foldKey = (key: string): string => key.toLowerCase().replace(/[-_\s]/g, "");
const BANNED_FOLDED = new Set(BANNED_PERSON_KEYS.map(foldKey));

/** A single banned-key finding: where it was, and which key tripped it. */
export interface PersonDataFinding {
  /** JSON-path-ish location, e.g. `roles.lector.email`. */
  path: string;
  /** The offending key as written in the document. */
  key: string;
}

/**
 * Deep-scan parsed document data (e.g. YAML frontmatter) for banned personal-data
 * keys per SPEC §6. Scans object KEYS at every depth, including inside arrays.
 * Matching is exact after folding — `display_name` (congregation presentation,
 * §3.2) folds to `displayname`, which is not a banned key, so it passes.
 */
export function findPersonDataKeys(data: unknown, basePath = ""): PersonDataFinding[] {
  const findings: PersonDataFinding[] = [];

  const visit = (node: unknown, path: string): void => {
    if (Array.isArray(node)) {
      node.forEach((item, i) => visit(item, `${path}[${i}]`));
      return;
    }
    if (node === null || typeof node !== "object") return;
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      const childPath = path === "" ? key : `${path}.${key}`;
      if (BANNED_FOLDED.has(foldKey(key))) {
        findings.push({ path: childPath, key });
      }
      visit(value, childPath);
    }
  };

  visit(data, basePath);
  return findings;
}
