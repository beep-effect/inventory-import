/**
 * `build report` on a small visualizer file: chunks over 2 kB, largest first, each with its largest owners (a package,
 * a scoped package, a folder of the app), a filter on the chunk's name, and a file that is not there or not the
 * visualizer's data, each stopping with a sentence.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { kb, ownerOf, treemapLine } from "../src/commands/Build/BundleReport.rules.ts"
import { report } from "../src/commands/Build/Report.command.ts"
import { inFolder } from "./support/folder.ts"

/** JSON text for the file the test writes. */
const json = (value: unknown): string =>
  S.encodeUnknownResult(S.fromJsonString(S.Unknown))(value).pipe(Result.getOrThrow)

const visualizer = json({
  nodeMetas: {
    a: {
      id: "/r/node_modules/effect/dist/Effect.js",
      moduleParts: { "assets/index.js": "p1", "assets/tiny.js": "p5" }
    },
    b: { id: "/r/node_modules/@tanstack/react-table/build/x.js", moduleParts: { "assets/index.js": "p2" } },
    c: { id: "/r/apps/inventory/src/web/pages/Items.screen.tsx", moduleParts: { "assets/items.js": "p3" } },
    d: { id: "\0vite/preload-helper", moduleParts: { "assets/items.js": "p4" } }
  },
  nodeParts: {
    p1: { renderedLength: 4096, brotliLength: 1024 },
    p2: { renderedLength: 2048, brotliLength: 512 },
    p3: { renderedLength: 3072, brotliLength: 700 },
    p4: { renderedLength: 0, brotliLength: 0 },
    p5: { renderedLength: 100, brotliLength: 50 }
  }
})

const tree = { ".scratch/bundle/client.json": visualizer }

describe("build report", () => {
  it.effect("lists the chunks over 2 kB, largest first, each with its owners, then the treemap", () =>
    inFolder({ tree, command: report({ filter: "" }) }).pipe(
      Effect.map((ran) => {
        expect(ran.out).toEqual([
          "assets/index.js  6.0 kB (brotli 1.5 kB): effect 4.0 kB, @tanstack/react-table 2.0 kB",
          "assets/items.js  3.0 kB (brotli 0.7 kB): src/web/pages 3.0 kB",
          treemapLine
        ])
      })
    )
  )

  it.effect("keeps only the chunks whose name holds the filter", () =>
    inFolder({ tree, command: report({ filter: "items" }) }).pipe(
      Effect.map((ran) => {
        expect(ran.out).toEqual(["assets/items.js  3.0 kB (brotli 0.7 kB): src/web/pages 3.0 kB", treemapLine])
      })
    )
  )

  it.effect("says how to make the file when it is not there, and names one that is not the visualizer's", () =>
    Effect.all(
      [
        inFolder({ tree: {}, command: report({ filter: "" }) }),
        inFolder({ tree: { ".scratch/bundle/client.json": "{}" }, command: report({ filter: "" }) })
      ],
      { concurrency: 1 }
    ).pipe(
      Effect.map(([missing, wrong]) => {
        const said = (result: typeof missing.result) => (Result.isFailure(result) ? result.failure.message : "")
        expect(Str.endsWith("`bun run build:report` writes it with the build.")(said(missing.result))).toBe(true)
        expect(Str.startsWith(".scratch/bundle/client.json is not the visualizer's data")(said(wrong.result))).toBe(
          true
        )
      })
    )
  )
})

describe("build report's owners", () => {
  it("names a package, a scoped package, and a folder of the app", () => {
    expect(ownerOf("/r/node_modules/.bun/effect@4/node_modules/effect/dist/a.js")).toBe("effect")
    expect(ownerOf("/r/node_modules/@tanstack/react-table/build/index.js")).toBe("@tanstack/react-table")
    expect(ownerOf("/r/apps/inventory/src/web/pages/Items.screen.tsx")).toBe("src/web/pages")
    expect(kb(2048)).toBe("2.0 kB")
  })
})
