/**
 * S-05 `.worship` bundles (SPEC §11): pack, unpack, verify.
 *
 * NODE-ONLY by design — bundles are the one place this package touches bytes
 * on purpose (zip container + content hashing). The document model and the
 * parser stack stay pure; this module sits beside them the way validate.ts
 * does, and is exercised only from node (CLI, tests, runtimes).
 *
 * Hashing: sha256 via node:crypto. SPEC §10.1 defines both `blake3:` and
 * `sha256:` prefixes in v0.1; this reference implementation produces and
 * verifies sha256 only, because blake3 has no node builtin and the reference
 * tooling does not take a native-code dependency for it. A document media hash
 * with an algorithm this implementation cannot compute therefore cannot be
 * shown to resolve, and verification reports it as unresolved (§11) rather
 * than guessing.
 *
 * Zip: fflate (MIT, tiny, pure JS). Entries are STORED (level 0) with a fixed
 * mtime so bundles are as reproducible as the container allows. Bundle bytes
 * are still not a canonical form — identity lives in the manifest's content
 * hashes, never in the archive bytes.
 *
 * Decisions this module pins (SPEC §11 is terse; fixtures pin the behavior):
 * - `manifest.json` lists every file in the archive except itself, with
 *   `sha256:<hex>` hashes; `service.worship.md` is always first, media and
 *   other payloads follow sorted by path.
 * - A hash mismatch on ANY listed file is E-TAMPERED-BUNDLE and verification
 *   stops there — the bundle is rejected whole (§11), so no further
 *   diagnostics are piled onto an archive that cannot be trusted.
 * - An archive entry the manifest does not list is also E-TAMPERED-BUNDLE:
 *   an unlisted file is unverifiable by construction, and a tamper-evident
 *   container must not carry unverifiable bytes.
 * - A listed file missing from the archive, a missing required file
 *   (`manifest.json`, `service.worship.md`), and a document media hash that
 *   resolves to no bundled file are all E-INCOMPLETE-BUNDLE.
 * - Entry paths must be relative, forward-slash, and free of `.` / `..`
 *   segments; anything else is E-TAMPERED-BUNDLE (zip-slip is tampering).
 * - Document media hashes resolve by CONTENT, not by path: `sha256:X`
 *   resolves iff some verified bundled file's bytes hash to X. The
 *   `media/<hash>` layout in §11 is a convention, not an addressing scheme.
 */
import { createHash } from "node:crypto";

import { unzipSync, zipSync } from "fflate";
import { parse as parseYaml } from "yaml";

import type { Diagnostic } from "./diagnostics.js";
import { splitFrontmatter } from "./frontmatter.js";

/** The bundle container version this implementation reads and writes. */
export const WORSHIP_BUNDLE_VERSION = "0.1";

/** The required path of the document inside a bundle (SPEC §11). */
export const BUNDLE_DOCUMENT_PATH = "service.worship.md";

/** The required path of the manifest inside a bundle (SPEC §11). */
export const BUNDLE_MANIFEST_PATH = "manifest.json";

/** `manifest.json` exactly per SPEC §11. */
export interface BundleManifest {
  worship_bundle: string;
  /** The `worship` spec version of the bundled document. */
  spec: string;
  files: { path: string; hash: string }[];
  /** The document's meta.license_attestations, carried at the container level. */
  licenses: unknown[];
}

export interface PackBundleOptions {
  /**
   * Fixed modification time stamped on every archive entry (default
   * 2026-01-01T00:00:00Z). Zip timestamps are cosmetic here; identity lives
   * in the manifest hashes.
   */
  mtime?: Date;
}

export interface UnpackedBundle {
  manifest: BundleManifest;
  /** The bundled document, decoded as UTF-8. */
  documentText: string;
  /** Every other archive entry (media, fonts, theme…), path → bytes. */
  files: Record<string, Uint8Array>;
}

const sha256 = (bytes: Uint8Array): string => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;

const SAFE_ENTRY_PATH = /^(?!\/)(?!.*(?:^|\/)\.\.?(?:\/|$))[^\\]+$/;

/** Frontmatter as a record, or an empty record when unreadable. */
function frontmatterRecord(documentText: string): Record<string, unknown> {
  const fm = splitFrontmatter(documentText);
  if (fm === null) return {};
  let data: unknown;
  try {
    data = parseYaml(fm.yaml);
  } catch {
    return {};
  }
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : {};
}

