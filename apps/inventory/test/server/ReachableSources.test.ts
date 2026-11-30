/**
 * The walk that picks the production stylesheet's sources (src/build/ReachableSources.service.ts) reads a package's
 * exports as Node does: an exact key, and a pattern key such as `@inventory/review`'s `"./fixtures/*"`, which the
 * gallery imports its fixtures through (docs/standards/imports.md, IM-6). The one thing not to break: an import that
 * leads nowhere, a specifier the package does not export or a local file that is not there, stops the walk with its
 * words, so the build fails on it.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type { PlatformError } from "effect/PlatformError"
import type { Scope } from "effect/Scope"
import * as Str from "effect/String"

import type { Walk } from "../../src/build/ReachableSources.service.ts"
import { ReachableSources, SourcesUnreachable } from "../../src/build/ReachableSources.service.ts"

const at = (path: string) => new URL(`../../${path}`, import.meta.url).pathname
const web = at("src/web")
const review = at("../../packages/review")

const walked = (walk: Walk) => Effect.flatMap(ReachableSources, (sources) => sources.reachable(walk))

layer(Layer.provideMerge(ReachableSources.layer, NodeServices.layer))("the stylesheet's sources", (it) => {
  it.effect("follows a package's pattern export to the file its target names", () =>
    walked({
      entry: at("src/web/pages/gallery/JobsReview.screen.tsx"),
      root: web,
      alias: web,
      packages: { "@inventory/review": review },
      except: []
    }).pipe(
      Effect.map((files) => {
        expect(A.some(files, Str.endsWith("packages/review/test/fixtures/jobs.ts"))).toBe(true)
      })
    )
  )

  it.effect("stops on a specifier the package does not export, and says which", () =>
    walked({
      entry: at("src/web/pages/gallery/JobsReview.screen.tsx"),
      root: web,
      alias: web,
      packages: { "@inventory/review": at("../../packages/foundation/ui-system/ui") },
      except: []
    }).pipe(
      Effect.flip,
      Effect.map((unreachable) => {
        expect(unreachable.message).toMatch(/^"@inventory\/review\/[^"]+" is not an export of @inventory\/review$/)
      })
    )
  )

  it.effect(
    "stops on a local file that is not there, naming the file that imports it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      readonly string[] | PlatformError,
      Scope | FileSystem.FileSystem | Path.Path | ReachableSources
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-sources-" })
      yield* fs.writeFileString(path.join(root, "main.tsx"), 'import { a } from "./a"\nimport "./style.css"\n')
      yield* fs.writeFileString(path.join(root, "a.tsx"), 'export const a = 1\nconst later = () => import("./gone")\n')
      const unreachable = yield* Effect.flip(
        walked({ entry: path.join(root, "main.tsx"), root, alias: root, packages: {}, except: [] })
      )
      expect(unreachable).toEqual(SourcesUnreachable.make({ message: 'a.tsx imports "./gone", which was not found' }))
    })
  )
})

describe("the stylesheet's sources, on the app", () => {
  it("is a service the build provides itself", () => {
    expect(ReachableSources.key).toBe("@inventory/app/build/ReachableSources.service/ReachableSources")
  })
})
