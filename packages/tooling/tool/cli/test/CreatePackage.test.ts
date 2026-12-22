/**
 * `create-package` derives a package's name, folder, identity and first module from its flags, and refuses a request
 * it cannot make with a sentence that says what to write instead (a package with module
 * folders names its first module).
 *
 * **Details**
 *
 * decision: 2026-11-30-create-package-names-a-new-module-packages-first-module
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { parseSync } from "oxc-parser"

import type { RepoError } from "../src/Cli.errors.ts"
import { Manifest } from "../src/Repo.schema.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { manifestOf, filesOf as packageFiles } from "../src/commands/CreatePackage/CreatePackage.data.ts"
import {
  beepOf,
  createPackageSentence,
  moduleOf,
  pathFrom,
  takesModules,
  targetOf
} from "../src/commands/CreatePackage/CreatePackage.rules.ts"
import { PackageTarget } from "../src/commands/CreatePackage/CreatePackage.schema.ts"
import type { Tools } from "../src/commands/CreatePackage/CreatePackage.task.ts"
import { createPackage } from "../src/commands/CreatePackage/CreatePackage.task.ts"
import { inspectReadme } from "../src/commands/Docs/Readme.check.ts"
import { commentPathsSpec } from "../src/commands/Laws/Comments.check.ts"
import { LawRead } from "../src/commands/Laws/internal/budget.ts"
import { readListed } from "../src/commands/Laws/internal/listed.ts"
import { ModuleName } from "../src/commands/Laws/internal/moduleFoldersCode.ts"
import type { FixtureRequest } from "./support/createPackage.ts"
import { requestOf, requests } from "./support/createPackage.ts"
import { lines } from "./support/sync.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, printed } from "./support/tree.ts"
import { evidence, pricing, registry, scenario, verify } from "./support/verification.ts"

// What a request derives: the package's name and folder.
const filesOf = (target: PackageTarget) => packageFiles({ target, description: "Read clipboard text." })

const derived = (encoded: FixtureRequest) =>
  Result.map(targetOf(requestOf(encoded)), (target) => ({
    name: PackageTarget.packageNameOf(target),
    folder: PackageTarget.folderOf(target)
  }))

// The sentence a refused request prints.
const refusal = (encoded: FixtureRequest): string =>
  Result.match(targetOf(requestOf(encoded)), { onSuccess: () => "made", onFailure: (sentence) => sentence })

describe("create-package derives", () => {
  it("a context's layer as @inventory/<context>-<layer> at packages/<context>/<layer>", () => {
    expect(derived({ name: "pricing", family: "context", layer: "domain" })).toStrictEqual(
      Result.succeed({
        name: "@inventory/pricing-domain",
        folder: "packages/pricing/domain"
      })
    )
    expect(derived({ name: "stock-count", family: "context", layer: "web", module: "Counts" })).toStrictEqual(
      Result.succeed({
        name: "@inventory/stock-count-web",
        folder: "packages/stock-count/web"
      })
    )
  })

  it("a driver, a foundation library and a tool under @beep", () => {
    expect(derived({ name: "stripe", family: "drivers" })).toStrictEqual(
      Result.succeed({
        name: "@beep/stripe",
        folder: "packages/drivers/stripe"
      })
    )
    expect(derived({ name: "money", family: "foundation", kind: "primitive" })).toStrictEqual(
      Result.succeed({
        name: "@beep/money",
        folder: "packages/foundation/primitive/money"
      })
    )
    expect(derived({ name: "clipboard", family: "foundation", kind: "browser" })).toStrictEqual(
      Result.succeed({
        name: "@beep/clipboard",
        folder: "packages/foundation/browser/clipboard"
      })
    )
    expect(derived({ name: "walker", family: "foundation", kind: "capability" })).toStrictEqual(
      Result.succeed({
        name: "@beep/walker",
        folder: "packages/foundation/capability/walker"
      })
    )
    expect(derived({ name: "release-notes", family: "tooling" })).toStrictEqual(
      Result.succeed({
        name: "@beep/release-notes",
        folder: "packages/tooling/tool/release-notes"
      })
    )
  })

  it("a ui-system package as @inventory/<name> under packages/foundation/ui-system", () => {
    expect(derived({ name: "charts", family: "ui-system", layer: "library" })).toStrictEqual(
      Result.succeed({
        name: "@inventory/charts",
        folder: "packages/foundation/ui-system/charts"
      })
    )
  })

  it("accepts a package name of more than four words", () => {
    expect(derived({ name: "a-b-c-d-e", family: "drivers" })).toStrictEqual(
      Result.succeed({ name: "@beep/a-b-c-d-e", folder: "packages/drivers/a-b-c-d-e" })
    )
  })

  it("the path from a package's folder to a file of the repository", () => {
    expect(pathFrom("packages/pricing/web")("packages/foundation/ui-system/ui/src/theme.css")).toBe(
      "../../foundation/ui-system/ui/src/theme.css"
    )
    expect(pathFrom("apps/inventory")("packages/pricing/web")).toBe("../../packages/pricing/web")
    expect(pathFrom("apps/inventory/src/web")("packages/foundation/ui-system/charts")).toBe(
      "../../../../packages/foundation/ui-system/charts"
    )
  })
})

describe("create-package's first module", () => {
  // Every family and layer or kind, with the module a package with module folders is given.
  const every: ReadonlyArray<FixtureRequest> = [
    { name: "pricing", family: "context", layer: "contract" },
    { name: "pricing", family: "context", layer: "domain" },
    { name: "pricing", family: "context", layer: "host" },
    { name: "pricing", family: "context", layer: "web", module: "Prices" },
    { name: "stripe", family: "drivers" },
    { name: "money", family: "foundation", kind: "primitive" },
    { name: "clipboard", family: "foundation", kind: "browser" },
    { name: "walker", family: "foundation", kind: "capability" },
    { name: "release-notes", family: "tooling" },
    { name: "charts", family: "ui-system", layer: "review", module: "Charts" },
    { name: "gauges", family: "ui-system", layer: "library" }
  ]
  const made = (encoded: FixtureRequest) => Result.getOrThrow(targetOf(requestOf(encoded)))

  it("keeps repository paths out of comments in generated TypeScript", () => {
    for (const encoded of every) {
      const target = made(encoded)
      for (const file of filesOf(target)) {
        if (Str.endsWith(".ts")(file.path)) {
          const path = `${PackageTarget.folderOf(target)}/${file.path}`
          expect(readListed({ file: path, source: file.text }, commentPathsSpec.offsets), path).toEqual(
            LawRead.Read({ found: [] })
          )
        }
      }
    }
  })

  it("is asked of a context's web layer and a ui-system review package, as laws module-folders reads them", () => {
    expect(A.map(every, (encoded) => [encoded.family, encoded.layer, takesModules(made(encoded))])).toStrictEqual([
      ["context", "contract", false],
      ["context", "domain", false],
      ["context", "host", false],
      ["context", "web", true],
      ["drivers", undefined, false],
      ["foundation", undefined, false],
      ["foundation", undefined, false],
      ["foundation", undefined, false],
      ["tooling", undefined, false],
      ["ui-system", "review", true],
      ["ui-system", "library", false]
    ])
  })

  it("is not asked of a package whose folder holds an apps/, which the law reads as an app with no src/web/", () => {
    const apps: ReadonlyArray<FixtureRequest> = [
      { name: "apps", family: "drivers" },
      { name: "apps", family: "context", layer: "domain" },
      { name: "apps", family: "tooling" },
      { name: "apps", family: "foundation", kind: "primitive" }
    ]
    for (const encoded of apps) {
      const target = made(encoded)
      expect(takesModules(target)).toBe(false)
      expect(beepOf(target).modules).toStrictEqual(O.none())
      expect(
        A.filter(
          A.map(filesOf(target), (file) => file.path),
          Str.startsWith("test/")
        )
      ).toStrictEqual(["test/Identity.test.ts"])
    }
    expect(Result.isFailure(targetOf(requestOf({ name: "apps", family: "drivers", module: "X" })))).toBe(true)
  })

  it("names a module by a name that generates only names the law accepts", () => {
    new TestSchema.Asserts(ModuleName).arbitrary().verifyGeneration()
    expect(ModuleName.is("Notices")).toBe(true)
    expect(ModuleName.is("values")).toBe(false)
  })

  it("is listed in beep.modules, and the identity test sits in its test folder", () => {
    const web = made({ name: "pricing", family: "context", layer: "web", module: "Prices" })
    expect(moduleOf(web)).toStrictEqual(O.some("Prices"))
    expect(beepOf(web).modules).toStrictEqual(O.some(["Prices"]))
    const tests = A.filter(filesOf(web), (file) => Str.startsWith("test/")(file.path))
    expect(A.map(tests, (file) => file.path)).toStrictEqual(["test/Prices/Identity.test.ts"])
    expect(A.map(tests, (file) => file.text)[0]).toContain('import { $I } from "../../src/internal/identity.ts"')
    const review = made({ name: "charts", family: "ui-system", layer: "review", module: "Charts" })
    expect(beepOf(review).modules).toStrictEqual(O.some(["Charts"]))
    expect(
      A.filter(
        A.map(filesOf(review), (file) => file.path),
        Str.startsWith("test/")
      )
    ).toStrictEqual(["test/Charts/Identity.test.ts"])
  })

  it("gets its data file, src/<Module>/<Module>.data.ts, exactly where the package takes a module", () => {
    expect(
      A.map(every, (encoded) => {
        const target = made(encoded)
        return [
          takesModules(target),
          A.filter(
            A.map(filesOf(target), (file) => file.path),
            Str.endsWith(".data.ts")
          )
        ]
      })
    ).toStrictEqual(
      A.map(every, (encoded) =>
        encoded.module === undefined ? [false, []] : [true, [`src/${encoded.module}/${encoded.module}.data.ts`]]
      )
    )
  })

  it("writes the module's name in its data file, under a header, as one constant", () => {
    const data = (encoded: FixtureRequest) =>
      A.findFirst(filesOf(made(encoded)), (file) => Str.endsWith(".data.ts")(file.path))
    expect(data({ name: "pricing", family: "context", layer: "web", module: "Prices" })).toStrictEqual(
      O.some({
        path: "src/Prices/Prices.data.ts",
        text: lines([
          "/**",
          " * The Prices module of the pricing context's web.",
          " *",
          " * Keep the module's screens and components together, with their tests grouped by module.",
          " *",
          " * @packageDocumentation",
          " */",
          "",
          "/**",
          " * The module name shared by its folder and the package's `beep.modules` list.",
          " *",
          " * @category constants",
          " */",
          'export const moduleName = "Prices"'
        ])
      })
    )
    expect(
      O.map(data({ name: "charts", family: "ui-system", layer: "review", module: "Charts" }), (file) => file.text)
    ).toStrictEqual(
      O.some(
        lines([
          "/**",
          " * The Charts module of the charts package of the design system (review).",
          " *",
          " * Keep the module's screens and components together, with their tests grouped by module.",
          " *",
          " * @packageDocumentation",
          " */",
          "",
          "/**",
          " * The module name shared by its folder and the package's `beep.modules` list.",
          " *",
          " * @category constants",
          " */",
          'export const moduleName = "Charts"'
        ])
      )
    )
  })

  it("names its constant as an identifier and holds the name as written, whatever --module accepts", () => {
    // The law reads no case rule, so a name may be lower case, start with a digit, or hold a quote, a backslash or a $.
    for (const module of [
      "prices",
      "Prices-2",
      "1st",
      "Über",
      'Pri"ces',
      "Pri\\ces",
      "Pri'ces",
      "$Prices",
      "Pri`ces"
    ]) {
      const file = A.findFirst(filesOf(made({ name: "pricing", family: "context", layer: "web", module })), (each) =>
        Str.endsWith(".data.ts")(each.path)
      )
      expect(O.map(file, (each) => each.path)).toStrictEqual(O.some(`src/${module}/${module}.data.ts`))
      const parsed = O.map(file, (each) => parseSync(each.path, each.text, { sourceType: "module", lang: "ts" }))
      expect(O.map(parsed, (result) => result.errors)).toStrictEqual(O.some([]))
      const declared = O.flatMap(parsed, (result) =>
        A.findFirst(result.program.body, (statement) => statement.type === "ExportNamedDeclaration")
      )
      expect(
        O.map(declared, (statement) =>
          statement.type === "ExportNamedDeclaration" && statement.declaration?.type === "VariableDeclaration"
            ? A.map(statement.declaration.declarations, (each) => [
                each.id.type === "Identifier" ? each.id.name : each.id.type,
                each.init?.type === "Literal" ? each.init.value : each.init?.type
              ])
            : []
        )
      ).toStrictEqual(O.some([["moduleName", module]]))
      // The module's test imports the constant from the data file, so fallow's audit reaches the file from a test.
      const test = A.findFirst(filesOf(made({ name: "pricing", family: "context", layer: "web", module })), (each) =>
        Str.endsWith("Identity.test.ts")(each.path)
      )
      const parsedTest = O.map(test, (each) => parseSync(each.path, each.text, { sourceType: "module", lang: "ts" }))
      expect(O.map(parsedTest, (result) => result.errors)).toStrictEqual(O.some([]))
      expect(
        O.map(parsedTest, (result) =>
          A.flatMap(result.program.body, (statement) =>
            statement.type === "ImportDeclaration" &&
            A.some(statement.specifiers, (each) => each.local.name === "moduleName")
              ? [statement.source.value]
              : []
          )
        )
      ).toStrictEqual(O.some([`../../src/${module}/${module}.data.ts`]))
      expect(O.map(test, (each) => each.text)).toStrictEqual(
        O.some(expect.stringContaining(`expect(moduleName).toBe("${Str.replace(/([\\"])/g, "\\$1")(module)}")`))
      )
    }
  })

  it("reads the module's name from its data file in the module's test, which fallow then reaches", () => {
    const test = A.findFirst(
      filesOf(made({ name: "pricing", family: "context", layer: "web", module: "Prices" })),
      (each) => Str.endsWith("Identity.test.ts")(each.path)
    )
    expect(test).toStrictEqual(
      O.some({
        path: "test/Prices/Identity.test.ts",
        text: lines([
          "/**",
          " * `@inventory/pricing-web` resolves, its identity composes and its first module's data file names the",
          " * module: the package's first test.",
          " *",
          " * @packageDocumentation",
          " */",
          "",
          'import { describe, expect, it } from "@effect/vitest"',
          "",
          'import { moduleName } from "../../src/Prices/Prices.data.ts"',
          'import { $I } from "../../src/internal/identity.ts"',
          "",
          'describe("@inventory/pricing-web", () => {',
          '  it("composes its identifiers under its own path", () => {',
          '    expect($I.id("Smoke")).toBe("@inventory/pricing-web/Smoke")',
          '    expect($I.requestContext("Actor", "CurrentActor")).toBe("@inventory/pricing-web/Actor/CurrentActor")',
          "  })",
          "",
          '  it("names its first module as its folder is named", () => {',
          '    expect(moduleName).toBe("Prices")',
          "  })",
          "})"
        ])
      })
    )
  })

  it("is none for any other package, whose beep block lists no modules and whose test stays at test/", () => {
    for (const encoded of A.filter(every, (each) => each.module === undefined)) {
      const target = made(encoded)
      expect(moduleOf(target)).toStrictEqual(O.none())
      expect(beepOf(target).modules).toStrictEqual(O.none())
      const tests = A.filter(filesOf(target), (file) => Str.startsWith("test/")(file.path))
      expect(A.map(tests, (file) => file.path)).toStrictEqual(["test/Identity.test.ts"])
      expect(A.map(tests, (file) => file.text)[0]).toContain('from "../src/internal/identity.ts"')
    }
  })
})

