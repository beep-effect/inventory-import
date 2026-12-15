import { describe, expect, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as R from "effect/Record"
import * as Str from "effect/String"

import manifest from "../package.json" with { type: "json" }
import * as ImportGraph from "./support/importGraph.ts"

const SOURCES = ImportGraph.fromGlob(
  import.meta.glob<string>("../src/**/*.ts", { query: "?raw", import: "default", eager: true }),
  "../src/"
)

const ADAPTER = "rdf/NanopubCodec.ts"

const sorted = (values: Iterable<string>): ReadonlyArray<string> => A.sort(A.fromIterable(values), Str.Order)

const isAdapterModule = Str.startsWith("rdf/")

const isRdfSpecifier = (specifier: string): boolean =>
  specifier === "@beep/rdf" || Str.startsWith("@beep/rdf/")(specifier) || Str.includes("/rdf/")(specifier)

const BASE_ENTRIES = A.filter(
  sorted(HashMap.keys(SOURCES)),
  (module) => !isAdapterModule(module) && !Str.startsWith("internal/")(module)
)

describe("@beep/epistemics import boundary", () => {
  it.effect("keeps @beep/rdf and every rdf adapter out of each base entry's runtime closure", () =>
    Effect.sync(() => {
      expect(A.filter(sorted(HashMap.keys(SOURCES)), isAdapterModule)).toStrictEqual([ADAPTER])
      expect(A.isReadonlyArrayNonEmpty(BASE_ENTRIES)).toBe(true)
      A.forEach(BASE_ENTRIES, (entry) => {
        const closure = ImportGraph.closure(SOURCES, entry)
        expect([entry, A.filter(closure.modules, isAdapterModule)]).toStrictEqual([entry, []])
        expect([entry, A.filter(closure.packages, isRdfSpecifier)]).toStrictEqual([entry, []])
      })
    })
  )

  it.effect("reaches @beep/rdf only from the nanopublication codec", () =>
    Effect.sync(() => {
      const closure = ImportGraph.closure(SOURCES, ADAPTER)
      assertTrue(A.contains(closure.packages, "@beep/rdf/Rdf"))
    })
  )

  it.effect("imports no node built-in from any module", () =>
    Effect.sync(() => {
      const nodeImports = A.flatMap(sorted(HashMap.keys(SOURCES)), (module) =>
        A.filter(ImportGraph.closure(SOURCES, module).packages, Str.startsWith("node:"))
      )
      expect(nodeImports).toStrictEqual([])
    })
  )

  it.effect("serves the codec under its own export key and declares the rdf dependency", () =>
    Effect.sync(() => {
      const keys = R.keys(manifest.exports)
      expect(A.filter(keys, Str.includes("rdf"))).toStrictEqual(["./rdf/NanopubCodec"])
      assertSome(R.get(manifest.exports, "./rdf/NanopubCodec"), "./src/rdf/NanopubCodec.ts")
      assertSome(R.get(manifest.dependencies, "@beep/rdf"), "workspace:*")
      expect(pipe(keys, A.filter(Str.includes("*")))).toStrictEqual([])
    })
  )
})
