# bulletin.md — specification home

**Version:** 1.0 · **Status:** Stable · **License:** MIT

- **Normative spec:** [SPEC.md](SPEC.md)
- **Conformance suite:** [`@holymoly/bulletin-md`](../../packages/bulletin-md) (fixtures,
  adversarial inputs, expected diagnostics, integrity checker)
- **Change rules:** [UPSTREAM-CHANGE-RULES.md](UPSTREAM-CHANGE-RULES.md) — binding; carried
  with the spec (spec-first versioning via `bulletin_spec`, synthetic-only fixtures, the
  five-assertion conformance contract)

## Provenance

Migrated byte-faithfully from
[quickbulletins/bulletin.md](https://github.com/quickbulletins/bulletin.md) at commit
`c54429be310b3ca11c1a38c8d5a1424d345dd733` (July 2026), per Godstreams implementation-brief
decision D-4. The reference implementation remains the QuickBulletins parser/serializer
(guarded by its conformance tests over these same fixtures); the print/imposition renderer
remains [quickbulletins/bookletize](https://github.com/quickbulletins/bookletize). The
original repo is to be archived with a pointer here once this repository is public.
