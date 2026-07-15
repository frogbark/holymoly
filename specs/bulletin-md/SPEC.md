# The bulletin.md Specification

**Version:** 1.0
**Status:** Stable — normative reference for QuickBulletins
**File extension:** `.bulletin.md`
**License (public reference parser + this spec):** MIT

> This document defines `bulletin.md`, a Markdown-based serialization of a church
> bulletin. It is the portable source of truth that the QuickBulletins editors all
> compile to and from, the target of the import pipeline, and the forever-export every
> church owns. If you are implementing a parser, a serializer, or a tool that reads or
> writes bulletins, this is the contract.

---

## 1. Introduction

### 1.1 Purpose

`bulletin.md` is a single UTF-8 text file that represents one bulletin in a form that is **human-readable**, **machine-parseable**, and **portable**. It plays the same role for worship that a `design.md` plays for a design system: one file that a person can read and edit, an AI can reason over, and a renderer can lay out.

### 1.2 Goals

- **Portability.** A church owns its bulletins as plain files, forever, with no proprietary lock-in.
- **Round-trip fidelity.** `AST → bulletin.md → AST` is lossless for content and intent-stable for layout.
- **Graceful degradation.** Stripped of every directive and merge tag, a `bulletin.md` still reads as clean, sensible Markdown.
- **Openness.** Other tools (presentation software, church-management systems, denominational publishers) can read and write the format. This is deliberate: a shared format makes QuickBulletins the gravitational center of the category, the way Markdown and MDX became defaults.

### 1.3 Design rules (binding on the whole document)

1. **Frontmatter is data, body is content, directives are presentation.** These three concerns MUST NOT be mixed. Layout never lives in body text; content never lives in frontmatter.
2. **`bulletin_spec` is required and versioned.** A parser MUST reject a file whose major version it does not implement, rather than guessing.
3. **Unknown things are surfaced, never silently dropped.** Unknown section types, unknown frontmatter keys, and unresolved merge tags MUST produce a diagnostic and a defined fallback — never a silent loss.

---

## 2. Conformance terminology

The key words **MUST**, **MUST NOT**, **REQUIRED**, **SHOULD**, **SHOULD NOT**, and **MAY** are to be interpreted as described in RFC 2119.

A **conforming parser** transforms a `bulletin.md` file into the AST defined in §10 and emits diagnostics per §11. A **conforming serializer** transforms that AST into canonical `bulletin.md` text per §11.4. A **conforming document** is a file that a conforming parser accepts without `error`-severity diagnostics.

---

## 3. File structure

A `bulletin.md` file is, in order:

1. An OPTIONAL UTF-8 byte-order mark.
2. A **frontmatter block** (§4): a line containing exactly `---`, then YAML, then a line containing exactly `---`. The frontmatter block is REQUIRED and MUST be first.
3. A **body** (§5–§9): zero or more typed sections and presentation directives.

```
---
bulletin_spec: "1.0"
church: "Holy Trinity Lutheran"
service_date: 2026-11-22
---

## Prelude {.section type=music}
{{prelude.title}} — {{prelude.composer}}
```

A file without a frontmatter block, or whose frontmatter omits `bulletin_spec`, is non-conforming; a parser MUST emit a `MISSING_SPEC` error and MAY attempt a best-effort parse of the body.

---

## 4. Frontmatter (the data layer)

Frontmatter is YAML and maps to the document metadata of the AST (§10). The only REQUIRED key is `bulletin_spec`. All other keys are OPTIONAL. Unknown keys MUST be preserved verbatim on round-trip (forward compatibility) and ignored by the renderer.

### 4.1 Field reference

