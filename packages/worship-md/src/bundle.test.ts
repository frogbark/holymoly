/**
 * S-05 bundle tests (SPEC §11): pack → unpack round-trip, manifest shape,
 * license carriage, and the two bundle diagnostics — E-INCOMPLETE-BUNDLE
 * (document media that resolves to no bundled file; listed files missing from
 * the archive) and E-TAMPERED-BUNDLE (any hash mismatch rejects the bundle
 * whole, naming the file). All media are tiny synthetic byte strings — no
 * real images anywhere in this repository's fixtures.
 */
import { createHash } from "node:crypto";

import { unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import {
  BUNDLE_DOCUMENT_PATH,
  BUNDLE_MANIFEST_PATH,
  packBundle,
  unpackBundle,
  verifyBundle,
  WORSHIP_BUNDLE_VERSION,
} from "./bundle.js";

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const sha256 = (data: Uint8Array): string => `sha256:${createHash("sha256").update(data).digest("hex")}`;

const MEDIA_BYTES = bytes("synthetic-image-bytes-01: not a real image, just test payload\n");
const MEDIA_HASH = sha256(MEDIA_BYTES);
const MEDIA_PATH = "media/bg-advent1.bin";

const DOCUMENT = `---
worship: "0.1"
packs: [liturgy]
service:
  date: 2026-11-29
  languages: [en]
congregation:
  ref: "5f1c9a70-3e42-4b8d-a1f6-08c2d94e7b31"
roles:
  presider: P
  assembly: C
media:
  - id: bg-advent1
    kind: image
    hash: "${MEDIA_HASH}"
    source: "library:synthetic/example/01"
meta:
  generator: "synthetic bundle test"
  license_attestations:
    - scope: block:opening-hymn
      basis: onelicense
      note: "Annual license, congregation-held (synthetic)"
---

## Gathering {#gathering .section}

### Opening Hymn {#opening-hymn type=hymn background=bg-advent1}

A synthetic stanza written for this test;
no hymnal holds it, no license is pressed.
`;

const packed = (): Uint8Array => packBundle(DOCUMENT, { [MEDIA_PATH]: MEDIA_BYTES });

/** Re-zip a bundle with one entry transformed/removed/added (tamper harness). */
function rezip(
  bundle: Uint8Array,
  mutate: (entries: Record<string, Uint8Array>) => void,
): Uint8Array {
  const entries = unzipSync(bundle);
  mutate(entries);
  return zipSync(entries);
}

describe("packBundle → unpackBundle (SPEC §11)", () => {
  it("round-trips the document byte-identically", () => {
    const { documentText } = unpackBundle(packed());
    expect(documentText).toBe(DOCUMENT);
  });

  it("round-trips media bytes and paths", () => {
    const { files } = unpackBundle(packed());
    expect(Object.keys(files)).toEqual([MEDIA_PATH]);
    expect(files[MEDIA_PATH]).toEqual(MEDIA_BYTES);
  });

  it("writes the manifest exactly per §11", () => {
    const { manifest } = unpackBundle(packed());
    expect(manifest.worship_bundle).toBe(WORSHIP_BUNDLE_VERSION);
    expect(manifest.spec).toBe("0.1");
    expect(manifest.files).toEqual([
      { path: BUNDLE_DOCUMENT_PATH, hash: sha256(bytes(DOCUMENT)) },
      { path: MEDIA_PATH, hash: MEDIA_HASH },
    ]);
  });

  it("carries the document's license attestations as manifest licenses", () => {
    const { manifest } = unpackBundle(packed());
    expect(manifest.licenses).toEqual([
      {
        scope: "block:opening-hymn",
        basis: "onelicense",
        note: "Annual license, congregation-held (synthetic)",
      },
    ]);
  });

  it("emits [] licenses for a document without attestations", () => {
    const doc = DOCUMENT.replace(/  license_attestations:[\s\S]*?---\n/, "---\n");
    const { manifest } = unpackBundle(packBundle(doc, { [MEDIA_PATH]: MEDIA_BYTES }));
    expect(manifest.licenses).toEqual([]);
  });

  it("packing is deterministic byte-for-byte", () => {
    expect(packed()).toEqual(packed());
  });

  it("refuses to pack when a document media hash resolves to no provided file", () => {
    expect(() => packBundle(DOCUMENT, {})).toThrow(/E-INCOMPLETE-BUNDLE/);
  });

  it("refuses to pack a media hash algorithm it cannot compute (blake3)", () => {
    const doc = DOCUMENT.replace(MEDIA_HASH, "blake3:9f2c66d1aa");
    expect(() => packBundle(doc, { [MEDIA_PATH]: MEDIA_BYTES })).toThrow(/sha256 only/);
  });

  it("refuses unsafe and reserved bundle paths", () => {
    const doc = DOCUMENT.replace(/^media:[\s\S]*?meta:/m, "meta:");
    expect(() => packBundle(doc, { "../escape.bin": MEDIA_BYTES })).toThrow(/unsafe bundle path/);
    expect(() => packBundle(doc, { [BUNDLE_MANIFEST_PATH]: MEDIA_BYTES })).toThrow(/reserved/);
  });

  it("refuses a document with no readable worship version", () => {
    expect(() => packBundle("no frontmatter here\n")).toThrow(/worship/);
  });

  it("unpackBundle throws on bytes that are not a bundle", () => {
    expect(() => unpackBundle(bytes("not a zip"))).toThrow(/not a \.worship bundle/);
  });
});

describe("verifyBundle (SPEC §11)", () => {
  it("returns no diagnostics for a packed bundle", () => {
    expect(verifyBundle(packed())).toEqual([]);
  });

  it("E-TAMPERED-BUNDLE names the file when a media byte is tampered", () => {
    const tampered = rezip(packed(), (entries) => {
      const data = new Uint8Array(entries[MEDIA_PATH] as Uint8Array);
      data[0] = (data[0] as number) ^ 0xff; // flip one media byte
      entries[MEDIA_PATH] = data;
    });
    const diagnostics = verifyBundle(tampered);
    expect(diagnostics.map((d) => d.code)).toEqual(["E-TAMPERED-BUNDLE"]);
    expect(diagnostics[0]?.severity).toBe("fatal");
    expect(diagnostics[0]?.path).toBe(MEDIA_PATH);
    expect(diagnostics[0]?.message).toContain(MEDIA_PATH);
  });

  it("a tampered document is also E-TAMPERED-BUNDLE — rejected whole", () => {
    const tampered = rezip(packed(), (entries) => {
      entries[BUNDLE_DOCUMENT_PATH] = bytes(DOCUMENT.replace("Gathering", "Tampering"));
    });
    const diagnostics = verifyBundle(tampered);
    expect(diagnostics.map((d) => d.code)).toEqual(["E-TAMPERED-BUNDLE"]);
    expect(diagnostics[0]?.path).toBe(BUNDLE_DOCUMENT_PATH);
  });

  it("E-INCOMPLETE-BUNDLE when a bundled file is dropped", () => {
    const dropped = rezip(packed(), (entries) => {
      delete entries[MEDIA_PATH];
    });
    const diagnostics = verifyBundle(dropped);
    expect(diagnostics.length).toBeGreaterThan(0);
    expect(diagnostics.every((d) => d.code === "E-INCOMPLETE-BUNDLE")).toBe(true);
    // Both facets are reported: the listed file is missing from the archive,
    // and the document's media hash now resolves to nothing.
    expect(diagnostics.some((d) => d.path === MEDIA_PATH)).toBe(true);
    expect(diagnostics.some((d) => d.path === "media.bg-advent1")).toBe(true);
  });

  it("E-INCOMPLETE-BUNDLE when a document media hash resolves to no bundled file", () => {
    // A second media entry whose bytes were never provided: hand-build the
    // archive (packBundle refuses to produce incomplete bundles).
    const otherHash = sha256(bytes("synthetic-image-bytes-02\n"));
    const doc = DOCUMENT.replace(
      "meta:",
      `  - id: bg-missing\n    kind: image\n    hash: "${otherHash}"\n    source: "library:synthetic/example/02"\nmeta:`,
    );
    const incomplete = rezip(packed(), (entries) => {
      entries[BUNDLE_DOCUMENT_PATH] = bytes(doc);
      const manifest = JSON.parse(new TextDecoder().decode(entries[BUNDLE_MANIFEST_PATH])) as {
        files: { path: string; hash: string }[];
      };
      (manifest.files.find((f) => f.path === BUNDLE_DOCUMENT_PATH) as { hash: string }).hash =
        sha256(bytes(doc));
      entries[BUNDLE_MANIFEST_PATH] = bytes(JSON.stringify(manifest, null, 2));
    });
    const diagnostics = verifyBundle(incomplete);
    expect(diagnostics.map((d) => d.code)).toEqual(["E-INCOMPLETE-BUNDLE"]);
    expect(diagnostics[0]?.path).toBe("media.bg-missing");
    expect(diagnostics[0]?.message).toContain(otherHash);
  });

  it("E-TAMPERED-BUNDLE on an archive entry the manifest does not list", () => {
    const smuggled = rezip(packed(), (entries) => {
      entries["media/unlisted.bin"] = bytes("unverifiable\n");
    });
    const diagnostics = verifyBundle(smuggled);
    expect(diagnostics.map((d) => d.code)).toEqual(["E-TAMPERED-BUNDLE"]);
    expect(diagnostics[0]?.path).toBe("media/unlisted.bin");
  });

  it("E-INCOMPLETE-BUNDLE when manifest.json itself is missing", () => {
    const bare = rezip(packed(), (entries) => {
      delete entries[BUNDLE_MANIFEST_PATH];
    });
    const diagnostics = verifyBundle(bare);
    expect(diagnostics.map((d) => d.code)).toEqual(["E-INCOMPLETE-BUNDLE"]);
    expect(diagnostics[0]?.path).toBe(BUNDLE_MANIFEST_PATH);
  });

  it("E-TAMPERED-BUNDLE on bytes that are not a zip archive", () => {
    const diagnostics = verifyBundle(bytes("definitely not a zip"));
    expect(diagnostics.map((d) => d.code)).toEqual(["E-TAMPERED-BUNDLE"]);
  });

  it("E-SPEC-VERSION on a later bundle container version", () => {
    const future = rezip(packed(), (entries) => {
      const manifest = JSON.parse(new TextDecoder().decode(entries[BUNDLE_MANIFEST_PATH])) as Record<
        string,
        unknown
      >;
      manifest["worship_bundle"] = "9.0";
      entries[BUNDLE_MANIFEST_PATH] = bytes(JSON.stringify(manifest, null, 2));
    });
    const codes = verifyBundle(future).map((d) => d.code);
    expect(codes).toContain("E-SPEC-VERSION");
  });
});
