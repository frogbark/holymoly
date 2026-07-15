#!/usr/bin/env node
/**
 * worship-md — CLI for the worship.md reference tooling.
 *
 *   worship-md validate <file...>     exit 0 = conforming (warnings allowed)
 *                                     exit 1 = errors/fatals present
 *                                     exit 2 = usage
 *   worship-md parse <file>           prints the document model as JSON to stdout;
 *                                     diagnostics go to stderr; exit codes as above
 *   worship-md bundle pack <doc.worship.md> [-m mediaDir] -o out.worship
 *   worship-md bundle unpack <file.worship> -d dir
 *   worship-md bundle verify <file.worship>
 *   worship-md emit-bulletin <doc.worship.md> [--language <lang>]
 *                                     prints the emitted bulletin.md to stdout;
 *                                     diagnostics go to stderr; exit codes as above
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

import { analyzeDocument } from "./analyze.js";
import { packBundle, unpackBundle, verifyBundle } from "./bundle.js";
import { emitBulletin } from "./emit-bulletin.js";
import { WORSHIP_MD_SPEC_VERSION } from "./index.js";
import { parseDocument } from "./parse.js";
import { hasErrors, validateDocument, type Diagnostic } from "./validate.js";

const argv = process.argv.slice(2);
const [command] = argv;

function usage(): never {
  console.error(`worship-md (spec ${WORSHIP_MD_SPEC_VERSION})`);
  console.error("usage: worship-md validate <file...>");
  console.error("       worship-md parse <file>");
  console.error("       worship-md bundle pack <doc.worship.md> [-m mediaDir] -o out.worship");
  console.error("       worship-md bundle unpack <file.worship> -d dir");
  console.error("       worship-md bundle verify <file.worship>");
  console.error("       worship-md emit-bulletin <doc.worship.md> [--language <lang>]");
  process.exit(2);
}

function reportDiagnostic(file: string, d: Diagnostic, log: (line: string) => void): void {
  const at = d.line !== undefined ? `:${d.line}` : "";
  const where = d.path ? `${file}${at} @ ${d.path}` : `${file}${at}`;
  log(`${where}: ${d.severity.toUpperCase()} ${d.code} — ${d.message}`);
}

function readFileOrExit(file: string): string {
  try {
    return readFileSync(file, "utf8");
  } catch (err) {
    console.error(`${file}: cannot read (${(err as Error).message})`);
    process.exit(1);
  }
}

function readBytesOrExit(file: string): Uint8Array {
  try {
    return new Uint8Array(readFileSync(file));
  } catch (err) {
    console.error(`${file}: cannot read (${(err as Error).message})`);
    process.exit(1);
  }
}

/** Split `[positionals, flags]` for the small flag vocabularies below. */
function parseArgs(
  args: string[],
  flagNames: Record<string, string>,
): { positionals: string[]; flags: Record<string, string> } {
  const positionals: string[] = [];
  const flags: Record<string, string> = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] as string;
    const name = flagNames[arg];
    if (name !== undefined) {
      const value = args[++i];
      if (value === undefined) usage();
      flags[name] = value;
    } else if (arg.startsWith("-")) {
      usage();
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags };
}

/** Every regular file under dir, as bundle paths `media/<relative-path>`. */
function collectMediaDir(dir: string): Record<string, Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        const rel = relative(dir, full).split(sep).join("/");
        files[`media/${rel}`] = new Uint8Array(readFileSync(full));
      }
    }
  };
  walk(dir);
  return files;
}

if (command === "validate" && argv.length > 1) {
  const files = argv.slice(1);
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
} else if (command === "parse" && argv.length === 2) {
  const file = argv[1] as string;
  const text = readFileOrExit(file);

  const { document, diagnostics } = parseDocument(text);
  const all = [...diagnostics, ...analyzeDocument(document)];
  console.log(JSON.stringify(document, null, 2));
  for (const d of all) {
    reportDiagnostic(file, d, (line) => console.error(line));
  }
  process.exit(hasErrors(all) ? 1 : 0);
} else if (command === "bundle") {
  const [, subcommand, ...rest] = argv;

  if (subcommand === "pack") {
    const { positionals, flags } = parseArgs(rest, { "-m": "mediaDir", "-o": "out" });
    const file = positionals[0];
    const out = flags["out"];
    if (positionals.length !== 1 || file === undefined || out === undefined) usage();
    const text = readFileOrExit(file);
    const media = flags["mediaDir"] !== undefined ? collectMediaDir(flags["mediaDir"]) : {};
    try {
      writeFileSync(out, packBundle(text, media));
    } catch (err) {
      console.error(`${file}: ${(err as Error).message}`);
      process.exit(1);
    }
    console.log(`${out}: packed (${Object.keys(media).length} media file(s))`);
    process.exit(0);
  }

  if (subcommand === "unpack") {
    const { positionals, flags } = parseArgs(rest, { "-d": "dir" });
    const file = positionals[0];
    const dir = flags["dir"];
    if (positionals.length !== 1 || file === undefined || dir === undefined) usage();
    let unpacked;
    try {
      unpacked = unpackBundle(readBytesOrExit(file));
    } catch (err) {
      console.error(`${file}: ${(err as Error).message}`);
      process.exit(1);
    }
    const root = resolve(dir);
    const writeEntry = (path: string, bytes: Uint8Array): void => {
      const target = resolve(root, path);
      // Zip-slip guard: refuse to write outside the target directory.
      if (target !== root && !target.startsWith(root + sep)) {
        console.error(`${file}: refusing to unpack '${path}' outside ${dir}`);
        process.exit(1);
      }
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes);
    };
    writeEntry("manifest.json", new TextEncoder().encode(`${JSON.stringify(unpacked.manifest, null, 2)}\n`));
    writeEntry("service.worship.md", new TextEncoder().encode(unpacked.documentText));
    for (const [path, bytes] of Object.entries(unpacked.files)) writeEntry(path, bytes);
    console.log(`${dir}: unpacked ${Object.keys(unpacked.files).length + 2} file(s)`);
    process.exit(0);
  }

  if (subcommand === "verify") {
    const { positionals } = parseArgs(rest, {});
    const file = positionals[0];
    if (positionals.length !== 1 || file === undefined) usage();
    const diagnostics = verifyBundle(readBytesOrExit(file));
    if (diagnostics.length === 0) {
      console.log(`${file}: OK`);
      process.exit(0);
    }
    for (const d of diagnostics) {
      reportDiagnostic(file, d, (line) => console.log(line));
    }
    if (!hasErrors(diagnostics)) {
      console.log(`${file}: OK (warnings only)`);
      process.exit(0);
    }
    process.exit(1);
  }

  usage();
} else if (command === "emit-bulletin") {
  const { positionals, flags } = parseArgs(argv.slice(1), { "--language": "language" });
  const file = positionals[0];
  if (positionals.length !== 1 || file === undefined) usage();
  const text = readFileOrExit(file);
  const { document, diagnostics: parseDiagnostics } = parseDocument(text);
  const language = flags["language"];
  const { text: bulletin, diagnostics: emitDiagnostics } = emitBulletin(
    document,
    language !== undefined ? { language } : {},
  );
  process.stdout.write(bulletin);
  const all = [...parseDiagnostics, ...emitDiagnostics];
  for (const d of all) {
    reportDiagnostic(file, d, (line) => console.error(line));
  }
  process.exit(hasErrors(all) ? 1 : 0);
} else {
  usage();
}
