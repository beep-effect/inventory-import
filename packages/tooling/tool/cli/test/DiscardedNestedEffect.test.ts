/**
 * Replacing the success of a synchronous thunk leaves the atom write it returned unexecuted.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Line } from "../src/Report.schema.ts"
import { discardedNestedEffect } from "../src/commands/Laws/DiscardedNestedEffect.check.ts"
import { discardedNestedEffects } from "../src/commands/Laws/internal/discardedNestedEffect.ts"
import { inTree, json } from "./support/tree.ts"

/** Each run observes the same counter and registry before and after executing the write itself. */
const observe = Effect.fn("observe")(function* (
  replace: (
    nested: Effect.Effect<Effect.Effect<void, never, AtomRegistry.AtomRegistry>>
  ) => Effect.Effect<unknown, never, AtomRegistry.AtomRegistry>
): Effect.fn.Return<void, never, Scope.Scope> {
  const counter = Atom.make(0)
  const registry = AtomRegistry.make()
  yield* Effect.addFinalizer(() => Effect.sync(() => registry.dispose()))
  expect(registry.get(counter)).toBe(0)
  const nested = Effect.sync(() => Atom.set(counter, 1))
  yield* replace(nested).pipe(Effect.provideService(AtomRegistry.AtomRegistry, registry))
  expect(registry.get(counter)).toBe(0)
  yield* Atom.set(counter, 1).pipe(Effect.provideService(AtomRegistry.AtomRegistry, registry))
  expect(registry.get(counter)).toBe(1)
})

describe("discarded nested Effect", () => {
  it.effect("asVoid drops the write", () => observe(Effect.asVoid))
  it.effect("as drops the write", () => observe(Effect.as("done")))
})

const header = `import * as E from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"
import { pipe as flowThrough } from "effect/Function"
import { sync as defer, asVoid as drop, as as replace } from "effect/Effect"
const counter = Atom.make(0)
declare const service: { save(): E.Effect<number, Error> }
const save = () => service.save()
`

const discarded = [
  "E.sync(() => Atom.set(counter, 1)).pipe(E.asVoid)",
  "E.sync(save).pipe(E.as(1), E.asVoid)",
  "flowThrough(E.sync(save), E.asVoid)",
  "flowThrough(E.sync(() => E.log('lost')), E.as('done'))",
  "drop(defer(() => E.log('lost')))",
  "replace(defer(() => Atom.set(counter, 1)), 0)"
]

const kept = `declare const registry: import("effect/reactivity/AtomRegistry").AtomRegistry
const ordinary = E.sync(() => registry.set(counter, 1)).pipe(E.asVoid)
const stored = E.sync(save)
const indirect = stored.pipe(E.asVoid)
const flat = E.sync(save).pipe(E.flatten, E.asVoid)
const shadow = (E: { sync: typeof defer }) => drop(E.sync(save))
const fake = (drop: typeof E.asVoid) => drop(E.sync(save))
const otherPipe = (flowThrough: typeof E.as) => flowThrough(E.sync(save), E.asVoid)
const mixed = E.sync(() => Math.random() ? save() : 0).pipe(E.asVoid)
declare const unknownValue: () => unknown
const uncertain = E.as(E.sync(unknownValue), 1)
interface Effect { value: string }
declare const local: () => Effect
const namesake = E.asVoid(E.sync(local))
`

/** Resolve the fixture's imports from the same installation as the law. */
const inspect = Effect.fn("inspect")(function* (): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const repo = yield* Repo
  yield* repo.run("ln", [
    "-s",
    repo.resolve(import.meta.dirname, "../../../../../node_modules"),
    repo.join(repo.root, "node_modules")
  ])
  yield* repo.run("git", ["init", "-q"])
  return yield* discardedNestedEffect()
})

describe("no-discarded-nested-effect", () => {
  it.effect(
    "reports each direct discard once, at the sync expression",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const source =
        header +
        A.join(
          A.map(discarded, (expression, i) => `const lost${i} = ${expression}`),
          "\n"
        ) +
        "\n" +
        kept
      const lines = yield* inTree(
        {
          "packages/x/test/example.ts": source,
          "packages/x/generated/example.ts": source,
          "packages/ontology/src/Generated.data.ts": source,
          "vendor/example.ts": source,
          "packages/x/src/example.d.ts": source,
          ".gitignore": "node_modules\n",
          "packages/x/tsconfig.json": json({ include: ["src"] }),
          "packages/x/tsconfig.test.json": json({
            compilerOptions: { strict: true, module: "esnext", moduleResolution: "bundler" },
            include: ["test"]
          })
        },
        inspect()
      )
      expect(A.map(lines, (line) => line.to)).toEqual(A.map(discarded, () => "Err"))
      expect(lines[0]?.text).toContain("packages/x/test/example.ts:8:15-8:49 no-discarded-nested-effect")
      for (const [i, line] of lines.entries()) {
        expect(line.text).toContain(`example.ts:${i + 8}:`)
        expect(line.text).toContain("Compose the inner Effect")
      }
    })
  )

  it.effect(
    "checks namespace calls without named imports and accepts the repair",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const run = (body: string) =>
        inTree(
          {
            "apps/x/src/example.ts": `import * as Effect from "effect/Effect"
export const example = ${body}`,
            ".gitignore": "node_modules\n",
            "apps/x/tsconfig.json": json({
              compilerOptions: { strict: true, module: "esnext", moduleResolution: "bundler" },
              include: ["src"]
            })
          },
          inspect()
        )
      const defect = yield* run('Effect.sync(() => Effect.log("write")).pipe(Effect.as("ok"))')
      expect(defect[0]?.text).toContain("no-discarded-nested-effect")
      const repaired = yield* run('Effect.log("write").pipe(Effect.as("ok"))')
      expect(repaired[0]?.to).toBe("Out")
    })
  )

  it.effect(
    "a missing input fails analysis",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const failure = yield* inTree(
        {},
        Effect.flatMap(Repo, (repo) =>
          discardedNestedEffects({ root: repo.root, files: ["missing.ts"], projects: [] }).pipe(
            Effect.match({ onFailure: (error) => error.message, onSuccess: () => "unexpected success" })
          )
        )
      )
      expect(failure).toContain("missing.ts")
    })
  )
})
