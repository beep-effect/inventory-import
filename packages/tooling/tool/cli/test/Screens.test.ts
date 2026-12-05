import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import { screens, ScreensFinding } from "../src/commands/Laws/Screens.check.ts"
import { inTree, json, printed } from "./support/tree.ts"

type ScreenTree = {
  readonly "apps/inventory/package.json": string
  readonly "apps/inventory/src/web/index.css": string
  readonly "apps/inventory/vite.config.ts": string
  readonly "packages/foundation/ui-system/ui/package.json": string
  readonly "packages/foundation/ui-system/ui/src/Button.tsx": string
  readonly "packages/kernel/package.json": string
  readonly "packages/kernel/src/Ids.ts": string
}

const tree: {
  (vite: string): (css: string) => ScreenTree
  (css: string, vite: string): ScreenTree
} = dual(2, (css: string, vite: string): ScreenTree => ({
  "apps/inventory/package.json": json({
    name: "@x/app",
    dependencies: { "@x/ui": "workspace:*", "@x/kernel": "workspace:*" }
  }),
  "apps/inventory/src/web/index.css": css,
  "apps/inventory/vite.config.ts": vite,
  "packages/foundation/ui-system/ui/package.json": json({ name: "@x/ui" }),
  "packages/foundation/ui-system/ui/src/Button.tsx": "",
  "packages/kernel/package.json": json({ name: "@x/kernel" }),
  "packages/kernel/src/Ids.ts": ""
}))

const css = '@source "./";\n@source "../../../../packages/foundation/ui-system/ui/src";\n'
const vite =
  'const screenPackages = {\n  "@x/ui": fileURLToPath(new URL("../../packages/foundation/ui-system/ui", import.meta.url))\n}\n'

describe("laws screens", () => {
  it.effect(
    "passes when every package with screens is in both lists",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(tree(css, vite), Effect.map(screens(), render(ScreensFinding.screensSentence)))
      expect(printed(report)).toEqual(["out: check-screens OK  1 packages with screens, each in both lists: @x/ui"])
    })
  )

  it.effect(
    "names a package missing from each list, and an entry or a source that names nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        tree(
          '@source "../../../../packages/gone/src";\n',
          'const screenPackages = {\n  "@x/ghost": fileURLToPath(new URL("../../packages/ghost", import.meta.url))\n}\n'
        ),
        Effect.map(screens(), render(ScreensFinding.screensSentence))
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        "err: check-screens FAIL",
        'err:   @x/ui has screens (packages/foundation/ui-system/ui/src) and no `@source` line in apps/inventory/src/web/index.css: add @source "../../../../packages/foundation/ui-system/ui/src";',
        "err:   @x/ui has screens and is not in `screenPackages` in apps/inventory/vite.config.ts with its folder (packages/foundation/ui-system/ui): the production stylesheet would lack its classes",
        "err:   screenPackages names @x/ghost at packages/ghost, which is no package",
        "err:   index.css names the source packages/gone/src, which does not exist"
      ])
    })
  )

  it.effect(
    "says so when the build file has no list to read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        tree(css, "export default {}\n"),
        Effect.map(screens(), render(ScreensFinding.screensSentence))
      )
      expect(A.take(printed(report), 2)).toEqual([
        "err: check-screens FAIL",
        "err:   apps/inventory/vite.config.ts has no `const screenPackages = { ... }` to read"
      ])
    })
  )
})
