/**
 * A green test command alone cannot discharge an obligation. Both the named case and the mutation matter.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"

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

it.effect("identifies the package and the missing obligation or check before running tests", () =>
  inTree(
    tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      const path = repo.join(repo.root, requirements)
      yield* repo.write(path, json({ invariant: spec.invariant, refusal: spec.refusal, mutant: spec.mutant }))
      const missing = yield* Effect.flip(verify(scenario))
      expect(missing.message).toContain(pricing)
      expect(missing.message).toContain("recovery")
      yield* repo.write(path, json(spec))
      yield* repo.remove(repo.join(repo.root, spec.invariant.test))
      const removed = yield* Effect.flip(verify(scenario))
      expect(removed.message).toContain(`${pricing} invariant: restore ${spec.invariant.test}`)
    })
  )
)

it.effect("rejects a skipped case on a green run and refuses a mutant that survives a clean baseline", () =>
  inTree(
    tree,
    Effect.gen(function* () {
      const skipped = yield* Effect.flip(verify({ ...scenario, skipRefusal: true }))
      expect(skipped.message).toContain(spec.refusal.title)
      const missed = yield* Effect.flip(verify({ ...scenario, detects: false }))
      expect(missed.message).toContain("mutant drop-price")
      expect(missed.message).toContain("held by neither")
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
        const result = yield* Effect.flip(verify({ ...duplicate, skipRefusal }))
        expect(result.message).toContain(`${pricing} refusal: give "${spec.refusal.title}" a unique title`)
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
        const changed = yield* Effect.flip(verify(selected))
        expect(changed.message).toContain(spec.refusal.title)
        yield* repo.remove(file)
      }
    })
  )
)

it.effect("a lint setting selects no domain, while a test setting and an unlisted root file select every one", () =>
  inGitTree(
    tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      const selected = { ...scenario, base: O.some("main"), skipRefusal: true }
      const lint = repo.join(repo.root, ".oxlintrc.json")
      yield* repo.write(lint, "{}")
      yield* verify(selected)
      yield* repo.remove(lint)
      for (const path of ["vitest.shared.ts", "unlisted.config.ts"]) {
        const file = repo.join(repo.root, path)
        yield* repo.write(file, "changed")
        const changed = yield* Effect.flip(verify(selected))
        expect(changed.message).toContain(spec.refusal.title)
        yield* repo.remove(file)
      }
    })
  )
)

it.effect("a pull request cannot hide a domain by removing its enrollment", () =>
  inGitTree(
    R.set(tree, registry, json([pricing, "packages/older/domain"])),
    Effect.gen(function* () {
      const repo = yield* Repo
      yield* repo.write(repo.join(repo.root, registry), json([pricing]))
      const missing = yield* Effect.flip(verify({ ...scenario, base: O.some("main") }))
      expect(missing.message).toContain("restore enrolled packages: packages/older/domain")
    })
  )
)
