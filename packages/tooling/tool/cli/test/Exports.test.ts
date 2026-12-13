import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import { ExportsFinding, exactExports } from "../src/commands/Laws/Exports.check.ts"
import { inTree, json, printed } from "./support/tree.ts"

const manifest = (exports: Record<string, unknown>) => json({ name: "@inventory/ui", exports })

describe("laws exports", () => {
  it.effect(
    "passes when every component and hook has one exact entry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/foundation/ui-system/ui/package.json": manifest({
            "./components/button": "./src/components/button.tsx",
            "./hooks/use-thing": "./src/hooks/use-thing.ts"
          }),
          "packages/foundation/ui-system/ui/src/components/button.tsx": "",
          "packages/foundation/ui-system/ui/src/hooks/use-thing.ts": ""
        },
        Effect.map(exactExports(), render(ExportsFinding.exportsSentence)),
        "packages/foundation/ui-system/ui"
      )
      expect(printed(report)).toEqual(["out: check-exports OK  @inventory/ui: 2 exact entries"])
      expect(report.failed).toBe(false)
    })
  )

  // The kit's house files take pattern keys: `laws pattern-keys` holds those, so this law refuses a wildcard only into the vendored folders.
  // decision: 2026-11-29-the-kits-house-files-get-pattern-keys-the-vendored-files-stay
  it.effect(
    "leaves a pattern key into the kit's house files to laws pattern-keys",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/foundation/ui-system/ui/package.json": manifest({
            "./components/button": "./src/components/button.tsx",
            "./*.component": "./src/*.component.tsx"
          }),
          "packages/foundation/ui-system/ui/src/components/button.tsx": ""
        },
        Effect.map(exactExports(), render(ExportsFinding.exportsSentence)),
        "packages/foundation/ui-system/ui"
      )
      expect(printed(report)).toEqual(["out: check-exports OK  @inventory/ui: 2 exact entries"])
    })
  )

  it.effect(
    "lets a null wildcard key deny internal/, which opens no file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/foundation/ui-system/ui/package.json": manifest({
            "./components/button": "./src/components/button.tsx",
            "./internal/*": null
          }),
          "packages/foundation/ui-system/ui/src/components/button.tsx": ""
        },
        Effect.map(exactExports(), render(ExportsFinding.exportsSentence)),
        "packages/foundation/ui-system/ui"
      )
      expect(printed(report)).toEqual(["out: check-exports OK  @inventory/ui: 2 exact entries"])
      expect(report.failed).toBe(false)
    })
  )

  it.effect(
    "names a wildcard, an entry with no file, and a file with no entry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/foundation/ui-system/ui/package.json": manifest({
            "./components/*": "./src/components/*.tsx",
            "./gone": "./src/gone.ts",
            "./odd": null
          }),
          "packages/foundation/ui-system/ui/src/components/nested/card.tsx": ""
        },
        Effect.map(exactExports(), render(ExportsFinding.exportsSentence)),
        "packages/foundation/ui-system/ui"
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        "err: check-exports FAIL  @inventory/ui",
        "err:   ./components/*: a wildcard export",
        "err:   ./gone: names no file",
        "err:   ./odd: names no file",
        "err:   src/components/nested/card.tsx: no export entry"
      ])
    })
  )
})
