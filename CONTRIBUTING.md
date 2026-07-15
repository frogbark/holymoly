# Contributing

Until worship.md v0.1 is published this repository is private and contributions are
internal. After publication:

- **Spec changes are versioned events.** Open an issue describing the change and its
  compatibility class (MINOR = additive, MAJOR = meaning changes) before a PR. A spec
  PR must update the conformance fixtures that pin the new behavior in the same change.
- **Fixtures are synthetic only.** Never derive a fixture from a real congregation's
  documents, even anonymized.
- **worship.md carries roles, never people.** PRs adding any person-data affordance to
  the schema will be declined regardless of use case — this is a design invariant, not
  a default.
- Run `pnpm lint && pnpm typecheck && pnpm test` before pushing; CI gates merges.

By contributing you agree your contributions are licensed under the license of the
directory they touch (Apache-2.0, or MIT for bulletin.md content — see NOTICE).
