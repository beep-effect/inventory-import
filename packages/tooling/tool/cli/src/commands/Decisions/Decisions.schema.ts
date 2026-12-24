/**
 * Describes decision files, their frozen source logs and the reports used to list, move and supersede decisions.
 * A decision may supersede an entire answer or a named part. The earlier file records its successor.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { Agreement } from "@beep/agent-record-model/Outcome"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import {
  DocumentDay,
  DocumentPath,
  DocumentText,
  TextOrList,
  choicesSaid,
  closedFields,
  termReferenceFields
} from "../Docs/FrontmatterValue.schema.ts"
import { GovernsLine } from "../Laws/Comments.schema.ts"

const fileKey = S.String.pipe(S.annotateKey({ description: "The file, from the repository's root" }))
const lineKey = S.Int.pipe(S.annotateKey({ description: "The line, counted from 1, in the file as it is now" }))

/**
 * The file name of a frozen log: decisions or field verdicts
 *
 * **Details**
 *
 * The file name of a log: a packet's decisions, and a goal's field verdicts.
 *
 * @see {@link LogName.Encoded} for the `"DECISIONS.md" | "VERDICTS.md"` input
 * @category models
 */
// literal-case: the file names of the frozen logs
export const LogName = LiteralKit(["DECISIONS.md", "VERDICTS.md"]).pipe(
  $I.annotate("LogName", { description: "The file name of a frozen log: decisions or field verdicts" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  })),
  withStatics((schema) => ({
    logEntries: schema.match({
      "DECISIONS.md": () => ({ folder: "decisions", type: "Decision" }),
      "VERDICTS.md": () => ({ folder: "verdicts", type: "Verdict" })
    })
  }))
)

export type LogName = typeof LogName.Type

export declare namespace LogName {
  /**
   * `LogName` encodes as `"DECISIONS.md"` or `"VERDICTS.md"`.
   *
   * @see {@link LogName} for the schema that checks the `"DECISIONS.md" | "VERDICTS.md"` input
   * @category models
   */
  export type Encoded = "DECISIONS.md" | "VERDICTS.md"
}

/**
 * A packet's folder, without a closing slash
 *
 * **Details**
 *
 * The command accepts a folder with or without trailing slashes and removes them before lookup.
 *
 * @see {@link PacketFolder.Encoded} for the packet folder supplied as a string
 * @category models
 */
