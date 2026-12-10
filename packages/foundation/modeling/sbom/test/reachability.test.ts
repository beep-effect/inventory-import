import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { readJsonFixture } from "./support/cyclonedx.ts"
import { edgesOf, packageOf, runtimeClosure, sourceModules, sourceOf } from "./support/sourceGraph.ts"

const manifest = readJsonFixture("../../package.json")

const RUNTIME_WORKSPACE_PACKAGES = ["@beep/identity", "@beep/schema", "@beep/spdx", "@beep/utils"]

const PUBLIC_MODULES = [
  "IdentityToken.ts",
  "InTotoStatement.ts",
  "NtiaReport.schema.ts",
  "Sbom.ts",
  "SbomDocument.ts",
  "SbomMetadataSource.ts",
  "SigstoreBundle.ts",
  "SlsaProvenance.ts"
]

const MODULES = [...PUBLIC_MODULES, "internal/admission.ts", "internal/identity.ts", "internal/statics.ts"]

describe("the source walker", () => {
  it("reads every src module", () => {
    assert.deepStrictEqual(sourceModules, A.sort(MODULES, Str.Order))
  })

  it("keeps prose, doc examples, strings and erased edges out of the runtime graph", () => {
    const phantomBlockCommentFixture = A.join(
      [
        "// Prose naming a scope like @sigstore/* and a glob like src/* here.",
        'import { Schema } from "effect";',
        "/** A real doc comment, whose close is the phantom comment's close. */",
        ' * import { Hidden } from "@beep/hidden";',
        'import { License } from "@beep/spdx/License";',
        'import * as A from "effect/Array";',
        'import "./Sibling.ts";',
        "export const x = [Schema, License, A];",
        "export class ReadError {",
        '  message = `Failed to read package.json from "${this.path}"`;',
        "}",
        'import type { Package } from "@beep/package-json/Package";',
        'export type { Person } from "@beep/package-json/Person";',
        'export { Component, type Contact } from "./SbomDocument.ts";'
      ],
      "\n"
    )
    assert.deepStrictEqual(
      edgesOf(phantomBlockCommentFixture),
      {
        runtime: ["effect", "@beep/spdx/License", "effect/Array", "./SbomDocument.ts", "./Sibling.ts"],
        typeOnly: ["@beep/package-json/Package", "@beep/package-json/Person"]
      },
      "a /* in a line comment once opened a phantom block comment in a stripper; top-of-line reading stays immune"
    )
  })
})

