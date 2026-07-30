/**
 * The roles-not-people banned-key scan (SPEC §6). PURE — no node builtins —
 * because the rule that can never wait must be runnable everywhere a document
 * is, including an editor in a browser tab.
 *
 * This lives in its own module rather than in the barrel so the graph stays a
 * DAG: the node-side validator imports the scan directly, never through an
 * entry point that would drag the filesystem-reading schema loader along.
 */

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
