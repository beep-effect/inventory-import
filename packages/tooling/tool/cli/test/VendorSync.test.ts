import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { Manifest } from "../src/Repo.schema.ts"
import { Repo } from "../src/Repo.service.ts"
import { ExportsOnly, SourcePatch, VendorRecord } from "../src/commands/Vendor/Vendor.schema.ts"
import { entries, packages, sourcePatches, tests } from "../src/commands/Vendor/VendorSubset.data.ts"
import { cataloguedIn, vendorSync, vendoredSpec } from "../src/commands/Vendor/VendorSync.task.ts"
import { inTree, json, onMain } from "./support/tree.ts"

/**
 * An upstream that syncs: each package exports its entries from one plain `A.ts` in its source, has a LICENSE, and has each test
 * the subset names, holding the text each of that test's patches replaces.
 */
const upstreamTree = R.fromEntries(
  A.flatMap(packages, ({ name, dir }) => [
    [
      `${dir}/package.json`,
      json({
        name,
        version: "0.0.0",
        description: name,
        exports: R.fromEntries(
          A.map(
            A.filter(entries, Str.startsWith(`${name}/`)),
            (entry) => [`.${Str.slice(name.length)(entry)}`, "./src/A.ts"] as const
          )
        )
      })
    ],
    [`${dir}/src/A.ts`, "export const a = 1\n"],
    [`${dir}/LICENSE`, "MIT\n"],
    ...A.map(tests[name] ?? [], (test) => {
      const patched = A.filter(sourcePatches, (patch) => patch.pkg === name && patch.file === `test/${test}`)
      return [
        `${dir}/test/${test}`,
        A.join(
          A.map(patched, (patch) => patch.from),
          "\n"
        ) + "\n"
      ] as const
    })
  ])
)

/** Put one actual source patch in the fixture's selected upstream module. */
const upstreamPatched = ({
  dir,
  file
}: {
  readonly dir: string
  readonly file: string
}): R.ReadonlyRecord<string, string> => ({
  ...upstreamTree,
  [`${dir}/package.json`]: Str.replaceAll("./src/A.ts", `./${file}`)(upstreamTree[`${dir}/package.json`] ?? ""),
  [`${dir}/${file}`]: A.join(
    A.map(
      A.filter(sourcePatches, (patch) => patch.file === file && Str.startsWith("import ")(patch.from)),
      ({ from }) => from
    ),
    "\n"
  )
})

/** The schema package, from the root, and a file of this checkout by its path from the root. */
const schemaDir = "packages/foundation/modeling/schema"
const checkout: {
  (path: string): (repo: Repo["Service"]) => string
  (repo: Repo["Service"], path: string): string
} = dual(2, (repo: Repo["Service"], path: string): string => repo.resolve(import.meta.dirname, "../../../../..", path))