describe("create-package's browser shell", () => {
  const made = (encoded: FixtureRequest) => Result.getOrThrow(targetOf(requestOf(encoded)))
  it("generates the optional local layer and PGlite as browser projects", () => {
    const local = made({ name: "catalog", family: "context", layer: "local" })
    const driver = made({ name: "pglite", family: "drivers" })
    expect(manifestOf({ target: local, description: "Store drafts." }).beep.layer).toEqual(O.some("local"))
    for (const target of [local, driver]) {
      const project = A.findFirst(filesOf(target), (entry) => entry.path === "tsconfig.json")
      expect(
        O.exists(project, (entry) => Str.includes('"DOM"')(entry.text) && Str.includes('"types": []')(entry.text))
      ).toBe(true)
    }
  })
  const browser = made({ name: "clipboard", family: "foundation", kind: "browser" })
  const file = (path: string) =>
    O.map(
      A.findFirst(filesOf(browser), (each) => each.path === path),
      (each) => each.text
    )

  it("has the DOM's types and no Node's in its source, Node's in its tests, and no jsx", () => {
    expect(file("tsconfig.json")).toStrictEqual(
      O.some(
        lines([
          "{",
          '  "extends": "../../../../tsconfig.base.json",',
          '  "include": ["src"],',
          '  "compilerOptions": {',
          '    "lib": ["ESNext", "DOM"],',
          '    "module": "esnext",',
          '    "moduleResolution": "bundler",',
          '    "types": []',
          "  }",
          "}"
        ])
      )
    )
    expect(O.exists(file("tsconfig.test.json"), Str.includes('"include": ["src", "test"]'))).toBe(true)
    expect(O.exists(file("tsconfig.test.json"), Str.includes('"types": ["node"]'))).toBe(true)
    expect(O.exists(file("tsconfig.test.json"), Str.includes('"lib": ["ESNext", "DOM"]'))).toBe(true)
  })

  it("has the browser lint and no screen files", () => {
    expect(
      O.exists(
        file(".oxlintrc.json"),
        Str.includes('"../../../../.oxlintrc.web.jsonc", "../../../../.oxlintrc.atoms.jsonc"')
      )
    ).toBe(true)
    expect(A.map(filesOf(browser), (each) => each.path)).toStrictEqual([
      "LICENSE",
      "README.md",
      "tsconfig.json",
      "tsconfig.test.json",
      "vitest.config.ts",
      ".oxlintrc.json",
      "src/internal/identity.ts",
      "test/Identity.test.ts"
    ])
  })

  it("has a manifest with the plain lint, a node package's test tools, no React, and the kind browser", () => {
    const manifest = manifestOf({ target: browser, description: "Read clipboard text." })
    expect(manifest.scripts["encoded:write"]).toBe("beep-cli laws encoded --write --package .")
    expect(manifest.scripts.lint).toBe("oxlint --quiet src test")
    expect(manifest.devDependencies).toStrictEqual({
      "@effect/vitest": "catalog:",
      "@types/node": "catalog:",
      vitest: "catalog:"
    })
    expect(manifest.peerDependencies).toStrictEqual(O.none())
    expect(manifest.beep.kind).toStrictEqual(O.some("browser"))
    expect(manifest.description).toBe("Read clipboard text.")
    expect(manifest.repository).toEqual({
      type: "git",
      url: "https://github.com/beep-effect/inventory-import.git",
      directory: "packages/foundation/browser/clipboard"
    })
  })

  it("a package with screens gets the screen lint and no components.json", () => {
    const web = made({ name: "pricing", family: "context", layer: "web", module: "Prices" })
    const paths = A.map(filesOf(web), (each) => each.path)
    expect(paths).toContain(".oxlintrc.json")
    expect(paths).not.toContain("components.json")
    expect(
      O.exists(
        A.findFirst(filesOf(web), (each) => each.path === ".oxlintrc.json"),
        (each) => Str.includes('"../../../.oxlintrc.web.jsonc", "../../../.oxlintrc.atoms.jsonc"')(each.text)
      )
    ).toBe(true)
  })

  it("a node foundation package keeps its Node project and gets no lint file", () => {
    const money = made({ name: "money", family: "foundation", kind: "primitive" })
    expect(A.map(filesOf(money), (each) => each.path)).not.toContain(".oxlintrc.json")
    expect(
      O.exists(
        A.findFirst(filesOf(money), (each) => each.path === "tsconfig.json"),
        (each) => Str.includes('"types": ["node"]')(each.text)
      )
    ).toBe(true)
  })
})

