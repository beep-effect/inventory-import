/**
 * What `map stack` reads (the fingerprint rules, the library signatures, a saved capture) and the report it writes:
 * each finding of a target app's stack with the evidence that names it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as CliError from "effect/cli/CliError"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { withJsonText } from "@beep/schema/Wire"

import { $I } from "./internal/identity.ts"

const text = S.NonEmptyString

const Patterns = S.Union([S.String, S.Array(S.String)]).pipe(
  S.decodeTo(S.Array(S.String), {
    decode: SchemaGetter.transform((value: string | ReadonlyArray<string>) => (P.isString(value) ? [value] : value)),
    encode: SchemaGetter.passthroughSubtype()
  })
)

const noPatterns = Effect.succeed<ReadonlyArray<string>>([])
const patterns = (description: string) =>
  Patterns.pipe(S.annotateKey({ description }), S.withDecodingDefaultTypeKey(noPatterns))
const named = (description: string) =>
  S.Record(S.String, Patterns).pipe(
    S.annotateKey({ description }),
    S.withDecodingDefaultTypeKey(Effect.succeed(R.empty<string, ReadonlyArray<string>>()))
  )

/**
 * One technology of the fingerprint rules
 *
 * **Details**
 *
 * The fields the rules write as one pattern or a list decode to a list. Fields that need a live page (`js`, `dom`,
 * `css`) are not read: `map stack` only reads what a capture already saved.
 *
 * @see {@link TechnologyRule.Encoded} for fields such as `cats` and `headers`
 * @category models
 */
export class TechnologyRule extends S.Opaque<TechnologyRule, { readonly brand: unique symbol }>()(
  S.Struct({
    cats: S.Array(S.Int).pipe(
      S.annotateKey({ description: "Category numbers" }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<number>>([]))
    ),
    headers: named("Response header patterns by lower-case header name"),
    cookies: named("Cookie name patterns, matched on the name only"),
    meta: named("Patterns on the content of a meta tag, by its name"),
    dns: named("Patterns on DNS answers, by record type"),
    html: patterns("Patterns on HTML documents"),
    scriptSrc: patterns("Patterns on the address of a loaded script"),
    scripts: patterns("Patterns on the text of a script"),
    url: patterns("Patterns on the address of a page"),
    xhr: patterns("Patterns on the host of a request the page made"),
    implies: patterns("Technologies this one implies")
  }).pipe($I.annotate("TechnologyRule", { description: "One technology of the fingerprint rules" }))
) {}

/**
 * The fingerprint rules of one pinned commit
 *
 * @see {@link TechnologyRules.Encoded} for fields such as `technologies` and `files`
 * @category models
 */
export class TechnologyRules extends S.Opaque<TechnologyRules, { readonly brand: unique symbol }>()(
  S.Struct({
    technologies: S.Record(S.String, TechnologyRule).pipe(
      S.annotateKey({ description: "Technologies by name, with the rules file each came from" })
    ),
    files: S.Record(S.String, text).pipe(S.annotateKey({ description: "The rules file of each technology" })),
    categories: S.Record(S.String, text).pipe(S.annotateKey({ description: "Category names by number" }))
  }).pipe($I.annotate("TechnologyRules", { description: "The fingerprint rules of one pinned commit" }))
) {}

/**
 * One rules file: technologies by name
 *
 * @see {@link TechnologyFile.Encoded} for the technology rules indexed by name
 * @category models
 */
export const TechnologyFile = S.Record(S.String, TechnologyRule).pipe(
  $I.annotate("TechnologyFile", { description: "One rules file: technologies by name" }),
  withJsonText
)
export type TechnologyFile = typeof TechnologyFile.Type
export declare namespace TechnologyFile {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link TechnologyFile} for the schema that checks the technology rules indexed by name
   * @category models
   */
  export type Encoded = { readonly [name: string]: TechnologyRule.Encoded }
}

/**
 * The rules' category list: a name by number
 *
 * @see {@link CategoryFile.Encoded} for the category names indexed by number
 * @category models
 */
