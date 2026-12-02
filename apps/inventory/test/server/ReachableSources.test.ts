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
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type { PlatformError } from "effect/PlatformError"
import type { Scope } from "effect/Scope"
import * as Str from "effect/String"

import { ReachableSources, SourcesUnreachable, Walk } from "../../src/build/ReachableSources.service.ts"

const at = (path: string) => new URL(`../../${path}`, import.meta.url).pathname
const web = at("src/web")
const review = at("../../packages/review")

const walked = (walk: Walk.Encoded) => Effect.flatMap(ReachableSources, (sources) => sources.reachable(Walk.make(walk)))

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
      // A package of exact keys only: a pattern key such as `./*.rules` would take the specifier and miss the file.
      packages: { "@inventory/review": at("../../packages/foundation/modeling/csv") },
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

  it.effect(
    "leaves out a development-only page and what only it imports",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SourcesUnreachable | PlatformError,
      Scope | FileSystem.FileSystem | Path.Path | ReachableSources
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-sources-" })
      yield* fs.writeFileString(path.join(root, "main.tsx"), 'import { a } from "./a"\nimport { dev } from "./dev"\n')
      yield* fs.writeFileString(path.join(root, "a.tsx"), "export const a = 1\n")
      yield* fs.writeFileString(path.join(root, "dev.tsx"), 'export { only as dev } from "./only-dev"\n')
      yield* fs.writeFileString(path.join(root, "only-dev.tsx"), "export const only = 1\n")
      const files = yield* walked({
        entry: path.join(root, "main.tsx"),
        root,
        alias: root,
        packages: {},
        except: [path.join(root, "dev.tsx")]
      })
      expect(A.map(files, (file) => path.relative(root, file))).toEqual(["a.tsx", "main.tsx"])
    })
  )

  it.effect(
    "follows the pattern key with the longest part before its star",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SourcesUnreachable | PlatformError,
      Scope | FileSystem.FileSystem | Path.Path | ReachableSources
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-sources-" })
      const app = path.join(root, "app")
      const pkg = path.join(root, "pkg")
      yield* fs.makeDirectory(app)
      yield* fs.makeDirectory(path.join(pkg, "everything"), { recursive: true })
      yield* fs.makeDirectory(path.join(pkg, "fixtures"), { recursive: true })
      yield* fs.writeFileString(
        path.join(pkg, "package.json"),
        '{"exports":{"./*":"./everything/*.ts","./fixtures/*":"./fixtures/*.ts"}}'
      )
      yield* fs.writeFileString(path.join(pkg, "fixtures", "x.ts"), "export const x = 1\n")
      yield* fs.writeFileString(path.join(app, "main.tsx"), 'import { x } from "pkg/fixtures/x"\n')
      const files = yield* walked({
        entry: path.join(app, "main.tsx"),
        root: app,
        alias: app,
        packages: { pkg },
        except: []
      })
      expect(A.map(files, (file) => path.relative(root, file))).toEqual(["app/main.tsx", "pkg/fixtures/x.ts"])
    })
  )
})
