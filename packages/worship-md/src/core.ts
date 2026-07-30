/**
 * `@holymoly/worship-md/core` — the browser-safe entry point.
 *
 * Everything reachable from here is PURE: no node builtins, no filesystem, no
 * `process`, no module-URL resolution. A worship.md document is plain text (SPEC
 * §1.2), so reading, checking, round-tripping, and emitting one must not require
 * an operating system. This entry is what a browser editor, a preview surface,
 * or any bundled runtime should import.
 *
 * What is deliberately NOT here:
 * - `validateDocument` / `worshipSchema` (./validate.js) — the JSON Schema is
 *   read off disk at module-evaluation time, which makes the whole module
 *   node-only whether or not you call anything in it.
 * - `.worship` bundles (./bundle.js) — zip containers and sha256 hashing.
 * - The CLI.
 *
 * Those live behind the default `@holymoly/worship-md` entry, which re-exports
 * everything here plus the node-side tooling. `.` is a strict superset of
 * `./core`, by construction (see index.ts), so node consumers need not choose.
 *
 * The purity guarantee is pinned twice: purity.test.ts imports THIS module under
 * jsdom, and parse.test.ts statically walks this module's whole import graph for
 * node builtins.
 */

/** The worship.md spec version this package tracks. Draft until v0.1 review passes. */
export const WORSHIP_MD_SPEC_VERSION = "0.1.0-draft" as const;

/** File extension for worship.md documents. */
export const WORSHIP_MD_EXTENSION = ".worship.md" as const;

/**
 * File extension for worship bundles (zip: document + media + fonts + theme +
 * licenses). The constant is a naming convention, so it belongs here even though
 * reading and writing bundles is node-only (see ./bundle.js).
 */
export const WORSHIP_BUNDLE_EXTENSION = ".worship" as const;

export {
  BANNED_PERSON_KEYS,
  findPersonDataKeys,
  type PersonDataFinding,
} from "./person-data.js";

export { hasErrors, type Diagnostic, type Severity } from "./diagnostics.js";
export { extractFrontmatter, splitFrontmatter, type FrontmatterSplit } from "./frontmatter.js";
export { parseDocument, parseInfoTag, type ParseResult } from "./parse.js";
export { serializeDocument } from "./serialize.js";
export { analyzeDocument } from "./analyze.js";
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
