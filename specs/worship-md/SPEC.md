# The worship.md Specification

**Version:** 0.1 (Draft — normative only after review sign-off)
**Status:** Draft
**File extension:** `.worship.md` · bundles: `.worship`
**License (this spec + reference tooling):** Apache-2.0

> This document defines `worship.md`, a Markdown-based serialization of a worship
> service: the plan, the propers, the cues, the roles, the surfaces, and the media
> references — everything a runtime needs to present a service, in one portable file.
> If you are implementing a parser, a validator, a compiler, or any tool that reads
> or writes worship services, this is the contract.

---

## 1. Introduction

### 1.1 Purpose

`worship.md` is a single UTF-8 text file representing one worship service in a form
that is **human-readable**, **machine-parseable**, and **portable**. A service may be
an order of service with propers, a setlist and flow, or any blend of the two — the
format models both shapes as first-class citizens (§4.2). A pastor can edit
it in Notepad. It diffs cleanly in git — a congregation can see exactly what changed
between Advent 1 this year and Advent 1 last year. It pastes into an AI, which
understands it without an API. And a runtime can compile it deterministically into
every surface a service touches: projection, stage display, print, stream.

### 1.2 The fifty-year preamble

Congregations think in generations, not product cycles. The unit of trust for this
format is not a release — it is the sentence *"your worship data will still be
readable when your grandchildren are on the council."* Every design rule below serves
that sentence:

- **Plain text, forever.** No binary container, no database export, no cloud tether.
  If every vendor that ever implemented this spec disappears — including the one that
  wrote it — the file still opens, still reads, and still *is* the liturgy.
- **The prose is the document.** Stripped of every directive and structural tag, a
  `worship.md` file reads as a clean order of service. Structure decorates the
  liturgy; it never replaces it.
- **Specified in the open.** This spec, its schema, its conformance fixtures, and its
  reference tooling are permissively licensed in a public repository. Nothing needed
  to read a congregation's history can lapse with a subscription.

### 1.3 Goals

- **Portability.** A church owns its services as plain files, with no lock-in.
- **Determinism.** The same document compiles to the same surfaces, byte-for-byte,
  on any conforming implementation. Service time is not the time for surprises.
- **Round-trip fidelity.** `AST → worship.md → AST` is lossless for content and
  intent-stable for presentation.
- **Graceful degradation.** Unknown constructs are surfaced, preserved, and never
  silently dropped (§12). Older tools read newer documents minus the parts they
  don't understand — and can say so.
- **Shareability by construction.** A worship.md document is safe to share, publish,
  or migrate between systems **because it cannot carry personal data** (§6). This is
  a property of the format, not a policy of any product.
- **Openness.** Presentation systems, church-management software, denominational
  publishers, print shops — anything can read and write the same file.

### 1.4 Relationship to bulletin.md

`worship.md` and [`bulletin.md`](../bulletin-md/SPEC.md) are **siblings under the
HolyMoly.md umbrella — never parent and child**. Neither requires the other; neither
references the other normatively. They share vocabulary where natural. A conforming
worship.md implementation MAY emit bulletin.md documents (Appendix A defines the
recommended mapping), and MUST NOT require bulletin.md tooling to do anything else
in this spec.

### 1.5 What worship.md is not

- Not a roster, schedule, or people system (§6 forbids it structurally).
- Not a media container — documents carry references and hashes, bundles (§11)
  carry bytes.
- Not a theme or design format — documents reference themes by id and may override
  named tokens; they never embed layout.

---

## 2. Conventions

The key words **MUST**, **MUST NOT**, **REQUIRED**, **SHOULD**, **SHOULD NOT**,
**MAY**, and **OPTIONAL** are to be interpreted as described in RFC 2119.

- Encoding is UTF-8, no BOM. Line endings SHOULD be `\n`; parsers MUST accept `\r\n`.
- A document is: one YAML frontmatter block (between `---` fences, starting at byte 0)
  followed by a Markdown body (CommonMark base).
- **The frontmatter is the machine spine; the body is the liturgy.** Data lives in
  frontmatter; content lives in the body; the two link through ids and refs.
- Identifiers (`id`, role slugs, cue names, media ids) match
  `^[a-z][a-z0-9_-]{0,63}$` unless a section states otherwise.
