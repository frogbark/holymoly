/**
 * Document validator: structural JSON-Schema validation of the frontmatter
 * (S-03), the SPEC §6 banned-key scan (frontmatter AND info-tag attributes),
 * and — since S-04 — the body diagnostics of the reference parser plus the
 * whole-document cross-checks (E-BAD-CUE, E-BAD-MEDIA-REF).
 *
 * Diagnostic ordering is deliberate: the §6 scan runs BEFORE structural
 * validation, so E-PERSON-DATA always surfaces even in structurally broken
 * documents (a fatal privacy violation must never hide behind a schema typo).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { Ajv2020, type ErrorObject } from "ajv/dist/2020.js";
import addFormatsImport from "ajv-formats";
import { parse } from "yaml";

// NodeNext CJS interop: at runtime the ajv-formats module IS the callable, but
// its types hang it on `.default` — cast once here rather than fight the resolver.
const addFormats = addFormatsImport as unknown as (ajv: InstanceType<typeof Ajv2020>) => void;

import { analyzeDocument } from "./analyze.js";
import { hasErrors, type Diagnostic, type Severity } from "./diagnostics.js";
import { extractFrontmatter } from "./frontmatter.js";
import { PACK_REGISTRY } from "./model.js";
import { findPersonDataKeys } from "./person-data.js";
import { parseDocument } from "./parse.js";

export { hasErrors, type Diagnostic, type Severity };
export { extractFrontmatter };

const SCHEMA_URL = new URL("../schema/worship.schema.json", import.meta.url);

/** The published frontmatter schema, as shipped with this package. */
export const worshipSchema: Record<string, unknown> = JSON.parse(
  readFileSync(fileURLToPath(SCHEMA_URL), "utf8"),
) as Record<string, unknown>;

const KNOWN_TOP_LEVEL = new Set([
  "worship",
  "service",
  "congregation",
  "roles",
  "packs",
  "surfaces",
  "cues",
  "media",
  "theme",
  "emit",
  "meta",
]);

const KNOWN_SURFACES = new Set([
  "main",
  "stage",
  "pastor",
  "operator",
  "print",
  "program",
  "pew",
  "home",
]);

const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true, strict: false });
addFormats(ajv);
const structural = ajv.compile(worshipSchema);

function schemaMessage(err: ErrorObject): string {
  if (err.keyword === "enum" && Array.isArray(err.params["allowedValues"])) {
    return `${err.message}: ${(err.params["allowedValues"] as unknown[]).join(" | ")}`;
  }
  if (err.keyword === "additionalProperties") {
    return `${err.message}: ${String(err.params["additionalProperty"])}`;
  }
  return err.message ?? "schema violation";
}

/**
 * Validate a whole worship.md document: the machine spine (SPEC §3, §6) and,
 * when the spine is readable, the body (SPEC §4, §12.1) plus whole-document
 * cross-checks (SPEC §7.2, §10.2). A later-version document is never partially
 * parsed (§14), so E-SPEC-VERSION suppresses body diagnostics.
 */
