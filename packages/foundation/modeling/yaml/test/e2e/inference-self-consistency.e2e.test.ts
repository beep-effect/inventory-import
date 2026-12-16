import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import { Yaml } from "@beep/yaml/Yaml"
import { StyleEvidence, YamlLint } from "@beep/yaml/YamlLint"

const values: ReadonlyArray<unknown> = [
  { name: "alice", age: 30, admin: true },
  { deps: { a: "*", b: ">=1.2.3" }, scripts: { test: "vitest run", lint: "biome check" } },
  { list: [1, 2, 3], nested: { seq: ["a", "b", "c"], map: { deep: { deeper: "still" } } } },
  { steps: [{ run: "build" }, { run: "test", env: R.singleton("CI", "true") }] },
  { text: "line one\nline two\n", note: "needs: quoting" },
  { empty: {}, emptyList: [], nul: null, pi: 3.14 }
]

describe("e2e: strict inference over the stringifier's own value-path emit (#345)", () => {
  it("unanimous evidence out of our own emit — or the stringifier disagrees with itself", () => {
    let evidence = StyleEvidence.empty
    for (const value of values) {
      const emitted = Yaml.stringifyResult(value)
      const emittedSuccess = Result.getOrThrow(emitted)
      evidence = StyleEvidence.combine(evidence, YamlLint.observe(emittedSuccess, YamlLint.builtins))
    }
    const voted = HashSet.fromIterable(A.map(evidence.votes, (v) => `${v.rule}.${v.dimension}`))
    assert.isTrue(HashSet.has(voted, "quoted-strings.quoteType"), "corpus must produce quote-style votes")
    assert.isTrue(HashSet.has(voted, "indentation.spaces"), "corpus must produce indent-unit votes")
    assert.isTrue(HashSet.has(voted, "indentation.indentSequences"), "corpus must produce sequence-policy votes")
    assert.isTrue(HashSet.has(voted, "document-start.present"), "corpus must produce start-marker votes")
    assert.isTrue(HashSet.has(voted, "document-end.present"), "corpus must produce end-marker votes")

    const resolved = YamlLint.resolveStrict(evidence)
    const resolvedSuccess = Result.getOrThrow(resolved)
    assert.deepStrictEqual(resolvedSuccess.rules["quoted-strings"], { quoteType: "single" })
    assert.deepStrictEqual(resolvedSuccess.rules.indentation, { indentSequences: false, spaces: 2 })
    assert.deepStrictEqual(resolvedSuccess.rules["document-start"], { present: false })
    assert.deepStrictEqual(resolvedSuccess.rules["document-end"], { present: false })
  })
})
