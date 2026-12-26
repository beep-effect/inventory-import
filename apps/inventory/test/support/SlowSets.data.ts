/**
 * The slow test runners and the coverage test share these lists without loading Vitest's Node configuration.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"

/**
 * Paths relative to the app, in the set each runs with. SlowSets.test.ts checks that every slow file occurs exactly
 * once.
 *
 * **Details**
 *
 * The sets carry the same work by the files' measured times, and `second` holds Stack, which shares its runner with
 * the live test.
 *
 * @category constants
 */
export const slowSets: R.ReadonlyRecord<"first" | "second" | "third" | "fourth", ReadonlyArray<string>> = {
  first: [
    "cli/test/AuthStoreCopy.slow.test.ts",
    "cli/test/PostgresAuthSchema.slow.test.ts",
    "test/server/AddressLimit.slow.test.ts",
    "test/server/AuthChecks.slow.test.ts",
    "test/server/AuthIndexes.slow.test.ts",
    "test/server/AuthSchema.slow.test.ts",
    "test/server/BrowserHandoff.slow.test.ts",
    "test/server/ConfirmRefusedAfterModel.slow.test.ts",
    "test/server/ConfirmRevision.slow.test.ts",
    "test/server/DemoMail.slow.test.ts",
    "test/server/DemoWorkspace.slow.test.ts",
    "test/server/ExpiredUploads.slow.test.ts",
    "test/server/HeldItems.slow.test.ts",
    "test/server/ItemPages.slow.test.ts",
    "test/server/ItemRowStore.slow.test.ts",
    "test/server/ItemSearch.slow.test.ts",
    "test/server/MemberStillIn.slow.test.ts",
    "test/server/OauthColumnChecks.slow.test.ts",
    "test/server/PeopleWritePath.slow.test.ts",
    "test/server/QueryPlans.slow.test.ts",
    "test/server/StagedTableHeld.slow.test.ts",
    "test/server/StorageRefused.slow.test.ts",
    "test/server/TeamChannelApi.slow.test.ts",
    "test/server/TeamChannelSetting.slow.test.ts",
    "test/server/Telemetry.slow.test.ts",
    "test/server/Tenancy.slow.test.ts",
    "test/server/TrialDeparture.slow.test.ts",
    "test/server/UploadOnTheModel.slow.test.ts",
    "test/server/WriteLimits.slow.test.ts"
  ],
  second: [
    "test/server/ActivityModelLines.slow.test.ts",
    "test/server/AuthReference.slow.test.ts",
    "test/server/ConfirmReplaceChanged.slow.test.ts",
    "test/server/ConfirmResult.slow.test.ts",
    "test/server/Correlation.slow.test.ts",
    "test/server/FailedWrites.slow.test.ts",
    "test/server/FoundingRoster.slow.test.ts",
    "test/server/ItemChecks.slow.test.ts",
    "test/server/OperatorRecovery.slow.test.ts",
    "test/server/People.slow.test.ts",
    "test/server/ReopenOverlap.slow.test.ts",
    "test/server/ScimLifecycle.slow.test.ts",
    "test/server/ScimPostgres.slow.test.ts",
    "test/server/SeedPeople.slow.test.ts",
    "test/server/StagePassword.slow.test.ts",
    "test/server/TrialGroups.slow.test.ts",
    "test/server/TrialMcp.slow.test.ts",
    "test/stack/Stack.slow.test.ts"
  ],
  third: [
    "cli/test/MigrateLedger.slow.test.ts",
    "test/server/Assistant.slow.test.ts",
    "test/server/ConfirmPlanStore.slow.test.ts",
    "test/server/CreatedAndFixed.slow.test.ts",
    "test/server/DraftRowsTwice.slow.test.ts",
    "test/server/DraftStore.slow.test.ts",
    "test/server/ItemQueries.slow.test.ts",
    "test/server/ItemRowChanged.slow.test.ts",
    "test/server/ItemRowsRebuilt.slow.test.ts",
    "test/server/MemberSocket.slow.test.ts",
    "test/server/NewestFirst.slow.test.ts",
    "test/server/RichSpans.slow.test.ts",
    "test/server/SafePress.slow.test.ts",
    "test/server/ScimUpgrade.slow.test.ts",
    "test/server/SignUp.slow.test.ts",
    "test/server/TakeBackStanding.slow.test.ts",
    "test/server/WhenLeft.slow.test.ts",
    "test/server/WorkerFaults.slow.test.ts"
  ],
  fourth: [
    "test/server/Auth.slow.test.ts",
    "test/server/BrowserSignOut.slow.test.ts",
    "test/server/ConfirmBehind.slow.test.ts",
    "test/server/ImportBatchStore.slow.test.ts",
    "test/server/ImportBatchesHosted.slow.test.ts",
    "test/server/ImportLists.slow.test.ts",
    "test/server/Imports.slow.test.ts",
    "test/server/LongReasons.slow.test.ts",
    "test/server/MigrationCommands.slow.test.ts",
    "test/server/MigrationsRehoused.slow.test.ts",
    "test/server/ModelFallback.slow.test.ts",
    "test/server/TakeBack.slow.test.ts",
    "test/server/TakeBackBatch.slow.test.ts",
    "test/server/TakeBackCutOff.slow.test.ts",
    "test/server/TakeBackOverlap.slow.test.ts",
    "test/server/TakeBackPreviewHosted.slow.test.ts",
    "test/server/TakeBackSeeded.slow.test.ts",
    "test/server/TrialOrganization.slow.test.ts"
  ]
}

/**
 * The files each set's run leaves out: those only the other sets name.
 *
 * **Gotchas**
 *
 * A file no set names is left out by none, so it runs with every set until it has one.
 *
 * @category constants
 */
export const leftOut: R.ReadonlyRecord<keyof typeof slowSets, ReadonlyArray<string>> = R.map(slowSets, (own) =>
  A.difference(A.flatten(R.values(slowSets)), own)
)
