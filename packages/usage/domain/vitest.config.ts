import * as A from "effect/Array"

import { defineConfig } from "vitest/config"

import { limits, modelProjects } from "../../../vitest.shared.ts"

// Three projects. "fast" is what `test` runs: the stories of the allowance and its view, the rule of what is left,
// and the Api tests in process. "prove" holds the files named `*.prove.test.ts`: the proof of the allowance, run by
// `prove` as part of `bun run check`, where turbo replays it until the model's files or the pinned library change.
// "verify" holds `*.verify.test.ts`: the search of the whole model under Verify, run by the `verify` task, which only
// `bun run check:full` and CI's proofs job run.
export default defineConfig({
  test: {
    ...limits,
    fsModuleCachePath: "node_modules/.vitest-cache",
    // Verify compares rewrite classes by identity. Use the same Node module cache as Alchemy's source loader.
    projects: A.map(modelProjects(["prove", "verify"]), (project) =>
      project.test?.name === "verify"
        ? {
            ...project,
            test: { ...project.test, server: { deps: { external: [/\/packages\/usage\/domain\/src\//] } } }
          }
        : project
    )
  }
})
