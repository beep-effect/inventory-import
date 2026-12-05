/**
 * `build report` run through the app's command line (`Command.runWith`, read through `TestConsole`) on a small
 * visualizer file, for the cases step 2's proof compared (no filter, `index`, `zzzz`, `client.json` missing): chunks over 2 kB, largest first, each with its largest owners (a package,
 * a scoped package, a folder of the app), a filter on the chunk's name, and a file that is not there or not the
 * visualizer's data, each stopping with a sentence.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import { buildCommand } from "../src/commands/Build/Build.command.ts"
import { kb, ownerOf, treemapLine } from "../src/commands/Build/BundleReport.rules.ts"
import type { Tree } from "./support/folder.ts"
import { cliOf, ranIn } from "./support/folder.ts"

/** `inventory build report [filter]` on a folder holding `tree`. */
const report = (input: { readonly tree: Tree; readonly args: ReadonlyArray<string> }) =>
  ranIn({ tree: input.tree, run: cliOf(buildCommand)(["build", "report", ...input.args]) })

/** JSON text for the file the test writes. */
const json = (value: unknown): string => UnknownValue.FromJson.encodeUnknownResult(value).pipe(Result.getOrThrow)

const visualizer = json({
  nodeMetas: {
    a: {
      id: "/r/node_modules/effect/dist/Effect.js",
      moduleParts: { "assets/index.js": "p1", "assets/tiny.js": "p5" }
    },
    b: { id: "/r/node_modules/@tanstack/react-table/build/x.js", moduleParts: { "assets/index.js": "p2" } },
    c: {
      id: "/r/apps/inventory/src/web/Activity/ActivityPage.screen.tsx",
      moduleParts: { "assets/activity.js": "p3" }
    },
    d: { id: "\0vite/preload-helper", moduleParts: { "assets/activity.js": "p4" } }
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
    report({ tree, args: [] }).pipe(
      Effect.map((ran) => {
        expect(ran.out).toEqual([
          "assets/index.js  6.0 kB (brotli 1.5 kB): effect 4.0 kB, @tanstack/react-table 2.0 kB",
          "assets/activity.js  3.0 kB (brotli 0.7 kB): src/web/Activity 3.0 kB",
          treemapLine
        ])
      })
    )
  )

  it.effect("keeps only the chunks whose name holds the filter, and none when no name holds it", () =>
    Effect.all(
      [report({ tree, args: ["activity"] }), report({ tree, args: ["index"] }), report({ tree, args: ["zzzz"] })],
      { concurrency: 1 }
    ).pipe(
      Effect.map(([activity, index, none]) => {
        expect(activity.out).toEqual([
          "assets/activity.js  3.0 kB (brotli 0.7 kB): src/web/Activity 3.0 kB",
          treemapLine
        ])
        expect(index.out).toEqual([
          "assets/index.js  6.0 kB (brotli 1.5 kB): effect 4.0 kB, @tanstack/react-table 2.0 kB",
          treemapLine
        ])
        expect(none.out).toEqual([treemapLine])
        expect([activity.err, index.err, none.err]).toEqual([[], [], []])
      })
    )
  )

  it.effect("says how to make the file when it is not there, and names one that is not the visualizer's", () =>
    Effect.all([report({ tree: {}, args: [] }), report({ tree: { ".scratch/bundle/client.json": "{}" }, args: [] })], {
      concurrency: 1
    }).pipe(
      Effect.map(([missing, wrong]) => {
        const said = (result: typeof missing.result) => (Result.isFailure(result) ? result.failure.message : "")
        const message = said(missing.result)
        const [file] = Str.split(message, " could not be read: ")
        expect(file).toMatch(/^(?:~|\.\.?)[\\/]/)
        expect(file).toMatch(/[\\/]\.scratch[\\/]bundle[\\/]client\.json$/)
        expect(message).toBe(
          `${file} could not be read: NotFound: FileSystem.readFile (${file}). \`bun run build:report\` writes it with the build.`
        )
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
    expect(ownerOf("/r/apps/inventory/src/web/Activity/ActivityPage.screen.tsx")).toBe("src/web/Activity")
    expect(kb(2048)).toBe("2.0 kB")
  })
})