- This spec is versioned by the `worship` frontmatter key. Within a MAJOR version,
  additive changes are MINOR and never change the meaning of an existing document.

---

## 3. Frontmatter — top-level keys

| Key | Type | Required | Purpose |
|---|---|---|---|
| `worship` | string | REQUIRED | Spec version this document targets, e.g. `"0.1"` |
| `service` | object | REQUIRED | When/what: date, time, rite structure, lectionary occasion, languages |
| `congregation` | object | REQUIRED | Opaque congregation reference + display name — nothing more (§3.3) |
| `roles` | map or list | REQUIRED | The cast **as roles** (§6): slugs with optional display labels |
| `packs` | list | OPTIONAL | Tradition packs this document activates, e.g. `[liturgy]` (§3.4, §4.2) |
| `surfaces` | object | OPTIONAL | Which surfaces this service uses and per-surface options (§8) |
| `cues` | object | OPTIONAL | Cue sequence overrides, named triggers, motion defaults (§7) |
| `media` | list | OPTIONAL | Media manifest: references + hashes, never payloads (§10) |
| `theme` | object | OPTIONAL | `{ id, tokens? }` — a theme reference and named token overrides |
| `emit` | object | OPTIONAL | Emission targets, e.g. bulletin options (Appendix A) |
| `meta` | object | OPTIONAL | Provenance: `created`, `generator`, `license_attestations` (§10.3) |

Unknown top-level keys are **preserved** on round-trip and reported with diagnostic
`W-UNKNOWN-KEY` (§12). Implementations MUST NOT fail on unknown keys and MUST NOT
drop them.

The frontmatter's structural contract is published as JSON Schema (2020-12) at
[`schema/worship.schema.json`](schema/worship.schema.json); the §6 banned-key list
ships inside it as `x-worship-banned-keys` — one versioned artifact for both.

### 3.1 `service`

```yaml
service:
  date: 2026-11-29            # REQUIRED — ISO 8601 date
  time: "10:00"               # OPTIONAL — local wall time
  rite: elw-holy-communion    # OPTIONAL — a rite STRUCTURE id (shape, not text)
  occasion: rcl/year-b/advent-1   # OPTIONAL — lectionary occasion key
  languages: [en]             # REQUIRED — ordered; first entry is primary (§9)
```

- `rite` names an order-of-service **structure** (which sections, in what order).
  Rite ids are an open vocabulary; this spec defines none normatively. A rite id
  MUST NOT be used to smuggle copyrighted liturgical text into implementations —
  it is a shape, not a content pack.
- `occasion` keys use `/`-separated lowercase segments. The `rcl/` prefix is
  RESERVED for Revised Common Lectionary occasions (`rcl/year-{a|b|c}/<day-slug>`).
  Other traditions register their own prefixes.

### 3.2 `congregation`

```yaml
congregation:
  ref: "0d4c3a2e-7b1f-4e9a-9c3d-2f8b5a6e1c90"   # REQUIRED — opaque, random
  display_name: Iglesia Luterana Cristo Rey       # OPTIONAL — presentation only (synthetic)
```

`ref` is an opaque identifier minted by whatever system manages congregations. It
MUST NOT be derivable from personal data and MUST NOT encode location, membership,
or accounts. A document is tenant-scoped by *where it lives*, plus this ref — the
file itself carries no credentials, endpoints, or billing identity.

### 3.3 `roles`

```yaml
roles:                # map form: slug → display label
  presider: P
  assembly: C
  lector: L
  cantor: Cantor
# — or —
roles: [presider, assembly, lector]   # list form: labels default to the slug
```

Role slugs match the identifier pattern (§2). The **assembly is a role** — the
congregation's parts are attributed exactly like a leader's. Display labels are
presentation-only and carry no identity. **No form of this key, and no other key in
this format, may name a person** — §6 is normative and absolute.

### 3.4 `packs`

```yaml
packs: [liturgy]      # OPTIONAL — tradition packs this document activates
```

