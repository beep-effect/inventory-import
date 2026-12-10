/**
 * `orchestrator who`, `claim`, `renew`, `release` and `handover`: the one record of who holds the orchestrator role, on the ref
 * `roleRef` of `origin`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { SessionKey } from "../Pr/Provenance.schema.ts"
import {
  orchestratorClaim,
  orchestratorHandover,
  orchestratorRelease,
  orchestratorRenew,
  orchestratorWho
} from "./Orchestrator.task.ts"
import { roleSentence } from "./Role.rules.ts"
import { MachineName } from "./Role.schema.ts"

const say = emit(roleSentence)

/**
 * `orchestrator who`.
 *
 * @category programs
 */
export const orchestratorWhoCommand = Command.make("who", {}, () => Effect.flatMap(orchestratorWho(), say)).pipe(
  Command.withShortDescription("Who holds the orchestrator role now: the session, its thread and its machine"),
  Command.withDescription(
    "Read the role's record from `refs/beep/orchestrator` on origin and print who holds the orchestrator role: the session's title, its T3 thread, its harness session, its model, its machine and when its lease lapses; or that the record is empty, released or lapsed, and that any session may claim. A session reports to the thread this prints, never to one it remembers (goals/orchestrate). Writes nothing"
  ),
  example({ does: "Prints the holder and when its lease lapses" })
)

/**
 * `orchestrator claim`.
 *
 * @category programs
 */
export const orchestratorClaimCommand = Command.make("claim", {}, () => Effect.flatMap(orchestratorClaim, say)).pipe(
  Command.withShortDescription("Hold the orchestrator role, when the record is empty, released or lapsed"),
  Command.withDescription(
    "Claim the orchestrator role for this session, found as the provenance footer finds it. A claim wins on an empty record, a released one, or a lease that lapsed (no renewal for twice the sweep's interval, 60 minutes), and writes the next generation as one commit on the tip it read, pushed without force; it is refused with the holder's name otherwise, and refused when another session wrote first. The holder's own claim renews its lease"
  ),
  example({ does: "Takes the role, or names who holds it" })
)

/**
 * `orchestrator renew`.
 *
 * @category programs
 */
export const orchestratorRenewCommand = Command.make("renew", {}, () => Effect.flatMap(orchestratorRenew, say)).pipe(
  Command.withShortDescription("Renew the holder's lease; refused for any other session"),
  Command.withDescription(
    "Renew this session's lease on the orchestrator role, at each sweep. Refused, naming the holder, when this session does not hold the current generation: a holder whose lease lapsed and was claimed by another is fenced"
  ),
  example({ does: "Renews the lease for another 60 minutes" })
)

/**
 * `orchestrator release`.
 *
 * @category programs
 */
export const orchestratorReleaseCommand = Command.make("release", {}, () =>
  Effect.flatMap(orchestratorRelease, say)
).pipe(
  Command.withShortDescription("Let the orchestrator role go; refused for any session but the holder"),
  Command.withDescription(
    "Release the orchestrator role held by this session, so any session may claim the next generation at once. Refused, naming the holder, when this session does not hold the current generation"
  ),
  example({ does: "Lets the role go" })
)

/**
 * `orchestrator handover`.
 *
 * @category programs
 */
export const orchestratorHandoverCommand = Command.make(
  "handover",
  {
    to: Flag.String("to").pipe(Flag.withDescription("The T3 thread that takes the role"), Flag.withSchema(SessionKey)),
    machine: Flag.String("machine").pipe(
      Flag.withDescription("The machine that thread runs on, as uname -n prints it"),
      Flag.withSchema(MachineName),
      Flag.withDefault("unknown")
    )
  },
  (flags) => Effect.flatMap(orchestratorHandover({ thread: flags.to, machine: flags.machine }), say)
).pipe(
  Command.withShortDescription("Hand the orchestrator role to another thread; refused for any session but the holder"),
  Command.withDescription(
    "Write the thread named by --to as the holder of the next generation, in one commit on the tip read, with the sweep's interval unchanged and this session as its predecessor. The successor then runs `orchestrator claim`, which fills in its title, harness, model and machine and renews its lease; it has one whole lease to do so. Refused, naming the holder, when this session does not hold the current generation"
  ),
  example({ words: "--to <thread> --machine <machine>", does: "Hands the role to that thread" })
)

/**
 * The `orchestrator` group.
 *
 * @category programs
 */
export const orchestratorCommand = Command.make("orchestrator").pipe(
  Command.withDescription("The one record of who holds the orchestrator role, on a ref of origin"),
  example({ words: "--help", does: "Lists the orchestrator commands" }),
  Command.withSubcommands(
    A.make(
      orchestratorWhoCommand,
      orchestratorClaimCommand,
      orchestratorRenewCommand,
      orchestratorReleaseCommand,
      orchestratorHandoverCommand
    )
  )
)
