/**
 * Diagnostic vocabulary (SPEC §12.1). PURE — no node builtins — shared by the
 * pure parser/analyzer modules and the node-side validator.
 */

export type Severity = "fatal" | "error" | "warning";

export interface Diagnostic {
  code: string;
  severity: Severity;
  /** Slash-form instance path (ajv style) or dot-form data path where applicable. */
  path?: string;
  /** 1-based line number in the source document, where applicable (SPEC §12.1). */
  line?: number;
  message: string;
}

/** True when a diagnostics list makes the document non-conforming (SPEC §12.1). */
export function hasErrors(diagnostics: Diagnostic[]): boolean {
  return diagnostics.some((d) => d.severity !== "warning");
}
