---
# NEGATIVE FIXTURE — a block background= names a media id the manifest never
# declares. Expected: E-BAD-MEDIA-REF (SPEC §10.2).
worship: "0.1"
packs: [liturgy]
service:
  date: 2026-11-29
  languages: [en]
congregation:
  ref: "5f1c9a70-3e42-4b8d-a1f6-08c2d94e7b31"
roles: [presider, assembly]
media:
  - id: bg-declared
    kind: image
    hash: "sha256:1f4e0c6b9a2d8e7f3c5a0b1d2e4f6a8c9b0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f"
    source: "library:synthetic/example/01"
    license: { tag: example-synthetic }
---

## Gathering {#gathering .section}

### Opening Hymn {#opening-hymn type=hymn background=bg-undeclared}

Sing a synthetic stanza, made for tests alone;
no hymnal holds this verse, no license guards its tone.
