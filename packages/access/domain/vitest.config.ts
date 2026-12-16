import { defineConfig } from "vitest/config"

import { limits, modelProjects } from "../../../vitest.shared.ts"

// Three projects. "fast" is what `test` runs: the handlers' tests, the stories of the people model and its Api and
// event tests. "prove" holds the files named `*.prove.test.ts`: the proofs of the four people decisions, run by `prove`
// as part of `bun run check`, where turbo replays them until the model's files or the pinned library change. "verify"
// holds `*.verify.test.ts`: the search of the whole access model under Verify, run by the `verify` task, which only
// `bun run check:full` and CI's proofs job run.
export default defineConfig({
  test: {
    ...limits,
    fsModuleCachePath: "node_modules/.vitest-cache",
    projects: [...modelProjects(["prove", "verify"])]
  }
})