A list of **tradition pack** ids (identifier pattern, §2). Declaring a pack makes
that pack's block types (§4.2.2) valid in this document. A document that uses only
core block types omits this key entirely. Pack ids not registered by this spec
version draw `W-UNKNOWN-PACK` and are preserved (§12) — they contribute no block
types, but a later spec revision may register them.

---

## 4. The body — sections and blocks

The Markdown body is an ordered sequence of **sections** (`##` headings) containing
**blocks** (`###` headings), each carrying an *info tag* in braces:

```markdown
## Word {#word .section}

### Psalm 80:1-7 {#psalm type=psalm .responsive antiphon=v7 convention=elw}

> **L** Restore us, O God of hosts;
> **C** show the light of your countenance, and we shall be saved.
```

### 4.1 Info tags

`{#id .class key=value key2="quoted value"}` after the heading text:

- `#id` — REQUIRED on blocks, OPTIONAL on sections. Ids are unique per document
  (`E-DUP-ID` otherwise) and are the stable anchor for cues (§7).
- `type=<block-type>` — REQUIRED on blocks (§4.2). For the block types whose name
  equals a common class usage, the shorthand class form (e.g. `.responsive`) adds
  behavior flags, never the type.
- Other keys are block-type-specific (§4.3) or extensions (§12 rules apply).

### 4.2 Block vocabulary (v0.1 — a pack registry, extended only by spec revision)

The block-type vocabulary is a **registry** with two layers: a tradition-neutral
**core** every document may use, and **tradition packs** that contribute additional
types. A document activates a pack by declaring it in frontmatter (§3.4):

```yaml
packs: [liturgy]
```

Normative rules:

- **Core types are always valid.** No pack declaration, and no pack installation,
  is ever required to use them.
- **Pack-contributed types are valid only when their pack is declared.** A
  registered pack's type used without that pack declared is `E-UNKNOWN-TYPE`, and
  the diagnostic message MUST name the missing pack.
- **The namespace lives in the registry, not the attribute.** Surface syntax is
  unchanged: a document that declares `packs: [liturgy]` writes bare `type=psalm` —
  there are no prefixed type names, and none may be introduced.
- **Compiler consequence:** a conforming compiler MUST compile a document that uses
  only core types with **no pack present** — packs are optional at every layer, and
  no implementation may make a pack a hard dependency of the compile path.
- The registry is closed per spec version: packs and their type lists are registered
  only by spec revision, exactly as the taxonomy itself was in earlier drafts.
  v0.1 registers one pack: `liturgy` (§4.2.2). Unknown pack ids draw
  `W-UNKNOWN-PACK` (§3.4); types outside the document's active vocabulary (core +
  declared packs) draw `E-UNKNOWN-TYPE` (§12).

#### 4.2.1 Core types (tradition-neutral — always valid)

| `type` | The moment it models | Notes |
|---|---|---|
| `song` | A song, led from the front or sung together | `ccli=<number>` licensed-song reference; `ref=` corpus/PD reference (parallel to `hymn`); stanza/verse groups are sub-cues (§7.1); **never embeds licensed lyrics** (see below) |
| `reading` | Scripture reading | `citation=` (e.g. `"Isaiah 64:1-9"`), `translation=` (e.g. `web`, `rv1909`) |
| `message` | Message/talk placeholder | Duration hint via `minutes=`; carries no manuscript by default |
| `announcement` | Announcement item | URLs in content SHOULD render with QR affordances where surfaces support them |
| `media` | A media moment (pre-roll, loop, video segment) | `ref=<media-id>` names its §10 manifest entry (`E-BAD-MEDIA-REF` if undeclared) |
| `music-slot` | Instrumental/choir placeholder | `performer=` takes a **role slug**, never a name |
| `rubric` | Directions (stand/sit, staging) | Never displayed on `main` (§8) unless a surface opts in |
| `custom-text` | Anything the vocabulary lacks | The escape hatch; carries `label=` for human naming |

**`song` licensing (normative).** `ccli=` carries a CCLI song number as a
**reference** — worship.md documents and `.worship` bundles never embed licensed
lyrics under this mechanism. Lyrics for a referenced song arrive per-tenant under
the church's own license (e.g. CCLI/SongSelect), outside the document, or as
church-typed content under a license attestation (§10.3). `ref=` references a
corpus or public-domain song the same way `hymn` `ref=` references corpus/tune
metadata; a `song` block MAY carry stanza content only when the document's author
holds the right to include it (public domain, original, or attested per §10.3).

