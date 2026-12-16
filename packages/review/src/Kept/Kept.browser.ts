/**
 * Reads the review's persisted values from localStorage in the format Atom.kvs expects and reports storage reads
 * or writes refused by the browser.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as KeyValueStore from "effect/persistence/KeyValueStore"

import { storageText } from "@beep/browser/Storage"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

const encodeJsonString = S.encodeResult(S.fromJsonString(S.String))
const LegacyWord = S.String.check(S.isPattern(/^(?!null$|true$|false$)[a-z]+$/)).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
const StorageText = S.String.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform((text) =>
      LegacyWord.is(text) ? Result.match(encodeJsonString(text), { onFailure: () => text, onSuccess: identity }) : text
    ),
    encode: SchemaGetter.passthrough()
  }),
  $I.annotate("StorageText", {
    description: "Browser storage text with legacy bare words normalized to JSON strings"
  }),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema)
  }))
)

/**
 * Storage failure retains the method, key, cause and existing words for the KVS consumer.
 *
 * @category constructors
 */
export const refusal = (input: { readonly method: string; readonly key: string; readonly cause: unknown }) =>
  new KeyValueStore.KeyValueStoreError({
    key: input.key,
    method: input.method,
    message: `The browser would not ${input.method} ${input.key}`,
    cause: input.cause
  })

/**
 * The text kept under `key` as `Atom.kvs` reads it: undefined for a missing key, as a KVS requires, and a legacy bare
 * word (`compact`) read as the JSON string it stands for (`"compact"`); anything else as it was kept.
 *
 * @category programs
 */
export const storedJson = (key: string) => (storage: Storage) =>
  Effect.try({
    try: () =>
      O.match(storageText(key)(storage), {
        onNone: () => undefined,
        onSome: (text) => Result.match(StorageText.decodeResult(text), { onFailure: () => text, onSuccess: identity })
      }),
    catch: (cause) => refusal({ method: "get", key, cause })
  })
