/**
 * Proves the allowance's ten rules for its two commands, a call taken and a day closed, for every state and every
 * input: never more than forty calls in a UTC day, a day's count rising by one and a new day starting at one, a day
 * moving only forward, the organization kept, only its own organization and only an editor or an admin (a viewer for
 * the assistant's call) taking one, every call saying who asked and for what, a day closed with the count it held,
 * and a closing taking no call. It also says that some state lets the command record,
 * that no event is left to anything but the command, and that the code did what the prover read. Seconds, in `prove`.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Match from "effect/Match"
import type * as Path from "effect/Path"

import * as Prove from "@alchemy.run/domain/Prove"

import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"

/**
 * How many paths the prover follows through `TakeCall`: one more purpose a call is sent with adds paths. It was 34
 * before the first call of a later day closed one, and 43 with two purposes.
 */
const TAKE_CALL_PATHS = 56

/** How many paths the prover follows through `CloseDay`. */
const CLOSE_DAY_PATHS = 5

/** How a rule stands after its proof, in the report's own words. Only "proved" is a proof for every state and input. */
const standingOf = Match.type<Prove.Verdict>().pipe(
  Match.tagsExhaustive({
    Proved: () => "proved",
    Bounded: () => "proved for short lists only",
    Violated: () => "violated",
    Unconfirmed: () => "not proved",
    Misread: () => "read wrongly",
    NotTranslated: () => "not read",
    Unknown: () => "not decided"
  })
)

layer(NodeServices.layer)("Allowance", (it) => {
  it.effect(
    "its command keeps every rule, for every state and every input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Prove.ProveError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Prove.report(Allowance, {
        source: new URL("../src/Allowance/Allowance.aggregate.ts", import.meta.url)
      })
      const said = Prove.render(report)
      // Each rule, for each command, as one line: its standing and its name.
      const rules = A.flatMap([...report.invariants, ...report.transitions], (rule) =>
        A.map(rule.commands, (proof) => `${standingOf(proof.verdict)}  ${rule.name}  ${proof.command}`)
      )
      expect(rules, said).toEqual([
        "proved  NeverMoreThanFortyInADay  TakeCall",
        "proved  NeverMoreThanFortyInADay  CloseDay",
        "proved  WithinADayTheCountRisesByOne  TakeCall",
        "proved  WithinADayTheCountRisesByOne  CloseDay",
        "proved  ANewDayStartsAtOne  TakeCall",
        "proved  ANewDayStartsAtOne  CloseDay",
        "proved  ADayChangesOnlyForward  TakeCall",
        "proved  ADayChangesOnlyForward  CloseDay",
        "proved  AnAllowanceNeverChangesOrganization  TakeCall",
        "proved  AnAllowanceNeverChangesOrganization  CloseDay",
        "proved  OnlyItsOwnOrganizationTakesACall  TakeCall",
        "proved  OnlyItsOwnOrganizationTakesACall  CloseDay",
        "proved  AViewerTakesOnlyTheAssistantsCall  TakeCall",
        "proved  AViewerTakesOnlyTheAssistantsCall  CloseDay",
        "proved  EveryCallSaysWhoAndWhatFor  TakeCall",
        "proved  EveryCallSaysWhoAndWhatFor  CloseDay",
        "proved  AClosingRecordsTheDaysCount  TakeCall",
        "proved  AClosingRecordsTheDaysCount  CloseDay",
        "proved  ClosingADayTakesNoCall  TakeCall",
        "proved  ClosingADayTakesNoCall  CloseDay"
      ])
      // The starting state is one its schema and the invariant allow.
      expect(report.initial, said).toBe(true)
      expect(
        A.every(report.invariants, (rule) => rule.initial === true),
        said
      ).toBe(true)
      // The command leaves a state its schema allows, and some state lets it record.
      expect(
        A.map(report.commands, (command) => [command.command, standingOf(command.schema), command.accepted]),
        said
      ).toEqual([
        ["TakeCall", "proved", true],
        ["CloseDay", "proved", true]
      ])
      // Past 4,096 paths the prover proves nothing: a rule or a check that adds paths shows here first. Each count is
      // what the prover reports for the command; the take's grew when its first call of a later day began to close the
      // day before it, and the closing's is its one test of a counted, named, finished day.
      expect(
        A.map(report.commands, (command) => command.paths),
        said
      ).toEqual([TAKE_CALL_PATHS, CLOSE_DAY_PATHS])
      // `CallTaken` is recorded by `TakeCall` and `DayClosed` by both commands, so no event is left to a decision.
      expect(report.outside).toEqual([])
      // Every check of every schema is one the prover reads, and the code did what it read.
      expect(report.unread).toEqual([])
      expect(report.unkept).toEqual([])
      expect(report.agreement.differs, said).toEqual([])
    }),
    600_000
  )
})
