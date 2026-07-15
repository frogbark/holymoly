#!/usr/bin/env node
/**
 * worship-md — CLI for the worship.md reference tooling.
 *
 *   worship-md validate <file...>   exit 0 = conforming (warnings allowed)
 *                                   exit 1 = errors/fatals present
 *                                   exit 2 = usage
 */
import { readFileSync } from "node:fs";

import { WORSHIP_MD_SPEC_VERSION } from "./index.js";
import { hasErrors, validateDocument } from "./validate.js";

const [command, ...files] = process.argv.slice(2);

if (command !== "validate" || files.length === 0) {
  console.error(`worship-md (spec ${WORSHIP_MD_SPEC_VERSION})`);
  console.error("usage: worship-md validate <file...>");
  process.exit(2);
}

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
    const where = d.path ? `${file} @ ${d.path}` : file;
    console.log(`${where}: ${d.severity.toUpperCase()} ${d.code} — ${d.message}`);
  }
  if (hasErrors(diagnostics)) failed = true;
  else console.log(`${file}: OK (warnings only)`);
}

process.exit(failed ? 1 : 0);