describe("create-package refuses", () => {
  it("a name that cannot name a package, saying what can", () => {
    for (const name of [
      "Pricing",
      "1pricing",
      "pricing_rules",
      "pricing--rules",
      Str.repeat(41)("a"),
      "-pricing",
      ""
    ]) {
      expect(refusal({ name, family: "drivers" })).toBe(
        `"${name}" cannot name a package: use small letters and digits in words joined by single hyphens, starting with a letter, at most 40 characters (pricing, stock-count)`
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
      "--family context needs --layer: one of contract, domain, host, local or web"
    )
    expect(refusal({ name: "charts", family: "ui-system" })).toBe(
      "--family ui-system needs --layer: one of review or library"
    )
    expect(refusal({ name: "money", family: "foundation" })).toBe(
      "--family foundation needs --kind: one of browser, capability, modeling, primitive, testing or typing"
    )
  })

  it("a layer of another family", () => {
    expect(refusal({ name: "pricing", family: "context", layer: "review" })).toBe(
      "--layer review is not a layer of context: use contract, domain, host, local or web"
    )
    expect(refusal({ name: "charts", family: "ui-system", layer: "domain" })).toBe(
      "--layer domain is not a layer of ui-system: use review or library"
    )
  })

  it("a package with module folders and no --module, saying what to write", () => {
    expect(refusal({ name: "pricing", family: "context", layer: "web" })).toBe(
      "--family context --layer web makes a package with module folders, so it needs --module: the folder name of its first module, named for what the person sees there (Notices, Items). Its package.json lists it in beep.modules and its first test sits in test/<Module>/"
    )
    expect(refusal({ name: "charts", family: "ui-system", layer: "review" })).toBe(
      "--family ui-system --layer review makes a package with module folders, so it needs --module: the folder name of its first module, named for what the person sees there (Notices, Items). Its package.json lists it in beep.modules and its first test sits in test/<Module>/"
    )
  })

  it("a module laws module-folders would refuse in beep.modules", () => {
    for (const module of ["values", "internal", "Price/List", "Price.List", "Price List", ""]) {
      expect(refusal({ name: "pricing", family: "context", layer: "web", module })).toBe(
        `--module "${module}" cannot name a module's folder, and laws module-folders would refuse it in beep.modules: write one name with no slash, dot or space, never values or internal (Notices, Items)`
      )
    }
  })

  it("a module too long to name its data file, saying the most a file name holds", () => {
    const long = Str.repeat(248)("A")
    expect(refusal({ name: "pricing", family: "context", layer: "web", module: long })).toBe(
      `--module "${long}" is too long for the module's first file: src/${long}/${long}.data.ts needs a file name of at most 255 bytes, so write a shorter name (Notices, Items)`
    )
    // A name whose data file's name is 255 bytes is the longest written.
    expect(refusal({ name: "pricing", family: "context", layer: "web", module: Str.repeat(247)("A") })).toBe("made")
    // Bytes, not characters: Ü is two, so 123 of them and ".data.ts" are 254 bytes and 124 are 256.
    expect(refusal({ name: "pricing", family: "context", layer: "web", module: Str.repeat(123)("Ü") })).toBe("made")
    expect(refusal({ name: "pricing", family: "context", layer: "web", module: Str.repeat(124)("Ü") })).not.toBe("made")
  })

  it("a module given to a package with no module folders", () => {
    expect(refusal({ name: "pricing", family: "context", layer: "domain", module: "Prices" })).toBe(
      "--family context --layer domain takes no --module (Prices): only a package with module folders does, a context's web layer and a ui-system review package. Take --module off"
    )
    expect(refusal({ name: "gauges", family: "ui-system", layer: "library", module: "Gauges" })).toBe(
      "--family ui-system --layer library takes no --module (Gauges): only a package with module folders does, a context's web layer and a ui-system review package. Take --module off"
    )
    expect(refusal({ name: "stripe", family: "drivers", module: "Stripe" })).toBe(
      "--family drivers takes no --module (Stripe): only a package with module folders does, a context's web layer and a ui-system review package. Take --module off"
    )
    expect(refusal({ name: "money", family: "foundation", kind: "primitive", module: "Money" })).toBe(
      "--family foundation --kind primitive takes no --module (Money): only a package with module folders does, a context's web layer and a ui-system review package. Take --module off"
    )
    expect(refusal({ name: "clipboard", family: "foundation", kind: "browser", module: "Clipboard" })).toBe(
      "--family foundation --kind browser takes no --module (Clipboard): only a package with module folders does, a context's web layer and a ui-system review package. Take --module off"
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

// An install and a formatter that only leave a mark: nothing is installed and nothing is formatted.
const tools: Tools = {
  install: Effect.gen(function* () {
    const repo = yield* Repo
    yield* repo.write(repo.join(repo.root, "installed"), "ran\n")
    return { code: 0, output: "" }
  }),
  format: Effect.fn("format")(function* (
    files: ReadonlyArray<string>
  ): Effect.fn.Return<{ readonly code: number; readonly output: string }, RepoError, Repo> {
    const repo = yield* Repo
    yield* repo.write(repo.join(repo.root, "formatted"), lines(files))
    return { code: 0, output: "" }
  })
}

const scripts = { check: "tsrs -p tsconfig.json", lint: "oxlint --quiet src", test: "vitest run" }

// A miniature repository with its own layout. The command preserves its existing package registrations.
const root: Tree = {
  "docs/standards/new-packages.md": "Make packages.",
  "package.json": json({
    name: "root",
    workspaces: ["apps/*", "packages/*", "packages/catalog/*", "packages/drivers/*"]
  }),
  ".fallowrc.jsonc": lines([
    "// fallow's configuration",
    "{",
    '  "typeAware": {',
    "    // every tsconfig that compiles files",
    '    "projects": [',
    '      "apps/inventory/tsconfig.json",',
    '      "packages/catalog/web/tsconfig.json",',
    '      "packages/catalog/web/tsconfig.test.json",',
    '      "packages/ui/tsconfig.json"',
    "    ]",
    "  }",
    "}"
  ]),
  "apps/inventory/package.json": json({ name: "@x/inventory", scripts }),
  "apps/inventory/vite.config.ts": lines([
    "const screenPackages = {",
    '  "@inventory/ui": fileURLToPath(new URL("../../packages/ui", import.meta.url)),',
    '  "@inventory/catalog-web": fileURLToPath(new URL("../../packages/catalog/web", import.meta.url))',
    "}"
  ]),
  "apps/inventory/src/web/index.css": lines([
    '@import "tailwindcss";',
    '@source "./";',
    '@source "../../../../packages/ui/src";',
    '@source "../../../../packages/catalog/web/src";',
    "",
    "body {}"
  ]),
  "packages/ui/package.json": json({ name: "@inventory/ui", scripts, beep: { family: "ui-system", layer: "library" } }),
  "packages/catalog/web/package.json": json({
    name: "@inventory/catalog-web",
    scripts,
    beep: { family: "context", context: "catalog", layer: "web" }
  }),
  "packages/drivers/d1/package.json": json({ name: "@beep/d1", scripts, beep: { family: "drivers" } }),
  // What the new package's configuration names, so config-sync finds each path it checks.
  "tsconfig.base.json": "{}\n",
  ".oxlintrc.web.jsonc": "{}\n",
  ".oxlintrc.atoms.jsonc": "{}\n",
  ".oxlintrc.shadcn.jsonc": "{}\n",
  "node_modules/@effect/tsgo/schema.json": "{}\n",
  "node_modules/@effect/tsgo/oxlint-schema.json": "{}\n"
}

// Every file of the repository with its text, in order: what a refused run or a dry run must leave as it was.
const snapshot = Effect.gen(function* () {
  const repo = yield* Repo
  const found = yield* repo.files(repo.root)
  const paths = A.sort(found, Order.String)
  return yield* Effect.forEach(paths, (path) => Effect.map(repo.text(path), (text) => `${path}\n${text}`), {
    concurrency: 1
  })
})

const made = (encoded: FixtureRequest) => createPackage(requestOf(encoded), tools)

// The sentence a run refused with, and whether the tree is as it was.
const refusedIn = (run: { readonly tree: Tree; readonly request: FixtureRequest }) =>
  inTree(
    run.tree,
    Effect.gen(function* () {
      const before = yield* snapshot
      const result = yield* Effect.result(made(run.request))
      const after = yield* snapshot
      return {
        said: Result.match(result, { onSuccess: () => "made", onFailure: (error) => error.message }),
        untouched: A.join(after, "\0") === A.join(before, "\0")
      }
    })
  )

describe("create-package refuses, writing nothing,", () => {
  it.effect(
    "a name a workspace has",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const refused1 = yield* refusedIn({ tree: root, request: { name: "d1", family: "drivers" } })
      expect(refused1).toStrictEqual({
        said: "@beep/d1 is taken: packages/drivers/d1 is that package. Choose another name, or change that package instead",
        untouched: true
      })
    })
  )

  it.effect(
    "a folder that is there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const tree = { ...root, "packages/drivers/stripe/notes.md": "left here\n" }
      const refused2 = yield* refusedIn({ tree: tree, request: { name: "stripe", family: "drivers" } })
      expect(refused2).toStrictEqual({
        said: "packages/drivers/stripe is already there: choose another name, or remove that folder if nothing in it is wanted",
        untouched: true
      })
    })
  )

  it.effect(
    "a context named as a package or a family's folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const refused3 = yield* refusedIn({ tree: root, request: { name: "ui", family: "context", layer: "host" } })
      expect(refused3).toStrictEqual({
        said: "packages/ui is a package, not a context's folder, so a context named ui would sit inside it: choose another name for the context",
        untouched: true
      })
      const refused4 = yield* refusedIn({
        tree: root,
        request: { name: "drivers", family: "context", layer: "web", module: "Drivers" }
      })
      expect(refused4).toStrictEqual({
        said: "packages/drivers holds packages that are not the drivers context's (packages/drivers/d1), so it is a family's folder, not a context's: choose another name for the context",
        untouched: true
      })
    })
  )

  it.effect(
    "each request targetOf refuses, before reading the tree",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      for (const encoded of [
        { name: "Pricing", family: "drivers" },
        { name: "x", family: "kernel" },
        { name: "x", family: "infra" },
        { name: "x", family: "ontology" },
        { name: "x", family: "web-kit" },
        { name: "warehouse", family: "app" },
        { name: "pricing", family: "context" },
        { name: "money", family: "foundation" },
        { name: "pricing", family: "context", layer: "web" },
        { name: "pricing", family: "context", layer: "web", module: "values" },
        { name: "stripe", family: "drivers", module: "Stripe" }
      ] as const) {
        const refused = yield* refusedIn({ tree: root, request: encoded })
        expect(refused.untouched).toBe(true)
        expect(refused.said).toBe(refusal(encoded))
      }
    })
  )

  it.effect(
    "a web package when the app's screen list is not there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const tree = { ...root, "apps/inventory/vite.config.ts": "export default {}\n" }
      const refused5 = yield* refusedIn({
        tree: tree,
        request: { name: "pricing", family: "context", layer: "web", module: "Prices" }
      })
      expect(refused5).toStrictEqual({
        said: "apps/inventory/vite.config.ts has no `const screenPackages = {` block to add @inventory/pricing-web to, or names it already: the production stylesheet must know its folder",
        untouched: true
      })
    })
  )
})

