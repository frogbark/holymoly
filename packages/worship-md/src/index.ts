/**
 * @holymoly/worship-md — reference tooling for the worship.md standard.
 *
 * Status: the spec skeleton is fixed (see specs/worship-md in this repo and the
 * Godstreams implementation brief §3); the v0.1 spec text lands with ticket S-02,
 * and parse/validate/serialize land with S-03/S-04. Until then this package pins
 * the draft spec version so downstream consumers have a stable import site.
 */

/** The worship.md spec version this package tracks. Draft until v0.1 review passes. */
export const WORSHIP_MD_SPEC_VERSION = "0.1.0-draft" as const;

/** File extension for worship.md documents. */
export const WORSHIP_MD_EXTENSION = ".worship.md" as const;

/** File extension for worship bundles (zip: document + media + fonts + theme + licenses). */
export const WORSHIP_BUNDLE_EXTENSION = ".worship" as const;