| Key | Type | Req. | Notes |
|-----|------|------|-------|
| `bulletin_spec` | string | **yes** | `"MAJOR.MINOR"`, e.g. `"1.0"`. See §14. |
| `church` | string | no | Display name of the church. |
| `site` | string | no | Campus / location within the church. |
| `service_date` | date | no | ISO `YYYY-MM-DD`. |
| `service_time` | string | no | e.g. `"10:00"`. |
| `liturgical.season` | string | no | e.g. `advent`, `lent`, `easter`, `ordinary_time`, `pentecost`. |
| `liturgical.color` | string | no | e.g. `purple`, `white`, `green`, `red`. |
| `liturgical.lectionary_year` | `A`\|`B`\|`C` | no | RCL year. |
| `liturgical.proper` | integer | no | Proper / Sunday number. |
| `liturgical.feast` | string | no | e.g. `"Christ the King"`. |
| `theme` | string | no | Service theme. |
| `sermon_series.id` | string | no | Stable id for the series. |
| `sermon_series.title` | string | no | Series title. |
| `sermon_series.week` | integer | no | Week within the series. |
| `presentation.page_size` | enum\|object | no | `half-letter` \| `letter` \| `A4`, or `{ w, h }` in points. Default `half-letter`. |
| `presentation.columns` | integer | no | Default `1`. |
| `presentation.font_body` | string | no | Body font family. |
| `presentation.font_heading` | string | no | Heading font family. |
| `presentation.cover_image` | string | no | Asset reference. |
| `distribution.print` | object | no | e.g. `{ quantity, vendor }`. |
| `distribution.email` | list | no | List of `{ list, insert? }`. |
| `distribution.drive` | string | no | Destination folder URI. |
| `distribution.schedule` | datetime | no | ISO 8601 with offset. |
| `distribution.approval_required` | boolean | no | If true, a scheduled send holds until approved. |
| `approval.workflow` | string | no | Workflow name/id. |
| `approval.approvers` | list | no | Approver identifiers. |
| `variants` | list | no | Subset of `children`, `large-print`, `audio`. |

### 4.2 Rules

- Keys use `snake_case` in YAML. The AST uses `camelCase` (§10); the mapping is mechanical.
- `service_date` MUST be a valid ISO date if present.
- `presentation.page_size` custom form is `{ w: <points>, h: <points> }`.
- A serializer MUST emit frontmatter keys in the canonical order of the table above, with unknown keys appended after, sorted, so round-tripping is byte-stable (§11.4).

---

## 5. Sections (the content layer)

The body is a sequence of **sections**. A section is introduced by an ATX heading (`##`) carrying a brace-delimited **attribute block**:

```
## <Human Title> {.section type=<sectionType> [ref=<key>] [source=<src>] [filter=<expr>]}
```

- The text between `## ` and the opening `{` is the section's human-facing **title**, trimmed.
- The attribute block begins with the class `.section` and contains space-separated `key=value` attributes.
- Attribute values MAY be bare (`type=hymn`) or quoted (`filter="this_week"`); quotes are REQUIRED if the value contains whitespace.

### 5.1 Attributes

| Attribute | Req. | Meaning |
|-----------|------|---------|
| `.section` | **yes** | Marks this heading as a typed bulletin section. |
| `type` | **yes** | One of the section types in §6. |
| `ref` | no | Key into the service plan, e.g. `opening_hymn`. Binds merge tags like `{{opening_hymn.title}}`. |
| `source` | no | Dynamic data source, e.g. `announcements_db`. |
| `filter` | no | Filter expression for a dynamic `source`, e.g. `this_week`. |

### 5.2 Degradation

A heading **without** an attribute block (a plain `## Title`) MUST be parsed as a section of `type=custom` whose title is the heading text. This is what lets a hand-written or directive-stripped Markdown file still parse (§12).

A heading with an unknown `type` MUST be parsed as `type=custom` **and** produce an `UNKNOWN_SECTION_TYPE` warning that preserves the original type string (so a serializer can round-trip it).

---

## 6. Section types (closed set, v1.0)