describe("vendor sync", () => {
  it.effect("keeps each file listed under local, its export and its local entry", () =>
    inTree(
      upstreamTree,
      Effect.gen(function* () {
        const upstream = yield* Repo
        yield* onMain()
        const record = yield* upstream.json(VendorRecord)(checkout(upstream, `${schemaDir}/vendor.json`))
        // Every local file but the run-count helper, which the sync writes itself: a local test is kept as a source is.
        const own = A.filter(record.local, (path) => path !== "test/support/fcRuns.ts")
        expect(own).toContain("src/Wire.schema.ts")
        const read = yield* Effect.forEach(
          ["vendor.json", "package.json", ...own],
          (file) =>
            Effect.map(upstream.text(checkout(upstream, `${schemaDir}/${file}`)), (text) => [file, text] as const),
          { concurrency: 1 }
        )
        const before = R.fromEntries(read)
        yield* inTree(
          R.fromEntries(A.map(R.toEntries(before), ([file, text]) => [`${schemaDir}/${file}`, text] as const)),
          Effect.gen(function* () {
            const repo = yield* Repo
            yield* vendorSync(upstream.root, O.none())
            const at = (file: string) => repo.join(repo.root, schemaDir, file)
            for (const file of own) {
              const text = yield* repo.text(at(file))
              expect(text).toBe(before[file])
            }
            const written = yield* repo.json(VendorRecord)(at("vendor.json"))
            expect(A.filter(written.local, (path) => path !== "test/support/fcRuns.ts")).toEqual(own)
            const manifest = yield* repo.json(Manifest)(at("package.json"))
            expect(manifest.scripts["docs:model"]).toBe("beep-cli docs model --package . --force --use-prepared-inputs")
            const exported = yield* repo.json(ExportsOnly)(at("package.json"))
            const wire = O.flatMap(exported.exports, (map) =>
              P.hasProperty(map, "./Wire") ? O.some(map["./Wire"]) : O.none()
            )
            expect(wire).toEqual(O.some("./src/Wire.schema.ts"))
          })
        )
      })
    )
  )

  it.effect("refuses a local file the copy would also write, before removing any file", () =>
    inTree(
      upstreamTree,
      Effect.gen(function* () {
        const upstream = yield* Repo
        yield* onMain()
        const local = json({
          source: { repository: "beep-effect", commit: "0", path: schemaDir, license: "MIT" },
          exports: {},
          files: [],
          local: ["src/A.ts"]
        })
        yield* inTree(
          {
            [`${schemaDir}/vendor.json`]: local,
            [`${schemaDir}/package.json`]: json({ name: "@beep/schema" }),
            [`${schemaDir}/src/A.ts`]: "mine\n"
          },
          Effect.gen(function* () {
            const repo = yield* Repo
            const refusal = yield* vendorSync(upstream.root, O.none()).pipe(Effect.flip)
            expect(refusal.message).toMatch(/^@beep\/schema src\/A\.ts is listed under local in vendor\.json/)
            const kept = yield* repo.text(repo.join(repo.root, schemaDir, "src/A.ts"))
            expect(kept).toBe("mine\n")
          })
        )
      })
    )
  )

  it.effect("refuses a newly reached dependency before removing any target source or test", () =>
    inTree(
      R.fromEntries(
        A.flatMap(packages, ({ name, dir }) => [
          [
            `${dir}/package.json`,
            json({
              name,
              version: "0.0.0",
              description: name,
              exports: R.fromEntries(
                A.map(
                  A.filter(entries, Str.startsWith(`${name}/`)),
                  (entry) => [`.${Str.slice(name.length)(entry)}`, "./src/A.ts"] as const
                )
              )
            })
          ],
          [`${dir}/src/A.ts`, 'export { unknown } from "@fixture/outside"\n']
        ])
      ),
      Effect.gen(function* () {
        const upstream = yield* Repo
        yield* onMain()
        const sentinels = R.fromEntries(
          A.flatMap(packages, ({ dir }) => [
            [`${dir}/src/sentinel.ts`, "source sentinel"],
            [`${dir}/test/sentinel.test.ts`, "test sentinel"]
          ])
        )
        yield* inTree(
          sentinels,
          Effect.gen(function* () {
            const repo = yield* Repo
            const refusal = yield* vendorSync(upstream.root, O.none()).pipe(Effect.flip)
            expect(refusal.message).toBe("the closure reaches @fixture/outside, which is not vendored")
            for (const [file, expected] of R.toEntries(sentinels)) {
              const text = yield* repo.text(repo.join(repo.root, file))
              expect(text).toBe(expected)
            }
          })
        )
      })
    )
  )

  it.effect.each([
    { target: "a local relative module", dir: schemaDir, file: "src/internal/email.ts", specifier: "./identity.ts" },
    {
      target: "an allowlisted export",
      dir: "packages/foundation/modeling/utils",
      file: "src/Number.ts",
      specifier: "@beep/utils/Defect"
    }
  ])("refuses a patch import of $target when the target is absent", ({ dir, file, specifier }) =>
    inTree(
      upstreamPatched({ dir, file }),
      Effect.gen(function* () {
        const upstream = yield* Repo
        yield* onMain()
        const sentinel = `${schemaDir}/src/sentinel.ts`
        yield* inTree(
          R.singleton(sentinel, "source sentinel"),
          Effect.gen(function* () {
            const repo = yield* Repo
            const refusal = yield* vendorSync(upstream.root, O.none()).pipe(Effect.flip)
            expect(refusal.message).toContain(`${file}: a patch introduces ${specifier}`)
            const source = yield* repo.text(repo.join(repo.root, sentinel))
            expect(source).toBe("source sentinel")
          })
        )
      })
    )
  )

  it("asks for a dependency of the root's catalog as `catalog:`, and for any other at its version", () => {
    const root = json({
      name: "root",
      catalog: { effect: "4.1.5", vitest: "^5.1.0" },
      devDependencies: { turbo: "2.11.11" }
    })
    expect(cataloguedIn(root)).toEqual(["effect", "vitest"])
    const asked = vendoredSpec(cataloguedIn(root))
    expect([asked("effect", "4.1.5"), asked("vitest", "^5.1.0"), asked("turbo", "2.11.11")]).toEqual([
      "catalog:",
      "catalog:",
      "2.11.11"
    ])
    expect(asked("@beep/types", "workspace:*")).toBe("workspace:*")
  })

  it("a root with no catalog changes nothing a vendored package asks for", () => {
    const root = json({ name: "root", devDependencies: { effect: "4.1.5" } })
    expect(cataloguedIn(root)).toEqual([])
    expect(vendoredSpec(cataloguedIn(root))("effect", "4.1.5")).toBe("4.1.5")
  })
})

describe("a file's patches", () => {
  const patch = (change: { readonly from: string; readonly to: string }) =>
    SourcePatch.make({ pkg: "@beep/schema", file: "src/A.ts", ...change, reason: "A test" })

  it("apply in order, a later one to the text an earlier one wrote", () => {
    const first = patch({ from: "import { A } from root", to: "import * as A from sub" })
    const second = patch({
      from: "import * as A from sub\n",
      to: "import * as A from sub\nimport * as S from schema\n"
    })
    expect(SourcePatch.applyAll("import { A } from root\nbody\n", [first, second])).toEqual(
      Result.succeed("import * as A from sub\nimport * as S from schema\nbody\n")
    )
  })

  it("fail with the first patch whose text is in neither upstream nor what the patches before it wrote", () => {
    const first = patch({ from: "one", to: "two" })
    const missing = patch({ from: "three", to: "four" })
    expect(SourcePatch.applyAll("one\n", [first, missing, patch({ from: "two", to: "five" })])).toEqual(
      Result.fail(missing)
    )
  })

  it.effect(
    "rebuild withLiteralKitStatics.ts from its upstream text, whose later patches replace what earlier ones wrote",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          const file = "src/SchemaUtils/withLiteralKitStatics.ts"
          const patches = A.filter(sourcePatches, (one) => one.pkg === "@beep/schema" && one.file === file)
          const vendored = yield* repo.text(checkout(repo, `${schemaDir}/${file}`))
          // The file without its provenance line, as vendor.json hashes it; undoing the patches last first gives upstream.
          const body = A.join(A.drop(Str.split("\n")(vendored), 1), "\n")
          const upstream = A.reduce(A.reverse(patches), body, (text, { from: replaced, to: written }) =>
            Str.replace(written, replaced)(text)
          )
          expect(A.some(patches, ({ from: replaced }) => !Str.includes(replaced)(upstream))).toBe(true)
          expect(SourcePatch.applyAll(upstream, patches)).toEqual(Result.succeed(body))
        })
      )
  )
})
