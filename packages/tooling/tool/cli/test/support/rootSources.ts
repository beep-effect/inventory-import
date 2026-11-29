/**
 * The files of other packages that the CLI's tests read from the repository itself, by their path from its root. The
 * CLI depends on none of these packages, so turbo knows of them only as inputs written for the CLI's test task in the
 * root's turbo.json; one left out there is a change the test exists to catch and turbo replays its cached pass
 * instead. `TurboCache.test.ts` holds each one there, so a test reads such a file only through this list.
 *
 * @packageDocumentation
 */

/** The app's stack: the plan guard's test reads the database's name and the model Worker's place in it. */
export const stackSource = "packages/infra/src/Inventory.stack.ts"

/** The model's Worker: the plan guard's test reads its name, the deploy test the wait its platform is given. */
export const modelWorkerSource = "apps/model/src/ModelWorker.main.ts"

/** The wait a deploy of the model's Worker allows its new views, which each deploy job must outlast. */
export const backfillWaitSource = "apps/model/src/BackfillWait.data.ts"

/** The workflows GitHub runs, which the deploy test reads by name. */
export const workflowsFolder = ".github/workflows"

/** Each of them, a file or a folder, as an input of the CLI's test task must cover it. */
export const rootSources = [
  { path: stackSource, folder: false },
  { path: modelWorkerSource, folder: false },
  { path: backfillWaitSource, folder: false },
  { path: workflowsFolder, folder: true }
] as const