describe("create-package writes", () => {
  it.effect("keeps module available as a package name", () =>
    inTree(
      root,
      Effect.gen(function* () {
        const before = yield* snapshot
        const findings = yield* made({ name: "module", family: "drivers", dryRun: true })
        expect(printed(render(createPackageSentence)(findings))[0]).toContain("@beep/module")
        const after = yield* snapshot
        expect(after).toStrictEqual(before)
      })
    )
  )
  it.effect("nothing on a dry run, and says the files, the root edits and the steps after", () =>
    inTree(
      root,
      Effect.gen(function* () {
        const before = yield* snapshot
        const findings = yield* made({ name: "pricing", family: "context", layer: "domain", dryRun: true })
        const report = render(createPackageSentence)(findings)
        const after = yield* snapshot
        expect(A.join(after, "\0")).toBe(A.join(before, "\0"))
        expect(A.take(printed(report), 13)).toStrictEqual([
          "out: create-package  @inventory/pricing-domain at packages/pricing/domain (dry run: nothing is written)",
          "out:   would write  packages/pricing/domain/package.json",
          "out:   would write  packages/pricing/domain/LICENSE",
          "out:   would write  packages/pricing/domain/README.md",
          "out:   would write  packages/pricing/domain/tsconfig.json",
          "out:   would write  packages/pricing/domain/tsconfig.test.json",
          "out:   would write  packages/pricing/domain/vitest.config.ts",
          "out:   would write  packages/pricing/domain/turbo.json",
          "out:   would write  packages/pricing/domain/src/internal/identity.ts",
          "out:   would write  packages/pricing/domain/test/Identity.test.ts",
          'out:   would edit  package.json: adds "packages/pricing/*" to workspaces',
          "out:   would edit  .fallowrc.jsonc: adds packages/pricing/domain/tsconfig.json and packages/pricing/domain/tsconfig.test.json to typeAware.projects",
          "out:   then  the formatter on the files above, as bun run format would"
        ])
        // A domain has no prove or verify script until its first proof, and the run says so (round four).
        expect(printed(report)).toContain(
          "out:   next  add the prove and verify scripts to packages/pricing/domain/package.json with the package's first proof: vitest fails a project that matches no file, so an empty domain has neither"
        )
      })
    )
  )

  it.effect("nothing on a dry run of a web package, and says its module's data file and test", () =>
    inTree(
      root,
      Effect.gen(function* () {
        const before = yield* snapshot
        const findings = yield* made({
          name: "pricing",
          family: "context",
          layer: "web",
          module: "Prices",
          dryRun: true
        })
        const report = render(createPackageSentence)(findings)
        const after = yield* snapshot
        expect(A.join(after, "\0")).toBe(A.join(before, "\0"))
        expect(A.filter(printed(report), Str.includes("would write  packages/pricing/web/s"))).toStrictEqual([
          "out:   would write  packages/pricing/web/src/internal/identity.ts",
          "out:   would write  packages/pricing/web/src/Prices/Prices.data.ts"
        ])
        expect(printed(report)).toContain("out:   would write  packages/pricing/web/test/Prices/Identity.test.ts")
      })
    )
  )

  it.effect("a web package with its four registrations, then config-sync and the install", () =>
    inTree(
      root,
      Effect.gen(function* () {
        const repo = yield* Repo
        const findings = yield* made({
          name: "pricing",
          family: "context",
          layer: "web",
          module: "Prices",
          description: "Prices, on screen"
        })
        const report = render(createPackageSentence)(findings)
        const text = (file: string) => repo.text(repo.join(repo.root, file))
        const packageJson = yield* text("package.json")
        const fallowrcJsonc = yield* text(".fallowrc.jsonc")
        const appsInventoryViteConfigTs = yield* text("apps/inventory/vite.config.ts")
        const appsInventorySrcWebIndexCss = yield* text("apps/inventory/src/web/index.css")
        const packagesPricingWebSrcInternalIdentityTs = yield* text("packages/pricing/web/src/internal/identity.ts")
        const formatted = yield* text("formatted")
        const installed = yield* text("installed")
        const packagesPricingWebPackageJson = yield* text("packages/pricing/web/package.json")
        const identityTest = yield* text("packages/pricing/web/test/Prices/Identity.test.ts")
        const moduleData = yield* text("packages/pricing/web/src/Prices/Prices.data.ts")
        expect(A.filter(printed(report), (line) => Str.startsWith("err")(line))).toStrictEqual([])
        expect(packageJson).toContain(
          '"workspaces":["apps/*", "packages/*", "packages/catalog/*", "packages/drivers/*", "packages/pricing/*"]'
        )
        expect(fallowrcJsonc).toBe(
          lines([
            "// fallow's configuration",
            "{",
            '  "typeAware": {',
            "    // every tsconfig that compiles files",
            '    "projects": [',
            '      "apps/inventory/tsconfig.json",',
            '      "packages/catalog/web/tsconfig.json",',
            '      "packages/catalog/web/tsconfig.test.json",',
            '      "packages/pricing/web/tsconfig.json",',
            '      "packages/pricing/web/tsconfig.test.json",',
            '      "packages/ui/tsconfig.json"',
            "    ]",
            "  }",
            "}"
          ])
        )
        expect(appsInventoryViteConfigTs).toBe(
          lines([
            "const screenPackages = {",
            '  "@inventory/ui": fileURLToPath(new URL("../../packages/ui", import.meta.url)),',
            '  "@inventory/catalog-web": fileURLToPath(new URL("../../packages/catalog/web", import.meta.url)),',
            '  "@inventory/pricing-web": fileURLToPath(new URL("../../packages/pricing/web", import.meta.url))',
            "}"
          ])
        )
        expect(appsInventorySrcWebIndexCss).toBe(
          lines([
            '@import "tailwindcss";',
            '@source "./";',
            '@source "../../../../packages/ui/src";',
            '@source "../../../../packages/catalog/web/src";',
            '@source "../../../../packages/pricing/web/src";',
            "",
            "body {}"
          ])
        )
        const manifest = packagesPricingWebPackageJson
        expect(manifest).toContain('"@beep/identity": "workspace:*"')
        expect(manifest).toContain('"name": "@inventory/pricing-web"')
        expect(manifest).toContain('"description": "Prices, on screen"')
        expect(manifest).toContain('"modules": [\n      "Prices"\n    ]')
        expect(identityTest).toContain('import { $I } from "../../src/internal/identity.ts"')
        expect(moduleData).toContain('export const moduleName = "Prices"')
        expect(printed(report)).toContain(
          "out:   next  write the Prices module's first screen or component in packages/pricing/web/src/Prices/, beside its data file Prices.data.ts, its tests in packages/pricing/web/test/Prices/, and each further module as a folder of its own listed in beep.modules"
        )
        expect(packagesPricingWebSrcInternalIdentityTs).toContain('import * as Identity from "@beep/identity/Identity"')
        expect(packagesPricingWebSrcInternalIdentityTs).toContain(" * @category constants")
        expect(packagesPricingWebSrcInternalIdentityTs).toContain(
          'export const $I = Identity.make("@inventory/pricing-web")'
        )
        // The formatter is given every file it reads, and the install runs once.
        expect(Str.split("\n")(formatted)).toStrictEqual([
          "packages/pricing/web/package.json",
          "packages/pricing/web/tsconfig.json",
          "packages/pricing/web/tsconfig.test.json",
          "packages/pricing/web/vitest.config.ts",
          "packages/pricing/web/.oxlintrc.json",
          "packages/pricing/web/src/internal/identity.ts",
          "packages/pricing/web/src/Prices/Prices.data.ts",
          "packages/pricing/web/test/Prices/Identity.test.ts",
          "package.json",
          ".fallowrc.jsonc",
          "apps/inventory/vite.config.ts",
          ""
        ])
        expect(installed).toBe("ran\n")
        expect(printed(report)).toContain(
          "out:   installed  bun install ran: the workspace is linked and bun.lock names it"
        )
      })
    )
  )

  it.effect("no workspace pattern when one covers the folder", () =>
    inTree(
      root,
      Effect.gen(function* () {
        const repo = yield* Repo
        const before = yield* repo.text(repo.join(repo.root, "package.json"))
        const findings = yield* made({ name: "stripe", family: "drivers" })
        const report = render(createPackageSentence)(findings)
        const after = yield* repo.text(repo.join(repo.root, "package.json"))
        expect(after).toBe(before)
        expect(A.filter(printed(report), (line) => Str.includes("edited  package.json")(line))).toStrictEqual([])
      })
    )
  )
})

