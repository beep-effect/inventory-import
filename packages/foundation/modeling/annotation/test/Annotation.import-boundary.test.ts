import { describe, expect, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import * as ImportGraph from "@beep/import-graph/ImportGraph"

import manifest from "../package.json" with { type: "json" }

const SOURCES = ImportGraph.fromGlob(
  import.meta.glob<string>("../src/**/*.ts", { query: "?raw", import: "default", eager: true }),
  "../src/"
)

const ADAPTER = "rdf/OaCodec.ts"

const sorted = (values: Iterable<string>): ReadonlyArray<string> => A.sort(A.fromIterable(values), Str.Order)

const isAdapterModule = Str.startsWith("rdf/")

const RDF_DATASET_MODULES: ReadonlyArray<string> = [
  "@beep/rdf",
  "@beep/rdf/Rdf",
  "@beep/rdf/Canonical",
  "@beep/rdf/InstanceIri"
]

const isRdfDatasetSpecifier = (specifier: string): boolean =>
  A.contains(RDF_DATASET_MODULES, specifier) || Str.startsWith("@beep/rdf/Adapters/")(specifier)

const BASE_ENTRIES = SOURCES.pipe(
  HashMap.keys,
  sorted,
  A.filter((module) => !isAdapterModule(module) && !Str.startsWith("internal/")(module))
)

const EXPORT_KEYS = [
  "./AnnotationDocument",
  "./AnnotationId",
  "./Containment",
  "./Generation",
  "./Kind",
  "./Kinds",
  "./Merge",
  "./Restrict",
  "./package.json",
  "./rdf/OaCodec"
]

describe("@beep/annotation import boundary: the OA codec stays behind its rdf/ subpath (p3-oa-adapter-subpath)", () => {
  it.effect("keeps the rdf dataset modules and the adapter out of every base module's runtime closure", () =>
    Effect.sync(() => {
      assertTrue(A.contains(BASE_ENTRIES, "AnnotationDocument.ts"))
      A.forEach(BASE_ENTRIES, (entry) => {
        const closure = ImportGraph.closure(SOURCES, entry)
        expect([entry, A.filter(closure.modules, isAdapterModule)]).toStrictEqual([entry, []])
        expect([entry, A.filter(closure.packages, isRdfDatasetSpecifier)]).toStrictEqual([entry, []])
      })
    })
  )

  it.effect("sees @beep/rdf/Rdf in the adapter's own closure", () =>
    Effect.sync(() => {
      const closure = ImportGraph.closure(SOURCES, ADAPTER)
      assertTrue(A.contains(closure.packages, "@beep/rdf/Rdf"))
    })
  )

  it.effect("imports the adapter from no base module", () =>
    Effect.sync(() => {
      A.forEach(BASE_ENTRIES, (entry) => {
        const imports = SOURCES.pipe(ImportGraph.moduleImportsOf(entry), O.getOrThrow)
        const relative = A.filter(imports, Str.startsWith("."))
        expect([entry, A.filter(relative, Str.includes("rdf/"))]).toStrictEqual([entry, []])
      })
    })
  )

  it.effect("serves the adapter under its own export key, opens no barrel and declares the rdf dependency", () =>
    Effect.sync(() => {
      const keys = sorted(R.keys(manifest.exports))
      expect(keys).toStrictEqual(sorted(EXPORT_KEYS))
      assertSome(R.get(manifest.exports, "./rdf/OaCodec"), "./src/rdf/OaCodec.ts")
      expect(A.filter(keys, (key) => key === "." || Str.includes("*")(key))).toStrictEqual([])
      assertSome(R.get(manifest.dependencies, "@beep/rdf"), "workspace:*")
    })
  )
})
