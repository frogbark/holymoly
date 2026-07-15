import { describe, expect, it } from "vitest";

import {
  WORSHIP_BUNDLE_EXTENSION,
  WORSHIP_MD_EXTENSION,
  WORSHIP_MD_SPEC_VERSION,
} from "./index.js";

describe("@holymoly/worship-md scaffold", () => {
  it("pins a draft spec version until v0.1 passes review", () => {
    expect(WORSHIP_MD_SPEC_VERSION).toMatch(/^0\.1\.0-draft$/);
  });

  it("declares the document and bundle extensions from the spec skeleton", () => {
    expect(WORSHIP_MD_EXTENSION).toBe(".worship.md");
    expect(WORSHIP_BUNDLE_EXTENSION).toBe(".worship");
  });
});
