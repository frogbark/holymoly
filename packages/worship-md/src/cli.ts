#!/usr/bin/env node
/**
 * worship-md — CLI for the worship.md reference tooling.
 *
 *   worship-md validate <file...>   exit 0 = conforming (warnings allowed)
 *                                   exit 1 = errors/fatals present
 *                                   exit 2 = usage
 *   worship-md parse <file>         prints the document model as JSON to stdout;
 *                                   diagnostics go to stderr; exit codes as above
 */
import { readFileSync } from "node:fs";

import { analyzeDocument } from "./analyze.js";
import { WORSHIP_MD_SPEC_VERSION } from "./index.js";
import { parseDocument } from "./parse.js";
import { hasErrors, validateDocument, type Diagnostic } from "./validate.js";

const [command, ...files] = process.argv.slice(2);

function usage(): never {
  console.error(`worship-md (spec ${WORSHIP_MD_SPEC_VERSION})`);
  console.error("usage: worship-md validate <file...>");
  console.error("       worship-md parse <file>");
  process.exit(2);
}

function reportDiagnostic(file: string, d: Diagnostic, log: (line: string) => void): void {
  const at = d.line !== undefined ? `:${d.line}` : "";
  const where = d.path ? `${file}${at} @ ${d.path}` : `${file}${at}`;
  log(`${where}: ${d.severity.toUpperCase()} ${d.code} — ${d.message}`);
}

if (command === "validate" && files.length > 0) {
  let failed = false;

  for (const file of files) {
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch (err) {
      console.error(`${file}: cannot read (${(err as Error).message})`);
      failed = true;
      continue;
    }

    const diagnostics = validateDocument(text);
    if (diagnostics.length === 0) {
      console.log(`${file}: OK`);
      continue;
    }
    for (const d of diagnostics) {
      reportDiagnostic(file, d, (line) => console.log(line));
    }
    if (hasErrors(diagnostics)) failed = true;
    else console.log(`${file}: OK (warnings only)`);
  }

  process.exit(failed ? 1 : 0);
} else if (command === "parse" && files.length === 1) {
  const file = files[0] as string;
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (err) {
    console.error(`${file}: cannot read (${(err as Error).message})`);
    process.exit(1);
  }

  const { document, diagnostics } = parseDocument(text);
  const all = [...diagnostics, ...analyzeDocument(document)];
  console.log(JSON.stringify(document, null, 2));
  for (const d of all) {
    reportDiagnostic(file, d, (line) => console.error(line));
  }
  process.exit(hasErrors(all) ? 1 : 0);
} else {
  usage();
}
