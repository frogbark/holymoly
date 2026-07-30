/**
 * `@holymoly/worship-md` — the default entry point: reference tooling for the
 * worship.md standard, node included.
 *
 * This barrel is the browser-safe `./core` entry (spec constants, the §6 scan,
 * the document model, parser, serializer, analyzer, and bulletin emitter) PLUS
 * the parts that need an operating system: the schema validator, which reads
 * the published JSON Schema off disk, and `.worship` bundles, which read and
 * write zip containers.
 *
 * `export *` rather than a hand-kept list, deliberately: it makes `.` a strict
 * superset of `./core` by construction, so the two entries can never drift.
 * Anything importable from `./core` is importable from here, unchanged.
 *
 * Browser and bundled consumers want `@holymoly/worship-md/core` — importing
 * this module evaluates the schema loader, which needs `node:fs`.
 */

export * from "./core.js";

export { validateDocument, worshipSchema } from "./validate.js";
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