export const CategoryFile = S.Record(
  S.String,
  S.Struct({ name: text.pipe(S.annotateKey({ description: "Category name" })) })
).pipe($I.annotate("CategoryFile", { description: "The rules' category list: a name by number" }), withJsonText)
export type CategoryFile = typeof CategoryFile.Type
export declare namespace CategoryFile {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link CategoryFile} for the schema that checks the category names indexed by number
   * @category models
   */
  export type Encoded = { readonly [id: string]: { readonly name: string } }
}

/**
 * One known vulnerability of a library, for the versions below `below`
 *
 * @see {@link SignatureVulnerability.Encoded} for fields such as `below` and `atOrAbove`
 * @category models
 */
export class SignatureVulnerability extends S.Opaque<SignatureVulnerability, { readonly brand: unique symbol }>()(
  S.Struct({
    below: text.pipe(S.annotateKey({ description: "The first version without it" })),
    atOrAbove: text.pipe(S.annotateKey({ description: "The first version with it" }), S.OptionFromOptionalKey),
    identifiers: S.Struct({
      CVE: S.Array(S.String).pipe(
        S.annotateKey({ description: "CVE numbers" }),
        S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<string>>([]))
      ),
      summary: S.String.pipe(S.annotateKey({ description: "One line on it" }), S.OptionFromOptionalKey)
    }).pipe(
      S.annotateKey({ description: "How the vulnerability is named" }),
      S.withDecodingDefaultTypeKey(Effect.succeed({ CVE: [], summary: O.none<string>() }))
    )
  }).pipe(
    $I.annotate("SignatureVulnerability", {
      description: "One known vulnerability of a library, for the versions below `below`"
    })
  )
) {}

/**
 * How one library is recognised in a script's text, and its known vulnerabilities
 *
 * @see {@link LibrarySignature.Encoded} for the `extractors` and `vulnerabilities` fields
 * @category models
 */
export class LibrarySignature extends S.Opaque<LibrarySignature, { readonly brand: unique symbol }>()(
  S.Struct({
    extractors: S.Struct({
      filecontent: patterns("Patterns on a script's text whose first group is the version"),
      filecontentreplace: patterns("Search and replacement pairs that give the version"),
      hashes: S.Record(S.String, S.String).pipe(
        S.annotateKey({ description: "Versions by the SHA-1 of a whole file" }),
        S.withDecodingDefaultTypeKey(Effect.succeed(R.empty<string, string>()))
      )
    }).pipe(S.annotateKey({ description: "Ways to recognise the library" })),
    vulnerabilities: S.Array(SignatureVulnerability).pipe(
      S.annotateKey({ description: "Known vulnerabilities" }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<SignatureVulnerability>>([]))
    )
  }).pipe(
    $I.annotate("LibrarySignature", {
      description: "How one library is recognised in a script's text, and its known vulnerabilities"
    })
  )
) {}

/**
 * The library signatures of one pinned commit, by library
 *
 * @see {@link SignatureSet.Encoded} for the signatures indexed by library
 * @category models
 */
export const SignatureSet = S.Record(S.String, LibrarySignature).pipe(
  $I.annotate("SignatureSet", { description: "The library signatures of one pinned commit, by library" }),
  withJsonText
)
export type SignatureSet = typeof SignatureSet.Type
export declare namespace SignatureSet {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link SignatureSet} for the schema that checks the signatures indexed by library
   * @category models
   */
  export type Encoded = { readonly [library: string]: LibrarySignature.Encoded }
}

/**
 * One reply header in a saved capture
 *
 * @see {@link CaptureHeader.Encoded} for the `name` and `value` fields
 * @category models
 */
export class CaptureHeader extends S.Opaque<CaptureHeader, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "Header name" })),
    value: S.String.pipe(S.annotateKey({ description: "Header value" }))
  }).pipe($I.annotate("CaptureHeader", { description: "One reply header in a saved capture" }))
) {}

/**
 * One request and its reply in a saved capture
 *
 * **Details**
 *
 * Only what the stack is read from: the address, the reply's headers and cookie names, and its body.
 *
 * @see {@link CaptureEntry.Encoded} for fields such as `request` and `response`
 * @category models
 */
