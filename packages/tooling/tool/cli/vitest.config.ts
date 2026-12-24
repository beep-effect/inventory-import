import { configDefaults, defineConfig } from "vitest/config"

import { limits, slowTests } from "../../../../vitest.shared.ts"

/** The tests of the documentation's laws and commands: about two fifths of the fast tests' time, kept in one set. */
const documentation = "test/Doc*.test.ts"

/**
 * The fast tests in two sets of files, each its own project and its own turbo task, so CI runs them on two runners:
 * `first` (`bun run test`, the `test` task) holds the files whose names start with A to O, except those starting with
 * Doc, and the examples written from the doc blocks; `second` (`bun run test:second`, the `test:second` task) holds
 * those starting with Doc and with P to Z. The cut is by name, near the middle of the tests' time, imports included. A
 * test of this package fails on a fast test file of it that is in neither set or in both, so a file named outside
 * these letters is found there, not lost.
 */
export const testSets = {
  first: {
    include: ["test/{A,B,C,D,E,F,G,H,I,J,K,L,M,N,O}*.test.ts", "test/doc-examples/**/*.test.ts"],
    exclude: [documentation]
  },
  second: {
    include: [documentation, "test/{P,Q,R,S,T,U,V,W,X,Y,Z}*.test.ts"],
    exclude: []
  }
} as const

// Each project keeps its own module cache: turbo starts both sets side by side, and each would empty the other's
// folder (the shared Vitest configuration's `fastAndSlow` says why). The one above them holds only what vitest knows
// of the lockfile.
const project = (name: keyof typeof testSets) => ({
  extends: true,
  test: {
    name,
    include: [...testSets[name].include],
    exclude: [...configDefaults.exclude, ...slowTests, ...testSets[name].exclude],
    fsModuleCachePath: `node_modules/.vitest-cache/${name}`
  }
})

// Every test starts with no `LEDGER_BASE`: CI names one for the laws it runs on the real tree, and a test's own
// repository does not hold that commit, so the laws would refuse it there. "" reads as unset (the ledger reader),
// and a test that names a base stubs its own; `vi.unstubAllEnvs()` puts back this "", not the shell's value.
// `BEEP_CHECK_RECORD` is "0" so a check command a test runs, the binary included, records nothing in the host's file.
export default defineConfig({
  test: {
    env: { LEDGER_BASE: "", BEEP_CHECK_RECORD: "0" },
    ...limits,
    fsModuleCachePath: "node_modules/.vitest-cache",
    projects: [project("first"), project("second")]
  }
})
