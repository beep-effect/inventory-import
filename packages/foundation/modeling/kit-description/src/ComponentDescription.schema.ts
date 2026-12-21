/**
 * A renderer reads the kit's named states, theme tokens and localized words as data.
 * The host supplies interaction, focus management and content.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

const Name = S.NonEmptyString.check(S.isPattern(/^[A-Z][A-Za-z0-9]*$/u)).pipe(
  $I.annotate("Name", { description: "A kit name shared by renderers" })
)

const Token = S.NonEmptyString.check(S.isPattern(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u)).pipe(
  $I.annotate("Token", { description: "A semantic theme key without a CSS prefix" })
)

const Tokens = S.Array(Token.pipe(S.annotateKey({ description: "One theme key" })))
  .check(S.isUnique())
  .pipe($I.annotate("Tokens", { description: "Distinct theme keys in application order" }))

const State = S.Tuple([
  Name.pipe(S.annotateKey({ description: "State selected by the host" })),
  Tokens.pipe(S.annotateKey({ description: "Theme keys added in this state" }))
]).pipe($I.annotate("State", { description: "A state and its theme keys" }))

const Word = S.Tuple([
  Name.pipe(S.annotateKey({ description: "Word slot" })),
  S.NonEmptyString.check(S.isTrimmed()).pipe(S.annotateKey({ description: "Text in the active language" }))
]).pipe($I.annotate("Word", { description: "One localized word or phrase under its stable name" }))

const Accessibility = S.TaggedUnion({
  Content: {},
  Decorative: {},
  Native: {},
  Named: { slot: Name.pipe(S.annotateKey({ description: "The word slot that names the control" })) }
}).pipe($I.annotate("Accessibility", { description: "How assistive technology identifies this part" }))

/**
 * A kit component's theme keys, localized words, states and accessible naming policy
 *
 * **Details**
 *
 * The first state is the default. Content carries its own name, Native keeps the host primitive's
 * semantics and Decorative hides a redundant part. Named refers to a phrase in the current word set.
 *
 * @see {@link ComponentDescription.Encoded} for the fields a renderer receives from the kit
 * @category models
 */
export class ComponentDescription extends S.Opaque<ComponentDescription, { readonly brand: unique symbol }>()(
  S.Struct({
    name: Name.pipe(S.annotateKey({ description: "Component or part name" })),
    tokens: Tokens.pipe(S.annotateKey({ description: "Theme keys shared by every state" })),
    words: S.Array(Word.pipe(S.annotateKey({ description: "A localized phrase" })))
      .check(S.isUniqueKey())
      .pipe(S.annotateKey({ description: "The component's word set for this locale" })),
    states: S.NonEmptyArray(State.pipe(S.annotateKey({ description: "One selectable state" })))
      .check(S.isUniqueKey())
      .pipe(S.annotateKey({ description: "The default state followed by its alternatives" })),
    accessibility: Accessibility.pipe(S.annotateKey({ description: "How to expose this part to assistive technology" }))
  })
    .check(
      S.makeFilter(({ accessibility, words }) => {
        if (Accessibility.guards.Named(accessibility) && !A.some(words, ([slot]) => slot === accessibility.slot)) {
          return "The accessible name must refer to a localized word"
        }
        return true
      })
    )
    .pipe(
      $I.annotate("ComponentDescription", {
        description: "A kit component's theme keys, localized words, states and accessible naming policy"
      })
    )
) {
  static readonly accessibility = Accessibility.cases
  static readonly decodeUnknownOption = S.decodeUnknownOption(this, { onExcessProperty: "error" })
  static readonly encodeOption = S.encodeOption(this)

  static readonly tokensFor = (state: string) => (description: ComponentDescription) =>
    O.map(
      A.findFirst(description.states, ([name]) => name === state),
      ([, tokens]) => A.appendAll(description.tokens, tokens)
    )

  static readonly accessibleName = ({ accessibility, words }: ComponentDescription) =>
    Accessibility.guards.Named(accessibility)
      ? O.map(
          A.findFirst(words, ([slot]) => slot === accessibility.slot),
          ([, phrase]) => phrase
        )
      : O.none()
}

export declare namespace ComponentDescription {
  /**
   * The description exchanged between a kit and a renderer.
   *
   * @see {@link ComponentDescription} for the schema that checks named slots against localized words
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly tokens: ReadonlyArray<string>
    readonly words: ReadonlyArray<readonly [string, string]>
    readonly states: readonly [
      readonly [string, ReadonlyArray<string>],
      ...ReadonlyArray<readonly [string, ReadonlyArray<string>]>
    ]
    readonly accessibility:
      | { readonly _tag: "Content" }
      | { readonly _tag: "Decorative" }
      | { readonly _tag: "Native" }
      | { readonly _tag: "Named"; readonly slot: string }
  }
}
