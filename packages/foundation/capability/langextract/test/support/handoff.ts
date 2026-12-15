/**
 * The sources, targets and requests this package's tests share.
 *
 * @packageDocumentation
 */

import { LangExtractRequest } from "@beep/langextract/Extraction/ExtractionModel"
import { ExtractionTarget, TargetAnnotation } from "@beep/langextract/Target/TargetModel"
import { TermIri } from "@beep/rdf/Term"
import {
  SourceTextDigest,
  SourceTextExtractor,
  SourceTextIdentity,
  SourceTextLocator
} from "@beep/text/SourceTextIdentity"

const { createHash } = process.getBuiltinModule("node:crypto")

/**
 * The source identity of a text in the test matter, its digests read from the text itself.
 *
 * @category constructors
 */
export const sourceForText = (text: string): SourceTextIdentity => {
  const digest = SourceTextDigest.make(`sha256:${createHash("sha256").update(text).digest("hex")}`)
  return SourceTextIdentity.make({
    scopeRef: "matter:test",
    sourceRef: "source:test",
    locator: SourceTextLocator.make("test.txt"),
    sourceDigest: digest,
    textDigest: digest,
    extractor: SourceTextExtractor.make({ name: "utf8", version: "1" }),
    normalizationVersion: "raw/1"
  })
}

/**
 * A target that annotates Mentions of the example class named after it.
 *
 * @category constructors
 */
export const makeTarget = (input: Omit<Parameters<typeof ExtractionTarget.make>[0], "annotates">): ExtractionTarget =>
  ExtractionTarget.make({
    ...input,
    annotates: TargetAnnotation.cases.Mention.make({ class: TermIri.make(`https://example.org/${input.name}`) })
  })

/**
 * A request whose source identity is read from its text.
 *
 * @category constructors
 */
export const makeRequest = (input: Omit<Parameters<typeof LangExtractRequest.make>[0], "source">): LangExtractRequest =>
  LangExtractRequest.make({ ...input, source: sourceForText(input.text) })