#### 4.2.2 The `liturgy` pack

Declared as `packs: [liturgy]`, this pack contributes the liturgical types:

| `type` | The moment it models | Notes |
|---|---|---|
| `hymn` | Congregational song with stanzas | `ref=` corpus/tune metadata; stanzas are sub-cues (§7.1) |
| `psalm` | Psalmody, spoken or sung | `.responsive`, `antiphon=`, `convention=` (e.g. `elw`, `lsb`) |
| `dialogue` | Versicle/response exchange | Line attribution per §4.4 |
| `prayer` | Prayed text (collect, intercessions) | `.corporate` when the assembly prays in unison |
| `confession` | Confession and forgiveness | **Motion-restricted by default** (§7.3) |
| `creed` | Creedal affirmation | **Motion-restricted by default** (§7.3) |
| `institution` | The words of institution | **Motion-restricted by default** (§7.3) |
| `sermon-slot` | Sermon/homily placeholder | Duration hint via `minutes=`; carries no manuscript by default |

The §7.3 motion restrictions are part of this pack's contribution: they attach to
the pack's reverence types (`confession`, `creed`, `institution`) and travel with
the pack — a conforming renderer honors them whenever the pack is declared.

### 4.3 Block content

Block content is CommonMark, with two structural extensions:

- **Attributed lines** (§4.4) inside `dialogue`, `psalm`, `confession`, `creed`,
  and `prayer` blocks.
- **Stanza breaks** in `hymn`, `psalm`, and `song` blocks: a line containing only
  `~` splits stanzas/verse-groups; stanzas number from 1 in document order.

Human-readable strings anywhere in the body accept the language-map convention (§9).

### 4.4 Attributed lines

Lines spoken by a role are blockquote lines beginning with the role's **bolded
display label**:

```markdown
> **P** The Lord be with you.
> **C** And also with you.
```

The label MUST resolve (via the `roles` map) to a declared role slug; an
unresolvable label is `E-BAD-ROLE`. Consecutive lines with the same label form one
utterance. Unattributed lines inside an attributed context belong to the preceding
attribution.

---

## 5. Deterministic identity

Two conforming parsers reading the same bytes MUST produce equivalent documents
(same sections, blocks, ids, attributes, content, and preserved unknowns), and a
conforming serializer MUST re-emit a parsed-then-unmodified document byte-identically.
Documents therefore diff meaningfully in version control — the year-over-year diff of
a congregation's Advent 1 is a design feature, not an accident.

---

## 6. Roles, never people — MUST NOT carry personal data

**A worship.md document MUST NOT contain personal data.** Not names, not email
addresses, not phone numbers, not postal addresses, not rosters, not schedules of
named volunteers, not attendance, not presence, not giving records, not photographs
of identifiable individuals. There is no key, attribute, extension, or content
convention in this format for assigning a natural person to anything — assignments
are to **roles** (§3.3), and the mapping of people to roles lives outside the
document, in whatever non-portable system a congregation chooses.

Normative requirements:

1. Implementations MUST reject (fatal `E-PERSON-DATA`) any document whose
   frontmatter or block attributes contain a key matching the **banned-key list**
   published with this spec's schema (S-03). The list includes, at minimum:
   `name`, `first_name`, `last_name`, `full_name`, `email`, `phone`, `address`,
   `birthday`, `member`, `members`, `roster`, `attendance`, `presence`, `giving`,
   `donor`, and matching is case-insensitive with separator folding.
2. Implementations MUST NOT provide out-of-spec extensions that reintroduce person
   assignment. A tool that decorates worship.md files with people data is not a
   conforming implementation, whatever its file extension says.
3. Free-text liturgy content is not machine-checkable — publishers of documents
   SHOULD keep persons out of body prose (e.g., "the lector reads", not a name),
   and validators SHOULD warn (`W-PERSON-SUSPECT`) on person-shaped patterns in
   attribute *values*.

**Why this is structural:** worship.md files are built to travel — between
congregations, between vendors, into AI context windows, onto public directories.
The moment a shared file can carry a roster, every share is a data breach. The
format refuses the capability instead of trusting every future tool's judgment.

