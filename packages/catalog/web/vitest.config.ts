import { configDefaults, defineConfig } from "vitest/config"

import { limits } from "../../../vitest.shared.ts"

// Three projects. "fast" is what `test` runs in `bun run check`. "fold" and "fold-second" are the seeded property
// that holds the review model to what the review region decides (`*.fold.test.ts`), in the two sets below. It takes
// minutes, so each set has its own turbo task, run by `bun run check:full` and CI's proofs job, and replayed until this
// package or what it reads changes. Each project keeps its own module cache because turbo can start them side by side.
// Only lockfile metadata is shared between the projects.
const folds = ["test/**/*.fold.test.ts"]

/**
 * The fold's files in two sets, so CI runs them on two runners: `first` is the `fold` task (`bun run fold`), `second`
 * the `fold:second` task (`bun run fold:second`). Each of the three long properties is walked in two files, half of its
 * cases in each, and a set has one half of each: files that run side by side share a runner's cores, and the longest of
 * them sets its time. The odd halves are a case shorter, so they are the ones beside the examples. A test of this
 * package fails on a fold file that is in neither set or in both, so a new one is given a set there, not lost.
 */
export const foldSets = {
  first: ["test/**/*ModelFold.fold.test.ts", "test/**/*OddCases.fold.test.ts"],
  second: ["test/**/*OnePerson.fold.test.ts", "test/**/*TwoPeople.fold.test.ts", "test/**/*Changed.fold.test.ts"]
} as const

export default defineConfig({
  test: {
    ...limits,
    fsModuleCachePath: "node_modules/.vitest-cache",
    projects: [
      {
        extends: true,
        test: {
          name: "fast",
          include: ["test/**/*.test.ts"],
          exclude: [...configDefaults.exclude, ...folds],
          fsModuleCachePath: "node_modules/.vitest-cache/fast"
        }
      },
      {
        extends: true,
        test: { name: "fold", include: [...foldSets.first], fsModuleCachePath: "node_modules/.vitest-cache/fold" }
      },
      {
        extends: true,
        test: {
          name: "fold-second",
          include: [...foldSets.second],
          fsModuleCachePath: "node_modules/.vitest-cache/fold-second"
        }
      }
    ]
  }
})
