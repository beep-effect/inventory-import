/**
 * `create-package` derives a package's name, folder and identity from its flags, and refuses a request it cannot
 * make with a sentence that says what to write instead (goals/create-package, step 1).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import {
  composerOf,
  folderOf,
  identifierRootOf,
  packageNameOf,
  pascal,
  pathFrom,
  targetOf
} from "../src/commands/CreatePackage/CreatePackage.rules.ts"
import { PackageRequest } from "../src/commands/CreatePackage/CreatePackage.schema.ts"

const request = (encoded: PackageRequest.Encoded): PackageRequest =>
  PackageRequest.make({
    name: encoded.name,
    family: encoded.family,
    layer: O.fromUndefinedOr(encoded.layer),
    kind: O.fromUndefinedOr(encoded.kind),
    description: O.fromUndefinedOr(encoded.description)
  })

// What a request derives: the package's name, its folder, its composer and the root of its identifiers.
const derived = (encoded: PackageRequest.Encoded) =>
  Result.map(targetOf(request(encoded)), (target) => ({
    name: packageNameOf(target),
    folder: folderOf(target),
    composer: composerOf(target),
    root: identifierRootOf(target)
  }))

// The sentence a refused request prints.
const refusal = (encoded: PackageRequest.Encoded): string =>
  Result.match(targetOf(request(encoded)), { onSuccess: () => "made", onFailure: (sentence) => sentence })

describe("create-package derives", () => {
  it("a context's layer as @inventory/<context>-<layer> at packages/<context>/<layer>", () => {
    expect(derived({ name: "pricing", family: "context", layer: "domain" })).toStrictEqual(
      Result.succeed({
        name: "@inventory/pricing-domain",
        folder: "packages/pricing/domain",
        composer: "$PricingDomainId",
        root: "@beep/inventory/pricing/domain"
      })
    )
    expect(derived({ name: "stock-count", family: "context", layer: "web" })).toStrictEqual(
      Result.succeed({
        name: "@inventory/stock-count-web",
        folder: "packages/stock-count/web",
        composer: "$StockCountWebId",
        root: "@beep/inventory/stock-count/web"
      })
    )
  })

  it("a driver, a foundation library and a tool under @beep", () => {
    expect(derived({ name: "stripe", family: "drivers" })).toStrictEqual(
      Result.succeed({
        name: "@beep/stripe",
        folder: "packages/drivers/stripe",
        composer: "$StripeId",
        root: "@beep/stripe"
      })
    )
    expect(derived({ name: "money", family: "foundation", kind: "primitive" })).toStrictEqual(
      Result.succeed({
        name: "@beep/money",
        folder: "packages/foundation/primitive/money",
        composer: "$MoneyId",
        root: "@beep/money"
      })
    )
    expect(derived({ name: "release-notes", family: "tooling" })).toStrictEqual(
      Result.succeed({
        name: "@beep/release-notes",
        folder: "packages/tooling/tool/release-notes",
        composer: "$ReleaseNotesId",
        root: "@beep/release-notes"
      })
    )
  })

  it("a ui-system package as @inventory/<name> under packages/foundation/ui-system", () => {
    expect(derived({ name: "charts", family: "ui-system", layer: "library" })).toStrictEqual(
      Result.succeed({
        name: "@inventory/charts",
        folder: "packages/foundation/ui-system/charts",
        composer: "$ChartsId",
        root: "@beep/inventory/charts"
      })
    )
  })

  it("an accessor's word as @beep/identity spells it", () => {
    expect(pascal("d1")).toBe("D1")
    expect(pascal("stock-count")).toBe("StockCount")
  })

  it("the path from a package's folder to a file of the repository", () => {
    expect(pathFrom("packages/pricing/web")("packages/ui/src/theme.css")).toBe("../../ui/src/theme.css")
    expect(pathFrom("apps/inventory")("packages/pricing/web")).toBe("../../packages/pricing/web")
    expect(pathFrom("apps/inventory/src/web")("packages/foundation/ui-system/charts")).toBe(
      "../../../../packages/foundation/ui-system/charts"
    )
  })
})

describe("create-package refuses", () => {
  it("a name that cannot name a package, saying what can", () => {
    for (const name of ["Pricing", "1pricing", "pricing_rules", "pricing--rules", "a-b-c-d-e", "-pricing", ""]) {
      expect(refusal({ name, family: "drivers" })).toBe(
        `"${name}" cannot name a package: use small letters and digits in at most four words joined by single hyphens, starting with a letter, at most 40 characters (pricing, stock-count)`
      )
    }
  })

  it("a family with one package, naming the families it makes", () => {
    for (const family of ["kernel", "infra", "ontology", "web-kit"] as const) {
      expect(refusal({ name: "second", family })).toBe(
        `--family ${family} has one package in this repository, and create-package makes no second: change that package instead. It makes packages of context, drivers, foundation, tooling or ui-system`
      )
    }
  })

  it("an app", () => {
    expect(refusal({ name: "warehouse", family: "app" })).toBe(
      "--family app: an app is a Worker with its migrations and its deploy wiring, a design of its own, and create-package makes none. It makes packages of context, drivers, foundation, tooling or ui-system"
    )
  })

  it("a missing layer or kind, naming the ones there are", () => {
    expect(refusal({ name: "pricing", family: "context" })).toBe(
      "--family context needs --layer: one of contract, domain, host or web"
    )
    expect(refusal({ name: "charts", family: "ui-system" })).toBe(
      "--family ui-system needs --layer: one of review or library"
    )
    expect(refusal({ name: "money", family: "foundation" })).toBe(
      "--family foundation needs --kind: one of modeling, primitive, testing or typing"
    )
  })

  it("a layer of another family", () => {
    expect(refusal({ name: "pricing", family: "context", layer: "review" })).toBe(
      "--layer review is not a layer of context: use contract, domain, host or web"
    )
    expect(refusal({ name: "charts", family: "ui-system", layer: "domain" })).toBe(
      "--layer domain is not a layer of ui-system: use review or library"
    )
  })

  it("a layer or a kind given to a family that takes none", () => {
    expect(refusal({ name: "stripe", family: "drivers", layer: "host" })).toBe(
      "--family drivers takes no --layer (host): only context and ui-system do"
    )
    expect(refusal({ name: "money", family: "foundation", kind: "primitive", layer: "library" })).toBe(
      "--family foundation takes no --layer (library): only context and ui-system do"
    )
    expect(refusal({ name: "pricing", family: "context", layer: "domain", kind: "typing" })).toBe(
      "--family context takes no --kind (typing): only foundation does"
    )
    expect(refusal({ name: "release-notes", family: "tooling", kind: "modeling" })).toBe(
      "--family tooling takes no --kind (modeling): only foundation does"
    )
  })
})
