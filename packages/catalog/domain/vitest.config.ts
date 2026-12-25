import { defineConfig } from "vitest/config"

import { limits, modelProjects } from "../../../vitest.shared.ts"

// Four projects. "fast" is what `test` runs: the rules' tests and the model's stories. "prove" holds the files named
// `*.prove.test.ts`: the proofs of the import, the group, the row's starting state and the four decisions, run by
// `prove` as part of `bun run check`, where turbo replays them until the model's files or the pinned library change.
// "verify" holds `*.verify.test.ts`: the search of the whole model under Verify, run by the `verify` task, which only
// `bun run check:full` and CI's proofs job run. "explore" holds `*.explore.test.ts`: the nightly's longer search,
// every short sequence in one file and walks picked by the day in the other, run by the `explore` task, which only the
// nightly runs. A `*.slow.test.ts` file here would land in "fast".
export default defineConfig({
  test: {
    ...limits,
    fsModuleCachePath: "node_modules/.vitest-cache",
    projects: [...modelProjects(["prove", "verify", "explore"])]
  }
})