export class CaptureEntry extends S.Opaque<CaptureEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    request: S.Struct({ url: text.pipe(S.annotateKey({ description: "Request address" })) }).pipe(
      S.annotateKey({ description: "The request" })
    ),
    response: S.Struct({
      headers: S.Array(CaptureHeader).pipe(
        S.annotateKey({ description: "Reply headers" }),
        S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<CaptureHeader>>([]))
      ),
      cookies: S.Array(S.Struct({ name: S.String.pipe(S.annotateKey({ description: "Cookie name" })) })).pipe(
        S.annotateKey({ description: "Cookies the reply set; only their names are read" }),
        S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<{ readonly name: string }>>([]))
      ),
      content: S.Struct({
        mimeType: S.String.pipe(
          S.annotateKey({ description: "Body media type" }),
          S.withDecodingDefaultTypeKey(Effect.succeed(""))
        ),
        text: S.String.pipe(S.annotateKey({ description: "Body text" }), S.OptionFromOptionalKey),
        encoding: S.String.pipe(S.annotateKey({ description: "Body encoding" }), S.OptionFromOptionalKey)
      }).pipe(
        S.annotateKey({ description: "Reply body" }),
        S.withDecodingDefaultTypeKey(
          Effect.succeed({ mimeType: "", text: O.none<string>(), encoding: O.none<string>() })
        )
      )
    }).pipe(S.annotateKey({ description: "The reply" })),
    _resourceType: S.String.pipe(
      S.annotateKey({ description: "What the browser loaded it as" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("CaptureEntry", { description: "One request and its reply in a saved capture" }))
) {}

/**
 * A saved capture in HTTP archive form
 *
 * @see {@link SavedCapture.Encoded} for the `log` field
 * @category models
 */
export class SavedCapture extends S.Opaque<SavedCapture, { readonly brand: unique symbol }>()(
  S.Struct({
    log: S.Struct({
      entries: S.Array(CaptureEntry).pipe(S.annotateKey({ description: "Entries in capture order" }))
    }).pipe(S.annotateKey({ description: "HTTP archive log" }))
  }).pipe($I.annotate("SavedCapture", { description: "A saved capture in HTTP archive form" }))
) {
  static readonly FromJson = S.fromJsonString(SavedCapture).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
  )
}

/**
 * Where in a capture entry a rule matched
 *
 * @see {@link CapturePart.Encoded} for the accepted capture part values
 * @category models
 */
export const CapturePart = LiteralKit([
  "Header",
  "Cookie",
  "Html",
  "Meta",
  "ScriptSource",
  "Script",
  "Url",
  "Request",
  "Key"
]).pipe($I.annotate("CapturePart", { description: "Where in a capture entry a rule matched" }))
export type CapturePart = typeof CapturePart.Type
export declare namespace CapturePart {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link CapturePart} for the schema that checks the accepted capture part values
   * @category models
   */
  export type Encoded = CapturePart
}

const rule = text.pipe(S.annotateKey({ description: "The rule that matched, as file#name.field[index]" }))
const matched = S.String.pipe(S.annotateKey({ description: "The string the rule matched, cut to 200 characters" }))

/**
 * What a finding rests on: a place in the saved capture, a saved bundle, a DNS answer or another finding
 *
 * @see {@link Evidence.Encoded} for the input alternatives including `Capture.Encoded` and `Bundle.Encoded`
 * @category models
 */
