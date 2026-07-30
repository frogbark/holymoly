# @holymoly/worship-md

Reference tooling for **worship.md** — the open worship-service standard. Parser,
serializer, analyzer, JSON-Schema validator, `.worship` bundles, and a reference
bulletin.md emitter.

Spec: [specs/worship-md/SPEC.md](../../specs/worship-md/SPEC.md) (v0.1 draft).
License: Apache-2.0.

```sh
pnpm add @holymoly/worship-md
```

## Two entry points

A worship.md document is plain text, so reading one should not require an
operating system. The package says so in its exports map:

| Import | Runs in | Contents |
|---|---|---|
| `@holymoly/worship-md/core` | **anywhere** — browsers, bundlers, workers, node | Spec constants, document model and block-type vocabulary, diagnostics, frontmatter split, parser, serializer, analyzer, the SPEC §6 banned-key scan, bulletin.md emitter |
| `@holymoly/worship-md` | **node only** | Everything in `/core`, plus `validateDocument`, `worshipSchema`, and `.worship` bundle pack/unpack/verify |

`.` re-exports `./core` wholesale, so it is a strict superset: node consumers can
keep importing the default entry and nothing changes.

### Which one do I want?

**Use `/core`** if your code is bundled for a browser, or if you only need to read,
inspect, transform, or write documents:

```ts
import { parseDocument, analyzeDocument, serializeDocument } from "@holymoly/worship-md/core";

const { document, diagnostics } = parseDocument(text);
const problems = [...diagnostics, ...analyzeDocument(document)];
serializeDocument(document) === text; // round-trip is byte-stable
```

**Use the default entry** when you need full validation or bundles — both are
node-only, and honestly so:

```ts
import { validateDocument, hasErrors, packBundle } from "@holymoly/worship-md";
```

### Why the split is a hard boundary, not a suggestion

`validateDocument` needs the published JSON Schema, which the package reads off
disk **at module-evaluation time**. Merely importing a module that reaches
`validate.js` performs that read — no bundler can tree-shake away an observable
side effect. A browser build that touches it fails at build time
(`readFileSync is not exported by __vite-browser-external`) or, worse, at runtime
(`TypeError: The URL must be of scheme file`). `.worship` bundles are node-only
for the same reason: zip containers and `node:crypto` hashing.

So `/core` is not "the part we think is probably safe" — it is a boundary the test
suite enforces, twice:

- `purity.test.ts` imports the `./core` entry point **itself** under jsdom and
  drives the full parse → analyze → serialize → emit stack through it, then
  asserts the validator and bundle tooling are absent from its export surface.
- `parse.test.ts` statically walks `core.ts`'s entire relative-import graph and
  fails on any `node:` builtin, `require(`, `process.`, or module-URL access —
  transitively, because a barrel one hop from a node builtin has a spotless
  source file and still breaks every browser consumer.

Adding a node-only export to `/core` therefore fails CI rather than shipping a
broken bundle to a downstream project.

## Roles, never people

worship.md documents carry **roles, not people** (SPEC §6). `findPersonDataKeys`
implements the banned-key scan, and it is exported from `/core` on purpose: the
rule that can never wait must be runnable everywhere a document is, including an
editor in a browser tab. `validateDocument` runs the same scan before anything
structural, so a privacy violation never hides behind a schema typo.

## CLI

```sh
worship-md validate <file...>
worship-md parse <file>
worship-md emit-bulletin <doc.worship.md> [--language <lang>]
worship-md bundle pack|unpack|verify ...
```

## Status

v0.1 **draft**. The spec version this package tracks is pinned as
`WORSHIP_MD_SPEC_VERSION` (`0.1.0-draft`) and stays draft until the v0.1 human
review gate passes. Normative changes land with conformance fixtures in the same
change.
