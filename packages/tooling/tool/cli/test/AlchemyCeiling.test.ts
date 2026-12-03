/**
 * The pure parts of `beep vendor alchemy ceiling`: which blocks of Alchemy a file imports, which file a package's
 * `exports` open for a module, whether a release's declarations hold each block (a name, a name inside a module, a
 * module), and the sentences said.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"

import {
  alchemyModule,
  blockWords,
  blocksIn,
  blocksOf,
  ceilingSentence,
  exportTarget,
  gapLine,
  gapsIn
} from "../src/commands/Alchemy/AlchemyCeiling.rules.ts"
import { AlchemyBlock, AlchemyRelease } from "../src/commands/Alchemy/AlchemyCeiling.schema.ts"

describe("alchemyModule", () => {
  it("names the package and the subpath of alchemy and @alchemy.run, and nothing else", () => {
    expect(alchemyModule("@alchemy.run/domain/Story")).toStrictEqual(
      O.some({ name: "@alchemy.run/domain", subpath: "./Story" })
    )
    expect(alchemyModule("alchemy")).toStrictEqual(O.some({ name: "alchemy", subpath: "." }))
    expect(alchemyModule("alchemy/State")).toStrictEqual(O.some({ name: "alchemy", subpath: "./State" }))
    expect(alchemyModule("effect/Schema")).toStrictEqual(O.none())
    expect(alchemyModule("alchemy-like")).toStrictEqual(O.none())
  })
})

describe("exportTarget", () => {
  const exports = {
    ".": { types: "./lib/index.d.ts", default: "./lib/index.js" },
    "./Cloudflare": { types: "./lib/Cloudflare/index.d.ts" },
    "./*": { types: "./lib/*.d.ts" },
    "./Prove/internal/*": null,
    "./old/*": "./lib/old/*.js"
  }

  it("opens an exact key first, then the pattern with the longest prefix", () => {
    expect(exportTarget(exports, ".")).toStrictEqual(O.some("lib/index.d.ts"))
    expect(exportTarget(exports, "./Cloudflare")).toStrictEqual(O.some("lib/Cloudflare/index.d.ts"))
    expect(exportTarget(exports, "./Story")).toStrictEqual(O.some("lib/Story.d.ts"))
    expect(exportTarget(exports, "./Saga/index")).toStrictEqual(O.some("lib/Saga/index.d.ts"))
  })

  it("is closed by null, and a .js target names its .d.ts", () => {
    expect(exportTarget(exports, "./Prove/internal/Run")).toStrictEqual(O.none())
    expect(exportTarget(exports, "./old/Thing")).toStrictEqual(O.some("lib/old/Thing.d.ts"))
  })

  it("opens only the root of a package whose exports are one file", () => {
    expect(exportTarget("./lib/index.js", ".")).toStrictEqual(O.some("lib/index.d.ts"))
    expect(exportTarget("./lib/index.js", "./Story")).toStrictEqual(O.none())
  })
})

describe("blocksIn", () => {
  it("reads named, default and namespace imports, re-exports and dynamic imports, of Alchemy only", () => {
    const lines = [
      'import * as Domain from "@alchemy.run/domain"',
      'import type * as Api from "@alchemy.run/domain/Api"',
      'import { probe, type Step as S } from "@alchemy.run/domain/Story"',
      'import Thing from "alchemy/Thing"',
      'import * as Schema from "effect/Schema"',
      'export { make } from "alchemy/Output"',
      'export * from "@alchemy.run/github"',
      "const a = Domain.Decision.make({})",
      "const b = Domain.View",
      "type C = Domain.Relation.Of<1>",
      "type D = Api.Handler",
      "const e = Domain[name]",
      "const f = Schema.String",
      'const g = () => import("alchemy/Lazy")'
    ]
    const source = A.join(lines, "\n")
    const words = A.map(blocksIn({ file: "a.ts", source }), blockWords)
    expect(A.sort(words, Order.String)).toStrictEqual([
      "@alchemy.run/domain",
      "@alchemy.run/domain Decision.make",
      "@alchemy.run/domain Relation.Of",
      "@alchemy.run/domain View",
      "@alchemy.run/domain/Api",
      "@alchemy.run/domain/Api Handler",
      "@alchemy.run/domain/Story Step",
      "@alchemy.run/domain/Story probe",
      "@alchemy.run/github",
      "alchemy/Lazy",
      "alchemy/Output make",
      "alchemy/Thing default"
    ])
  })

  it("reads nothing from a file that imports no Alchemy", () => {
    expect(blocksIn({ file: "a.ts", source: 'import * as O from "effect/Option"\nO.none()' })).toStrictEqual([])
  })
})

describe("blocksOf", () => {
  it("puts each block once, with the files that import it, in the order of its words", () => {
    const blocks = blocksOf([
      { file: "b.ts", reads: [{ module: "alchemy", path: ["Stage"] }] },
      {
        file: "a.ts",
        reads: [
          { module: "alchemy", path: ["Stage"] },
          { module: "@alchemy.run/domain", path: [] }
        ]
      }
    ])
    expect(A.map(blocks, (block) => [blockWords(block), block.files])).toStrictEqual([
      ["@alchemy.run/domain", ["a.ts"]],
      ["alchemy Stage", ["a.ts", "b.ts"]]
    ])
  })
})

describe("gapsIn", () => {
  const release = {
    release: AlchemyRelease.make({ name: "@alchemy.run/domain", version: "2.0.0-beta.88", from: "test" }),
    files: {
      "package.json":
        '{"name":"@alchemy.run/domain","exports":{".":{"types":"./lib/index.d.ts"},"./*":{"types":"./lib/*.d.ts"},"./internal":null}}',
      "lib/index.d.ts": A.join(
        [
          'export * as Decision from "./Decision.ts";',
          'export * from "./View.ts";',
          "export declare class Relation { static make: number }",
          "export declare namespace Relation { type Of<A> = A }"
        ],
        "\n"
      ),
      "lib/Decision.d.ts": "export declare const make: number;",
      "lib/View.d.ts": "export declare const View: number;",
      "lib/internal.d.ts": "export declare const hidden: number;"
    }
  }
  const block = (read: { readonly module: string; readonly path: ReadonlyArray<string> }) =>
    AlchemyBlock.make({ ...read, files: ["a.ts"] })

  it("holds a name, a name re-exported, a name inside a module, and a name of a class", () => {
    const blocks = [
      block({ module: "@alchemy.run/domain", path: [] }),
      block({ module: "@alchemy.run/domain", path: ["Decision", "make"] }),
      block({ module: "@alchemy.run/domain", path: ["View"] }),
      block({ module: "@alchemy.run/domain", path: ["Relation", "make"] }),
      block({ module: "@alchemy.run/domain/Decision", path: ["make"] })
    ]
    expect(gapsIn({ releases: [release], blocks })).toStrictEqual([])
  })

  it("names a missing name, a missing name inside a module, and a module the exports do not open", () => {
    const blocks = [
      block({ module: "@alchemy.run/domain", path: ["Verify"] }),
      block({ module: "@alchemy.run/domain", path: ["Decision", "evolve"] }),
      block({ module: "@alchemy.run/domain/Saga", path: [] }),
      block({ module: "@alchemy.run/domain/internal", path: ["hidden"] })
    ]
    const gaps = gapsIn({ releases: [release], blocks })
    expect(A.map(gaps, ({ missing, at }) => [missing, at])).toStrictEqual([
      ["no-name", "Verify"],
      ["no-name", "Decision.evolve"],
      ["no-module", "@alchemy.run/domain/Saga"],
      ["no-module", "@alchemy.run/domain/internal"]
    ])
    expect(A.map(gaps, gapLine)).toStrictEqual([
      "  not held: @alchemy.run/domain Verify: it has no Verify (a.ts)",
      "  not held: @alchemy.run/domain Decision.evolve: it has no Decision.evolve (a.ts)",
      "  not held: @alchemy.run/domain/Saga: its exports open no @alchemy.run/domain/Saga (a.ts)",
      "  not held: @alchemy.run/domain/internal hidden: its exports open no @alchemy.run/domain/internal (a.ts)"
    ])
  })

  it("does not judge a block whose package is not among the releases", () => {
    expect(gapsIn({ releases: [release], blocks: [block({ module: "alchemy", path: ["Stage"] })] })).toStrictEqual([])
  })
})

describe("ceilingSentence", () => {
  const releases = [AlchemyRelease.make({ name: "alchemy", version: "2.0.0-beta.88", from: "npm" })]

  it("says the way out is open when npm's newest releases hold every block, and the pin stays otherwise", () => {
    expect(ceilingSentence({ installed: false, releases, blocks: 3, gaps: 0 })).toBe(
      `npm's newest releases (alchemy 2.0.0-beta.88) hold all 3 blocks of Alchemy the code imports: the way out of the pin is open, as vendor/alchemy/README.md says ("The way out").`
    )
    expect(ceilingSentence({ installed: false, releases, blocks: 3, gaps: 1 })).toBe(
      "npm's newest releases (alchemy 2.0.0-beta.88) do not hold 1 of the 3 blocks of Alchemy the code imports; the pin stays."
    )
  })

  it("names a gap in the releases installed as the command's own mistake", () => {
    expect(ceilingSentence({ installed: true, releases, blocks: 3, gaps: 1 })).toBe(
      "The releases installed (alchemy 2.0.0-beta.88) do not hold 1 of the 3 blocks of Alchemy the code imports, though the code type-checks against them: the command misreads them."
    )
  })
})