export const Evidence = S.TaggedUnion({
  Capture: {
    file: text.pipe(S.annotateKey({ description: "The saved capture" })),
    entry: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description: "Entry index in the capture" })),
    part: CapturePart.pipe(S.annotateKey({ description: "Where in the entry" })),
    name: S.String.pipe(S.annotateKey({ description: "Header, cookie or meta name" }), S.OptionFromOptionalKey),
    rule,
    matched
  },
  Bundle: {
    file: text.pipe(S.annotateKey({ description: "The saved bundle" })),
    part: CapturePart.pipe(S.annotateKey({ description: "Script for a rule on its text, Key for a decoded key" })),
    rule,
    matched
  },
  Dns: {
    apex: text.pipe(S.annotateKey({ description: "The apex host that was asked" })),
    rule,
    answer: S.String.pipe(S.annotateKey({ description: "The TXT answer the rule matched" }))
  },
  Implied: {
    by: text.pipe(S.annotateKey({ description: "The finding whose rule implies this one" })),
    rule
  }
}).pipe(
  $I.annotate("Evidence", {
    description:
      "What a finding rests on: a place in the saved capture, a saved bundle, a DNS answer or another finding"
  })
)
export type Evidence = typeof Evidence.Type
export declare namespace Evidence {
  /**
   * The `Capture` case of the union, narrowed by its tag.
   *
   * @category models
   */
  export type Capture = Extract<Evidence, { readonly _tag: "Capture" }>
  /**
   * The encoded side of the `Capture` case.
   *
   * @category models
   */
  export namespace Capture {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Capture"
      readonly file: string
      readonly entry: number
      readonly part: CapturePart.Encoded
      readonly name?: string
      readonly rule: string
      readonly matched: string
    }
  }
  /**
   * The `Bundle` case of the union, narrowed by its tag.
   *
   * @category models
   */
  export type Bundle = Extract<Evidence, { readonly _tag: "Bundle" }>
  /**
   * The encoded side of the `Bundle` case.
   *
   * @category models
   */
  export namespace Bundle {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Bundle"
      readonly file: string
      readonly part: CapturePart.Encoded
      readonly rule: string
      readonly matched: string
    }
  }
  /**
   * The `Dns` case of the union, narrowed by its tag.
   *
   * @category models
   */
  export type Dns = Extract<Evidence, { readonly _tag: "Dns" }>
  /**
   * The encoded side of the `Dns` case.
   *
   * @category models
   */
  export namespace Dns {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Dns"
      readonly apex: string
      readonly rule: string
      readonly answer: string
    }
  }
  /**
   * The `Implied` case of the union, narrowed by its tag.
   *
   * @category models
   */
  export type Implied = Extract<Evidence, { readonly _tag: "Implied" }>
  /**
   * The encoded side of the `Implied` case.
   *
   * @category models
   */
  export namespace Implied {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Implied"
      readonly by: string
      readonly rule: string
    }
  }
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link Evidence} for the schema that checks the `Capture.Encoded | Bundle.Encoded | Dns.Encoded | Implied.Encoded` input
   * @category models
   */
  export type Encoded = Capture.Encoded | Bundle.Encoded | Dns.Encoded | Implied.Encoded
}

/**
 * A marker of a UI framework in the text of a saved bundle, kept in this package
 *
 * **Details**
 *
 * The pinned fingerprint rules read a framework from page globals, DOM properties or a script's file name, and the
 * library signatures from a licence banner. A minified build of a recent framework keeps none of these, yet its
 * bundle still carries strings the framework itself writes: a `Symbol.for` key, an expando property's prefix, the
 * version it exports. Each pattern is a regular expression source read against the saved text only; a `version`
 * pattern's first group is the version.
 *
 * @see {@link BundleMarker.Encoded} for fields such as `name` and `categories`
 * @category models
 */
export class BundleMarker extends S.Opaque<BundleMarker, { readonly brand: unique symbol }>()(
  S.Struct({
    name: text.pipe(S.annotateKey({ description: "The framework or library the marker names" })),
    categories: S.Array(text).pipe(
      S.annotateKey({ description: "Category names, as the fingerprint rules give them" })
    ),
    present: S.NonEmptyArray(text).pipe(
      S.annotateKey({ description: "Patterns any one of which, matched in a bundle, names the framework" })
    ),
    version: S.Array(text).pipe(
      S.annotateKey({ description: "Patterns whose first group is the framework's version, tried in order" })
    )
  }).pipe(
    $I.annotate("BundleMarker", {
      description: "A marker of a UI framework in the text of a saved bundle, kept in this package"
    })
  )
) {}

/**
 * Observed: a rule matched a saved string. Inferred: derived from a host list, a decoded key or another finding
 *
 * @see {@link FindingKind.Encoded} for the accepted finding kind values
 * @category models
 */