The following is the complete set of section types in spec version 1.0. The set is **closed and versioned**: adding a type is a MINOR version change that updates this section, the parser, and the editors — never an ad-hoc string at the document level.

| `type` | Purpose | Typical content |
|--------|---------|-----------------|
| `music` | Instrumental / non-congregational music | title, performer, composer (often via merge tags) |
| `hymn` | A congregational hymn or worship song | number, title, author, year, copyright, license (via `ref`) |
| `scripture` | A scripture reading | citation, translation, text (via `ref`) |
| `prayer` | A prayer (spoken or printed) | prose text |
| `responsive` | Leader/people responsive reading | responsive lines (§7.6) |
| `sermon` | The sermon / message slot | title, preacher |
| `announcements` | Announcements block | usually dynamic via `source=announcements_db` |
| `table` | Tabular content | e.g. "Serving Today", often `source=volunteers` |
| `custom` | Anything else; also the fallback | freeform blocks |

---

## 7. Block content

Within a section, content is ordinary CommonMark with the additions below. Each maps to a block node in the AST (§10).

### 7.1 Text

Ordinary paragraphs, with inline `**bold**`, `*italic*`, and `[links](https://...)`. Maps to a `text` block of inline runs.

### 7.2 Merge tags

`{{ dotted.path }}` — see §8. Maps to a `mergeTag` block.

### 7.3 Images

CommonMark image syntax `![alt](assetRef)`. Maps to an `image` block; the alt text is REQUIRED for accessibility and MUST be carried through to rendered output.

### 7.4 QR codes

A reserved inline directive `:qr[label](target)` maps to a `qr` block with a `target` URL and optional `label`.

### 7.5 Tables

CommonMark / GFM pipe tables map to a `table` block (rows of cells, each cell a sequence of blocks).

### 7.6 Responsive lines

Inside a `type=responsive` section, a two-style list expresses leader/people exchange:

```
- leader: The Lord be with you.
- people: And also with you.
```

Each item maps to a `responsiveLine` block with `role: "leader" | "people"` and inline runs. The `leader:`/`people:` prefix is the only recognized form; other list items in a responsive section are treated as `leader` with a `RESPONSIVE_ROLE_MISSING` warning.

---

## 8. Merge tags

### 8.1 Syntax

A merge tag is `{{` + optional whitespace + a dotted path + optional whitespace + `}}`. The path is `[A-Za-z_][A-Za-z0-9_]*` segments separated by `.`, e.g. `{{ sermon.title }}`, `{{opening_hymn.copyright}}`.

### 8.2 Resolution

Tags resolve at render time against the **service plan**, the **church**, and the **service** data, in that precedence. Resolution is defined to be pure and is implemented in `lib/render/resolveMergeTags.ts`.

### 8.3 Unresolved tags (binding)

An unresolved merge tag:

- MUST render as a **visible placeholder** (not blank) in draft output.
- MUST produce an `UNRESOLVED_MERGE_TAG` diagnostic.
- MUST **block final approval**. A bulletin with any unresolved merge tag cannot reach `approved`/`distributed`. A church must never print `{{sermon.title}}`.

---

## 9. Presentation directives (the layout layer)

Layout is expressed only through frontmatter `presentation.*` (§4) and the fenced directives below. Layout MUST NOT be encoded in body text.

### 9.1 Break fences (void)

```
::: columnbreak :::
::: pagebreak :::
```

A void fence attaches a `LayoutHint` to the **following** section (`columnBreakBefore` / `pageBreakBefore`). If a void fence is the last body element, it attaches to the **preceding** section as an `*After` hint instead.

### 9.2 Keep-together block (paired)

```
::: column :::
... blocks that must not be split across columns ...
::: /column :::
```

Wraps a run of blocks that a renderer MUST NOT break across a column boundary.

### 9.3 Unknown fences

An unknown `::: name :::` fence MUST be preserved and produce an `UNKNOWN_DIRECTIVE` warning; its inner content (if paired) is parsed normally.

