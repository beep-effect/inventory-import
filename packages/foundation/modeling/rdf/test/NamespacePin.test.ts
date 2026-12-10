import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as Hex from "effect/encoding/Hex"

import { IdentityAuthority } from "@beep/rdf/Authority"
import { NamespacePins, namespacePins } from "@beep/rdf/NamespacePin"
import { RegistryVocab, namespaceOf } from "@beep/rdf/Registry"
import { NamespacePinRows } from "@beep/rdf/Vocab/generated/NamespacePins.data"

const pins = Result.getOrThrow(namespacePins())

const termsDigest = Effect.fn("termsDigest")(function* (
  terms: ReadonlyArray<string>
): Effect.fn.Return<string, never, Digest.Digest> {
  const crypto = yield* Digest.Digest
  const bytes = new TextEncoder().encode(pipe(terms, A.sort(Str.Order), A.join("\n")))
  const digest = yield* crypto.digest(Digest.sha256, bytes)
  return `sha256:${Hex.encode(digest)}`
})

it.layer(Digest.layerWebCrypto)("namespace pin digests", (it) => {
  it.effect(
    "matches each pin's terms digest to the registry terms of its namespace",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Digest.Digest> {
      for (const pin of pins) {
        const [, entry] = O.getOrThrow(A.findFirst(R.toEntries(RegistryVocab), ([prefix]) => prefix === pin.prefix))
        const digest = yield* termsDigest(entry.terms)
        expect(digest, pin.prefix).toBe(pin.termsDigest)
      }
    })
  )
})

describe("namespace pins", () => {
  it("pins every external registry namespace under its registry IRI with a license and a byte digest", () => {
    const external = A.filter(
      R.keys(RegistryVocab),
      (prefix) => !Str.startsWith(IdentityAuthority)(RegistryVocab[prefix].iri)
    )
    expect(A.map(pins, (pin) => pin.prefix)).toStrictEqual(A.sort(external, Str.Order))
    expect(A.map(pins, (pin) => pin.prefix)).toContain("semapv")
    for (const pin of pins) {
      const namespace = O.getOrThrow(namespaceOf(pin.prefix))
      expect(namespace.iri, pin.prefix).toBe(pin.namespace)
      expect(pin.license.toString().length, pin.prefix).toBeGreaterThan(0)
      expect(pin.digest, pin.prefix).toMatch(/^sha256:[a-f0-9]{64}$/u)
    }
  })

  it("refuses unsorted or duplicate prefixes and an invalid license", () => {
    const decode = S.decodeUnknownResult(NamespacePins)
    const [first, second] = NamespacePinRows
    assertTrue(decode([first, second]).pipe(Result.isSuccess))
    assertTrue(decode([second, first]).pipe(Result.isFailure))
    assertTrue(decode([first, first]).pipe(Result.isFailure))
    assertTrue(decode([{ ...first, license: "Not A License" }]).pipe(Result.isFailure))
  })
})
