/**
 * What a person can do on a page that was drawn as text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Str from "effect/String"

/** The buttons a person can press now, by the words on them. */
export const buttons = (html: string): ReadonlyArray<string> =>
  A.flatMap(A.fromIterable(Str.matchAll(/<button(?![^>]*\sdisabled="")[^>]*>([^<]*)<\/button>/gu)(html)), (found) =>
    A.drop(found, 1)
  )