export function validateDocument(documentText: string): Diagnostic[] {
  const yamlText = extractFrontmatter(documentText);
  if (yamlText === null) {
    return [
      {
        code: "E-NO-FRONTMATTER",
        severity: "fatal",
        message:
          "no YAML frontmatter fence found — a worship.md document begins with `---` at byte 0 (SPEC §2)",
      },
    ];
  }

  let data: unknown;
  try {
    data = parse(yamlText);
  } catch (err) {
    return [
      {
        code: "E-NO-FRONTMATTER",
        severity: "fatal",
        message: `frontmatter is not parseable YAML: ${(err as Error).message}`,
      },
    ];
  }

  const diagnostics: Diagnostic[] = [];

  // §6 first — always, unconditionally, before anything structural.
  for (const finding of findPersonDataKeys(data)) {
    diagnostics.push({
      code: "E-PERSON-DATA",
      severity: "fatal",
      path: finding.path,
      message: `banned personal-data key '${finding.key}' — worship.md carries roles, never people (SPEC §6)`,
    });
  }

  const fm = (data ?? {}) as Record<string, unknown>;

  // Spec-version gate (SPEC §14): a different version is its own diagnostic,
  // not a generic schema mismatch.
  const version = fm["worship"];
  const versionMismatch = version !== undefined && version !== "0.1";
  if (versionMismatch) {
    diagnostics.push({
      code: "E-SPEC-VERSION",
      severity: "fatal",
      path: "worship",
      message: `document targets spec version '${String(version)}'; this validator implements 0.1`,
    });
  }

  if (!structural(data)) {
    for (const err of structural.errors ?? []) {
      if (versionMismatch && err.instancePath === "/worship") continue; // already reported precisely
      diagnostics.push({
        code: "E-SCHEMA",
        severity: "error",
        path: err.instancePath || "(root)",
        message: schemaMessage(err),
      });
    }
  }

  // Preserved unknowns (SPEC §12): warnings, never errors.
  if (data !== null && typeof data === "object" && !Array.isArray(data)) {
    for (const key of Object.keys(fm)) {
      if (!KNOWN_TOP_LEVEL.has(key)) {
        diagnostics.push({
          code: "W-UNKNOWN-KEY",
          severity: "warning",
          path: key,
          message: `unknown top-level key '${key}' — preserved on round-trip (SPEC §12)`,
        });
      }
    }
    const surfaces = fm["surfaces"];
    if (surfaces !== null && typeof surfaces === "object" && !Array.isArray(surfaces)) {
      for (const key of Object.keys(surfaces as Record<string, unknown>)) {
        if (!KNOWN_SURFACES.has(key)) {
          diagnostics.push({
            code: "W-UNKNOWN-SURFACE",
            severity: "warning",
            path: `surfaces.${key}`,
            message: `unknown surface '${key}' — preserved, not rejected (SPEC §8)`,
          });
        }
      }
    }
    const packs = fm["packs"];
    if (Array.isArray(packs)) {
      packs.forEach((pack, index) => {
        if (typeof pack === "string" && !(pack in PACK_REGISTRY)) {
          diagnostics.push({
            code: "W-UNKNOWN-PACK",
            severity: "warning",
            path: `packs[${index}]`,
            message: `unknown pack '${pack}' — v0.1 registers: ${Object.keys(PACK_REGISTRY).join(", ")}; an unregistered pack contributes no block types and is preserved (SPEC §3.4, §12)`,
          });
        }
      });
    }
  }

  // Body diagnostics + cross-checks (S-04) — unless the document targets a
  // spec version we don't implement (§14: refuse whole, never a partial parse).
  if (!versionMismatch) {
    const { document, diagnostics: bodyDiagnostics } = parseDocument(documentText);
    // §6 applies to info-tag attributes exactly as to frontmatter ("frontmatter
    // or block attributes", SPEC §6) — scanned first, same privacy-first order.
    for (const section of document.sections) {
      const tags: { attrs: Record<string, string>; line?: number; label: string }[] = [
        { attrs: section.attrs, ...(section.line !== undefined ? { line: section.line } : {}), label: `section '${section.id ?? section.title}'` },
        ...section.blocks.map((block) => ({
          attrs: block.attrs,
          ...(block.line !== undefined ? { line: block.line } : {}),
          label: `block '#${block.id ?? block.title}'`,
        })),
      ];
      for (const { attrs, line, label } of tags) {
        for (const finding of findPersonDataKeys(attrs)) {
          diagnostics.push({
            code: "E-PERSON-DATA",
            severity: "fatal",
            ...(line !== undefined ? { line } : {}),
            message: `banned personal-data key '${finding.key}' on ${label} — worship.md carries roles, never people (SPEC §6)`,
          });
        }
      }
    }
    diagnostics.push(...bodyDiagnostics.filter((d) => d.code !== "E-NO-FRONTMATTER"));
    diagnostics.push(...analyzeDocument(document));
  }

  return diagnostics;
}