---

## 7. Cues

The cue namespace is how a runtime advances a service. The document defines the
vocabulary; a cue bus executes it; a journal records it. This spec defines only the
vocabulary.

### 7.1 Implicit cues

- Every block has cue `block:<id>`.
- Stanza/verse-group `n` of a `hymn`, `psalm`, or `song` block has sub-cue
  `block:<id>#s<n>`.
- Cue order defaults to document order (sections, then blocks, then sub-cues).

### 7.2 `cues` frontmatter

```yaml
cues:
  sequence: [block:opening-hymn, block:greeting, block:psalm]   # OPTIONAL reorder
  on:                                                            # OPTIONAL triggers
    pre-roll:  { playlist: announcements, state: idle }
    service-start: { go: block:opening-hymn }
  motion_defaults:
    hymn: reveal        # motion CLASSES are theme-defined; names are open vocab
    psalm: none
```

`sequence`, when present, MUST reference only existing cues (`E-BAD-CUE`) and MAY
omit cues (omitted cues remain reachable manually). `on` names are an open
vocabulary; `pre-roll` and `service-start` are RESERVED with the semantics shown.

### 7.3 Motion restrictions (normative — contributed by the `liturgy` pack)

Blocks of type `confession`, `creed`, and `institution` — the `liturgy` pack's
reverence types (§4.2.2) — have motion class `none` by default. A conforming
renderer MUST NOT animate these blocks — no transitions, no background motion, no
reveals — unless the document itself sets an explicit `motion=` attribute on that
block. Themes and runtime settings MUST NOT override this default silently.
*(Rationale: there are moments in a liturgy during which nothing should move. The
format encodes that judgment so no tool has to relearn it.)* Future packs register
their own motion-restricted types the same way; core types carry no motion
restriction by default.

---

## 8. Surfaces

A **surface** is one rendering of the service for one audience. The document
declares which surfaces it intends and per-surface options; runtimes map surfaces
to physical outputs however they like — **documents never reference connectors,
displays, or hardware.**

```yaml
surfaces:
  main:     { language: primary }
  stage:    { language: primary, show: [current, next], clock: true }
  pastor:   { language: both-stacked, annotations: true }
  operator: {}
  print:    { language: both-side-by-side }
  program:  { language: primary }
```

- Surface names defined by v0.1: `main`, `stage`, `pastor`, `operator`, `print`,
  `program`, `pew`, `home`. **Unknown surface names are preserved, not rejected**
  (`W-UNKNOWN-SURFACE`) — a 2026 document may declare a surface only later runtimes
  implement, and it must survive the round trip.
- A surface entry MAY carry `output: { role: projector|confidence|console }` as a
  *hint* for output mapping. Hints are advisory; runtimes own physical routing.
- `rubric` blocks render on `stage`, `pastor`, `operator`, and `print` by default,
  and MUST NOT render on `main`, `program`, `pew`, or `home` unless the surface
  entry sets `rubrics: true`.

## 9. Language

Bilingual worship is a first-class citizen, not a translation afterthought.

### 9.1 Language-parameterized strings

Every human-readable string position in frontmatter and info-tag attribute values
accepts either a plain string or a **language map**:

```yaml
title: { en: "Fourth Sunday of Advent", es: "Cuarto Domingo de Adviento" }
```

In body content, a fenced language variant uses per-language paragraphs prefixed
with `@<lang>:` at line start inside any block; unprefixed content belongs to all
languages:

```markdown
### Greeting {#greeting type=dialogue}

> **P** @en: The grace of our Lord Jesus Christ be with you all.
> **P** @es: La gracia de nuestro Señor Jesucristo sea con todos ustedes.
> **C** @en: And also with you.
> **C** @es: Y también contigo.
```

### 9.2 Resolution

- `service.languages` is ordered; the first entry is **primary**.
- Surface language policies: `primary`, `secondary`, `both-stacked`,
  `both-side-by-side`.