export const FindingKind = LiteralKit(["Observed", "Inferred"]).pipe(
  $I.annotate("FindingKind", {
    description:
      "Observed: a rule matched a saved string. Inferred: derived from a host list, a decoded key or another finding"
  })
)
export type FindingKind = typeof FindingKind.Type
export declare namespace FindingKind {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link FindingKind} for the schema that checks the accepted finding kind values
   * @category models
   */
  export type Encoded = FindingKind
}

/**
 * Which reader made a finding
 *
 * @see {@link FindingSource.Encoded} for the accepted finding source values
 * @category models
 */
export const FindingSource = LiteralKit([
  "Fingerprint",
  "HostList",
  "LibrarySignature",
  "PageKey",
  "BundleMarker"
]).pipe($I.annotate("FindingSource", { description: "Which reader made a finding" }))
export type FindingSource = typeof FindingSource.Type
export declare namespace FindingSource {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link FindingSource} for the schema that checks the accepted finding source values
   * @category models
   */
  export type Encoded = FindingSource
}

/**
 * One part of a target app's stack, with every piece of evidence that names it
 *
 * @see {@link StackFinding.Encoded} for fields such as `name` and `kind`
 * @category models
 */
export class StackFinding extends S.Opaque<StackFinding, { readonly brand: unique symbol }>()(
  S.Struct({
    name: text.pipe(S.annotateKey({ description: "The technology, library, service or host named" })),
    kind: FindingKind.pipe(S.annotateKey({ description: "Observed or inferred" })),
    source: FindingSource.pipe(S.annotateKey({ description: "Which reader made it" })),
    version: text.pipe(S.annotateKey({ description: "The version the evidence gives" }), S.OptionFromOptionalKey),
    categories: S.Array(text).pipe(S.annotateKey({ description: "Category names" })),
    vulnerabilities: S.Array(text).pipe(
      S.annotateKey({ description: "Known vulnerabilities of this version, by CVE or summary" })
    ),
    evidence: S.NonEmptyArray(Evidence).pipe(S.annotateKey({ description: "What the finding rests on" }))
  }).pipe(
    $I.annotate("StackFinding", {
      description: "One part of a target app's stack, with every piece of evidence that names it"
    })
  )
) {}

/**
 * The stack of a target app read from one saved capture
 *
 * @see {@link StackReport.Encoded} for fields such as `target` and `capture`
 * @category models
 */
export class StackReport extends S.Opaque<StackReport, { readonly brand: unique symbol }>()(
  S.Struct({
    target: text.pipe(S.annotateKey({ description: "Target identifier" })),
    capture: text.pipe(S.annotateKey({ description: "The saved capture read" })),
    rules: text.pipe(S.annotateKey({ description: "Address of the pinned fingerprint rules" })),
    signatures: text.pipe(S.annotateKey({ description: "Address of the pinned library signatures" })),
    dns: S.Array(
      S.Struct({
        apex: text.pipe(S.annotateKey({ description: "Apex host" })),
        answers: S.Array(S.String).pipe(S.annotateKey({ description: "TXT answers" }))
      }).pipe(S.annotateKey({ description: "The one DNS query of an apex and its answers" }))
    ).pipe(S.annotateKey({ description: "One query per apex of the target's hosts" })),
    findings: S.Array(StackFinding).pipe(S.annotateKey({ description: "Findings by name" }))
  }).pipe($I.annotate("StackReport", { description: "The stack of a target app read from one saved capture" }))
) {
  static readonly FromJson = S.fromJsonString(StackReport).pipe(
    withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
  )
}

