/**
 * Prepare the entire output in memory, then authorize its release as one unit.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { makeRedactor } from "@beep/redaction/Redaction"
import { JsonValue } from "@beep/schema/Wire"

import { valueCheck } from "./Scrub.rules.ts"
import type { CaptureInput, ScrubHit } from "./Scrub.schema.ts"
import { RecordedStreamKind } from "./Scrub.schema.ts"

const sensitive = /(?:authorization|cookie|credential|password|secret|signature|token|api[-_]?key|session[-_]?id)/i
const hidden = "[REDACTED]"
const isNamedSecret = (v: S.JsonObject) => P.isString(v.name) && sensitive.test(v.name)

const isJsonObject = S.is(S.JsonObject)
const isStreamKind = S.is(S.toEncoded(RecordedStreamKind))
const isJsonArray = S.is(S.Array(S.Json))
const isPair = S.is(S.Struct({ name: S.String, value: S.NonEmptyString }))

const pairSecrets = ({ group, pair }: { readonly group: string; readonly pair: S.Json }): ReadonlyArray<string> => {
  if (!isPair(pair)) return []
  if (group !== "cookies" && !sensitive.test(pair.name)) return []
  const token = /^Bearer (.+)$/i.exec(pair.value)?.[1]
  return token === undefined ? [pair.value] : [pair.value, token]
}

const partSecrets = (part: S.Json | undefined): ReadonlyArray<string> => {
  if (!isJsonObject(part)) return []
  const url = P.isString(part.url) ? URL.parse(part.url) : null
  const signed =
    url === null
      ? []
      : A.flatMap([...url.searchParams], ([key, value]) =>
          sensitive.test(key) && Str.isNonEmpty(value) ? [value] : []
        )
  const pairsFromHar = A.flatMap(["cookies", "headers", "queryString"], (group) => {
    const pairs = part[group]
    return isJsonArray(pairs) ? A.flatMap(pairs, (pair) => pairSecrets({ group, pair })) : []
  })
  return [...signed, ...pairsFromHar]
}

const harSecrets = (entries: ReadonlyArray<S.JsonObject>) =>
  A.flatMap(entries, (entry) => [...partSecrets(entry.request), ...partSecrets(entry.response)])

const cleanLink = (link: string): string => {
  const url = URL.parse(link)
  if (url === null) return hidden
  url.username = ""
  url.password = ""
  url.hash = ""
  for (const key of A.fromIterable(url.searchParams.keys())) url.searchParams.set(key, hidden)
  return url.href
}

const cleanLinks = (text: string): string => {
  const links = /(?:https?|wss?):\/\/[^\s"<>\\]+/gi
  let start = 0
  let output = ""
  for (const match of Str.matchAll(links)(text)) {
    const at = match.index ?? start
    output += Str.slice(text, start, at) + cleanLink(match[0])
    start = at + match[0].length
  }
  return output + Str.slice(start)(text)
}

const cleanBody = (text: string): S.Json => {
  const body = JsonValue.FromJson.decodeOption(text)
  if (O.isNone(body)) return cleanLinks(text)
  const encoded = JsonValue.FromJson.encodeResult(sanitize(body.value))
  return Result.isSuccess(encoded) ? encoded.success : hidden
}

/** A WebSocket text frame the recorder saw sent or received. */
const isSocketTextFrame = (obj: S.JsonObject): boolean =>
  obj.opcode === 1 && (obj.type === "send" || obj.type === "receive")

/** Whether a field holds a message body: a HAR `text`, or the `data` of a stream row or a WebSocket text frame. */
const holdsBody = ({ obj, key }: { readonly obj: S.JsonObject; readonly key: string }): boolean =>
  key === "text" || (key === "data" && (isStreamKind(obj.kind) || isSocketTextFrame(obj)))

const cleanFields = (obj: S.JsonObject): S.JsonObject => {
  const named = isNamedSecret(obj)
  return R.map(obj, (item, key) => {
    if (A.contains(["cookies", "queryString"], key)) return []
    if (sensitive.test(key) || (named && key === "value")) return hidden
    if (P.isString(item) && holdsBody({ obj, key })) return cleanBody(item)
    return sanitize(item)
  })
}

const sanitize = (value: S.Json): S.Json => {
  if (isJsonArray(value)) return A.map(value, sanitize)
  if (P.isString(value)) return cleanLinks(value)
  return isJsonObject(value) ? cleanFields(value) : value
}

// A caller may supply one stream row or the complete JSONL artifact.
const cleanStream = Effect.fn("Map.cleanStream")(function* (text: string): Effect.fn.Return<string, S.SchemaError> {
  const single = JsonValue.FromJson.decodeOption(text)
  if (O.isSome(single)) return yield* JsonValue.FromJson.encodeEffect(sanitize(single.value))
  const lines = Str.split(Str.trimEnd(text), "\n")
  const parsed = A.map(lines, (line) => JsonValue.FromJson.decodeOption(line))
  if (lines.length > 1 && A.every(parsed, O.isSome)) {
    const cleaned = yield* Effect.forEach(parsed, (line) => JsonValue.FromJson.encodeEffect(sanitize(line.value)), {
      concurrency: 1
    })
    return A.join(cleaned, "\n")
  }
  return yield* JsonValue.FromJson.encodeEffect(sanitize(text))
})

/**
 * Produce the serialized bundle only after each file and the complete serialization pass the value check.
 *
 * @category programs
 */
export const scrub = Effect.fn("Map.scrub")(function* (
  input: CaptureInput
): Effect.fn.Return<string, S.SchemaError | ScrubHit> {
  const secrets = [...A.map(input.secrets, Redacted.value), ...harSecrets(input.har.log.entries)]
  const check = valueCheck(secrets)
  const redactor = makeRedactor({ machineSecrets: secrets })
  const clean = Effect.fnUntraced(function* ({
    file,
    value
  }: {
    readonly file: string
    readonly value: string
  }): Effect.fn.Return<string, ScrubHit> {
    const redacted = yield* redactor.redact(new TextEncoder().encode(value))
    const text = new TextDecoder().decode(redacted.bytes)
    const hit = check({ file, text })
    if (hit !== undefined) return yield* hit
    return text
  })
  const har = yield* clean({ file: "har", value: yield* JsonValue.FromJson.encodeEffect(sanitize(input.har)) })
  const streams = yield* Effect.forEach(
    input.streams,
    (stream, index) =>
      Effect.flatMap(cleanStream(stream), (encoded) => clean({ file: "stream-" + index, value: encoded })),
    { concurrency: 1 }
  )
  const result = yield* JsonValue.FromJson.encodeEffect({ har, streams })
  const hit = check({ file: "bundle", text: result })
  if (hit !== undefined) return yield* hit
  return result
})