- Resolving a declared service language against a string that lacks that variant is
  a diagnostic: `W-MISSING-LANG` for plain strings (the plain string serves all
  languages), `E-MISSING-LANG` for language maps missing a declared language.
  *(Rationale: a language map that forgot Spanish is a broken bilingual service and
  must surface before Sunday; implementations that gate on validation — e.g. a
  freeze/preflight step — treat `E-MISSING-LANG` as blocking.)*
- **Parallel content is not translation.** A Spanish hymn is its own block (its own
  text, its own provenance) — language maps are for the *same* text rendered in
  multiple languages (titles, rubrics, dialogue), not for pairing different works.

## 10. Media

### 10.1 References, never payloads

```yaml
media:
  - id: bg-advent1
    kind: image                      # image | video | audio | font
    hash: "blake3:9f2c66d1…"         # REQUIRED — content address of the exact bytes
    source: "library:rcl/year-b/advent-1/03"   # or tenant:<path> or https://…
    license: { tag: godstreams-library }        # or per §10.3
```

Documents carry references and hashes; bundles (§11) carry bytes. `hash` is
algorithm-prefixed (`blake3:` and `sha256:` defined in v0.1). A media reference
whose hash cannot be resolved to bytes at presentation-preparation time is
`E-DANGLING-MEDIA` — implementations with a freeze/preflight gate MUST treat it as
blocking; nothing unresolvable may reach a live surface.

### 10.2 Blocks reference media by id

`background=bg-advent1` on any block; `E-BAD-MEDIA-REF` if the id is undeclared.

### 10.3 License attestations

Congregations routinely hold licenses (hymnal reproduction, streaming) that cover
*their* use of content the document's publisher could not itself distribute. When a
church supplies such content, the document records the claim:

```yaml
meta:
  license_attestations:
    - scope: block:opening-hymn
      basis: onelicense          # open vocabulary: onelicense | ccli | publisher | pd | owned
      note: "Annual license, congregation-held"
```

Attestations are declarations by the document's author, not grants; tools MUST
preserve them and SHOULD display them where content licensing is reviewed.

## 11. Bundles — `.worship`

A `.worship` file is a ZIP archive (EPUB pattern) that makes a document
self-contained:

```
manifest.json          REQUIRED  — see below
service.worship.md     REQUIRED  — the document
media/<hash>           OPTIONAL  — content-addressed payloads
fonts/…, theme/…       OPTIONAL
```

`manifest.json`: `{ "worship_bundle": "0.1", "spec": "<worship version>",
"files": [{ "path", "hash" }…], "licenses": [ …attestation objects… ] }`.

- Every `media[*].hash` in the document MUST resolve to a file in the bundle
  (`E-INCOMPLETE-BUNDLE` otherwise).
- Every listed file's hash MUST verify; a mismatch is `E-TAMPERED-BUNDLE` and the
  bundle MUST be rejected whole.
- A bundle is the natural **freeze artifact** (everything a service needs, verified,
  in one file) and the natural **migration artifact** (one church's service, handed
  to another system, complete).

## 12. Unknowns, extensions, and diagnostics

The family design rule (shared with bulletin.md): **unknown things are surfaced,
never silently dropped.**

- Unknown top-level keys, surface names, pack ids, block attributes: preserved on
  round-trip, reported as `W-*` diagnostics.
- Block types outside the document's **active vocabulary** — the core types plus
  the types of its declared packs (§4.2) — are invalid (`E-UNKNOWN-TYPE`); the
  vocabulary is closed by design (Rule-2-style validation depends on it), and
  `custom-text` is the escape hatch. When the type belongs to a registered pack
  the document does not declare, the diagnostic MUST name that pack.
- Extension attributes MUST be namespaced `x-<vendor>-<name>` and are preserved;
  un-namespaced unknown attributes draw `W-UNKNOWN-ATTR`.

### 12.1 Diagnostic codes (v0.1)

