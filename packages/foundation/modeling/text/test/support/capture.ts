import { PosixPath } from "@beep/schema/PosixPath"
import { textDigestOf } from "@beep/text/Arbitrary"
import { SourceTextExtractor, SourceTextIdentity } from "@beep/text/SourceTextIdentity"

import { sha256 } from "./generators.ts"

export const capture = ({ name, text }: { readonly name: string; readonly text: string }): SourceTextIdentity =>
  SourceTextIdentity.make({
    scopeRef: "matter:example",
    sourceRef: `source:${name}`,
    locator: PosixPath.make(`documents/${name}.txt`),
    sourceDigest: textDigestOf(sha256)(text),
    textDigest: textDigestOf(sha256)(text),
    extractor: SourceTextExtractor.make({ name: "utf8", version: "1" }),
    normalizationVersion: "1",
  });