for (const request of requests) {
  it.effect(`previews and writes the same shell for ${request.name} ${request.layer ?? request.family}`, () =>
    inTree(
      root,
      Effect.gen(function* () {
        const repo = yield* Repo
        const target = Result.getOrThrow(targetOf(requestOf(request)))
        const dir = PackageTarget.folderOf(target)
        const dry = yield* made({ ...request, dryRun: true })
        const preview = printed(render(createPackageSentence)(dry))
        yield* made(request)
        const files = yield* repo.files(repo.join(repo.root, dir))
        const planned = A.map(
          A.filter(preview, Str.startsWith("out:   would write  ")),
          Str.replace("out:   would write  ", "")
        )
        expect(A.sort(planned, Order.String)).toStrictEqual(
          A.sort(
            A.map(files, (file) => repo.relative(file, repo.root)),
            Order.String
          )
        )
        const manifest = yield* repo.json(Manifest)(repo.join(repo.root, dir, "package.json"))
        const guide = { dir, manifest }
        const errors = yield* inspectReadme({ guide, guides: [guide] })
        expect(errors).toStrictEqual([])
        const readme = yield* repo.text(repo.join(repo.root, dir, "README.md"))
        expect(readme).toContain("Calculate prices before tax.")
        expect(readme).toContain("src/internal")
        expect(readme).toContain("bun run test")
        expect(readme).toContain("bun run check")
      })
    )
  )
}

it.effect("enrolls a generated domain only after its counterexample is detected", () =>
  inTree(
    R.set(root, registry, json(["packages/existing/domain"])),
    Effect.gen(function* () {
      yield* made({ name: "pricing", family: "context", layer: "domain" })
      const repo = yield* Repo
      const readme = yield* repo.text(repo.join(repo.root, pricing, "README.md"))
      expect(readme).toContain("#verifying-a-domain")
      expect(readme).toContain(pricing)
      for (const [path, text] of R.toEntries(evidence)) yield* repo.write(repo.join(repo.root, path), text)
      const file = repo.join(repo.root, registry)
      const enroll = O.some(pricing)
      const missed = yield* Effect.flip(verify({ ...scenario, enroll, detects: false }))
      expect(missed.message).toContain("mutant drop-price")
      const before = yield* repo.text(file)
      expect(before).toBe(json(["packages/existing/domain"]))
      yield* verify({ ...scenario, enroll })
      const after = yield* repo.text(file)
      expect(after).toContain(pricing)
    })
  )
)