| Code | Severity | Meaning |
|---|---|---|
| `E-PERSON-DATA` | fatal | Banned personal-data key present (§6) |
| `E-NO-FRONTMATTER` | fatal | Missing, unfenced, or unparseable YAML frontmatter (§2) |
| `E-SCHEMA` | error | Frontmatter violates the published structural schema (§3) |
| `E-SPEC-VERSION` | fatal | Document targets a spec version the implementation does not accept (§14) |
| `E-DUP-ID` | error | Duplicate block/section id |
| `E-BAD-ROLE` | error | Attributed line label doesn't resolve to a declared role |
| `E-UNKNOWN-TYPE` | error | Block type outside the document's active vocabulary (core + declared packs, §4.2) |
| `E-BAD-CUE` | error | `cues.sequence`/trigger references a nonexistent cue |
| `E-MISSING-LANG` | error | Language map lacks a declared service language |
| `E-DANGLING-MEDIA` | error | Media hash unresolvable at preparation time |
| `E-BAD-MEDIA-REF` | error | Block references an undeclared media id |
| `E-INCOMPLETE-BUNDLE` / `E-TAMPERED-BUNDLE` | fatal | §11 |
| `W-UNKNOWN-KEY` / `W-UNKNOWN-SURFACE` / `W-UNKNOWN-ATTR` / `W-UNKNOWN-PACK` | warning | Preserved unknowns (§3.4, §12) |
| `W-MISSING-LANG` | warning | Plain string serving a multilingual service |
| `W-PERSON-SUSPECT` | warning | Person-shaped value pattern (§6.3) |

Errors make a document non-conforming; warnings do not. Implementations MUST report
diagnostics with the block/line they attach to.

## 13. Conformance

A **conforming parser** accepts every valid document, produces the canonical
document model, reports the diagnostics above, and preserves unknowns. A
**conforming serializer** round-trips an unmodified document byte-identically. A
**conforming validator** enforces §6 unconditionally — there is no flag, mode, or
vendor build in which `E-PERSON-DATA` is non-fatal. A **conforming renderer**
honors §7.3 motion restrictions and §8 rubric visibility.

The conformance fixture suite (canonical documents + expected models + adversarial
inputs with expected diagnostics) ships with the reference implementation in this
repository; passing it is what "conforming" means in practice.

## 14. Versioning and stability

- `worship: "0.1"` documents are **draft-era**: the format may change before 1.0,
  and 0.x minor revisions may correct semantics. From 1.0, published versions are
  immutable and documents valid under a version remain valid under it forever.
- Implementations SHOULD accept any 0.x document they understand and MUST refuse
  documents from a *later* MAJOR version with a clear message (never a partial
  parse: `E-SPEC-VERSION`... treated as fatal).

---

## Appendix A — Emitting bulletin.md (non-normative)

A worship.md implementation MAY offer bulletin emission. The mapping below targets
`bulletin_spec: "1.0"` **as data** — implementing it requires the published
bulletin.md spec, not bulletin.md code, and omitting this appendix entirely still
yields a fully conforming worship.md implementation.

| worship.md construct | bulletin.md construct |
|---|---|
| Section (`##`) | `## <title> {.section …}` grouping |
| `hymn`, `song` blocks | `{.section type=hymn ref=<id>}` with title + stanza count when the block carries stanzas; a reference-only block (`ccli=`/`ref=` with no content) is a titled placeholder |
| `psalm` block (`.responsive`) | Responsive-reading section with attributed lines |
| `reading` block | Scripture section: citation (+ text when the document carries it) |
| `dialogue`, `confession`, `creed`, `prayer` | Attributed-line sections |
| `sermon-slot`, `message`, `music-slot` | Titled placeholder sections (`sermon-slot` and `message` both map to `type=sermon`) |
| `announcement` blocks | Announcements section (aggregated) |
| `rubric` blocks | Italicized rubric lines (bulletin's print conventions) |
| `service.languages` + surface `print.language` | Emitted document's language (or side-by-side layout when `both-side-by-side`) |
| `media` blocks, `media`, `cues`, `surfaces`, `theme` | **Not emitted** — presentation-plane data has no bulletin meaning |

Reference attributes (`ccli=`, `ref=`) and runtime hints (`minutes=`, `performer=`)
are not emitted — a bulletin names the moment; licensing and duration live in
other planes.

Emission fixtures (worship.md in → bulletin.md out, validated against the bulletin
conformance contract) accompany the reference implementation.

---

*worship.md is part of [HolyMoly.md](../../README.md) — open church data standards.
Copyright 2026 Heavenly Technologies LLC. Licensed Apache-2.0.*

