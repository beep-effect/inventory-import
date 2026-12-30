import { configDefaults, defineConfig } from "vitest/config"

import { limits, sharedModules, slowTests } from "../../../../vitest.shared.ts"

/** The tests of the documentation's laws and commands: about two fifths of the fast tests' time, kept in one set. */
const documentation = "test/Doc*.test.ts"

/** The tests whose names start with Pr and Re, which run with the first set so that the first two take as long. */
const ofTheFirst = "test/{Pr,Re}*.test.ts"

/** The test of the CLI's start against a budget of processor time, which grows with what else the cores are doing. */
const startUp = "test/Startup.test.ts"

/** The tests of the guard over a check's processes, which run with the short set. */
const runGuard = "test/RunGuard*.test.ts"

/**
 * The fast tests in three sets of files, each its own project and its own turbo task, so CI can start them apart:
 * `first` (`bun run test`, the `test` task) holds the files whose names start with A to O, except those of the other
 * two sets, those starting with Pr and Re, and the examples written from the doc blocks; `second`
 * (`bun run test:second`, the `test:second` task) holds those starting with Doc and with P to Z, except those starting
 * with Pr, Re and RunGuard; `third` (`bun run test:third`, the `test:third` task) holds those starting with B, G, H and
 * RunGuard. The `test:second` task then runs `startup`, the start-up test, once every other file has ended: beside two
 * more test workers a start used twice the processor time it uses alone. The cut is by name: the first two sets take
 * about the same time, imports included, and the third is short enough to share a runner. A test of this package fails
 * on a fast test file of it that is in no set or in two, so a file named outside these letters is found there, not
 * lost.
 */
export const testSets = {
  first: {
    include: ["test/{A,C,D,E,F,I,J,K,L,M,N,O}*.test.ts", ofTheFirst, "test/doc-examples/**/*.test.ts"],
    exclude: [documentation]
  },
  second: {
    include: [documentation, "test/{P,Q,R,S,T,U,V,W,X,Y,Z}*.test.ts"],
    exclude: [ofTheFirst, runGuard, startUp]
  },
  third: {
    include: ["test/{B,G,H}*.test.ts", runGuard],
    exclude: []
  },
  startup: {
    include: [startUp],
    exclude: []
  }
} as const

// Each project keeps its own module cache: turbo starts the sets side by side, and each would empty another's
// folder (the shared Vitest configuration's `fastAndSlow` says why). The one above them holds only what vitest knows
// of the lockfile.
const project = (name: keyof typeof testSets) => ({
  extends: true,
  test: {
    name,
    include: [...testSets[name].include],
    exclude: [...configDefaults.exclude, ...slowTests, ...testSets[name].exclude],
    // Vitest runs the projects of a later group once those of an earlier one have ended.
    sequence: { groupOrder: name === "startup" ? 1 : 0 },
    // The three sets share their modules between files. The start-up test is one file, with nothing to share.
    ...(name === "startup" ? {} : sharedModules),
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
    projects: [project("first"), project("second"), project("third"), project("startup")]
  }
})
