# Conformance fixtures

Every fixture is a named group of files in [`fixtures/`](fixtures/):

| File | Meaning |
|---|---|
| `<name>.bulletin.md` | The **canonical** serialization — and the parse input, unless an `.input` companion exists |
| `<name>.input.bulletin.md` | *(adversarial cases)* malformed parse input that a parser must survive |
| `<name>.ast.json` | The AST a conforming parser produces from the input |
| `<name>.diagnostics.json` | *(optional)* diagnostic codes a parser must emit for the input (order-insensitive) |

## What an implementation must assert

For every fixture (SPEC.md §13):

1. **Parse:** `parse(input).doc` structurally equals `<name>.ast.json`
   (node ids may be normalized before comparison).
2. **Serialize:** `serialize(expectedAst)` equals the canonical
   `<name>.bulletin.md` **byte-identically**.
3. **Round-trip:** `serialize(parse(input).doc)` equals the canonical form —
   malformed input normalizes to it, canonical input is a fixed point.
4. **Canonical sanity:** `serialize(parse(canonical).doc)` equals the
   canonical form.
5. **Diagnostics:** when `<name>.diagnostics.json` exists, parsing the input
   emits exactly those codes (any order).

A failing round-trip is a release blocker for any implementation that claims
conformance — round-trip fidelity is goal #2 of the format.

## The current fixtures

| Fixture | Exercises |
|---|---|
| `01-minimal` | Smallest valid document: frontmatter + one section + a merge tag |
| `02-multi-section` | Multiple sections, types, and merge paths |
| `03-unknown-type` | Unknown section type → surfaced diagnostic, defined fallback |
| `04-missing-spec` | Missing `bulletin_spec` (adversarial input + normalization) |
| `05-frontmatter-only` | Document with data but no body sections |
| `06-degraded` | Graceful-degradation rules under malformed structure |

## Contributing fixtures

New fixtures are welcome when they pin a spec rule that existing fixtures
don't. Keep them synthetic — never derive fixtures from a real congregation's
documents. Each needs the canonical file, the AST, and (if adversarial) the
input + diagnostics files, plus a row in the table above.
