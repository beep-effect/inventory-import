/**
 * The CLI's unions of schema-and-unions step 7: a module specifier read into what it names and a dependency spec into
 * what it is, each written back as the text it was read from; and a node's text value read through its schema.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import {
  AbsoluteSpecifier,
  AddressSpec,
  AliasSpecifier,
  BuiltinSpecifier,
  CatalogSpec,
  DependencySpec,
  DependencySpecParts,
  LocalSpec,
  ModuleSpecifier,
  ModuleSpecifierParts,
  OtherSpec,
  PackageSpecifier,
  RelativeSpecifier,
  VersionSpec,
  WorkspaceSpec
} from "../src/Specifier.schema.ts"
import type { Node } from "../src/commands/Laws/internal/tryCode.ts"
import { sourceOf, stringValueOf } from "../src/commands/Laws/internal/tryCode.ts"

describe("a module specifier", () => {
  it.effect(
    "reads a path, a built-in, an alias, a package with its subpath and anything else, and writes the text back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(ModuleSpecifier)
      const decoding = asserts.decoding()
      yield* decoding.succeedEffect("../a.ts?raw", RelativeSpecifier.make({ written: "../a.ts?raw", path: "../a.ts" }))
      yield* decoding.succeedEffect(
        "node:fs/promises",
        BuiltinSpecifier.make({ written: "node:fs/promises", scheme: "node", name: "fs/promises" })
      )
      yield* decoding.succeedEffect("#src/a", AliasSpecifier.make({ written: "#src/a", path: "#src/a" }))
      yield* decoding.succeedEffect("@/web/App", AliasSpecifier.make({ written: "@/web/App", path: "@/web/App" }))
      yield* decoding.succeedEffect(
        "@beep/schema/LiteralKit",
        PackageSpecifier.make({
          written: "@beep/schema/LiteralKit",
          name: "@beep/schema",
          subpath: O.some("LiteralKit")
        })
      )
      yield* decoding.succeedEffect(
        "!effect",
        PackageSpecifier.make({ written: "!effect", name: "effect", subpath: O.none() })
      )
      yield* decoding.succeedEffect("/abs/x", AbsoluteSpecifier.make({ written: "/abs/x", path: "/abs/x" }))
      yield* asserts
        .encoding()
        .succeedEffect(
          PackageSpecifier.make({ written: "effect/Schema", name: "effect", subpath: O.some("Schema") }),
          "effect/Schema"
        )
    })
  )

  it("is a union read with its own match", () => {
    new TestSchema.Asserts(ModuleSpecifierParts).arbitrary().verifyGeneration()
    const installs = ModuleSpecifierParts.match({
      Relative: () => false,
      Builtin: () => false,
      Alias: () => false,
      Package: ({ name }) => Str.isNonEmpty(name),
      Absolute: () => false
    })
    expect(
      A.map(
        [
          PackageSpecifier.make({ written: "a", name: "a", subpath: O.none() }),
          RelativeSpecifier.make({ written: "./a", path: "./a" })
        ],
        installs
      )
    ).toEqual([true, false])
  })
})

describe("a dependency spec", () => {
  it.effect(
    "reads a workspace or catalog reference, a version and its lead, a package on disk, an address and anything else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(DependencySpec)
      const decoding = asserts.decoding()
      yield* decoding.succeedEffect("workspace:*", WorkspaceSpec.make({ written: "workspace:*", range: "*" }))
      yield* decoding.succeedEffect("catalog:", CatalogSpec.make({ written: "catalog:", name: O.none() }))
      yield* decoding.succeedEffect(
        "catalog:effect",
        CatalogSpec.make({ written: "catalog:effect", name: O.some("effect") })
      )
      yield* decoding.succeedEffect(
        "^22.1.0",
        VersionSpec.make({ written: "^22.1.0", lead: O.some("^"), version: "22.1.0" })
      )
      yield* decoding.succeedEffect(
        "4.1.7-beta.2",
        VersionSpec.make({ written: "4.1.7-beta.2", lead: O.none(), version: "4.1.7-beta.2" })
      )
      yield* decoding.succeedEffect(
        "file:../vendor/a.tgz",
        LocalSpec.make({ written: "file:../vendor/a.tgz", path: "../vendor/a.tgz" })
      )
      yield* decoding.succeedEffect("./vendor/b", LocalSpec.make({ written: "./vendor/b", path: "./vendor/b" }))
      yield* decoding.succeedEffect(
        "https://example.test/a.tgz",
        AddressSpec.make({ written: "https://example.test/a.tgz" })
      )
      yield* decoding.succeedEffect(">=1 <2", OtherSpec.make({ written: ">=1 <2" }))
      yield* decoding.succeedEffect("latest", OtherSpec.make({ written: "latest" }))
      yield* asserts
        .encoding()
        .succeedEffect(VersionSpec.make({ written: "~1.2.3", lead: O.some("~"), version: "1.2.3" }), "~1.2.3")
    })
  )

  it("is a union that generates only valid values", () => {
    new TestSchema.Asserts(DependencySpecParts).arbitrary().verifyGeneration()
  })
})

describe("a node's text value", () => {
  it("is read through its schema, and none where the node holds no text", () => {
    const literal: Node = { type: "Literal", start: 0, end: 3, value: "a" }
    const number: Node = { type: "Literal", start: 0, end: 1, value: 1 }
    const importOf: Node = { type: "ImportDeclaration", start: 0, end: 9, source: literal }
    expect(stringValueOf(literal)).toEqual(O.some("a"))
    assertNone(stringValueOf(number))
    expect(sourceOf(importOf)).toBe("a")
    expect(sourceOf(number)).toBe("")
  })
})
