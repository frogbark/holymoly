# worship.md — specification home

**Version:** 0.1 (Draft — under review, not yet normative) · **License:** Apache-2.0

The all-encompassing worship-service standard: the plan, lectionary propers, cues, roles,
surfaces, and media references for a service, in one human-readable, machine-parseable,
portable Markdown document.

- **The spec draft:** [SPEC.md](SPEC.md)
- **Examples:** [`examples/`](../../examples) — English Eucharist structure, Spanish
  service, bilingual service, contemporary setlist/flow, bilingual
  contemporary+liturgical blend, and an adversarial document that MUST fail (§6)
- **Reference tooling:** [`@holymoly/worship-md`](../../packages/worship-md) — spec
  constants + the roles-not-people scan today; parser/validator/serializer next

Load-bearing sections: **§1.2** (the fifty-year preamble), **§4.2** (the pack-registry
block vocabulary — tradition-neutral core, tradition packs by declaration), **§6**
(roles, never people — the MUST NOT that makes documents shareable by construction),
**§7.3** (motion restrictions: nothing moves during confession, creed, or
institution), **§9** (language-parameterized strings — bilingual worship as a
first-class citizen), and **Appendix A** (bulletin.md emission without dependency —
the standards stay siblings).

Nothing here is normative until v0.1 passes its human review gate (every normative
sentence read and approved) and this repository goes public.
