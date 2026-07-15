# worship.md — specification home

**Version:** 0.1 (draft — not yet published) · **License:** Apache-2.0

The all-encompassing worship-service standard: the plan, lectionary propers, cues, roles,
surfaces, and media references for a service, in one human-readable, machine-parseable,
portable Markdown document.

`SPEC.md` lands here via ticket S-02 of the Godstreams implementation brief, with:

- the structural skeleton already fixed (frontmatter spine + Markdown liturgy body;
  block taxonomy; cue namespace; surface declarations; language-parameterized strings;
  `.worship` bundle format),
- the **roles-not-people constraint as a spec-level MUST NOT** enforced by schema,
  banned-key validation, and normative prose — a worship.md document never carries a
  name, email, roster, attendance, presence, or giving data,
- the bulletin.md **emission mapping as an appendix** (worship.md emits bulletin.md
  without depending on it — the standards stay siblings),
- and a preamble making the fifty-year argument: this file outlives every vendor.

Nothing in this directory is normative until v0.1 passes its human review gate and this
repository goes public.
