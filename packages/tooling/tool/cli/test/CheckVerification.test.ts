/**
 * A green test command alone cannot discharge an obligation. Both the named case and the mutation matter.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { inGitTree, inTree, json } from "./support/tree.ts"
import { evidence, pricing, registry, requirements, scenario, spec, verify } from "./support/verification.ts"

const tree = {
  ...evidence,
  [registry]: json([pricing]),
  [`${pricing}/package.json`]: json({
    name: "@inventory/pricing-domain",
    scripts: { test: "vitest run" },
    dependencies: { "@beep/money": "workspace:*" }
  }),
  "packages/money/package.json": json({ name: "@beep/money" }),
  "packages/other/package.json": json({ name: "@beep/other" }),
  "packages/tooling/tool/cli/package.json": json({ name: "@beep/repo-cli" })
}

const message = (result: Result.Result<void, RepoError>) =>
  Result.match(result, {
    onSuccess: () => "passed",
    onFailure: (cause) => cause.message
  })

it.effect("identifies the package and the missing obligation or check before running tests", () =>
  inTree(
    tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      const path = repo.join(repo.root, requirements)
      yield* repo.write(path, json({ invariant: spec.invariant, refusal: spec.refusal, mutant: spec.mutant }))
      const missing = message(yield* Effect.result(verify(scenario)))
      expect(missing).toContain(pricing)
      expect(missing).toContain("recovery")
      yield* repo.write(path, json(spec))
      yield* repo.remove(repo.join(repo.root, spec.invariant.test))
      expect(message(yield* Effect.result(verify(scenario)))).toContain(
        `${pricing} invariant: restore ${spec.invariant.test}`
      )
    })
  )
)

it.effect("rejects a skipped case on a green run and refuses a mutant that survives a clean baseline", () =>
  inTree(
    tree,
    Effect.gen(function* () {
      expect(message(yield* Effect.result(verify({ ...scenario, skipRefusal: true })))).toContain(spec.refusal.title)
      const missed = message(yield* Effect.result(verify({ ...scenario, detects: false })))
      expect(missed).toContain("mutant drop-price")
      expect(missed).toContain("held by neither")
      yield* verify(scenario)
    })
  )
)

it.effect("a passing test with the same title cannot stand in for a skipped refusal", () =>
  inTree(
    tree,
    Effect.gen(function* () {
      const duplicate = { ...scenario, duplicateTitle: true }
      for (const skipRefusal of [true, false]) {
        const result = yield* Effect.result(verify({ ...duplicate, skipRefusal }))
        expect(message(result)).toContain(`${pricing} refusal: give "${spec.refusal.title}" a unique title`)
      }
    })
  )
)

it.effect("CI skips unrelated work and selects a transitive input, a test and the checker itself", () =>
  inGitTree(
    tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      const selected = { ...scenario, base: O.some("main"), skipRefusal: true }
      yield* repo.write(repo.join(repo.root, "packages/other/Other.ts"), "export const other = true")
      yield* verify(selected)
      for (const path of ["packages/money/Money.ts", "packages/tooling/tool/cli/Check.ts", spec.recovery.test]) {
        const file = repo.join(repo.root, path)
        yield* repo.write(file, "changed")
        expect(message(yield* Effect.result(verify(selected)))).toContain(spec.refusal.title)
        yield* repo.remove(file)
      }
    })
  )
)

it.effect("a pull request cannot hide a domain by removing its enrollment", () =>
  inGitTree(
    { ...tree, [registry]: json([pricing, "packages/older/domain"]) },
    Effect.gen(function* () {
      const repo = yield* Repo
      yield* repo.write(repo.join(repo.root, registry), json([pricing]))
      expect(message(yield* Effect.result(verify({ ...scenario, base: O.some("main") })))).toContain(
        "restore enrolled packages: packages/older/domain"
      )
    })
  )
)
