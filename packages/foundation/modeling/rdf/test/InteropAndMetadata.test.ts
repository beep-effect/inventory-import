import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import * as WebAnnotationAdapters from "@beep/rdf/Adapters/WebAnnotation"
import * as JsonLdModule from "@beep/rdf/JsonLd"
import * as ProvModule from "@beep/rdf/Prov"
import { getSemanticSchemaMetadata } from "@beep/rdf/SemanticSchemaMetadata"

const auditModules = [
  {
    exclude: HashSet.make("JsonLdKeyword", "JsonLdPropertyValue", "JsonLdScalar"),
    exports: JsonLdModule,
    name: "jsonld"
  },
  {
    exclude: HashSet.make("ProvO", "ProvRecord"),
    exports: ProvModule,
    name: "prov"
  },
  {
    exclude: HashSet.make("WebAnnotationSelector"),
    exports: WebAnnotationAdapters,
    name: "adapters/web-annotation"
  }
] as const

describe("Interop and Metadata", () => {
  it("audits semantic schema metadata coverage for public schema families", () => {
    for (const moduleAudit of auditModules) {
      const moduleExports: Readonly<Record<string, unknown>> = moduleAudit.exports
      const schemaEntries = A.filter(
        R.toEntries(moduleExports),
        (entry): entry is [string, S.Top] =>
          /^[A-Z]/.test(entry[0]) && S.isSchema(entry[1]) && !HashSet.has(moduleAudit.exclude, entry[0])
      )

      expect(schemaEntries.length, moduleAudit.name).toBeGreaterThan(0)

      for (const [name, schema] of schemaEntries) {
        const metadata = getSemanticSchemaMetadata(schema)
        assertSome(
          O.map(metadata, (m) => m.canonicalName),
          name
        )
      }
    }
  })
})