describe("bundle reachability — the pure SBOM half never reaches network-bound signing", () => {
  it("the public modules reach every module and no @sigstore/*, node:* or package-json runtime edge", () => {
    const { modules, packages } = runtimeClosure(PUBLIC_MODULES)
    assert.deepStrictEqual(modules, A.sort(MODULES, Str.Order))
    for (const specifier of packages) {
      assert.isFalse(
        Str.startsWith("@sigstore/")(specifier),
        `${specifier} leaks a dependency of the signer, deferred to @beep/sigstore`
      )
      assert.isFalse(Str.startsWith("node:")(specifier), `${specifier} is a Node builtin`)
      assert.notStrictEqual(packageOf(specifier), "@beep/package-json", "package-json is a type-only edge")
    }
  })

  it("the runtime workspace roots are exactly identity, schema, spdx and utils", () => {
    const roots = pipe(
      runtimeClosure(PUBLIC_MODULES).packages,
      A.map(packageOf),
      A.dedupe,
      A.filter((root) => root !== "effect"),
      A.sort(Str.Order)
    )
    assert.deepStrictEqual(roots, RUNTIME_WORKSPACE_PACKAGES)
  })

  it("package-json is reached as a type only — the control for the absence above", () => {
    const typeOnly = pipe(
      edgesOf(sourceOf("SbomMetadataSource.ts")).typeOnly,
      A.filter(Str.startsWith("@beep/package-json")),
      A.sort(Str.Order)
    )
    assert.deepStrictEqual(
      typeOnly,
      ["@beep/package-json/Package", "@beep/package-json/Person"],
      "the control: without it the absence could mean the walker never saw the edge"
    )
  })

  it("the bundle value and the identity contract reach nothing but effect and identity", () => {
    assert.deepStrictEqual(
      runtimeClosure("SigstoreBundle.ts").packages,
      ["@beep/identity/Identity", "effect/Schema"],
      "a verifier that stores or forwards a bundle names its shape without loading the Fulcio transport"
    )
    assert.deepStrictEqual(runtimeClosure("IdentityToken.ts").packages, [
      "@beep/identity/Identity",
      "effect/Context",
      "effect/Effect",
      "effect/Layer",
      "effect/Predicate",
      "effect/Redacted",
      "effect/Schema"
    ])
  })

  it("the SBOM half reaches spdx, the kit packages it derives from and effect", () => {
    for (const entry of ["Sbom.ts", "SbomMetadataSource.ts"]) {
      assert.isTrue(
        A.contains(runtimeClosure(entry).packages, "@beep/spdx/License"),
        `${entry} derives from @beep/spdx/License`
      )
    }
    assert.deepStrictEqual(runtimeClosure("Sbom.ts").packages, [
      "@beep/identity/Identity",
      "@beep/schema/LiteralKit",
      "@beep/schema/SchemaUtils",
      "@beep/spdx/License",
      "@beep/spdx/SpdxExpression",
      "@beep/utils/Defect",
      "effect/Array",
      "effect/Effect",
      "effect/FileSystem",
      "effect/Function",
      "effect/MutableRef",
      "effect/Order",
      "effect/Predicate",
      "effect/Record",
      "effect/Result",
      "effect/Schema",
      "effect/String"
    ])
    assert.deepStrictEqual(runtimeClosure("SbomMetadataSource.ts").packages, [
      "@beep/identity/Identity",
      "@beep/schema/LiteralKit",
      "@beep/schema/SchemaUtils",
      "@beep/spdx/License",
      "@beep/spdx/SpdxExpression",
      "@beep/utils/Option",
      "effect/Array",
      "effect/Function",
      "effect/Predicate",
      "effect/Record",
      "effect/Schema",
      "effect/String"
    ])
  })

  it("the statement, provenance and NTIA models reach nothing but effect and the kit", () => {
    assert.deepStrictEqual(
      runtimeClosure("InTotoStatement.ts").packages,
      [
        "@beep/identity/Identity",
        "@beep/schema/SchemaUtils",
        "@beep/utils/Defect",
        "effect/Array",
        "effect/Effect",
        "effect/Function",
        "effect/Predicate",
        "effect/Result",
        "effect/Schema",
        "effect/SchemaTransformation",
        "effect/String"
      ],
      "this is what lets a verifier depend on the shapes alone"
    )
    assert.deepStrictEqual(runtimeClosure("SlsaProvenance.ts").packages, [
      "@beep/identity/Identity",
      "effect/Function",
      "effect/Schema",
      "effect/String"
    ])
    assert.deepStrictEqual(runtimeClosure("NtiaReport.schema.ts").packages, [
      "@beep/identity/Identity",
      "@beep/schema/LiteralKit",
      "@beep/schema/SchemaUtils",
      "effect/Array",
      "effect/Function",
      "effect/Option",
      "effect/Predicate",
      "effect/Schema",
      "effect/SchemaTransformation"
    ])
  })

  it("no src module names @sigstore/* even as a type", () => {
    for (const module of sourceModules) {
      const { runtime, typeOnly } = edgesOf(sourceOf(module))
      for (const specifier of A.appendAll(runtime, typeOnly)) {
        assert.isFalse(Str.startsWith("@sigstore/")(specifier), `${module} names ${specifier}`)
      }
    }
  })

  it("no src module reads the ambient process", () => {
    const TOP_OF_LINE_COMMENT = /^\s*(?:\/\/|\/\*\*?|\*).*$/gm
    for (const module of sourceModules) {
      const code = Str.replace(TOP_OF_LINE_COMMENT, "")(sourceOf(module))
      assert.notMatch(
        code,
        /\bprocess\b/,
        `${module} reads the ambient process; an unset GITHUB_SERVER_URL wrote undefined into every URL`
      )
    }
  })
})

describe("the manifest", () => {
  it("declares the package side-effect free", () => {
    assert.deepStrictEqual(
      manifest["sideEffects"],
      [],
      "the walk proves no edge exists; without this a bundler must keep an unreferenced module"
    )
  })

  it("declares every runtime dependency", () => {
    const dependencies = manifest["dependencies"]
    assert.isTrue(P.isObject(dependencies))
    const declared = P.isObject(dependencies) ? R.keys(dependencies) : []
    for (const specifier of runtimeClosure(PUBLIC_MODULES).packages) {
      assert.isTrue(
        A.contains(declared, packageOf(specifier)),
        `${specifier} is imported but not declared, which is how a closure rots`
      )
    }
  })
})
