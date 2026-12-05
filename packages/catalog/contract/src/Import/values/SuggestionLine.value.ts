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
