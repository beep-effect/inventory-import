/**
 * Counted results of asking for suggestions.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

const positive = S.Natural.check(S.isGreaterThan(0))
const names = positive.annotateKey({ description: "How many names were suggested" })

/**
 * One result of a suggestion request
 *
 * **Details**
 *
 * One fact to report after a suggestion request.
 *
 * @see {@link SuggestionLine.Encoded} for the input alternatives including `NoQuestions.Encoded` and `NoSuggestions.Encoded`
 * @category models
 */
export const SuggestionLine = S.TaggedUnion({
  NoQuestions: {},
  NoSuggestions: {},
  Names: { count: names },
  NamesFromDescription: { count: names },
  Categories: { count: positive.annotateKey({ description: "How many categories were suggested" }) },
  Columns: { count: positive.annotateKey({ description: "How many columns were suggested" }) },
  Refused: { count: positive.annotateKey({ description: "How many suggestions the guard refused" }) },
  CategoriesLeft: { count: positive.annotateKey({ description: "How many category choices remain for the person" }) }
}).pipe($I.annotate("SuggestionLine", { description: "One result of a suggestion request" }))
export type SuggestionLine = typeof SuggestionLine.Type

export declare namespace SuggestionLine {
  /**
   * Narrows `SuggestionLine` to records whose `_tag` is `"NoQuestions"`.
   *
   * @category models
   */
  export type NoQuestions = Extract<SuggestionLine, { readonly _tag: "NoQuestions" }>
  /**
   * The wire representation of the `NoQuestions` case of `SuggestionLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoQuestions {
    /**
     * The `NoQuestions` case of `SuggestionLine` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoQuestions"
    }
  }
  /**
   * Narrows `SuggestionLine` to records whose `_tag` is `"NoSuggestions"`.
   *
   * @category models
   */
  export type NoSuggestions = Extract<SuggestionLine, { readonly _tag: "NoSuggestions" }>
  /**
   * The wire representation of the `NoSuggestions` case of `SuggestionLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoSuggestions {
    /**
     * The `NoSuggestions` case of `SuggestionLine` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoSuggestions"
    }
  }
  /**
   * Narrows `SuggestionLine` to records whose `_tag` is `"Names"`. Read the decoded payload from `count`.
   *
   * @category models
   */
  export type Names = Extract<SuggestionLine, { readonly _tag: "Names" }>
  /**
   * The wire representation of the `Names` case of `SuggestionLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Names {
    /**
     * The `Names` case of `SuggestionLine` in its serialized form, with `count`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Names"
      readonly count: number
    }
  }
  /**
   * Narrows `SuggestionLine` to records whose `_tag` is `"NamesFromDescription"`. Read the decoded payload from `count`.
   *
   * @category models
   */
  export type NamesFromDescription = Extract<SuggestionLine, { readonly _tag: "NamesFromDescription" }>
  /**
   * The wire representation of the `NamesFromDescription` case of `SuggestionLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NamesFromDescription {
    /**
     * The `NamesFromDescription` case of `SuggestionLine` in its serialized form, with `count`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NamesFromDescription"
      readonly count: number
    }
  }
  /**
   * Narrows `SuggestionLine` to records whose `_tag` is `"Categories"`. Read the decoded payload from `count`.
   *
   * @category models
   */
  export type Categories = Extract<SuggestionLine, { readonly _tag: "Categories" }>
  /**
   * The wire representation of the `Categories` case of `SuggestionLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Categories {
    /**
     * The `Categories` case of `SuggestionLine` in its serialized form, with `count`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Categories"
      readonly count: number
    }
  }
  /**
   * Narrows `SuggestionLine` to records whose `_tag` is `"Columns"`. Read the decoded payload from `count`.
   *
   * @category models
   */
  export type Columns = Extract<SuggestionLine, { readonly _tag: "Columns" }>
  /**
   * The wire representation of the `Columns` case of `SuggestionLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Columns {
    /**
     * The `Columns` case of `SuggestionLine` in its serialized form, with `count`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Columns"
      readonly count: number
    }
  }
  /**
   * Narrows `SuggestionLine` to records whose `_tag` is `"Refused"`. Read the decoded payload from `count`.
   *
   * @category models
   */
  export type Refused = Extract<SuggestionLine, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `SuggestionLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `SuggestionLine` in its serialized form, with `count`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly count: number
    }
  }
  /**
   * Narrows `SuggestionLine` to records whose `_tag` is `"CategoriesLeft"`. Read the decoded payload from `count`.
   *
   * @category models
   */
  export type CategoriesLeft = Extract<SuggestionLine, { readonly _tag: "CategoriesLeft" }>
  /**
   * The wire representation of the `CategoriesLeft` case of `SuggestionLine` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CategoriesLeft {
    /**
     * The `CategoriesLeft` case of `SuggestionLine` in its serialized form, with `count`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CategoriesLeft"
      readonly count: number
    }
  }
  /**
   * The encoded form accepted by the `SuggestionLine` schema.
   *
   * @see {@link SuggestionLine} for the schema that distinguishes the cases including `NoQuestions.Encoded` and `NoSuggestions.Encoded`
   * @category models
   */
  export type Encoded =
    | NoQuestions.Encoded
    | NoSuggestions.Encoded
    | Names.Encoded
    | NamesFromDescription.Encoded
    | Categories.Encoded
    | Columns.Encoded
    | Refused.Encoded
    | CategoriesLeft.Encoded
}