/** The document's declared media hashes, id → hash string (SPEC §10.1). */
function documentMediaHashes(fm: Record<string, unknown>): Map<string, string> {
  const hashes = new Map<string, string>();
  const media = fm["media"];
  if (!Array.isArray(media)) return hashes;
  for (const entry of media) {
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    const id = record["id"];
    const hash = record["hash"];
    if (typeof id === "string" && typeof hash === "string") hashes.set(id, hash);
  }
  return hashes;
}

/** The document's license attestations (SPEC §10.3), or [] when absent. */
function documentLicenses(fm: Record<string, unknown>): unknown[] {
  const meta = fm["meta"];
  if (meta === null || typeof meta !== "object" || Array.isArray(meta)) return [];
  const attestations = (meta as Record<string, unknown>)["license_attestations"];
  return Array.isArray(attestations) ? attestations : [];
}

/**
 * Pack a document and its media payloads into a `.worship` bundle (SPEC §11).
 *
 * Throws (never returns a broken bundle) when:
 * - the document's frontmatter is unreadable or lacks a `worship` version —
 *   the manifest's `spec` field cannot be filled honestly;
 * - a media file path is unsafe or collides with a reserved path;
 * - a document media hash uses an algorithm this implementation cannot
 *   compute (see module header), or resolves to none of the provided files —
 *   packing would produce a bundle that is E-INCOMPLETE-BUNDLE on arrival.
 */
export function packBundle(
  documentText: string,
  mediaFiles: Record<string, Uint8Array> = {},
  options: PackBundleOptions = {},
): Uint8Array {
  const fm = frontmatterRecord(documentText);
  const spec = fm["worship"];
  if (typeof spec !== "string") {
    throw new Error(
      "cannot pack: the document has no readable `worship` spec version in its frontmatter (SPEC §3) — the manifest's `spec` field is REQUIRED (SPEC §11)",
    );
  }

  const documentBytes = new TextEncoder().encode(documentText);
  const entries: [string, Uint8Array][] = [[BUNDLE_DOCUMENT_PATH, documentBytes]];
  for (const path of Object.keys(mediaFiles).sort()) {
    if (!SAFE_ENTRY_PATH.test(path)) {
      throw new Error(`cannot pack: unsafe bundle path '${path}' — paths are relative, forward-slash, no '.'/'..' segments`);
    }
    if (path === BUNDLE_DOCUMENT_PATH || path === BUNDLE_MANIFEST_PATH) {
      throw new Error(`cannot pack: '${path}' is a reserved bundle path (SPEC §11)`);
    }
    entries.push([path, mediaFiles[path] as Uint8Array]);
  }

  // Refuse to produce a bundle that would be incomplete on arrival (§11).
  const bundledHashes = new Set(entries.map(([, bytes]) => sha256(bytes)));
  for (const [id, hash] of documentMediaHashes(fm)) {
    if (!hash.startsWith("sha256:")) {
      throw new Error(
        `cannot pack: media '${id}' uses hash '${hash.split(":")[0] ?? hash}:…', but this implementation computes sha256 only — it cannot prove the bundle complete (SPEC §11)`,
      );
    }
    if (!bundledHashes.has(hash)) {
      throw new Error(
        `cannot pack: media '${id}' (${hash}) resolves to none of the provided files — the bundle would be E-INCOMPLETE-BUNDLE (SPEC §11)`,
      );
    }
  }

  const manifest: BundleManifest = {
    worship_bundle: WORSHIP_BUNDLE_VERSION,
    spec,
    files: entries.map(([path, bytes]) => ({ path, hash: sha256(bytes) })),
    licenses: documentLicenses(fm),
  };
  const manifestBytes = new TextEncoder().encode(`${JSON.stringify(manifest, null, 2)}\n`);

  const mtime = options.mtime ?? new Date(Date.UTC(2026, 0, 1));
  const zippable: Record<string, [Uint8Array, { level: 0; mtime: Date }]> = {
    [BUNDLE_MANIFEST_PATH]: [manifestBytes, { level: 0, mtime }],
  };
  for (const [path, bytes] of entries) zippable[path] = [bytes, { level: 0, mtime }];
  return zipSync(zippable);
}

