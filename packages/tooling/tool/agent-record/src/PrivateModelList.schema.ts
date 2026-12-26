/**
 * How the names of the private models begin, kept in a file of this machine's own. The one thing not to break: the code
 * never says which they are, and nothing captures or counts sessions without the list.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/** The beginning of some names, without the spaces around it and in lower case. A blank one would fit every name. */
const NameBeginning = S.Trim.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  S.check(S.isNonEmpty(), S.isLowercased()),
  $I.annotate("NameBeginning", { description: "The beginning of some models' names, in lower case" })
)

/**
 * How the names of the models begin whose sessions are not kept
 *
 * @see {@link PrivateModelList.Encoded} for fields such as `prefixes`
 * @category models
 */
export class PrivateModelList extends S.Opaque<PrivateModelList, { readonly brand: unique symbol }>()(
  S.Struct({
    prefixes: S.Array(NameBeginning).pipe(
      S.annotateKey({ description: "The beginnings of the names, none where the machine runs no private model" })
    )
  }).pipe(
    $I.annotate("PrivateModelList", {
      description: "How the names of the models begin whose sessions are not kept"
    })
  )
) {
  /** The file's text. */
  static readonly FromJson = S.fromJsonString(PrivateModelList).pipe(
    $I.annotate("PrivateModelListFromJson", { description: "The text of the file that lists the private models" }),
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
  )
}

export declare namespace PrivateModelList {
  /**
   * The beginnings of the names, as the file holds them.
   *
   * @see {@link PrivateModelList} for the schema that checks fields such as `prefixes`
   * @category models
   */
  export interface Encoded {
    readonly prefixes: ReadonlyArray<string>
  }
}
