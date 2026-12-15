// Vendored from beep-effect aeeca4c81468:packages/foundation/modeling/schema/test/MimeType.test.ts (MIT, see LICENSE). Patched on purpose: the patch and its reason are in vendor.json (patches) and in the patches bun run beep vendor sync applies (sourcePatches). Do not edit: bun run beep vendor check compares the rest of this file with its recorded hash.
import { extractMimeExtensions } from "@beep/schema/FileExtension";
import {
  AudioMimeType,
  extractMimeTypes,
  ImageMimeType,
  MimeType,
  TextMimeType,
} from "@beep/schema/MimeType";
import { it } from "@effect/vitest";
import catalog from "mime-db/db.json" with { type: "json" };
import * as A from "effect/Array";
import * as HashSet from "effect/HashSet";
import * as R from "effect/Record";
import * as Str from "effect/String";
import { registeredSupplement } from "../src/internal/mimeTypes.supplement.ts";
import { describe, expect } from "@effect/vitest";

describe("MimeType helpers", () => {
  it("dedupes extracted file extensions while preserving first-seen order", () => {
    const sample = {
      "application/example-a": {
        source: "repo",
        extensions: ["one", "two"] as const,
      },
      "application/example-b": {
        source: "repo",
        extensions: ["two", "three"] as const,
      },
    } as const;

    expect(extractMimeExtensions(sample)).toEqual(["one", "two", "three"]);
  });

  it("extracts MIME type keys without changing their order", () => {
    const sample = {
      "text/example-a": {
        source: "repo",
        extensions: ["a"] as const,
      },
      "text/example-b": {
        source: "repo",
        extensions: ["b"] as const,
      },
    } as const;

    expect(extractMimeTypes(sample)).toEqual(["text/example-a", "text/example-b"]);
  });

  it("allows empty mime dictionaries at the public extraction boundary", () => {
    expect(extractMimeTypes({})).toEqual([]);
  });
});

describe("MimeType kinds", () => {
  it("preserves schema instance methods on the exported kit", () => {
    expect(MimeType).toHaveProperty("annotate");
  });

  it("keeps representative category members on the exported schema kits", () => {
    expect(MimeType.kinds.Application.literals).toContain("application/json");
    expect(TextMimeType.literals).toContain("text/html");
    expect(ImageMimeType.literals).toContain("image/png");
    expect(AudioMimeType.literals).toContain("audio/mpeg");
  });

  it("accepts every media type upstream registered, each in its kind: mime-db's IANA entries and the supplement", () => {
    const entries: Readonly<
      Record<
        string,
        {
          readonly source?: string;
          readonly charset?: string;
          readonly compressible?: boolean;
          readonly extensions?: ReadonlyArray<string>;
        }
      >
    > = catalog;
    const registered = R.filter(entries, ({ source }) => source === "iana");
    const fromCatalog = R.keys(registered);
    const supplemented = R.values(registeredSupplement);
    const fromSupplement = A.flatten(supplemented);
    const upstream = A.appendAll(fromCatalog, fromSupplement);
    const accepted = HashSet.fromIterable<string>(MimeType.literals);
    const refused = A.filter(upstream, (type) => !HashSet.has(accepted, type));
    expect(refused).toEqual([]);
    expect(MimeType.literals).toContain("application/ecmascript (obsoleted in favor of text/javascript)");
    const kinds = [
      ["application/", MimeType.kinds.Application.literals],
      ["audio/", MimeType.kinds.Audio.literals],
      ["image/", MimeType.kinds.Image.literals],
      ["text/", MimeType.kinds.Text.literals],
      ["video/", MimeType.kinds.Video.literals],
    ] as const;
    const misplaced = A.flatMap(kinds, ([prefix, literals]) => {
      const held = HashSet.fromIterable<string>(literals);
      return A.filter(upstream, (type) => Str.startsWith(prefix)(type) && !HashSet.has(held, type));
    });
    expect(misplaced).toEqual([]);
  });
});