/**
 * Unpack a `.worship` bundle into its manifest, document text, and payload
 * files. Structural extraction only — no hashes are checked here; call
 * `verifyBundle` before trusting the contents. Throws when the bytes are not
 * a zip archive or a REQUIRED file (SPEC §11) is missing or unreadable.
 */
export function unpackBundle(bytes: Uint8Array): UnpackedBundle {
  let archive: Record<string, Uint8Array>;
  try {
    archive = unzipSync(bytes);
  } catch (err) {
    throw new Error(`not a .worship bundle: ${(err as Error).message}`);
  }

  const manifestBytes = archive[BUNDLE_MANIFEST_PATH];
  if (manifestBytes === undefined) {
    throw new Error(`not a .worship bundle: required file '${BUNDLE_MANIFEST_PATH}' is missing (SPEC §11)`);
  }
  let manifest: BundleManifest;
  try {
    manifest = JSON.parse(new TextDecoder().decode(manifestBytes)) as BundleManifest;
  } catch (err) {
    throw new Error(`not a .worship bundle: '${BUNDLE_MANIFEST_PATH}' is not parseable JSON (${(err as Error).message})`);
  }

  const documentBytes = archive[BUNDLE_DOCUMENT_PATH];
  if (documentBytes === undefined) {
    throw new Error(`not a .worship bundle: required file '${BUNDLE_DOCUMENT_PATH}' is missing (SPEC §11)`);
  }

  const files: Record<string, Uint8Array> = {};
  for (const [path, data] of Object.entries(archive)) {
    if (path === BUNDLE_MANIFEST_PATH || path === BUNDLE_DOCUMENT_PATH) continue;
    files[path] = data;
  }

  return {
    manifest,
    documentText: new TextDecoder().decode(documentBytes),
    files,
  };
}

/**
 * Verify a `.worship` bundle per SPEC §11:
 *
 * 1. Every manifest-listed file's hash MUST verify — a mismatch is fatal
 *    `E-TAMPERED-BUNDLE` and the bundle is rejected whole (verification
 *    returns the tamper diagnostics and nothing else).
 * 2. Every `media[*].hash` in the bundled document MUST resolve to a bundled
 *    file — `E-INCOMPLETE-BUNDLE` otherwise. Resolution is by content: the
 *    hash must equal the sha256 of some verified bundled file.
 *
 * Returns `[]` for a verified, complete bundle.
 */
