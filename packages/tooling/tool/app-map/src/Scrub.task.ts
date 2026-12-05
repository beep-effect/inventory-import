/**
 * Prepare the entire output in memory, then authorize its release as one unit.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { makeRedactor } from "@beep/redaction/Redaction"

import { valueCheck } from "./Scrub.rules.ts"
import type { CaptureInput, ScrubHit } from "./Scrub.schema.ts"

const sensitive = /(?:authorization|cookie|credential|password|secret|signature|token|api[-_]?key|session[-_]?id)/i
const hidden = "[REDACTED]"
const isNamedSecret = (v: S.JsonObject) => P.isString(v.name) && sensitive.test(v.name)
const json = S.fromJsonString(S.Json)
const encode = S.encodeEffect(json)

const harSecrets = (entries: ReadonlyArray<S.JsonObject>): ReadonlyArray<string> => {
  const values: Array<string> = []
  for (const entry of entries) {
    for (const part of [entry.request, entry.response]) {
      if (!S.is(S.JsonObject)(part)) continue
      for (const group of ["cookies", "headers", "queryString"]) {
        const pairs = part[group]
        if (!A.isArray(pairs)) continue
        for (const pair of pairs) {
          if (!S.is(S.JsonObject)(pair) || !P.isString(pair.name) || !P.isString(pair.value)) continue
          if (group !== "cookies" && !sensitive.test(pair.name)) continue
          if (pair.value.length) values.push(pair.value)
          const bearer = /^Bearer (.+)$/i.exec(pair.value)?.[1]
          if (bearer) values.push(bearer)
        }
      }
    }
  }
  return values
}

const sanitize = (v: S.Json): S.Json => {
  if (A.isArray(v)) return A.map(v, sanitize)
  if (P.isString(v)) {
    // Also covers signed links in header values, redirects, stream text and encoded JSON bodies.
    return v.replace(/https?:\/\/[^\s"<>\\]+/gi, (link) => {
      const url = URL.parse(link)
      if (!url) return hidden
      url.username = ""
      url.password = ""
      url.hash = ""
      for (const key of [...url.searchParams.keys()]) url.searchParams.set(key, hidden)
      return url.href
    })
  }
  if (!S.is(S.JsonObject)(v)) return v
  const named = isNamedSecret(v)
  return R.map(v, (item, key) => {
    if (key === "cookies" || key === "queryString") return []
    if (sensitive.test(key) || (named && key === "value")) return hidden
    if (key === "text" && P.isString(item)) {
      const body = S.decodeUnknownOption(json)(item)
      if (body._tag === "Some") {
        const encoded = S.encodeResult(json)(sanitize(body.value))
        return encoded._tag === "Success" ? encoded.success : hidden
      }
    }
    return sanitize(item)
  })
}

/** Produce the serialized bundle only after each file and the complete serialization pass the value check. */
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
    if (hit) return yield* hit
    return text
  })
  const har = yield* clean({ file: "har", value: yield* encode(sanitize(input.har)) })
  const streams = yield* Effect.forEach(input.streams, (stream, index) => {
    const parsed = S.decodeUnknownOption(json)(stream)
    const content = parsed._tag === "Some" ? parsed.value : stream
    return Effect.flatMap(encode(sanitize(content)), (encoded) => clean({ file: "stream-" + index, value: encoded }))
  })
  const result = yield* encode({ har, streams })
  const hit = check({ file: "bundle", text: result })
  if (hit) return yield* hit
  return result
})