---

## 10. AST mapping

`bulletin.md` is the serialization of the canonical AST. The authoritative TypeScript lives in `lib/ast/types.ts`; the shape is reproduced here for reference.

```typescript
type BulletinDoc = {
  spec: "1.0";
  meta: DocumentMeta;        // <- frontmatter (§4), camelCased
  sections: SectionNode[];   // <- ordered sections (§5)
};

type SectionNode = {
  id: string;                // stable; required for editor diffing/sync
  type: SectionType;         // §6 (closed union)
  title: string;             // heading text
  ref?: string;              // service-plan key
  source?: string;           // dynamic source
  filter?: string;
  blocks: BlockNode[];       // §7
  layout?: LayoutHint;       // §9
};

type BlockNode =
  | { kind: "text"; runs: InlineRun[] }
  | { kind: "mergeTag"; path: string }
  | { kind: "image"; assetId: string; alt: string }
  | { kind: "qr"; target: string; label?: string }
  | { kind: "table"; rows: BlockNode[][] }
  | { kind: "responsiveLine"; role: "leader" | "people"; runs: InlineRun[] };

type InlineRun = { text: string; bold?: boolean; italic?: boolean; link?: string };
type LayoutHint = {
  columnBreakBefore?: boolean; pageBreakBefore?: boolean;
  columnBreakAfter?: boolean;  pageBreakAfter?: boolean;
};
```

Invariants (also enforced in `lib/ast/CLAUDE.md`): content lives in `blocks`; presentation lives in `layout` and `meta.presentation`; merge tags are first-class nodes; `type` is a closed, versioned union; every node has a stable `id`.

---

## 11. Parser and serializer contract

### 11.1 Signatures

```typescript
function parse(src: string): { doc: BulletinDoc; diagnostics: Diagnostic[] };
function serialize(doc: BulletinDoc): string;

type Diagnostic = {
  severity: "error" | "warning";
  code: string;          // see Appendix A
  message: string;
  line?: number;
};
```

### 11.2 Implementation guidance

Build `parse` on a CommonMark AST (`remark` + `remark-frontmatter` + `remark-directive`) plus a transform that lifts heading attribute blocks into typed sections, converts `{{...}}` into `mergeTag` nodes, and converts fences into layout hints. Build `serialize` as the inverse.

### 11.3 Robustness (binding)

`parse` MUST NOT throw on malformed input. It MUST return a best-effort `doc` plus `diagnostics`. The Markdown editor calls `parse` on every keystroke and must stay responsive.

### 11.4 Canonical formatting (binding)

`serialize` MUST emit canonical output so that round-tripping is byte-stable: frontmatter keys in the §4.1 order (unknown keys appended sorted), exactly one blank line between sections, attribute blocks with attributes in the order `type ref source filter`, and bare attribute values unless quoting is required by §5.

---

## 12. Graceful degradation (binding)

Removing every attribute block, fence, and merge tag from a conforming `bulletin.md` MUST leave a document that still parses (every `##` becomes a `custom` section) and still reads as clean Markdown. A consumer that knows nothing about this spec MUST be able to display the file as ordinary Markdown without seeing machine noise in the prose.

---

## 13. Conformance suite

A conforming implementation MUST pass the conformance suite in `conformance/`. For each fixture there is a `<name>.bulletin.md` and an expected `<name>.ast.json`. The suite asserts three properties per fixture:

1. **parse** — `parse(md).doc` deep-equals the expected AST (ignoring generated `id`s, which are compared structurally).
2. **serialize** — `serialize(expectedAst)` equals the canonical `.bulletin.md`.
3. **round-trip** — `serialize(parse(md).doc)` equals the canonical `.bulletin.md`.

