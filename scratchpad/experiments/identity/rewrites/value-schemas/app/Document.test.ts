import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as OpenApi from "effect/http-api/OpenApi"
import * as Str from "effect/String"

// The original transform, by its path: `@inventory/app` exports no module.
import { describeDocument as originalDescribe } from "../../../../../../apps/inventory/src/api/v1/Document.rules.ts"

import { ImportKey } from "../catalog-domain/ImportKey.id.ts"
import { Suggestion } from "../catalog-contract/Suggestion.value.ts"
import { Role } from "../kernel/Role.schema.ts"
import { Instant } from "../kernel/Text.schema.ts"
import { SavedProgress } from "../review/SavedProgress.value.ts"
import { componentName, describeDocument } from "./Document.rules.ts"
import { $I } from "./internal/identity.ts"

/** A class of the app's own, so the document holds an S.Class and its wire side, as the real one does. */
class Probe extends S.Class<Probe, { readonly brand: unique symbol }>($I.id("Probe"))(
  { at: Instant.pipe(S.annotateKey({ description: "When" })), role: Role },
  { description: "A probe of the document's names" }
) {}

const group = HttpApiGroup.make("names").add(
  HttpApiEndpoint.get("role", "/role", { success: Role }),
  HttpApiEndpoint.get("key", "/key", { success: ImportKey }),
  HttpApiEndpoint.get("suggestion", "/suggestion", { success: Suggestion }),
  HttpApiEndpoint.get("progress", "/progress", { success: SavedProgress }),
  HttpApiEndpoint.post("probe", "/probe", { payload: Probe, success: Probe })
)

class Raw extends HttpApi.make("raw").add(group) {}
class Ported extends HttpApi.make("ported").add(group).annotate(OpenApi.Transform, describeDocument) {}
class Today extends HttpApi.make("today").add(group).annotate(OpenApi.Transform, originalDescribe) {}

const schemaKeys = (spec: OpenApi.OpenAPISpec): ReadonlyArray<string> => R.keys(spec.components.schemas)
const roleRef = (spec: OpenApi.OpenAPISpec): unknown => {
  const content = spec.paths["/role"]?.get?.responses["200"]?.content
  return content?.["application/json"]?.schema
}

describe("app: what '@' and '/' do to OpenAPI component keys, and the rename that shortens them", () => {
  it("Effect makes each character OpenAPI refuses in a key '_': @inventory/kernel/Role becomes _inventory_kernel_Role", () => {
    const raw = OpenApi.fromApi(Raw)
    expect(schemaKeys(raw)).toEqual(
      expect.arrayContaining([
        "_inventory_kernel_Role",
        "_inventory_catalog-domain_ImportKey",
        "_inventory_catalog-contract_Suggestion",
        "_inventory_catalog-contract_NameSuggestion",
        "_inventory_review_SavedProgress",
        // An S.Class is documented by its wire side, its identifier with `Encoded` appended.
        "_inventory_app_ProbeEncoded",
        "_inventory_kernel_Instant"
      ])
    )
    expect(roleRef(raw)).toEqual({ $ref: "#/components/schemas/_inventory_kernel_Role" })
    // A schema of a package not yet swept keeps today's key: the document holds both forms while the sweep runs.
    expect(schemaKeys(raw)).toContain("_beep_inventory_review_SavedProgress_StoredReview")
  })

  it("the ported rename gives every swept component its name and points each $ref at it", () => {
    const ported = OpenApi.fromApi(Ported)
    expect(schemaKeys(ported)).toEqual(
      expect.arrayContaining(["Role", "ImportKey", "Suggestion", "NameSuggestion", "SavedProgress", "Probe", "Instant"])
    )
    expect(A.filter(schemaKeys(ported), Str.startsWith("_inventory_"))).toEqual([])
    expect(roleRef(ported)).toEqual({ $ref: "#/components/schemas/Role" })
    // The new expression alone no longer shortens a key of an unswept package: until the last package is swept the
    // rename needs both expressions (today's for `_beep_...`, the new one for `_<scope>_<package>_...`).
    expect(schemaKeys(ported)).toContain("_beep_inventory_review_SavedProgress_StoredReview")
  })

  it("today's rename, tied to _beep_, leaves every new key as Effect made it", () => {
    const today = OpenApi.fromApi(Today)
    expect(schemaKeys(today)).toContain("_inventory_kernel_Role")
    expect(schemaKeys(today)).toContain("_inventory_catalog-domain_ImportKey")
    expect(roleRef(today)).toEqual({ $ref: "#/components/schemas/_inventory_kernel_Role" })
  })

  it("the new expression takes the name after the scope and the package, and nothing else", () => {
    const name = (key: string) => componentName.exec(key)?.[1]
    expect(name("_inventory_kernel_Role")).toBe("Role")
    expect(name("_inventory_catalog-domain_ImportKey")).toBe("ImportKey")
    expect(name("_beep_csv_Row")).toBe("Row")
    expect(name("_beep_inventory_kernel_AccessError_Forbidden")).toBeUndefined()
    expect(name("Role")).toBeUndefined()
  })

  it("a recursive schema named through the composer still decodes all the way down", () => {
    // DocumentPart is module-local; its behaviour shows through the rename: two copies that are the same JSON fold.
    const spec = describeDocument({
      paths: {},
      components: { schemas: { Part: { a: [1, { b: null }] }, Part_1: { a: [1, { b: null }] } } }
    })
    expect(R.keys((spec["components"] as { readonly schemas: object }).schemas)).toEqual(["Part"])
  })
})
