/**
 * Check enrolled domains or enroll a package after its cases and mutation pass.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { Vitest } from "../Mutants/Vitest.service.ts"
import { checkVerification } from "./Verification.task.ts"

/**
 * The repository's domain verification command.
 *
 * @category programs
 */
export const checkVerificationCommand = Command.make(
  "verification",
  {
    base: Flag.String("base").pipe(Flag.withDescription("Run only packages affected since this commit"), Flag.optional),
    enroll: Flag.String("enroll").pipe(Flag.withDescription("Check and register a new workspace folder"), Flag.optional)
  },
  checkVerification
).pipe(
  Command.provide(Vitest.layer),
  Command.withShortDescription("Check behavior, refusal, recovery and mutation sensitivity in enrolled domains"),
  Command.withDescription(
    "Inventory verification/domains.json and each package's test/verification.json. Run the named invariant, refusal and recovery cases and require the package's planted fault to fail after a clean baseline. With --base, validate every declaration and run affected packages. With --enroll, check one new package before registering it."
  ),
  examples([
    { does: "Check all enrolled domains" },
    { words: "--base origin/main", does: "Check domains reached by this change" },
    { words: "--enroll packages/pricing/domain", does: "Add pricing after its tests detect the planted fault" }
  ])
)
