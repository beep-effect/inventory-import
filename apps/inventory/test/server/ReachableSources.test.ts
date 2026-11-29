/**
 * The walk that picks the production stylesheet's sources (scripts/reachable-sources.mjs) reads a package's exports as
 * Node does: an exact key, and a pattern key such as `@inventory/review`'s `"./fixtures/*"`, which the gallery imports
 * its fixtures through (docs/standards/imports.md, IM-6). The one thing not to break: a specifier the package does not
 * export stops the walk with its words, so the build fails on it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Str from "effect/String"

import { reachableSources } from "../../scripts/reachable-sources.mjs"

const at = (path: string) => new URL(`../../${path}`, import.meta.url).pathname
const web = at("src/web")
const review = at("../../packages/review")

describe("the stylesheet's sources", () => {
  it("follows a package's pattern export to the file its target names", () => {
    const reached = reachableSources({
      entry: at("src/web/pages/gallery/JobsReview.screen.tsx"),
      root: web,
      alias: web,
      packages: { "@inventory/review": review }
    })
    expect(reached.problem).toBeUndefined()
    expect(A.some(reached.files, Str.endsWith("packages/review/test/fixtures/jobs.ts"))).toBe(true)
  })

  it("stops on a specifier the package does not export, and says which", () => {
    const reached = reachableSources({
      entry: at("src/web/pages/gallery/JobsReview.screen.tsx"),
      root: web,
      alias: web,
      packages: { "@inventory/review": at("../../packages/foundation/ui-system/ui") }
    })
    expect(reached.problem).toMatch(/^"@inventory\/review\/[^"]+" is not an export of @inventory\/review$/)
  })
})