REQUIRED adversarial fixtures: unknown section type (→ `custom` + `UNKNOWN_SECTION_TYPE`), unresolved merge tag (→ diagnostic, no crash), nested keep-together blocks, frontmatter-only file, missing `bulletin_spec` (→ `MISSING_SPEC`), and a directive-stripped file that still parses as readable Markdown.

A failing round-trip is a **release blocker** — it breaks the three-editor doctrine.

---

## 14. Versioning

`bulletin_spec` is `MAJOR.MINOR`.

- **MINOR** bump: backward-compatible additions only (new OPTIONAL frontmatter keys, new section types, new directives). A parser for `1.x` MUST accept any `1.y` where `y <= x` and SHOULD accept `y > x` by treating unknown additions per §3 rule 3.
- **MAJOR** bump: may change semantics. A parser MUST refuse a `bulletin_spec` whose MAJOR it does not implement, emitting `UNSUPPORTED_MAJOR_VERSION`.

The spec, the reference parser, and the conformance suite are published publicly under MIT. Embedding bulletin.md read/write in another tool is encouraged and documented in a one-page integration guide.

---

## 15. Complete example

```markdown
---
bulletin_spec: "1.0"
church: "Holy Trinity Lutheran"
site: "San Carlos, CA"
service_date: 2026-11-22
service_time: "10:00"
liturgical:
  season: ordinary_time
  color: green
  lectionary_year: C
  proper: 29
  feast: "Christ the King"
theme: "The Reign of Christ"
sermon_series:
  id: reign-2026
  title: "Crown & Cross"
  week: 4
presentation:
  page_size: half-letter
  columns: 2
  font_body: "EB Garamond"
  font_heading: "Inter"
  cover_image: "assets/2026-11-22-cover.png"
distribution:
  print: { quantity: 150, vendor: in_house }
  email:
    - list: members
    - list: visitors
      insert: welcome
  drive: "gdrive://bulletins/2026/11-22"
  schedule: 2026-11-22T06:00:00-08:00
  approval_required: true
approval:
  workflow: standard-weekly
  approvers: [pastor@holytrinity.org]
variants:
  - children
  - large-print
---

## Prelude {.section type=music}
{{prelude.title}} — {{prelude.composer}}

## Call to Worship {.section type=responsive}
- leader: The Lord be with you.
- people: And also with you.

## Gathering Hymn {.section type=hymn ref=opening_hymn}
{{opening_hymn.number}} — {{opening_hymn.title}}
{{opening_hymn.author}} ({{opening_hymn.year}})
{{opening_hymn.copyright}} · {{opening_hymn.license}}

## First Reading {.section type=scripture ref=first_reading}
{{first_reading.citation}} ({{first_reading.translation}})
{{first_reading.text}}

## Sermon {.section type=sermon}
"{{sermon.title}}" — {{sermon.preacher}}

::: columnbreak :::

## Announcements {.section type=announcements source=announcements_db filter=this_week}

::: pagebreak :::

## Serving Today {.section type=table source=volunteers}
```

---

## Appendix A — Diagnostic codes

| Code | Severity | Meaning |
|------|----------|---------|
| `MISSING_SPEC` | error | No frontmatter, or `bulletin_spec` absent. |
| `UNSUPPORTED_MAJOR_VERSION` | error | `bulletin_spec` major version not implemented. |
| `MALFORMED_FRONTMATTER` | error | Frontmatter is not valid YAML. |
| `UNKNOWN_SECTION_TYPE` | warning | `type=` value not in §6; parsed as `custom`. |
| `UNKNOWN_DIRECTIVE` | warning | Unrecognized `::: name :::` fence; preserved. |
| `UNRESOLVED_MERGE_TAG` | warning | A merge tag had no value at resolution; blocks approval. |
| `RESPONSIVE_ROLE_MISSING` | warning | Item in a `responsive` section lacked `leader:`/`people:`. |
| `UNKNOWN_FRONTMATTER_KEY` | warning | Preserved on round-trip; ignored by renderer. |
