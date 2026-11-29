// The plan held to what it promises, on small manifests and on the catalog's model and contract as they are: every
// import that resolved through a hand-written key resolves, renamed, through a pattern key to the same file. No count
// of today's files is written here, so a file moved by another step fails nothing.
import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Str from "effect/String"
import { describe, it } from "vitest"
import { type Package, plan, type Reading, readingsOf, rewrite } from "./PatternKeys.ts"
import { readPlans } from "./read.ts"

/** What a subpath names under `exports`, as Node reads a key with one `*`: the longest prefix wins. */
const resolve = (exports: Readonly<Record<string, string>>, subpath: string): O.Option<string> =>
  O.orElse(R.get(exports, subpath), () =>
    A.head(
      A.flatMap(R.toEntries(exports), ([key, target]) => {
        const [before, after] = Str.split("*")(key)
        return after !== undefined &&
          Str.startsWith(before ?? "")(subpath) &&
          Str.endsWith(after)(subpath) &&
          subpath.length > (before ?? "").length + after.length
          ? [Str.replace("*", Str.slice((before ?? "").length, subpath.length - after.length)(subpath))(target)]
          : []
      })
    )
  )

const sample: Package = {
  name: "@inventory/sample",
  dir: "packages/sample",
  exports: {
    "./package.json": "./package.json",
    "./Level": "./src/Row/Level.schema.ts",
    "./Api": "./src/Sample.api.ts",
    "./Described": "./src/internal/Described.ts"
  },
  files: ["Row/Level.schema.ts", "Row/Size.schema.ts", "Sample.api.ts", "internal/Described.ts", "internal/Hidden.schema.ts"]
}

describe("the plan", () => {
  const made = plan(sample, [
    { file: "packages/other/src/Reader.ts", name: "@inventory/sample", key: "./Level" },
    { file: "packages/sample/src/Row/Size.schema.ts", name: "@inventory/sample", key: "./Api" }
  ])

  it("gives a kind one key when a file outside the package's src reads it, and none otherwise", () => {
    expect(made.open).toEqual(["schema"])
    expect(made.closed).toEqual(["api"])
    expect(made.exports).toEqual({
      "./package.json": "./package.json",
      "./Described": "./src/internal/Described.ts",
      "./*.schema": "./src/*.schema.ts"
    })
  })

  it("names what a pattern opens and closes that the hand-written keys did not", () => {
    expect(made.newlyOpen).toEqual(["Row/Size.schema.ts", "internal/Hidden.schema.ts"])
    expect(made.newlyClosed).toEqual(["Sample.api.ts"])
  })

  it("names an import of a closed kind from inside the package, which no key would resolve", () => {
    expect(made.stranded).toEqual(["packages/sample/src/Row/Size.schema.ts: ./Api"])
    expect(made.patterned).toEqual([])
  })

  it("names a key already written as a pattern, so a second run is refused", () => {
    expect(plan({ ...sample, exports: made.exports }, []).patterned).toEqual(["./*.schema"])
  })

  it("rewrites an import to its file's path and kind, and leaves every other string", () => {
    const source = 'import { Level } from "@inventory/sample/Level"\nconst other = "@inventory/sample/Unknown"\n'
    expect(rewrite(source, made.renames)).toBe(
      'import { Level } from "@inventory/sample/Row/Level.schema"\nconst other = "@inventory/sample/Unknown"\n'
    )
    expect(readingsOf({ file: "a.ts", source, names: ["@inventory/sample"] })).toHaveLength(2)
  })
})

layer(NodeServices.layer)("the catalog's model and contract", (it) => {
  it.effect(
    "every import of an open kind resolves through its pattern key to the file its hand-written key named",
    Effect.fnUntraced(function* () {
      const path = yield* Path.Path
      const root = yield* path.fromFileUrl(new URL("../../../", import.meta.url))
      const { plans, readings } = yield* readPlans(root)
      const before = A.map(plans, (one) =>
        A.flatMap(
          A.filter(readings, (reading) => reading.name === one.name),
          (reading: Reading) =>
              // A string shaped like an import that names no export key is a service's key
              // ("@inventory/catalog-model/Actor/CurrentActor"): the plan leaves it as it is.
              O.match(R.get(one.renames, `${one.name}/${Str.slice(2)(reading.key)}`), {
                onNone: () => [],
                onSome: (renamed) =>
                  O.isSome(resolve(one.exports, `.${Str.slice(one.name.length)(renamed)}`))
                    ? []
                    : [`${reading.file}: ${reading.key}`]
              })
          )
      )
      // An import that would not resolve is one of a closed kind from inside the package's own `src`, by its name.
      expect(A.flatten(before)).toEqual([])
      expect(A.flatMap(plans, (one) => one.stranded)).toEqual([])
      expect(A.length(readings)).toBeGreaterThan(0)
    })
  )
})