export const PacketFolder = S.String.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform(Str.replace(/\/+$/, "")),
    encode: SchemaGetter.passthrough()
  }),
  $I.annotate("PacketFolder", { description: "A packet's folder, without a closing slash" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type PacketFolder = typeof PacketFolder.Type

export declare namespace PacketFolder {
  /**
   * The encoded value of `PacketFolder`, written out.
   *
   * @see {@link PacketFolder} for the schema that checks the packet folder supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Open, answered, or superseded by a later decision
 *
 * **Details**
 *
 * Where a decision stands: asked and not answered, answered, or replaced by a later one.
 *
 * @see {@link DecisionState.Encoded} for the input alternatives including `"open"` and `"answered"`
 * @category models
 */
// literal-case: the state words people write in a decision file
export const DecisionState = LiteralKit(["open", "answered", "superseded"]).pipe(
  $I.annotate("DecisionState", { description: "Open, answered, or superseded by a later decision" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type DecisionState = typeof DecisionState.Type

export declare namespace DecisionState {
  /**
   * `DecisionState` encodes as `"open"`, `"answered"`, or `"superseded"`.
   *
   * @see {@link DecisionState} for the schema that distinguishes the cases including `"open"` and `"answered"`
   * @category models
   */
  export type Encoded = "open" | "answered" | "superseded"
}

/**
 * A decision's path from the repository's root, without .md
 *
 * **Details**
 *
 * A decision's identifier: its path from the repository's root without `.md`. The check resolves it by adding `.md`;
 * that a decision is there is the check's, not the schema's.
 *
 * **Example** (A decision's path from the repository's root, without .md)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { DecisionId } from "./Decisions.schema.ts"
 *
 * S.is(DecisionId)("decisions/2026-11-29-a") // => true
 * S.is(DecisionId)("decisions/2026-11-29-a.md") // => false
 * ```
 *
 * @see {@link DecisionId.Encoded} for the decision id supplied as a string
 * @category models
 */
export const DecisionId = S.String.check(
  S.isPattern(/^[^\s#]+$/, {
    expected: "a decision's path from the root without .md, as decisions/2026-11-29-a-choice: no space and no #"
  }),
  S.makeFilter((id: string) => !Str.startsWith(".")(id) && !Str.startsWith("/")(id), {
    expected: "a path from the repository's root, not starting with . or /"
  }),
  S.makeFilter((id: string) => !Str.endsWith(".md")(id), {
    expected: "a decision's path without its .md"
  })
).pipe(
  $I.annotate("DecisionId", { description: "A decision's path from the repository's root, without .md" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type DecisionId = typeof DecisionId.Type

export declare namespace DecisionId {
  /**
   * The encoded value of `DecisionId`, written out.
   *
   * @see {@link DecisionId} for the schema that checks the decision id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * One or more distinct whole decisions confirmed by this answer
 *
 * **Details**
 *
 * The array is never empty and names no decision twice.
 *
 * @see {@link ConfirmedDecisions.Encoded} for the `readonly [string, ...ReadonlyArray<string>]` input for ConfirmedDecisions
 * @see {@link DecisionId} for the rules for each identifier
 * @category models
 */
export const ConfirmedDecisions = S.NonEmptyArray(
  DecisionId.pipe(S.annotateKey({ description: "A whole decision confirmed by this answer" }))
)
  .check(S.isUnique())
  .pipe(
    $I.annotate("ConfirmedDecisions", {
      description: "One or more distinct whole decisions confirmed by this answer"
    }),
    withStatics((schema) => ({
      decodeUnknownOption: S.decodeUnknownOption(schema)
    }))
  )

export type ConfirmedDecisions = typeof ConfirmedDecisions.Type

export declare namespace ConfirmedDecisions {
  /**
   * The encoded value of `ConfirmedDecisions`.
   *
   * @see {@link ConfirmedDecisions} for the schema that checks the `readonly [string, ...ReadonlyArray<string>]` input for ConfirmedDecisions
   * @category models
   */
  export type Encoded = readonly [string, ...ReadonlyArray<string>]
}

/**
 * The name of one part of a decision, in the writer's words
 *
 * **Details**
 *
 * The name of one part of a decision, in the writer's words: a decision has no anchors, so any words do, but not none
 * and not only white space.
 *
 * **Example** (The name of one part of a decision, in the writer's words)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { PartName } from "./Decisions.schema.ts"
 *
 * S.is(PartName)("the second clause") // => true
 * S.is(PartName)("   ") // => false
 * ```
 *
 * @see {@link PartName.Encoded} for the part name supplied as a string
 * @category models
 */
export const PartName = S.String.check(
  S.isPattern(/\S/, { expected: "a part named in words, not empty and not only white space" })
).pipe($I.annotate("PartName", { description: "The name of one part of a decision, in the writer's words" }))

export type PartName = typeof PartName.Type

export declare namespace PartName {
  /**
   * The encoded value of `PartName`, written out.
   *
   * @see {@link PartName} for the schema that checks the part name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A decision named whole, or one part of it
 *
 * **Details**
 *
 * A decision named in a link field, whole or one part of it: `<id>` or `<id>#<part>`. A decision has no anchors, so a
 * part's name is the writer's words; it is not blank.
 *
 * @see {@link DecisionReference.Encoded} for the `decision` and `part` fields
 * @see {@link DecisionReferenceFromString} for how to read a reference from text
 * @see {@link PartName} for the name after the hash
 * @see {@link DecisionId} for the identifier before the optional fragment
 * @category models
 */
export class DecisionReference extends S.Opaque<DecisionReference, { readonly brand: unique symbol }>()(
  S.Struct({
    decision: DecisionId.pipe(S.annotateKey({ description: "The decision named, by its identifier" })),
    part: S.Option(PartName).pipe(
      S.annotateKey({ description: "The part of it named, in the writer's words; none for the whole decision" })
    )
  }).pipe($I.annotate("DecisionReference", { description: "A decision named whole, or one part of it" }))
) {}

/**
 * The document file named by a decoded decision reference.
 *
 * @category getters
 */
export const decisionFile = (reference: Pick<DecisionReference, "decision">): string => `${reference.decision}.md`

/**
 * Resolve a reference against the caller's index of decision files.
 *
 * @category getters
 */
export const resolveDecisionFile = (input: {
  readonly reference: Pick<DecisionReference, "decision">
  readonly isDecision: (path: string) => boolean
}): O.Option<string> => {
  const path = decisionFile(input.reference)
  return input.isDecision(path) ? O.some(path) : O.none()
}

export declare namespace DecisionReference {
  /**
   * The encoded value of `DecisionReference`, written out.
   *
   * @see {@link DecisionReference} for the schema that checks the `decision` and `part` fields
   * @category models
   */
  export interface Encoded {
    readonly decision: string
    readonly part: O.Option<string>
  }
}

/**
 * A decision named as <id> or <id>#<part>
 *
 * **Details**
 *
 * A {@link DecisionReference} as a link field writes it: `<id>`, or `<id>#<part>`. What follows the first `#` is the part,
 * so `<id>#` and `<id>#   ` name no part and are refused.
 *
 * **Example** (Reading a reference to one clause of a decision)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { DecisionReferenceFromString } from "./Decisions.schema.ts"
 *
 * const ref = await Effect.runPromise(S.decodeEffect(DecisionReferenceFromString)("decisions/2026-11-29-a#the second clause"))
 * const fields = [ref.decision, O.getOrNull(ref.part)]
 * fields
 * // => ["decisions/2026-11-29-a", "the second clause"]
 * ```
 *
 * @see {@link DecisionReferenceFromString.Encoded} for the decision reference from string supplied as a string
 * @category models
 */
export const DecisionReferenceFromString = S.String.pipe(
  S.decodeTo(
    DecisionReference,
    SchemaTransformation.transform({
      decode: (written: string): DecisionReference.Encoded =>
        O.match(Str.indexOf("#")(written), {
          onNone: () => ({ decision: written, part: O.none() }),
          onSome: (at) => ({ decision: Str.slice(0, at)(written), part: O.some(Str.slice(at + 1)(written)) })
        }),
      encode: (reference: DecisionReference.Encoded): string =>
        O.match(reference.part, {
          onNone: () => reference.decision,
          onSome: (part) => `${reference.decision}#${part}`
        })
    })
  ),
  $I.annotate("DecisionReferenceFromString", { description: "A decision named as <id> or <id>#<part>" })
)

export type DecisionReferenceFromString = typeof DecisionReferenceFromString.Type

export declare namespace DecisionReferenceFromString {
  /**
   * The encoded value of `DecisionReferenceFromString`, written out.
   *
   * @see {@link DecisionReferenceFromString} for the schema that checks the decision reference from string supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A list of one decision named or more
 *
 * **Details**
 *
 * The value of `supersedes:` or `superseded_by:`: a YAML list of one decision named or more, each whole or a part.
 *
 * @see {@link DecisionReferences.Encoded} for the `readonly [string, ...ReadonlyArray<string>]` input for DecisionReferences
 * @category models
 */
export const DecisionReferences = S.NonEmptyArray(
  DecisionReferenceFromString.pipe(S.annotateKey({ description: "One decision named, whole or a part of it" }))
).pipe(
  $I.annotate("DecisionReferences", {
    description: "A list of one decision named or more",
    message: "Expected a YAML list of decisions, one a line, each its path from the root without .md"
  }),
  withStatics((schema) => ({
    decodeUnknownResult: S.decodeUnknownResult(schema)
  }))
)

export type DecisionReferences = typeof DecisionReferences.Type

export declare namespace DecisionReferences {
  /**
   * The encoded value of `DecisionReferences`, written out.
   *
   * @see {@link DecisionReferences} for the schema that checks the `readonly [string, ...ReadonlyArray<string>]` input for DecisionReferences
   * @category models
   */
  export type Encoded = readonly [string, ...ReadonlyArray<string>]
}

/**
 * A decision's link field: supersedes or superseded_by
 *
 * **Details**
 *
 * The two link fields of a decision: `supersedes:`, which the writer of a new decision writes, and `superseded_by:`,
 * which `decisions supersede` writes into the old one. Open Knowledge Format 0.3 names `superseded_by` and gives it
 * one path; ours is a list, since a decision may be superseded in parts by several.
 *
 * @see {@link LinkKey.Encoded} for the input alternatives `"supersedes"` and `"superseded_by"`
 * @category models
 */
// literal-case: field names and values people write in decision frontmatter
export const LinkKey = LiteralKit(["supersedes", "superseded_by"]).pipe(
  $I.annotate("LinkKey", { description: "A decision's link field: supersedes or superseded_by" })
)

export type LinkKey = typeof LinkKey.Type

export declare namespace LinkKey {
  /**
   * `LinkKey` encodes as `"supersedes"` or `"superseded_by"`.
   *
   * @see {@link LinkKey} for the schema that distinguishes the cases `"supersedes"` and `"superseded_by"`
   * @category models
   */
  export type Encoded = "supersedes" | "superseded_by"
}

/**
 * A key of a frozen decision whose value may change: governs
 *
 * **Details**
 *
 * A key of a frozen decision whose value may change, be added or be taken away: `governs`, the list of the code that
 * cites the decision, which the decision-pointers law keeps following the code. It says where the decision is cited,
 * not what was decided.
 *
 * @see {@link UnfrozenKey.Encoded} for the `"governs"` input for UnfrozenKey
 * @category models
 */
// literal-case: field names and values people write in decision frontmatter
export const UnfrozenKey = LiteralKit(["governs"]).pipe(
  $I.annotate("UnfrozenKey", { description: "A key of a frozen decision whose value may change: governs" })
)

export type UnfrozenKey = typeof UnfrozenKey.Type

export declare namespace UnfrozenKey {
  /**
   * `UnfrozenKey` encodes as `"governs"`.
   *
   * @see {@link UnfrozenKey} for the schema that checks the `"governs"` input for UnfrozenKey
   * @category models
   */
  export type Encoded = "governs"
}

/**
 * Who chose the answer: benjamin, or the orchestrator under delegation
 *
 * **Details**
 *
 * Who chose a decision's answer: `benjamin`, or the `orchestrator` when he delegated the choice.
 *
 * **Example** (Who chose the answer: benjamin, or the orchestrator under delegation)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { WhoChose } from "./Decisions.schema.ts"
 *
 * S.is(WhoChose)("benjamin") // => true
 * ```
 *
 * @see {@link WhoChose.Encoded} for the input alternatives `"benjamin"` and `"orchestrator"`
 * @category models
 */
// literal-case: field names and values people write in decision frontmatter
export const WhoChose = LiteralKit(["benjamin", "orchestrator"]).pipe(
  $I.annotate("WhoChose", {
    description: "Who chose the answer: benjamin, or the orchestrator under delegation",
    message: "Expected benjamin or orchestrator"
  })
)

export type WhoChose = typeof WhoChose.Type

export declare namespace WhoChose {
  /**
   * `WhoChose` encodes as `"benjamin"` or `"orchestrator"`.
   *
   * @see {@link WhoChose} for the schema that distinguishes the cases `"benjamin"` and `"orchestrator"`
   * @category models
   */
  export type Encoded = "benjamin" | "orchestrator"
}

/**
 * How the question was put: dialog, chat or delegated
 *
 * **Details**
 *
 * How a decision's question was put: through the harness's ask tool (`dialog`), in a message (`chat`), or not put to
 * the owner at all because the choice was left to the orchestrator (`delegated`).
 *
 * **Example** (How the question was put: dialog, chat or delegated)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { HowAsked } from "./Decisions.schema.ts"
 *
 * S.is(HowAsked)("dialog") // => true
 * ```
 *
 * @see {@link HowAsked.Encoded} for the input alternatives including `"dialog"` and `"chat"`
 * @category models
 */
// literal-case: field names and values people write in decision frontmatter
export const HowAsked = LiteralKit(["dialog", "chat", "delegated"]).pipe(
  $I.annotate("HowAsked", {
    description: "How the question was put: dialog, chat or delegated",
    message: "Expected dialog, chat or delegated"
  })
)

export type HowAsked = typeof HowAsked.Type

export declare namespace HowAsked {
  /**
   * `HowAsked` encodes as `"dialog"`, `"chat"`, or `"delegated"`.
   *
   * @see {@link HowAsked} for the schema that distinguishes the cases including `"dialog"` and `"chat"`
   * @category models
   */
  export type Encoded = "dialog" | "chat" | "delegated"
}

/**
 * A key saying who chose: chose, asked, options, recommended or answer
 *
 * **Details**
 *
 * The five frontmatter keys that say who chose a decision, how it was asked, what was offered, what was recommended
 * and what was answered.
 *
 * @see {@link ChoiceKey.Encoded} for the input alternatives including `"chose"` and `"asked"`
 * @category models
 */
// literal-case: field names and values people write in decision frontmatter
export const ChoiceKey = LiteralKit(["chose", "asked", "options", "recommended", "answer"]).pipe(
  $I.annotate("ChoiceKey", {
    description: "A key saying who chose: chose, asked, options, recommended or answer"
  })
)

export type ChoiceKey = typeof ChoiceKey.Type

export declare namespace ChoiceKey {
  /**
   * `ChoiceKey` encodes as `"chose"`, `"asked"`, `"options"`, `"recommended"`, or `"answer"`.
   *
   * @see {@link ChoiceKey} for the schema that distinguishes the cases including `"chose"` and `"asked"`
   * @category models
   */
  export type Encoded = "chose" | "asked" | "options" | "recommended" | "answer"
}

/**
 * An option's label or an answer: text that is not blank
 *
 * **Details**
 *
 * One option's label, or an answer in words: text that is not blank.
 *
 * **Example** (An option's label or an answer: text that is not blank)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ChoiceText } from "./Decisions.schema.ts"
 *
 * S.is(ChoiceText)("Fields, required on new decisions") // => true
 * S.is(ChoiceText)("  ") // => false
 * ```
 *
 * @see {@link ChoiceText.Encoded} for the choice text supplied as a string
 * @category models
 */
export const ChoiceText = S.String.pipe(
  S.annotate({ message: "Expected text, not empty and not only white space (quote a label YAML reads as a number)" })
)
  .check(
    S.isPattern(/\S/, { expected: "text, not empty and not only white space (quote a label YAML reads as a number)" })
  )
  .pipe(
    $I.annotate("ChoiceText", {
      description: "An option's label or an answer: text that is not blank",
      message: "Expected text, not empty and not only white space (quote a label YAML reads as a number)"
    })
  )

export type ChoiceText = typeof ChoiceText.Type

export declare namespace ChoiceText {
  /**
   * The encoded value of `ChoiceText`, written out.
   *
   * @see {@link ChoiceText} for the schema that checks the choice text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The labels of the options offered, each different
 *
 * **Details**
 *
 * The labels of the options offered, as a YAML list: one label or more, no two the same, so `recommended:` and
 * `answer:` name one of them.
 *
 * **Example** (The labels of the options offered, each different)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { OfferedOptions } from "./Decisions.schema.ts"
 *
 * S.is(OfferedOptions)(["Fields", "A sentence"]) // => true
 * S.is(OfferedOptions)(["Fields", "Fields"]) // => false
 * ```
 *
 * @see {@link OfferedOptions.Encoded} for the `readonly [string, ...ReadonlyArray<string>]` input for OfferedOptions
 * @category models
 */
export const OfferedOptions = S.NonEmptyArray(
  ChoiceText.pipe(S.annotateKey({ description: "One option's label, as it was offered" }))
).pipe(
  S.annotate({ message: "Expected a YAML list of the labels offered, one a line, each different and not blank" }),
  S.check(
    S.makeFilter((labels: ReadonlyArray<string>) => HashSet.size(HashSet.fromIterable(labels)) === labels.length, {
      expected: "labels that are each different"
    })
  ),
  $I.annotate("OfferedOptions", {
    description: "The labels of the options offered, each different",
    message: "Expected a YAML list of the labels offered, one a line, each different and not blank"
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type OfferedOptions = typeof OfferedOptions.Type

export declare namespace OfferedOptions {
  /**
   * The encoded value of `OfferedOptions`, written out.
   *
   * @see {@link OfferedOptions} for the schema that checks the `readonly [string, ...ReadonlyArray<string>]` input for OfferedOptions
   * @category models
   */
  export type Encoded = readonly [string, ...ReadonlyArray<string>]
}

/**
 * The five who-chose fields of one decision, each as given
 *
 * **Details**
 *
 * The five who-chose fields as one decision's frontmatter gives them, each none when it is absent: the record
 * `decisions list --against` reads and the check holds to its shapes.
 *
 * @see {@link Choice.Encoded} for fields such as `chose` and `asked`
 * @category models
 */
export class Choice extends S.Opaque<Choice, { readonly brand: unique symbol }>()(
  S.Struct({
    chose: S.Option(WhoChose).pipe(S.annotateKey({ description: "Who chose the answer" })),
    asked: S.Option(HowAsked).pipe(S.annotateKey({ description: "How the question was put" })),
    options: S.Option(OfferedOptions).pipe(S.annotateKey({ description: "The labels of the options offered" })),
    recommended: S.Option(ChoiceText).pipe(S.annotateKey({ description: "The option recommended" })),
    answer: S.Option(ChoiceText).pipe(
      S.annotateKey({ description: "The option chosen, or Benjamin's own words outside the options" })
    )
  }).pipe($I.annotate("Choice", { description: "The five who-chose fields of one decision, each as given" }))
) {}

export declare namespace Choice {
  /**
   * The encoded value of `Choice`, written out.
   *
   * @see {@link Choice} for the schema that checks fields such as `chose` and `asked`
   * @category models
   */
  export interface Encoded {
    readonly chose: O.Option<WhoChose.Encoded>
    readonly asked: O.Option<HowAsked.Encoded>
    readonly options: O.Option<OfferedOptions.Encoded>
    readonly recommended: O.Option<string>
    readonly answer: O.Option<string>
  }
}

/**
 * Whether a decision's answer is its recommendation: the one place agreement is computed. `agree` when both are
 * given and equal, `against` when both are given and differ, `unknown` when either is missing.
 *
 * **Example** (Recognizing a decision that followed the recommendation)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { agreementOf } from "./Decisions.schema.ts"
 *
 * agreementOf({ recommended: O.some("Fields"), answer: O.some("Fields") }) // => "Agree"
 * agreementOf({ recommended: O.some("Fields"), answer: O.some("Neither, a sentence") }) // => "Against"
 * agreementOf({ recommended: O.none(), answer: O.none() }) // => "Unknown"
 * ```
 *
 * @category getters
 */
export const agreementOf = (choice: Pick<Choice, "recommended" | "answer">): Agreement =>
  O.match(O.all({ recommended: choice.recommended, answer: choice.answer }), {
    onNone: () => Agreement.Enum.Unknown,
    onSome: ({ recommended, answer }) => (recommended === answer ? Agreement.Enum.Agree : Agreement.Enum.Against)
  })

/**
 * Whether an answer is one of the options offered; false when no options are given.
 *
 * @category predicates
 */
export const isOffered = (input: { readonly options: O.Option<OfferedOptions>; readonly label: string }): boolean =>
  O.exists(input.options, A.contains(input.label))

/**
 * The frontmatter of a decision file
 *
 * **Details**
 *
 * The frontmatter of a document of the type `Decision`: what every decision file carries (`title`, `date`, `state`)
 * and what some carry (`reversal`, `supersedes` and `superseded_by`, each a sentence or a list whose pointers another
 * check reads, and `governs`, the list the decision-pointers law reads). It is the
 * `Decision` member of the union of document types, and `Decision` below takes its fields from it.
 *
 * @see {@link DecisionFrontmatter.Encoded} for the `Decision` record with `title` and `date`
 * @see {@link Decision} for the listing that takes its title, date and state from the header
 * @category models
 */
export class DecisionFrontmatter extends S.Opaque<DecisionFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Decision").pipe(S.annotateKey({ description: "The document type" })),
    title: DocumentText.pipe(S.annotateKey({ description: "The decision in one line" })),
    date: DocumentDay.pipe(S.annotateKey({ description: "The day it was asked, written YYYY-MM-DD" })),
    state: DecisionState.pipe(
      S.annotate({ expected: choicesSaid(DecisionState.literals) }),
      S.annotateKey({ description: "Where it stands: open, answered or superseded" })
    ),
    chose: WhoChose.pipe(
      S.annotate({ expected: choicesSaid(WhoChose.literals) }),
      S.annotateKey({ description: "Who chose the answer" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    asked: HowAsked.pipe(
      S.annotate({ expected: choicesSaid(HowAsked.literals) }),
      S.annotateKey({ description: "How the question was put" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    options: OfferedOptions.pipe(
      S.annotate({ expected: "a non-empty list of distinct, nonblank option labels" }),
      S.annotateKey({ description: "The distinct labels offered" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    recommended: ChoiceText.pipe(
      S.annotate({ expected: "nonblank text naming the recommended option" }),
      S.annotateKey({ description: "The label recommended" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    answer: ChoiceText.pipe(
      S.annotate({ expected: "nonblank text giving the answer" }),
      S.annotateKey({ description: "The chosen answer" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    confirms: ConfirmedDecisions.pipe(
      S.annotate({ expected: "a non-empty list of distinct whole decision paths without .md or #part" }),
      S.annotateKey({ description: "The delegated decisions this answer confirms" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    reversal: DocumentText.pipe(
      S.annotateKey({ description: "How it is undone, when the file says so in its frontmatter" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    supersedes: TextOrList.pipe(
      S.annotateKey({ description: "The decisions, or parts of them, it replaces: a list of pointers, or a sentence" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    superseded_by: TextOrList.pipe(
      S.annotateKey({
        description: "The decisions that replace it, or a part of it: a list of pointers, or a sentence"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    decides: DocumentPath.pipe(
      S.annotateKey({ description: "The goal, numbered step or exploration decided by this decision" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    governs: S.Array(
      GovernsLine.pipe(S.annotateKey({ description: "A file, or a file and a declaration in it" }))
    ).pipe(
      S.annotate({ expected: "a list of files from the repository's root, each maybe with #declaration" }),
      S.annotateKey({ description: "What it governs, which a `decision:` pointer in a comment may name" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    ...termReferenceFields
  }).pipe(closedFields, $I.annotate("DecisionFrontmatter", { description: "The frontmatter of a decision file" }))
) {}

export declare namespace DecisionFrontmatter {
  /**
   * The encoded value of `DecisionFrontmatter`, written out.
   *
   * @see {@link DecisionFrontmatter} for the schema that checks the `Decision` record with `title` and `date`
   * @category models
   */
  export interface Encoded {
    readonly type: "Decision"
    readonly title: string
    readonly date: string
    readonly state: DecisionState.Encoded
    readonly chose?: WhoChose.Encoded
    readonly asked?: HowAsked.Encoded
    readonly options?: OfferedOptions.Encoded
    readonly recommended?: ChoiceText.Encoded
    readonly answer?: ChoiceText.Encoded
    readonly confirms?: ConfirmedDecisions.Encoded
    readonly reversal?: string
    readonly supersedes?: TextOrList.Encoded
    readonly superseded_by?: TextOrList.Encoded
    readonly decides?: DocumentPath.Encoded
    readonly governs?: ReadonlyArray<GovernsLine.Encoded>
    readonly terms?: ReadonlyArray<string>
  }
}

/**
 * One decision file: its title, date and state
 *
 * **Details**
 *
 * What a decision's frontmatter says of it for `decisions list`: its file, and its title, date and state as
 * `DecisionFrontmatter` reads them. Its link fields are read apart, each by its own key through `DecisionReferences`
 * (`referencesOf`), so that a refusal names the key and its line and a decision whose title is missing still has its
 * links checked.
 *
 * @see {@link Decision.Encoded} for fields such as `file` and `title`
 * @see {@link DecisionReferences} for the references to other decisions
 * @see {@link DecisionFrontmatter} for the header of the decision file
 * @category models
 */
export class Decision extends S.Class<Decision, { readonly brand: unique symbol }>($I.id("Decision"))(
  {
    file: fileKey,
    title: DecisionFrontmatter.fields.title,
    date: DecisionFrontmatter.fields.date,
    state: DecisionFrontmatter.fields.state
  },
  { description: "One decision file: its title, date and state" }
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(Decision)
}

export declare namespace Decision {
  /**
   * The encoded form accepted by the `Decision` schema.
   *
   * @see {@link Decision} for the schema that checks fields such as `file` and `title`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly title: string
    readonly date: string
    readonly state: "open" | "answered" | "superseded"
  }
}

/**
 * The marks one old decision is to carry
 *
 * **Details**
 *
 * The marks one old decision is to carry, as `decisions supersede` works them out: the entries of its
 * `superseded_by:`, each `<new id>` or `<new id>#<part>`, and whether one of them names the whole of it.
 *
 * @see {@link Wanted.Encoded} for fields such as `old` and `entries`
 * @category models
 */
export class Wanted extends S.Opaque<Wanted, { readonly brand: unique symbol }>()(
  S.Struct({
    old: fileKey,
    entries: S.Array(S.String).pipe(
      S.annotateKey({ description: "The entries its superseded_by: must hold, as written" })
    ),
    whole: S.Boolean.pipe(S.annotateKey({ description: "Whether one entry names the whole decision" }))
  }).pipe($I.annotate("Wanted", { description: "The marks one old decision is to carry" }))
) {}

export declare namespace Wanted {
  /**
   * The encoded value of `Wanted`, written out.
   *
   * @see {@link Wanted} for the schema that checks fields such as `old` and `entries`
   * @category models
   */
  export interface Encoded {
    readonly old: string
    readonly entries: ReadonlyArray<string>
    readonly whole: boolean
  }
}

/**
 * A decision file read for its links
 *
 * **Details**
 *
 * A decision file read for its links: its frontmatter's fields as YAML gave them, the line of each key, and its type.
 *
 * @see {@link Linked.Encoded} for fields such as `file` and `fields`
 * @category models
 */
export class Linked extends S.Opaque<Linked, { readonly brand: unique symbol }>()(
  S.Struct({
    file: fileKey,
    fields: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "Each top-level key with its value as the YAML parser gave it" })
    ),
    keys: S.Record(S.String, S.Int).pipe(S.annotateKey({ description: "The line of each top-level key in the file" })),
    confirmsQuoted: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the confirmation list uses quoted YAML scalars" })
    ),
    type: S.Option(S.String).pipe(S.annotateKey({ description: "What its type: says, when it says one" }))
  }).pipe($I.annotate("Linked", { description: "A decision file read for its links" }))
) {}

export declare namespace Linked {
  /**
   * The encoded value of `Linked`, written out.
   *
   * @see {@link Linked} for the schema that checks fields such as `file` and `fields`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly fields: { readonly [key: string]: unknown }
    readonly keys: { readonly [key: string]: number }
    readonly confirmsQuoted: boolean
    readonly type: O.Option<string>
  }
}

/**
 * An entry of a link field, with the line of its key
 *
 * @see {@link LinkEntry.Encoded} for the `reference` and `line` fields
 * @category models
 */
export class LinkEntry extends S.Opaque<LinkEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    reference: DecisionReference.pipe(S.annotateKey({ description: "The decision the entry names" })),
    line: lineKey
  }).pipe($I.annotate("LinkEntry", { description: "An entry of a link field, with the line of its key" }))
) {}

export declare namespace LinkEntry {
  /**
   * The encoded value of `LinkEntry`, written out.
   *
   * @see {@link LinkEntry} for the schema that checks the `reference` and `line` fields
   * @category models
   */
  export interface Encoded {
    readonly reference: DecisionReference.Encoded
    readonly line: number
  }
}

/**
 * One end of a supersession
 *
 * **Details**
 *
 * One end of a supersession: the old decision, the entry its `superseded_by:` holds or should hold, whether that entry
 * names the whole of it, the new decision, and the line of the key that wrote this end.
 *
 * @see {@link SupersessionEnd.Encoded} for fields such as `old` and `entry`
 * @category models
 */
export class SupersessionEnd extends S.Opaque<SupersessionEnd, { readonly brand: unique symbol }>()(
  S.Struct({
    old: S.String.pipe(S.annotateKey({ description: "The old decision's file, from the root" })),
    entry: S.String.pipe(S.annotateKey({ description: "The entry of superseded_by:, <new id> or <new id>#<part>" })),
    whole: S.Boolean.pipe(S.annotateKey({ description: "Whether the entry names the whole old decision" })),
    by: S.String.pipe(S.annotateKey({ description: "The new decision's file, from the root" })),
    line: lineKey
  }).pipe($I.annotate("SupersessionEnd", { description: "One end of a supersession" }))
) {}

export declare namespace SupersessionEnd {
  /**
   * The encoded value of `SupersessionEnd`, written out.
   *
   * @see {@link SupersessionEnd} for the schema that checks fields such as `old` and `entry`
   * @category models
   */
  export interface Encoded {
    readonly old: string
    readonly entry: string
    readonly whole: boolean
    readonly by: string
    readonly line: number
  }
}

/**
 * A body as the freeze compares it
 *
 * **Details**
 *
 * A document's body as the freeze compares it: its lines, each link's destination written apart from its text
 * replaced by one mark, and the line of the file the body starts on.
 *
 * @see {@link MaskedBody.Encoded} for the `first` and `lines` fields
 * @category models
 */
export class MaskedBody extends S.Opaque<MaskedBody, { readonly brand: unique symbol }>()(
  S.Struct({
    first: lineKey,
    lines: S.Array(S.String).pipe(S.annotateKey({ description: "The body's lines, each destination masked" }))
  }).pipe($I.annotate("MaskedBody", { description: "A body as the freeze compares it" }))
) {}

export declare namespace MaskedBody {
  /**
   * The encoded value of `MaskedBody`, written out.
   *
   * @see {@link MaskedBody} for the schema that checks the `first` and `lines` fields
   * @category models
   */
  export interface Encoded {
    readonly first: number
    readonly lines: ReadonlyArray<string>
  }
}

/**
 * A key whose value written before the freeze is kept
 *
 * **Details**
 *
 * A key whose value written before the freeze is kept: `supersedes`, the one key such a value is left under. A
 * `state: superseded` written by hand is marked by `decisions supersede` instead, as every superseded decision is.
 *
 * @see {@link LegacyKey.Encoded} for the `"supersedes"` input for LegacyKey
 * @category models
 */
// literal-case: field names and values people write in decision frontmatter
export const LegacyKey = LiteralKit(["supersedes"]).pipe(
  $I.annotate("LegacyKey", { description: "A key whose value written before the freeze is kept" })
)

export type LegacyKey = typeof LegacyKey.Type

export declare namespace LegacyKey {
  /**
   * `LegacyKey` encodes as `"supersedes"`.
   *
   * @see {@link LegacyKey} for the schema that checks the `"supersedes"` input for LegacyKey
   * @category models
   */
  export type Encoded = "supersedes"
}

/**
 * A value written before the freeze, kept as it was
 *
 * **Details**
 *
 * A value of a decision's frontmatter written before the freeze, kept as it was though the check would refuse it now:
 * named by its file, its key and its value, with the day it was written and why it stays. Any other value of that key
 * in that file is checked as every value is.
 *
 * @see {@link LegacyValue.Encoded} for fields such as `file` and `key`
 * @see {@link LegacyKey} for the keys whose values may be retained after the freeze
 * @category models
 */
export class LegacyValue extends S.Opaque<LegacyValue, { readonly brand: unique symbol }>()(
  S.Struct({
    file: fileKey,
    key: LegacyKey.pipe(S.annotateKey({ description: "The key whose value is kept" })),
    value: S.NonEmptyString.pipe(S.annotateKey({ description: "The value as the file writes it" })),
    written: S.String.check(S.isPattern(/^\d{4}-\d{2}-\d{2}$/, { expected: "a day, as YYYY-MM-DD" })).pipe(
      S.annotateKey({ description: "The day it was written, as YYYY-MM-DD" })
    ),
    why: S.NonEmptyString.pipe(S.annotateKey({ description: "Why it stays" }))
  }).pipe($I.annotate("LegacyValue", { description: "A value written before the freeze, kept as it was" }))
) {}

export declare namespace LegacyValue {
  /**
   * The encoded value of `LegacyValue`, written out.
   *
   * @see {@link LegacyValue} for the schema that checks fields such as `file` and `key`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly key: "supersedes"
    readonly value: string
    readonly written: string
    readonly why: string
  }
}

/**
 * What docs check finds of the decisions and the logs
 *
 * **Details**
 *
 * What `docs check` finds of the decisions: a frozen log changed or gone, a new log, a decision file misnamed or
 * without its frontmatter, a file name two decision files share, or all of it held.
 *
 * @see {@link DecisionsFinding.Encoded} for the cases tagged `FrozenChanged` and `FrozenMissing` among others
 * @category models
 */
export const DecisionsFinding = S.TaggedUnion({
  FrozenChanged: { file: fileKey },
  FrozenMissing: { file: fileKey },
  NewLog: { file: fileKey },
  IrregularPath: { file: fileKey },
  Misplaced: { file: fileKey, line: lineKey },
  Misnamed: { file: fileKey },
  Unreadable: {
    file: fileKey,
    field: S.String.pipe(S.annotateKey({ description: "The frontmatter field that is missing or wrong" }))
  },
  SharedName: {
    slug: S.String.pipe(
      S.annotateKey({ description: "The slug, the file name without its date and `.md`, that more than one has" })
    ),
    files: S.Array(fileKey).pipe(S.annotateKey({ description: "Each decision file of that name, from the root" }))
  },
  LinkUnread: {
    file: fileKey,
    line: lineKey,
    key: LinkKey.pipe(S.annotateKey({ description: "The link field" })),
    said: S.String.pipe(S.annotateKey({ description: "Why its value is no list of decisions named" }))
  },
  NotADecision: {
    file: fileKey,
    line: lineKey,
    named: S.String.pipe(S.annotateKey({ description: "The entry of supersedes: as written" }))
  },
  Unmarked: {
    file: fileKey,
    by: S.String.pipe(S.annotateKey({ description: "The decision whose supersedes: names this one, from the root" })),
    entry: S.String.pipe(S.annotateKey({ description: "The entry of superseded_by: the command would write" }))
  },
  Unclaimed: {
    file: fileKey,
    line: lineKey,
    entry: S.String.pipe(S.annotateKey({ description: "The entry of superseded_by: no supersedes: answers" }))
  },
  SelfNamed: { file: fileKey, line: lineKey },
  ConfirmationRefused: {
    file: fileKey,
    line: lineKey,
    said: S.String.pipe(S.annotateKey({ description: "Why this confirmation is refused and how to record it" }))
  },
  OpenSupersedes: { file: fileKey, line: lineKey },
  Circular: {
    file: fileKey,
    line: lineKey,
    named: S.String.pipe(
      S.annotateKey({ description: "The decision it supersedes whole, which in turn supersedes it whole" })
    )
  },
  StateStale: { file: fileKey, line: lineKey },
  StateUnmarked: { file: fileKey, line: lineKey },
  Held: {
    frozen: S.Int.pipe(S.annotateKey({ description: "How many frozen logs are as they were frozen" })),
    decisions: S.Int.pipe(S.annotateKey({ description: "How many decision files there are" })),
    supersessions: S.Int.pipe(
      S.annotateKey({ description: "How many entries of supersedes: name a decision whose superseded_by: answers" })
    )
  }
}).pipe($I.annotate("DecisionsFinding", { description: "What docs check finds of the decisions and the logs" }))

export type DecisionsFinding = typeof DecisionsFinding.Type

export declare namespace DecisionsFinding {
  /**
   * Narrows `DecisionsFinding` to records whose `_tag` is `"Misplaced"`.
   *
   * @category models
   */
  export type Misplaced = Extract<DecisionsFinding, { readonly _tag: "Misplaced" }>
  /**
   * The wire representation of the `Misplaced` case of `DecisionsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Misplaced {
    /**
     * The `Misplaced` case of `DecisionsFinding` in its serialized form, with `file`, `line`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Misplaced"
      readonly file: string
      readonly line: number
    }
  }
  /**
   * Narrows `DecisionsFinding` to records whose `_tag` is `"IrregularPath"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type IrregularPath = Extract<DecisionsFinding, { readonly _tag: "IrregularPath" }>
  /**
   * The wire representation of the `IrregularPath` case of `DecisionsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace IrregularPath {
    /**
     * The `IrregularPath` case of `DecisionsFinding` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "IrregularPath"
      readonly file: string
    }
  }
  /**
   * Narrows `DecisionsFinding` to records whose `_tag` is `"ConfirmationRefused"`.
   *
   * @category models
   */
  export type ConfirmationRefused = Extract<DecisionsFinding, { readonly _tag: "ConfirmationRefused" }>
  /**
   * The wire representation of the `ConfirmationRefused` case of `DecisionsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ConfirmationRefused {
    /**
     * The `ConfirmationRefused` case of `DecisionsFinding` in its serialized form, with `file`, `line`, `said`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ConfirmationRefused"
      readonly file: string
      readonly line: number
      readonly said: string
    }
  }
  /**
   * The encoded form accepted by the `DecisionsFinding` schema.
   *
   * @see {@link DecisionsFinding} for the schema that checks the cases tagged `FrozenChanged` and `FrozenMissing` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "FrozenChanged"; readonly file: string }
    | { readonly _tag: "FrozenMissing"; readonly file: string }
    | { readonly _tag: "NewLog"; readonly file: string }
    | Misplaced.Encoded
    | IrregularPath.Encoded
    | { readonly _tag: "Misnamed"; readonly file: string }
    | { readonly _tag: "Unreadable"; readonly file: string; readonly field: string }
    | { readonly _tag: "SharedName"; readonly slug: string; readonly files: ReadonlyArray<string> }
    | {
        readonly _tag: "LinkUnread"
        readonly file: string
        readonly line: number
        readonly key: "supersedes" | "superseded_by"
        readonly said: string
      }
    | { readonly _tag: "NotADecision"; readonly file: string; readonly line: number; readonly named: string }
    | { readonly _tag: "Unmarked"; readonly file: string; readonly by: string; readonly entry: string }
    | { readonly _tag: "Unclaimed"; readonly file: string; readonly line: number; readonly entry: string }
    | { readonly _tag: "SelfNamed"; readonly file: string; readonly line: number }
    | ConfirmationRefused.Encoded
    | { readonly _tag: "OpenSupersedes"; readonly file: string; readonly line: number }
    | { readonly _tag: "Circular"; readonly file: string; readonly line: number; readonly named: string }
    | { readonly _tag: "StateStale"; readonly file: string; readonly line: number }
    | { readonly _tag: "StateUnmarked"; readonly file: string; readonly line: number }
    | { readonly _tag: "Held"; readonly frozen: number; readonly decisions: number; readonly supersessions: number }
}

/**
 * Both ends of every supersession the files write
 *
 * **Details**
 *
 * Both ends of every supersession the decision files write, and what cannot be read as either: the files read, the
 * link fields that are no list, the entries that name no decision or name their own file, the `supersedes:` of each
 * decision still open (which supersedes nothing), the ends the writers wrote (`supersedes:`) and the ends the command
 * wrote (`superseded_by:`).
 *
 * @see {@link SupersessionEnds.Encoded} for fields such as `linked` and `unread`
 * @see {@link SupersessionEnd} for the decision at either end of the relationship
 * @see {@link DecisionsFinding} for errors in link lists and the names of their entries
 * @see {@link Linked} for the decision files read for their links
 * @category models
 */
export class SupersessionEnds extends S.Opaque<SupersessionEnds, { readonly brand: unique symbol }>()(
  S.Struct({
    linked: S.Array(Linked).pipe(S.annotateKey({ description: "The decision files read for their links" })),
    unread: S.Array(DecisionsFinding).pipe(S.annotateKey({ description: "Each link field that is no list" })),
    misnamed: S.Array(DecisionsFinding).pipe(
      S.annotateKey({
        description: "Each entry of supersedes: that names no decision or its own file, and each open decision's"
      })
    ),
    claims: S.Array(SupersessionEnd).pipe(S.annotateKey({ description: "Each entry of supersedes:, as an end" })),
    marks: S.Array(SupersessionEnd).pipe(S.annotateKey({ description: "Each entry of superseded_by:, as an end" }))
  }).pipe($I.annotate("SupersessionEnds", { description: "Both ends of every supersession the files write" }))
) {}

export declare namespace SupersessionEnds {
  /**
   * The encoded value of `SupersessionEnds`, written out.
   *
   * @see {@link SupersessionEnds} for the schema that checks fields such as `linked` and `unread`
   * @category models
   */
  export interface Encoded {
    readonly linked: ReadonlyArray<Linked.Encoded>
    readonly unread: ReadonlyArray<DecisionsFinding.Encoded>
    readonly misnamed: ReadonlyArray<DecisionsFinding.Encoded>
    readonly claims: ReadonlyArray<SupersessionEnd.Encoded>
    readonly marks: ReadonlyArray<SupersessionEnd.Encoded>
  }
}

/** The cases of a check against main that compared nothing: main could not be read, or nothing needed comparing. */
const comparedWithMain = {
  Uncompared: {
    problem: S.String.pipe(S.annotateKey({ description: "Why the decisions could not be compared with main" }))
  },
  NotCompared: {
    why: S.String.pipe(S.annotateKey({ description: "Why nothing needed comparing" }))
  }
}

/**
 * What the freeze finds of the decisions main holds
 *
 * **Details**
 *
 * What the freeze finds of a decision `main` holds as answered (or superseded): its body changed, a value of its
 * frontmatter changed or its frontmatter no longer read, a confirmation or a choice field added, the file gone; or why
 * nothing was compared; or every such
 * decision held.
 *
 * @see {@link FreezeFinding.Encoded} for the cases tagged `BodyChanged` and `ValueChanged` among others
 * @category models
 */
export const FreezeFinding = S.TaggedUnion({
  BodyChanged: {
    file: fileKey,
    base: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The commit the decision was compared with: where the branch left main" })
    ),
    line: lineKey,
    text: S.String.pipe(S.annotateKey({ description: "The line as the branch writes it, or main's when it is gone" }))
  },
  ConfirmationAdded: { file: fileKey, line: lineKey },
  ChoiceAdded: {
    file: fileKey,
    line: lineKey,
    key: ChoiceKey.pipe(S.annotateKey({ description: "The choice field added to the frozen decision" }))
  },
  ValueChanged: {
    file: fileKey,
    base: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The commit the decision was compared with: where the branch left main" })
    ),
    line: lineKey,
    key: S.String.pipe(
      S.annotateKey({ description: "The frontmatter key whose value main holds and the branch changed" })
    )
  },
  FrontmatterLost: {
    file: fileKey,
    base: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The commit the decision was compared with: where the branch left main" })
    )
  },
  Removed: {
    file: fileKey,
    matches: S.Array(fileKey).pipe(
      S.annotateKey({ description: "Matching new paths when a unique move cannot be established" })
    ),
    base: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The commit the decision was compared with: where the branch left main" })
    )
  },
  ...comparedWithMain,
  Held: {
    decisions: S.Int.pipe(S.annotateKey({ description: "How many answered decisions this branch changes, each held" }))
  }
}).pipe($I.annotate("FreezeFinding", { description: "What the freeze finds of the decisions main holds" }))

export type FreezeFinding = typeof FreezeFinding.Type

export declare namespace FreezeFinding {
  /**
   * Narrows `FreezeFinding` to records whose `_tag` is `"ChoiceAdded"`.
   *
   * @category models
   */
  export type ChoiceAdded = Extract<FreezeFinding, { readonly _tag: "ChoiceAdded" }>
  /**
   * The wire representation of the `ChoiceAdded` case of `FreezeFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ChoiceAdded {
    /**
     * The `ChoiceAdded` case of `FreezeFinding` in its serialized form, with `file`, `line`, `key`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ChoiceAdded"
      readonly file: string
      readonly line: number
      readonly key: ChoiceKey.Encoded
    }
  }
  /**
   * Narrows `FreezeFinding` to records whose `_tag` is `"ConfirmationAdded"`.
   *
   * @category models
   */
  export type ConfirmationAdded = Extract<FreezeFinding, { readonly _tag: "ConfirmationAdded" }>
  /**
   * The wire representation of the `ConfirmationAdded` case of `FreezeFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ConfirmationAdded {
    /**
     * The `ConfirmationAdded` case of `FreezeFinding` in its serialized form, with `file`, `line`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ConfirmationAdded"
      readonly file: string
      readonly line: number
    }
  }
  /**
   * The encoded form accepted by the `FreezeFinding` schema.
   *
   * @see {@link FreezeFinding} for the schema that checks the cases tagged `BodyChanged` and `ValueChanged` among others
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "BodyChanged"
        readonly file: string
        readonly base: string
        readonly line: number
        readonly text: string
      }
    | ConfirmationAdded.Encoded
    | ChoiceAdded.Encoded
    | {
        readonly _tag: "ValueChanged"
        readonly file: string
        readonly base: string
        readonly line: number
        readonly key: string
      }
    | { readonly _tag: "FrontmatterLost"; readonly file: string; readonly base: string }
    | {
        readonly _tag: "Removed"
        readonly file: string
        readonly base: string
        readonly matches: ReadonlyArray<string>
      }
    | { readonly _tag: "Uncompared"; readonly problem: string }
    | { readonly _tag: "NotCompared"; readonly why: string }
    | { readonly _tag: "Held"; readonly decisions: number }
}

/**
 * What docs check finds of the who-chose fields
 *
 * **Details**
 *
 * What `docs check` finds of the who-chose fields: a decision `main` does not hold that lacks some of them, a value
 * that is not its shape, a recommendation or an orchestrator's answer that is none of the options, an open decision
 * that says who chose or what was answered, a chooser and a way of asking that disagree; or why nothing was compared
 * with `main`; or every decision held.
 *
 * @see {@link ChoiceFinding.Encoded} for the input alternatives including `Missing.Encoded` and `Unread.Encoded`
 * @category models
 */
export const ChoiceFinding = S.TaggedUnion({
  Missing: {
    file: fileKey,
    line: lineKey,
    state: DecisionState.pipe(S.annotateKey({ description: "The decision's state, which says which keys it needs" })),
    keys: S.NonEmptyArray(ChoiceKey.pipe(S.annotateKey({ description: "A key it lacks" }))).pipe(
      S.annotateKey({ description: "The keys it lacks, in the order they are written" })
    )
  },
  Unread: {
    state: DecisionState.pipe(S.annotateKey({ description: "The state whose example shows how to repair this field" })),
    file: fileKey,
    line: lineKey,
    key: ChoiceKey.pipe(S.annotateKey({ description: "The key whose value is not its shape" })),
    said: S.String.pipe(S.annotateKey({ description: "What the key's schema says of the value" }))
  },
  NotOffered: {
    state: DecisionState.pipe(S.annotateKey({ description: "The state whose example shows how to repair this field" })),
    file: fileKey,
    line: lineKey,
    key: ChoiceKey.pick(["recommended", "answer"]).pipe(
      S.annotateKey({ description: "recommended, or the answer of a choice the orchestrator made" })
    ),
    value: S.String.pipe(S.annotateKey({ description: "The value, which is none of the options" }))
  },
  OpenCarries: {
    file: fileKey,
    line: lineKey,
    key: ChoiceKey.pick(["chose", "asked", "answer"]).pipe(
      S.annotateKey({ description: "chose, asked or answer, which an open decision does not carry" })
    )
  },
  Mismatched: {
    file: fileKey,
    line: lineKey,
    chose: WhoChose.pipe(S.annotateKey({ description: "Who the decision says chose" })),
    asked: HowAsked.pipe(S.annotateKey({ description: "How it says the question was put" }))
  },
  ...comparedWithMain,
  Held: {
    fresh: S.Natural.pipe(
      S.annotateKey({ description: "How many decisions main does not hold, each carrying its fields" })
    ),
    carrying: S.Natural.pipe(
      S.annotateKey({ description: "How many decisions carry a who-chose field, each in shape" })
    )
  }
}).pipe(
  $I.annotate("ChoiceFinding", { description: "What docs check finds of the who-chose fields" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type ChoiceFinding = typeof ChoiceFinding.Type

export declare namespace ChoiceFinding {
  /**
   * Narrows `ChoiceFinding` to records whose `_tag` is `"Missing"`.
   *
   * @category models
   */
  export type Missing = Extract<ChoiceFinding, { readonly _tag: "Missing" }>
  /**
   * The wire representation of the `Missing` case of `ChoiceFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Missing {
    /**
     * The `Missing` case of `ChoiceFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Missing"
      readonly file: string
      readonly line: number
      readonly state: DecisionState.Encoded
      readonly keys: readonly [ChoiceKey.Encoded, ...ReadonlyArray<ChoiceKey.Encoded>]
    }
  }
  /**
   * Narrows `ChoiceFinding` to records whose `_tag` is `"Unread"`.
   *
   * @category models
   */
  export type Unread = Extract<ChoiceFinding, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `ChoiceFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `ChoiceFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly state: DecisionState.Encoded
      readonly file: string
      readonly line: number
      readonly key: ChoiceKey.Encoded
      readonly said: string
    }
  }
  /**
   * Narrows `ChoiceFinding` to records whose `_tag` is `"NotOffered"`.
   *
   * @category models
   */
  export type NotOffered = Extract<ChoiceFinding, { readonly _tag: "NotOffered" }>
  /**
   * The wire representation of the `NotOffered` case of `ChoiceFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotOffered {
    /**
     * The `NotOffered` case of `ChoiceFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotOffered"
      readonly state: DecisionState.Encoded
      readonly file: string
      readonly line: number
      readonly key: "recommended" | "answer"
      readonly value: string
    }
  }
  /**
   * Narrows `ChoiceFinding` to records whose `_tag` is `"OpenCarries"`.
   *
   * @category models
   */
  export type OpenCarries = Extract<ChoiceFinding, { readonly _tag: "OpenCarries" }>
  /**
   * The wire representation of the `OpenCarries` case of `ChoiceFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace OpenCarries {
    /**
     * The `OpenCarries` case of `ChoiceFinding` in its serialized form, with `file`, `line`, `key`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "OpenCarries"
      readonly file: string
      readonly line: number
      readonly key: "chose" | "asked" | "answer"
    }
  }
  /**
   * Narrows `ChoiceFinding` to records whose `_tag` is `"Mismatched"`.
   *
   * @category models
   */
  export type Mismatched = Extract<ChoiceFinding, { readonly _tag: "Mismatched" }>
  /**
   * The wire representation of the `Mismatched` case of `ChoiceFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Mismatched {
    /**
     * The `Mismatched` case of `ChoiceFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Mismatched"
      readonly file: string
      readonly line: number
      readonly chose: WhoChose.Encoded
      readonly asked: HowAsked.Encoded
    }
  }
  /**
   * Narrows `ChoiceFinding` to records whose `_tag` is `"Uncompared"`. Read the decoded payload from `problem`.
   *
   * @category models
   */
  export type Uncompared = Extract<ChoiceFinding, { readonly _tag: "Uncompared" }>
  /**
   * The wire representation of the `Uncompared` case of `ChoiceFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Uncompared {
    /**
     * The `Uncompared` case of `ChoiceFinding` in its serialized form, with `problem`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Uncompared"
      readonly problem: string
    }
  }
  /**
   * Narrows `ChoiceFinding` to records whose `_tag` is `"NotCompared"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type NotCompared = Extract<ChoiceFinding, { readonly _tag: "NotCompared" }>
  /**
   * The wire representation of the `NotCompared` case of `ChoiceFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotCompared {
    /**
     * The `NotCompared` case of `ChoiceFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotCompared"
      readonly why: string
    }
  }
  /**
   * Narrows `ChoiceFinding` to records whose `_tag` is `"Held"`.
   *
   * @category models
   */
  export type Held = Extract<ChoiceFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `ChoiceFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `ChoiceFinding` in its serialized form, with `fresh`, `carrying`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly fresh: number
      readonly carrying: number
    }
  }
  /**
   * The encoded form accepted by the `ChoiceFinding` schema.
   *
   * @see {@link ChoiceFinding} for the schema that distinguishes the cases including `Missing.Encoded` and `Unread.Encoded`
   * @category models
   */
  export type Encoded =
    | Missing.Encoded
    | Unread.Encoded
    | NotOffered.Encoded
    | OpenCarries.Encoded
    | Mismatched.Encoded
    | Uncompared.Encoded
    | NotCompared.Encoded
    | Held.Encoded
}

/**
 * One answered decision with its who-chose fields
 *
 * **Details**
 *
 * One answered decision as `decisions list --against` reads it: its file, its title and its five fields.
 *
 * @see {@link ChoiceRow.Encoded} for fields such as `file` and `title`
 * @category models
 */
export class ChoiceRow extends S.Opaque<ChoiceRow, { readonly brand: unique symbol }>()(
  S.Struct({
    file: fileKey,
    title: S.String.pipe(S.annotateKey({ description: "The decision in one line" })),
    choice: Choice.pipe(S.annotateKey({ description: "Its who-chose fields, each as given" }))
  }).pipe($I.annotate("ChoiceRow", { description: "One answered decision with its who-chose fields" }))
) {}

export declare namespace ChoiceRow {
  /**
   * The encoded value of `ChoiceRow`, written out.
   *
   * @see {@link ChoiceRow} for the schema that checks fields such as `file` and `title`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly title: string
    readonly choice: Choice.Encoded
  }
}

/**
 * What decisions supersede did
 *
 * **Details**
 *
 * What `decisions supersede` did: an old decision marked, an entry of `supersedes:` it cannot follow, an old decision
 * whose frontmatter it cannot edit, a file named that is no decision file, or nothing to mark.
 *
 * @see {@link SupersedeFinding.Encoded} for the cases tagged `Marked` and `Refused` among others
 * @category models
 */
export const SupersedeFinding = S.TaggedUnion({
  Marked: {
    file: fileKey,
    entry: S.String.pipe(S.annotateKey({ description: "The entry of superseded_by: written" })),
    state: S.String.pipe(S.annotateKey({ description: "The old decision's state after the mark, as its file says it" }))
  },
  Refused: {
    file: fileKey,
    line: lineKey,
    said: S.String.pipe(S.annotateKey({ description: "Why the entry of supersedes: cannot be followed" }))
  },
  Unmarkable: {
    file: fileKey,
    said: S.String.pipe(S.annotateKey({ description: "Why the old decision's frontmatter cannot be edited" }))
  },
  Stranger: {
    named: S.String.pipe(S.annotateKey({ description: "The argument as it was given" })),
    file: fileKey
  },
  Nothing: {}
}).pipe($I.annotate("SupersedeFinding", { description: "What decisions supersede did" }))

export type SupersedeFinding = typeof SupersedeFinding.Type

export declare namespace SupersedeFinding {
  /**
   * The encoded form accepted by the `SupersedeFinding` schema.
   *
   * @see {@link SupersedeFinding} for the schema that checks the cases tagged `Marked` and `Refused` among others
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Marked"
        readonly file: string
        readonly entry: string
        readonly state: string
      }
    | { readonly _tag: "Refused"; readonly file: string; readonly line: number; readonly said: string }
    | { readonly _tag: "Unmarkable"; readonly file: string; readonly said: string }
    | { readonly _tag: "Stranger"; readonly named: string; readonly file: string }
    | { readonly _tag: "Nothing" }
}

/**
 * What decisions move did with one frozen log
 *
 * **Details**
 *
 * What `decisions move` did with one frozen log: an entry moved to a file, a change it cannot move, or the log put
 * back as its base has it.
 *
 * @see {@link MoveFinding.Encoded} for the cases tagged `Moved` and `Unmovable` among others
 * @category models
 */
export const MoveFinding = S.TaggedUnion({
  Moved: {
    from: fileKey,
    to: S.String.pipe(S.annotateKey({ description: "The decision file written, from the repository's root" }))
  },
  Unmovable: {
    file: fileKey,
    text: S.String.pipe(S.annotateKey({ description: "The first changed line that is not a whole added entry" }))
  },
  Restored: { file: fileKey },
  Nothing: {}
}).pipe($I.annotate("MoveFinding", { description: "What decisions move did with one frozen log" }))

export type MoveFinding = typeof MoveFinding.Type

export declare namespace MoveFinding {
  /**
   * The encoded form accepted by the `MoveFinding` schema.
   *
   * @see {@link MoveFinding} for the schema that checks the cases tagged `Moved` and `Unmovable` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Moved"; readonly from: string; readonly to: string }
    | { readonly _tag: "Unmovable"; readonly file: string; readonly text: string }
    | { readonly _tag: "Restored"; readonly file: string }
    | { readonly _tag: "Nothing" }
}

/**
 * Each frozen log with the SHA-256 of its bytes
 *
 * **Details**
 *
 * Each frozen log by its path from the root, with the SHA-256 of its bytes: what `frozen.json` holds.
 *
 * @see {@link Frozen.Encoded} for the strings indexed by file
 * @category models
 */
export const Frozen = S.Record(S.String, S.String).pipe(
  $I.annotate("Frozen", { description: "Each frozen log with the SHA-256 of its bytes" })
)

export type Frozen = typeof Frozen.Type

export declare namespace Frozen {
  /**
   * The encoded form accepted by the `Frozen` schema.
   *
   * @see {@link Frozen} for the schema that checks the strings indexed by file
   * @category models
   */
  export type Encoded = { readonly [file: string]: string }
}

/**
 * A decision's file of a `decisions/` folder, from the root
 *
 * **Details**
 *
 * A file of a `decisions/` folder, from the root: any Markdown file there but its `index.md`, which Open Knowledge
 * Format reserves for the folder's index and which is no decision.
 *
 * **Example** (A decision's file of a decisions/ folder, from the root)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { DecisionFile } from "./Decisions.schema.ts"
 *
 * S.is(DecisionFile)("goals/x/decisions/2026-12-01-a.md") // => true
 * S.is(DecisionFile)("decisions/index.md") // => false
 * ```
 *
 * @see {@link DecisionFile.Encoded} for the decision file supplied as a string
 * @category models
 */
export const DecisionFile = S.String.check(
  S.isPattern(/^(?:(?:explorations|goals)\/[^/]+\/)?decisions\/(?!index\.md$)[^/]+\.md$/, {
    expected: "a file of a decisions/ folder, not its index.md"
  })
).pipe(
  $I.annotate("DecisionFile", { description: "A decision's file of a `decisions/` folder, from the root" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type DecisionFile = typeof DecisionFile.Type

export declare namespace DecisionFile {
  /**
   * The encoded value of `DecisionFile`, written out.
   *
   * @see {@link DecisionFile} for the schema that checks the decision file supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A decision file's name: `<date>-<slug>.md`
 *
 * **Example** (A decision file's name: <date>-<slug>.md)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { DecisionFileName } from "./Decisions.schema.ts"
 *
 * S.is(DecisionFileName)("2026-12-01-a-choice.md") // => true
 * S.is(DecisionFileName)("choice.md") // => false
 * ```
 *
 * @see {@link DecisionFileName.Encoded} for the decision file name supplied as a string
 * @category models
 */
export const DecisionFileName = S.String.check(
  S.isPattern(/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*\.md$/, { expected: "a name of the form <date>-<slug>.md" })
).pipe(
  $I.annotate("DecisionFileName", { description: "A decision file's name: `<date>-<slug>.md`" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type DecisionFileName = typeof DecisionFileName.Type

export declare namespace DecisionFileName {
  /**
   * The encoded value of `DecisionFileName`, written out.
   *
   * @see {@link DecisionFileName} for the schema that checks the decision file name supplied as a string
   * @category models
   */
  export type Encoded = string
}
