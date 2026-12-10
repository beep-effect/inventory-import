import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { Sbom } from "@beep/sbom/Sbom"
import type { SbomDocument } from "@beep/sbom/SbomDocument"
import { Component } from "@beep/sbom/SbomDocument"

import { admission } from "../src/internal/admission.ts"
import { sourceOf } from "./support/sourceGraph.ts"

const nodesOf = (input: unknown): number =>
  P.hasProperty(input, "components") && A.isArray(input.components) ? A.length(input.components) + 1 : 1

interface AdmissionCountShape {
  readonly admissionsOf: (build: () => unknown) => Effect.Effect<number>
}

class AdmissionCount extends Context.Service<AdmissionCount, AdmissionCountShape>()(
  "@beep/sbom/test/Sbom.admission.test/AdmissionCount"
) {
  static readonly layer = Layer.effect(
    AdmissionCount,
    Effect.gen(function* () {
      const tally = MutableRef.make(0)
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          const original = MutableRef.make(admission.admit)
          const installed = admission.swap((request) => {
            MutableRef.update(tally, (count) => count + nodesOf(request.input))
            return MutableRef.get(original)(request)
          })
          MutableRef.set(original, installed)
          return installed
        }),
        (previous) =>
          Effect.sync(() => {
            admission.swap(previous)
          })
      )
      const admissionsOf: AdmissionCountShape["admissionsOf"] = Effect.fn("AdmissionCount.admissionsOf")(function* (
        build: () => unknown
      ): Effect.fn.Return<number> {
        MutableRef.set(tally, 0)
        build()
        return MutableRef.get(tally)
      })
      return AdmissionCount.of({ admissionsOf })
    })
  )
}

const root = Component.make({ type: "application", name: "root", version: "1.0.0" })
const dependencies = A.makeBy(5_000, (index) =>
  Component.make({ type: "library", name: `dep-${index}`, version: "1.0.0", bomRef: `dep-${index}@1.0.0` })
)

const readmittingGenerate = (components: ReadonlyArray<Component>): SbomDocument =>
  Sbom.generate({
    root,
    components: A.map(components, (component) => admission.admit({ schema: Component, input: component }))
  })

describe("Sbom.generate admission", () => {
  it.layer(AdmissionCount.layer, { timeout: "5 seconds" })((it) => {
    it.effect(
      "admission work is exactly affine in components: one document make over n + 1 nodes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, AdmissionCount> {
        const { admissionsOf } = yield* AdmissionCount
        const generateOf = (components: ReadonlyArray<Component>) =>
          admissionsOf(() => Sbom.generate({ root, components }))
        const none = yield* generateOf(A.empty())
        const small = yield* generateOf(A.take(dependencies, 1_000))
        const large = yield* generateOf(dependencies)
        assert.strictEqual(none, 1, "a document walks its components plus the root on its metadata")
        assert.strictEqual(small, none + 1_000, `admissions(1k) = ${small}`)
        assert.strictEqual(large, none + 5_000, `admissions(5k) = ${large}`)
      })
    )

    it.effect(
      "the counter flags a builder that re-admits each component",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, AdmissionCount> {
        const { admissionsOf } = yield* AdmissionCount
        const none = yield* admissionsOf(() => readmittingGenerate(A.empty()))
        const small = yield* admissionsOf(() => readmittingGenerate(A.take(dependencies, 1_000)))
        assert.strictEqual(none, 1)
        assert.strictEqual(
          small,
          none + 2 * 1_000,
          "each component is walked twice, as a Component.make in the sort would"
        )
      })
    )
  })
})

const COMMENT_LINE = /^\s*(?:\/\/|\/\*\*?|\*).*$/gm

const MAKE_REFERENCE = /\b([A-Za-z_$][\w$]*)\s*\.\s*make\b/g

const SEAM_CALL = /\badmission\s*\.\s*admit\s*\(/g

const NON_ADMITTING_MAKES = HashSet.make("SbomWriteError", "Order")

const constructionsOf = (
  source: string
): { readonly directMakes: ReadonlyArray<string>; readonly seamCalls: number } => {
  const code = Str.replace(COMMENT_LINE, "")(source)
  return {
    directMakes: pipe(
      Str.matchAll(MAKE_REFERENCE)(code),
      A.fromIterable,
      A.flatMap((match) => (P.isUndefined(match[1]) ? [] : [match[1]])),
      A.filter((name) => !HashSet.has(NON_ADMITTING_MAKES, name))
    ),
    seamCalls: pipe(Str.matchAll(SEAM_CALL)(code), A.fromIterable, A.length)
  }
}

describe("Sbom.generate construction path", () => {
  it("Sbom admits only through the seam, with no direct schema make", () => {
    const { directMakes, seamCalls } = constructionsOf(sourceOf("Sbom.ts"))
    assert.deepStrictEqual(directMakes, [], "a direct make bypasses the admission counter")
    assert.strictEqual(seamCalls, 1, "generate admits the document through admission.admit once")
  })

  it("the scan flags a direct make in code and ignores one in a doc comment", () => {
    const fixture = A.join(
      [
        "/**",
        ' * const root = Component.make({ type: "application", name: "app" })',
        " */",
        "const generate = (input) =>",
        "  admission.admit({",
        "    schema: SbomDocument,",
        "    input: {",
        "      components: A.map(input.components, Component.make),",
        "      metadata: SbomMetadata.make({ component: input.root })",
        "    }",
        "  })",
        "const order = Order.make(compare)"
      ],
      "\n"
    )
    const { directMakes, seamCalls } = constructionsOf(fixture)
    assert.deepStrictEqual(
      directMakes,
      ["Component", "SbomMetadata"],
      "a called and a point-free make both count; Order.make builds no node"
    )
    assert.strictEqual(seamCalls, 1)
  })
})
