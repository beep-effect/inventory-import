import { describe, it } from "@effect/vitest"
import { assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

import type { NLPBackend, NLPBackendError } from "@beep/nlp-processing/Backend/NLPBackend"
import * as EG from "@beep/nlp-processing/Graph/EffectGraph"
import * as Catalog from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
import { WinkEngineLive } from "@beep/wink/Wink"
import { WinkBackendLive } from "@beep/wink/WinkBackend"

const { toLowerCase: lowerCaseStep, toUpperCase: upperCaseStep, trim: trimStep } = Catalog

const BackendLayer = Layer.provide(WinkBackendLive, WinkEngineLive)

describe("Catalog backend-backed operations", () => {
  it.layer(BackendLayer, { timeout: "30 seconds" })("sentencize produces a child node per sentence", (it) => {
    it.effect(
      "sentencize produces a child node per sentence",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
        const root = yield* EG.makeNode("Hello world. How are you?", {})
        const children = yield* Catalog.sentencize.operation.run(root)
        const allText = A.every(children, (child) => P.isString(child.data))
        strictEqual(A.length(children), 2)
        assertTrue(allText)
      })
    )
  })

  it.layer(BackendLayer, { timeout: "30 seconds" })("tokenize produces a child node per token", (it) => {
    it.effect(
      "tokenize produces a child node per token",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
        const root = yield* EG.makeNode("dogs run fast", {})
        const children = yield* Catalog.tokenize.operation.run(root)
        assertTrue(A.length(children) >= 3)
      })
    )
  })

  it.layer(BackendLayer, { timeout: "30 seconds" })("posTag produces POS annotation nodes", (it) => {
    it.effect(
      "posTag produces POS annotation nodes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
        const root = yield* EG.makeNode("dogs run", {})
        const children = yield* Catalog.posTag.operation.run(root)
        strictEqual(A.length(children), 2)
        A.head(children).pipe(
          O.exists((child) => P.isString(child.data.tag)),
          assertTrue
        )
      })
    )
  })

  it.layer(BackendLayer, { timeout: "30 seconds" })("lemmatize produces lemma annotation nodes", (it) => {
    it.effect(
      "lemmatize produces lemma annotation nodes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
        const root = yield* EG.makeNode("running dogs", {})
        const children = yield* Catalog.lemmatize.operation.run(root)
        strictEqual(A.length(children), 2)
        A.head(children).pipe(
          O.exists((child) => P.isString(child.data.lemma)),
          assertTrue
        )
      })
    )
  })

  it.layer(BackendLayer, { timeout: "30 seconds" })(
    "each backend op records its operation name on the produced nodes",
    (it) => {
      it.effect(
        "each backend op records its operation name on the produced nodes",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, NLPBackendError, NLPBackend> {
          const root = yield* EG.makeNode("hello world", {})
          const children = yield* Catalog.tokenize.operation.run(root)
          assertSome(
            O.flatMap(A.head(children), (child) => child.metadata.operation),
            Catalog.tokenize.operation.name
          )
        })
      )
    }
  )
})

describe("Catalog pure operations", () => {
  it.effect(
    "toLowerCase transforms node data",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const root = yield* EG.makeNode("HELLO", {})
      const children = yield* lowerCaseStep.operation.run(root)
      const data = A.map(children, (child) => child.data)
      deepStrictEqual(data, ["hello"])
    })
  )

  it.effect(
    "toUpperCase transforms node data",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const root = yield* EG.makeNode("hello", {})
      const children = yield* upperCaseStep.operation.run(root)
      const data = A.map(children, (child) => child.data)
      deepStrictEqual(data, ["HELLO"])
    })
  )

  it.effect(
    "trim removes surrounding whitespace",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const root = yield* EG.makeNode("  spaced  ", {})
      const children = yield* trimStep.operation.run(root)
      const data = A.map(children, (child) => child.data)
      deepStrictEqual(data, ["spaced"])
    })
  )

  it("getOperationNames lists the catalog entries", () => {
    const names = Catalog.getOperationNames()
    assertTrue(A.contains(names, "tokenize"))
    assertTrue(A.contains(names, "posTag"))
    assertTrue(A.contains(names, "toLowerCase"))
  })
})