export function verifyBundle(bytes: Uint8Array): Diagnostic[] {
  let archive: Record<string, Uint8Array>;
  try {
    archive = unzipSync(bytes);
  } catch (err) {
    return [
      {
        code: "E-TAMPERED-BUNDLE",
        severity: "fatal",
        message: `bundle is not a readable zip archive (${(err as Error).message}) — rejected whole (SPEC §11)`,
      },
    ];
  }

  const diagnostics: Diagnostic[] = [];
  const tampered: Diagnostic[] = [];

  for (const path of Object.keys(archive)) {
    if (!SAFE_ENTRY_PATH.test(path)) {
      tampered.push({
        code: "E-TAMPERED-BUNDLE",
        severity: "fatal",
        path,
        message: `bundle entry '${path}' has an unsafe path — bundle paths are relative, forward-slash, no '.'/'..' segments; rejected whole (SPEC §11)`,
      });
    }
  }

  const manifestBytes = archive[BUNDLE_MANIFEST_PATH];
  if (manifestBytes === undefined) {
    return [
      ...tampered,
      {
        code: "E-INCOMPLETE-BUNDLE",
        severity: "fatal",
        path: BUNDLE_MANIFEST_PATH,
        message: `required file '${BUNDLE_MANIFEST_PATH}' is missing from the bundle (SPEC §11)`,
      },
    ];
  }

  let manifestData: unknown;
  try {
    manifestData = JSON.parse(new TextDecoder().decode(manifestBytes));
  } catch (err) {
    return [
      ...tampered,
      {
        code: "E-TAMPERED-BUNDLE",
        severity: "fatal",
        path: BUNDLE_MANIFEST_PATH,
        message: `'${BUNDLE_MANIFEST_PATH}' is not parseable JSON (${(err as Error).message}) — rejected whole (SPEC §11)`,
      },
    ];
  }
  if (manifestData === null || typeof manifestData !== "object" || Array.isArray(manifestData)) {
    return [
      ...tampered,
      {
        code: "E-TAMPERED-BUNDLE",
        severity: "fatal",
        path: BUNDLE_MANIFEST_PATH,
        message: `'${BUNDLE_MANIFEST_PATH}' is not a JSON object — rejected whole (SPEC §11)`,
      },
    ];
  }
  const manifest = manifestData as Partial<BundleManifest>;

  if (manifest.worship_bundle !== WORSHIP_BUNDLE_VERSION) {
    diagnostics.push({
      code: "E-SPEC-VERSION",
      severity: "fatal",
      path: `${BUNDLE_MANIFEST_PATH}#worship_bundle`,
      message: `bundle targets container version '${String(manifest.worship_bundle)}'; this implementation reads ${WORSHIP_BUNDLE_VERSION} (SPEC §14)`,
    });
  }

  // 1. Manifest ↔ archive integrity. Verified hashes double as the content
  //    index for media resolution below.
  const listed = new Set<string>([BUNDLE_MANIFEST_PATH]);
  const verifiedHashes = new Set<string>();
  const listedFiles = Array.isArray(manifest.files) ? manifest.files : [];
  for (const entry of listedFiles) {
    if (entry === null || typeof entry !== "object" || typeof entry.path !== "string" || typeof entry.hash !== "string") {
      tampered.push({
        code: "E-TAMPERED-BUNDLE",
        severity: "fatal",
        path: BUNDLE_MANIFEST_PATH,
        message: `manifest 'files' entry is not a { path, hash } object — rejected whole (SPEC §11)`,
      });
      continue;
    }
    listed.add(entry.path);
    const fileBytes = archive[entry.path];
    if (fileBytes === undefined) {
      diagnostics.push({
        code: "E-INCOMPLETE-BUNDLE",
        severity: "fatal",
        path: entry.path,
        message: `'${entry.path}' is listed in the manifest but missing from the archive (SPEC §11)`,
      });
      continue;
    }
    if (!entry.hash.startsWith("sha256:")) {
      tampered.push({
        code: "E-TAMPERED-BUNDLE",
        severity: "fatal",
        path: entry.path,
        message: `'${entry.path}' is listed with hash '${entry.hash}', which this implementation cannot verify (sha256 only) — an unverifiable listing fails verification; rejected whole (SPEC §11)`,
      });
      continue;
    }
    const actual = sha256(fileBytes);
    if (actual !== entry.hash) {
      tampered.push({
        code: "E-TAMPERED-BUNDLE",
        severity: "fatal",
        path: entry.path,
        message: `'${entry.path}' does not match its manifest hash (listed ${entry.hash}, actual ${actual}) — rejected whole (SPEC §11)`,
      });
      continue;
    }
    verifiedHashes.add(entry.hash);
  }

  for (const path of Object.keys(archive)) {
    if (!listed.has(path)) {
      tampered.push({
        code: "E-TAMPERED-BUNDLE",
        severity: "fatal",
        path,
        message: `archive entry '${path}' is not listed in the manifest — unverifiable bytes fail verification; rejected whole (SPEC §11)`,
      });
    }
  }

  // A tampered bundle is rejected whole (§11): report the tamper evidence and
  // nothing else — completeness of untrustworthy bytes is meaningless.
  if (tampered.length > 0) return tampered;

  // 2. Document media hashes must resolve to bundled (verified) content.
  const documentBytes = archive[BUNDLE_DOCUMENT_PATH];
  if (documentBytes === undefined) {
    diagnostics.push({
      code: "E-INCOMPLETE-BUNDLE",
      severity: "fatal",
      path: BUNDLE_DOCUMENT_PATH,
      message: `required file '${BUNDLE_DOCUMENT_PATH}' is missing from the bundle (SPEC §11)`,
    });
    return diagnostics;
  }

  const fm = frontmatterRecord(new TextDecoder().decode(documentBytes));
  for (const [id, hash] of documentMediaHashes(fm)) {
    if (!verifiedHashes.has(hash)) {
      const note = hash.startsWith("sha256:")
        ? ""
        : " (hash algorithm not computable by this implementation — sha256 only)";
      diagnostics.push({
        code: "E-INCOMPLETE-BUNDLE",
        severity: "fatal",
        path: `media.${id}`,
        message: `document media '${id}' (${hash}) resolves to no bundled file${note} (SPEC §11)`,
      });
    }
  }

  return diagnostics;
}
