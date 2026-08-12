/**
 * S-04 cross-checks: diagnostics that need the whole document — frontmatter
 * and body together (SPEC §7.2, §10.2). PURE — no node builtins.
 *
 * - `E-BAD-CUE`: `cues.sequence` entries and `cues.on` go-targets must
 *   reference blocks that exist (upgrades S-03's pattern-only schema check).
 * - `E-BAD-MEDIA-REF`: a block `background=` must name a declared media id, and
 *   so must a `media` block's `ref=` (SPEC §4.2.1 — the payload IS the moment).
 *   `ref=` on any other block type is a corpus/CCLI reference (hymn, song),
 *   never a media id, and is not checked here.
 */
import type { Diagnostic } from "./diagnostics.js";
import { stanzaCount, STANZA_BLOCK_TYPES, type Block, type WorshipDocument } from "./model.js";

/** `block:<id>` or `block:<id>#s<n>` (SPEC §7.1). */
const BLOCK_CUE = /^block:([a-z][a-z0-9_-]{0,63})(#s[1-9][0-9]*)?$/;

/** Block attrs whose value is a media id (SPEC §10.2 defines `background=` in v0.1). */
const MEDIA_REF_ATTRS = ["background"] as const;

function frontmatterRecord(document: WorshipDocument): Record<string, unknown> {
  const data = document.frontmatter?.data;
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : {};
}

/**
 * Run whole-document cross-checks on a parsed document. Entries that S-03's
 * structural schema already rejects (e.g. a sequence entry outside the
 * `block:` namespace) are skipped here — this layer only asks whether
 * well-formed references resolve.
 */
export function analyzeDocument(document: WorshipDocument): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const fm = frontmatterRecord(document);

  // First occurrence wins per id — duplicates are E-DUP-ID's territory (parse.ts), not ours.
  const blocksById = new Map<string, Block>();
  for (const section of document.sections) {
    for (const block of section.blocks) {
      if (block.id !== undefined && !blocksById.has(block.id)) blocksById.set(block.id, block);
    }
  }

  const checkCue = (cue: unknown, path: string): void => {
    if (typeof cue !== "string") return;
    const m = BLOCK_CUE.exec(cue);
    if (!m) return; // not in the block: namespace — schema territory (S-03)
    const id = m[1] as string;
    const block = blocksById.get(id);
    if (block === undefined) {
      diagnostics.push({
        code: "E-BAD-CUE",
        severity: "error",
        path,
        message: `cue '${cue}' references block '#${id}', which does not exist in this document (SPEC §7.2)`,
      });
      return;
    }
    // BLOCK_CUE's `#s[1-9][0-9]*` already guarantees n >= 1 when the suffix is present.
    const stanzaSuffix = m[2];
    if (stanzaSuffix === undefined) return;
    const n = Number(stanzaSuffix.slice(2));
    if (block.type === undefined || !STANZA_BLOCK_TYPES.has(block.type)) {
      diagnostics.push({
        code: "E-BAD-CUE",
        severity: "error",
        path,
        message:
          `cue '${cue}' names a stanza sub-cue on block '#${id}', but that block has type ` +
          `'${block.type ?? "(none)"}' — only hymn, psalm, and song blocks carry stanza sub-cues ` +
          `(SPEC §7.1); reference 'block:${id}' without the #s<n> suffix instead`,
      });
      return;
    }
    const count = stanzaCount(block);
    if (n > count) {
      diagnostics.push({
        code: "E-BAD-CUE",
        severity: "error",
        path,
        message:
          `cue '${cue}' references stanza ${n} of block '#${id}', but that block has only ` +
          `${count} stanza${count === 1 ? "" : "s"} (separated by '~', SPEC §4.3) — use a stanza ` +
          `number from 1 to ${count}`,
      });
    }
  };

  const cues = fm["cues"];
  if (cues !== null && typeof cues === "object" && !Array.isArray(cues)) {
    const cuesRecord = cues as Record<string, unknown>;
    const sequence = cuesRecord["sequence"];
    if (Array.isArray(sequence)) {
      sequence.forEach((entry, index) => checkCue(entry, `cues.sequence[${index}]`));
    }
    const on = cuesRecord["on"];
    if (on !== null && typeof on === "object" && !Array.isArray(on)) {
      for (const [trigger, action] of Object.entries(on as Record<string, unknown>)) {
        if (action !== null && typeof action === "object" && !Array.isArray(action)) {
          checkCue((action as Record<string, unknown>)["go"], `cues.on.${trigger}.go`);
        }
      }
    }
  }

  const mediaIds = new Set<string>();
  const media = fm["media"];
  if (Array.isArray(media)) {
    for (const entry of media) {
      if (entry !== null && typeof entry === "object" && !Array.isArray(entry)) {
        const id = (entry as Record<string, unknown>)["id"];
        if (typeof id === "string") mediaIds.add(id);
      }
    }
  }

  for (const section of document.sections) {
    for (const block of section.blocks) {
      // A media block's ref= names its manifest entry (SPEC §4.2.1); on every
      // other type, ref= is a corpus/CCLI reference and is not a media id.
      const mediaRefAttrs =
        block.type === "media" ? [...MEDIA_REF_ATTRS, "ref"] : MEDIA_REF_ATTRS;
      for (const attr of mediaRefAttrs) {
        const ref = block.attrs[attr];
        if (ref === undefined) continue;
        if (!mediaIds.has(ref)) {
          const where = block.id !== undefined ? `block '#${block.id}'` : `block '${block.title}'`;
          diagnostics.push({
            code: "E-BAD-MEDIA-REF",
            severity: "error",
            ...(block.line !== undefined ? { line: block.line } : {}),
            message: `${where} references media '${ref}' via ${attr}=, but no media entry declares that id (SPEC §10.2)`,
          });
        }
      }
    }
  }

  return diagnostics;
}
