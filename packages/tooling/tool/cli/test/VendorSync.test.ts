import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { Repo } from "../src/Repo.service.ts"
import { entries, packages } from "../src/commands/Vendor/VendorSubset.data.ts"
import { cataloguedIn, vendorSync, vendoredSpec } from "../src/commands/Vendor/VendorSync.task.ts"
import { inTree, json, onMain } from "./support/tree.ts"

describe("vendor sync", () => {
  it.effect("refuses a newly reached dependency before removing any target source or test", () =>
    inTree(
      R.fromEntries(
        A.flatMap(packages, ({ name, dir }) => [
          [
            `${dir}/package.json`,
            json({
              name,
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
