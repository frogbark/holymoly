# bulletin.md (specification repo)

The normative spec + conformance suite for the `.bulletin.md` format. Public
repo: github.com/quickbulletins/bulletin.md. QuickBulletins is the reference
implementation (its parser/serializer live in the QB repo, `lib/bulletinmd`,
guarded by 69 conformance tests over these same fixtures).

## Commands

- `node scripts/check-fixtures.mjs` — fixture integrity (CI runs exactly this)

## Change rules (binding)

- **The spec is versioned via the `bulletin_spec` key.** Additive,
  backwards-compatible changes (new section types, new optional keys) are
  MINOR; anything that changes the meaning of an existing document is MAJOR.
  No silent semantic edits to SPEC.md — a normative change without a version
  discussion is a bug.
- **Spec-first, then implementation.** A spec change lands with (a) updated
  fixtures pinning the new behavior and (b) the QB reference implementation
  updated in the same breath. Never let the spec and the reference parser
  disagree.
- **Fixtures are synthetic ONLY.** Never derive a fixture from a real
  congregation's documents — not even anonymized. Each fixture needs the
  canonical `.bulletin.md` + `.ast.json`, plus `.input.bulletin.md` +
  `.diagnostics.json` for adversarial cases, and a row in
  conformance/README.md's table. The checker must pass.
- **The conformance contract** (5 assertions in conformance/README.md,
  including byte-identical serialization and lossless round-trip) is what
  "conforming" means. Changing the contract is a spec-version event.
- Commit author is the repo-local noreply config (already set); keep it.