/**
 * `map stack` could not read its inputs or its pinned rules
 *
 * @see {@link StackError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class StackError extends S.TaggedError<StackError, { readonly brand: unique symbol }>($I.id("StackError"))(
  "StackError",
  { message: text.pipe(S.annotateKey({ description: "What failed, without request or capture data" })) },
  { description: "`map stack` could not read its inputs or its pinned rules" }
) {
  /** The diagnostic rendered by the CLI on standard error. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}

export declare namespace TechnologyRule {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link TechnologyRule} for the schema that checks input fields such as `cats` and `headers`
   * @category models
   */
  export interface Encoded {
    readonly cats?: ReadonlyArray<number>
    readonly headers?: { readonly [name: string]: string | ReadonlyArray<string> }
    readonly cookies?: { readonly [name: string]: string | ReadonlyArray<string> }
    readonly meta?: { readonly [name: string]: string | ReadonlyArray<string> }
    readonly dns?: { readonly [name: string]: string | ReadonlyArray<string> }
    readonly html?: string | ReadonlyArray<string>
    readonly scriptSrc?: string | ReadonlyArray<string>
    readonly scripts?: string | ReadonlyArray<string>
    readonly url?: string | ReadonlyArray<string>
    readonly xhr?: string | ReadonlyArray<string>
    readonly implies?: string | ReadonlyArray<string>
  }
}
export declare namespace TechnologyRules {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link TechnologyRules} for the schema that checks input fields such as `technologies` and `files`
   * @category models
   */
  export interface Encoded {
    readonly technologies: { readonly [name: string]: TechnologyRule.Encoded }
    readonly files: { readonly [name: string]: string }
    readonly categories: { readonly [id: string]: string }
  }
}
export declare namespace SignatureVulnerability {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link SignatureVulnerability} for the schema that checks input fields such as `below` and `atOrAbove`
   * @category models
   */
  export interface Encoded {
    readonly below: string
    readonly atOrAbove?: string
    readonly identifiers?: { readonly CVE?: ReadonlyArray<string>; readonly summary?: string }
  }
}
export declare namespace LibrarySignature {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link LibrarySignature} for the schema that checks input fields such as `extractors` and `filecontent`
   * @category models
   */
  export interface Encoded {
    readonly extractors: {
      readonly filecontent?: string | ReadonlyArray<string>
      readonly filecontentreplace?: string | ReadonlyArray<string>
      readonly hashes?: { readonly [hash: string]: string }
    }
    readonly vulnerabilities?: ReadonlyArray<SignatureVulnerability.Encoded>
  }
}
export declare namespace CaptureHeader {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link CaptureHeader} for the schema that checks input fields such as `name` and `value`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly value: string
  }
}
export declare namespace CaptureEntry {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link CaptureEntry} for the schema that checks input fields such as `request` and `url`
   * @category models
   */
  export interface Encoded {
    readonly request: { readonly url: string }
    readonly response: {
      readonly headers?: ReadonlyArray<CaptureHeader.Encoded>
      readonly cookies?: ReadonlyArray<{ readonly name: string }>
      readonly content?: { readonly mimeType?: string; readonly text?: string; readonly encoding?: string }
    }
    readonly _resourceType?: string
  }
}
export declare namespace SavedCapture {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link SavedCapture} for the schema that checks input fields such as `log` and `entries`
   * @category models
   */
  export interface Encoded {
    readonly log: { readonly entries: ReadonlyArray<CaptureEntry.Encoded> }
  }
}
export declare namespace BundleMarker {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link BundleMarker} for the schema that checks input fields such as `name` and `categories`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly categories: ReadonlyArray<string>
    readonly present: readonly [string, ...ReadonlyArray<string>]
    readonly version: ReadonlyArray<string>
  }
}
export declare namespace StackFinding {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link StackFinding} for the schema that checks input fields such as `name` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly kind: FindingKind.Encoded
    readonly source: FindingSource.Encoded
    readonly version?: string
    readonly categories: ReadonlyArray<string>
    readonly vulnerabilities: ReadonlyArray<string>
    readonly evidence: readonly [Evidence.Encoded, ...ReadonlyArray<Evidence.Encoded>]
  }
}
export declare namespace StackReport {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link StackReport} for the schema that checks input fields such as `target` and `capture`
   * @category models
   */
  export interface Encoded {
    readonly target: string
    readonly capture: string
    readonly rules: string
    readonly signatures: string
    readonly dns: ReadonlyArray<{ readonly apex: string; readonly answers: ReadonlyArray<string> }>
    readonly findings: ReadonlyArray<StackFinding.Encoded>
  }
}
export declare namespace StackError {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link StackError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StackError"
    readonly message: string
  }
}
