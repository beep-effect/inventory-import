/**
 * The whole model under Verify: every proof again, then a search of every sequence of up to three commands through
 * its Api, each event delivered twice, and 200 longer walks of commands picked at random, each run on the real model
 * as a story. Three kinds of rule come back: an aggregate's, a decision's and a relation's are proved for every
 * state and every input; the model's own invariants, over every instance at once, are only searched; and the rules
 * that say a command can be taken are reached, which means one sequence was found.
 *
 * Two things of the library's hold the rules. The lock file beside this test keeps every rule as it is written: a rule
 * taken out or renamed fails here, and so does one whose text changes, except an aggregate's invariant that still says
 * at least as much, which is locked again as written. In CI a rule the file does not list fails too, and nothing is
 * written. To change a rule on purpose, run this once with UPDATE_VERIFY_LOCK=1 and commit the file: never to make a
 * failing run pass. And Verify's `require.proved` names every rule that must stay proved: one whose text is unchanged
 * but which is no longer proved (a check removed from a `decide` can leave it only searched) fails there. The names it
 * is given are the lock's rules of the kinds a proof covers, so the two never disagree and nothing is listed twice.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { identity } from "effect/Function"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { Step } from "@alchemy.run/domain/Story"
import { Story } from "@alchemy.run/domain/Story"
import * as Verify from "@alchemy.run/domain/Verify"
import { inject } from "vitest"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { CatalogApi } from "@inventory/catalog-domain/Catalog.api"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import * as WithdrawAct from "@inventory/catalog-domain/Import/commands/WithdrawAct.command"
import * as ActCounted from "@inventory/catalog-domain/Import/events/ActCounted.event"
import * as ActWithdrawn from "@inventory/catalog-domain/Import/events/ActWithdrawn.event"
import * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { ColumnAt, ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { canMergeItemValues, mergeItemValues, sameItemValues } from "@inventory/catalog-domain/Item/ItemEdit.rules"
import { ItemValues } from "@inventory/catalog-domain/Item/values/ItemValues.value"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { ActionNotice, ActionNoticeText } from "@inventory/catalog-domain/Review/values/ActionNotice.value"
import { GroupPatches } from "@inventory/catalog-domain/Review/values/GroupPatches.value"
import { GroupRows } from "@inventory/catalog-domain/Review/values/GroupRows.value"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import { NO_DECISION } from "@inventory/catalog-domain/Row/Row.state"
import * as RowDecided from "@inventory/catalog-domain/Row/events/RowDecided.event"
import * as StepUndone from "@inventory/catalog-domain/Row/events/StepUndone.event"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { Level } from "@inventory/catalog-domain/values/Level.value"
import { Invariant } from "@inventory/kernel/Invariant"

import { ItemCommand } from "../src/Item/commands/ItemCommand.union.ts"
import { skippedCatalogPolicies } from "./catalogSearch.ts"
import { catalogStubs, stubNames } from "./catalogStubs.ts"
import { CatalogHandlersSearched } from "./session.ts"
import { valuesOf } from "./support.ts"
import { afterTakeBackWitness } from "./takeBackWitness.ts"

/** The lock file as Verify writes it: each rule's kind and text, under the model's name. */
const LockFile = S.fromJsonString(
  S.Struct({
    version: S.Literal(1),
    rules: S.Record(S.String, S.Record(S.String, S.Struct({ kind: S.String, source: S.String })))
  })
)
  .annotate({ description: "The lock file Verify keeps beside this test" })
  .pipe(
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema)
    }))
  )

/** The kinds of rule a proof covers: an aggregate's invariant and transition, a decision's rule, a relation. */
const provedKinds = ["invariant", "transition", "relation"]

/** The rules the lock keeps that must stay proved, by the names the report gives them. */
const lockedProved = Effect.fnUntraced(function* (): Effect.fn.Return<
  A.NonEmptyReadonlyArray<string>,
  PlatformError.BadArgument | PlatformError.PlatformError | S.SchemaError | Cause.NoSuchElementError,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const file = yield* path.fromFileUrl(new URL("./Catalog.lock.json", import.meta.url))
  const lock = yield* fs.readFileString(file).pipe(Effect.flatMap(LockFile.decodeEffect))
  const rules = yield* Effect.fromOption(R.get(lock.rules, Catalog.modelName))
  const proved = A.map(
    A.filter(R.toEntries(rules), ([, rule]) => A.contains(provedKinds, rule.kind)),
    ([name]) => name
  )
  // An empty list would require nothing: a lock with no rule a proof covers is a broken lock, not a pass.
  return yield* A.isReadonlyArrayNonEmpty(proved)
    ? Effect.succeed(proved)
    : Effect.die(Invariant.make({ message: "the lock names no proved rule" }))
}, Effect.orDie)

/**
 * How many commands deep the search goes. Verify's own default is two, and at two a command that takes three to
 * reach (a reopening or an undo) is "never reached" though nothing is wrong. A directed memory-host story covers the four-command take-back.
 */
const DEPTH = 3

/**
 * How many instances of one aggregate a sequence addresses: two, Verify's own default, wherever today's counts run (a
 * workstation and every event of CI, a pull request included), and one only where `PROPERTY_RUNS=short` is set, which
 * no step of CI's search sets. Measured on one core of a workstation: 682 to 709 s at two, 429 s at one, every rule
 * still proved, held and reached. Neither the depth nor the walks could be made smaller: a depth of two leaves five commands never
 * reached, no walks leave the take-back and the reopening never reached, and the history checks and the delivery faults
 * take almost no time. About 315 s does not move with the search's size (a search of 68 sequences took 316 s). One
 * instance drops the sequences that address two imports, two rows or two groups at once: the model's invariants over
 * every instance are searched across instances wherever two run.
 */
const INSTANCES = { full: 2, short: 1 }[inject("propertyRuns")]

// A sequence the search found is run on the model it searched: the policies it skips do nothing here.
const story = Story.make(Catalog, { layer: CatalogHandlersSearched, stub: catalogStubs })
const unmatched = fieldColumnsOf([])

/** What a story expects of one event: the event, or a check of it. */
type ThenEvent = Extract<Step, { readonly _tag: "Then" }>["events"][number]

/** A reader that gives each distinct text its own number, the same one each time it is asked. */
const witnessIndexes = (): ((text: string) => number) => {
  const witnesses = MutableHashMap.empty<string, number>()
  return (text) =>
    witnesses.pipe(
      MutableHashMap.get(text),
      O.match({
        onSome: identity,
        onNone: () => {
          const index = MutableHashMap.size(witnesses)
          MutableHashMap.set(witnesses, text, index)
          return index
        }
      })
    )
}

// The solver models these fields as bounded strings. Give each distinct witness a distinct encoding when replaying
// its story, on both the command and the events it predicts. The no-decision literal still means no decision.
const replay = (...steps: ReadonlyArray<Step>): ReturnType<typeof story> => {
  const indexOf = witnessIndexes()
  // A withdrawal names a choice by its step and takes only a UUID, so one witness is one UUID wherever it stands. An
  // act on a group keeps the step it was given: nothing withdraws it, and the group's own key is made of it.
  const stepIndexOf = witnessIndexes()
  const uuidOf = (step: string): string => `5b2f8a40-6c1d-4e7a-8f33-${Str.padStart(12, "0")(`${stepIndexOf(step)}`)}`
  const commandWithUuid = (command: { readonly _tag: string }): { readonly _tag: string } => {
    if (DecideRow.Command.is(command)) return DecideRow.Command.make({ ...command, step: uuidOf(command.step) })
    if (UndoRowStep.Command.is(command)) return UndoRowStep.Command.make({ ...command, step: uuidOf(command.step) })
    if (WithdrawAct.Command.is(command)) return WithdrawAct.Command.make({ ...command, step: uuidOf(command.step) })
    return command
  }
  const eventWithUuid = (event: ThenEvent): ThenEvent => {
    if (RowDecided.Event.is(event)) return RowDecided.Event.make({ ...event, step: uuidOf(event.step) })
    if (StepUndone.Event.is(event)) return StepUndone.Event.make({ ...event, step: uuidOf(event.step) })
    if (ActCounted.Event.is(event)) return ActCounted.Event.make({ ...event, step: uuidOf(event.step) })
    if (ActWithdrawn.Event.is(event)) return ActWithdrawn.Event.make({ ...event, step: uuidOf(event.step) })
    return event
  }
  const columnsOf = (text: string): string =>
    O.getOrThrow(ColumnsText.encodeOption({ ...unmatched, sku: ColumnAt.make({ index: indexOf(text) }) }))
  const flagsOf = (text: string): string =>
    text === NO_DECISION
      ? text
      : O.getOrThrow(FlagsText.encodeOption(RowDecision.fromParts({ edits: { name: `verify-${indexOf(text)}` } })))
  const patchOf = (text: string): string =>
    O.getOrThrow(
      GroupPatches.encodeOption([
        Patch.cases.Edit.make({ kind: "Edit", column: "name", value: `verify-${indexOf(text)}` })
      ])
    )
  const rowsOf = (text: string): string => O.getOrThrow(GroupRows.encodeOption([[`row-${indexOf(text) + 1}`]]))
  const noticeOf = (text: string): string =>
    Str.isEmpty(text)
      ? text
      : O.getOrThrow(
          ActionNoticeText.decodeOption(
            ActionNotice.cases.ActionSet.make({ count: 1, value: `verify-${indexOf(text)}` })
          )
        )
  const nextOf = (level: Level): Level => {
    if (level.change <= 0) return level
    const flags = flagsOf(level.flags)
    const step = uuidOf(level.step)
    return Level.make(
      Struct.assign(level, {
        flags,
        flagsSize: level.flagsSize - level.flags.length + flags.length,
        step,
        stepSize: level.stepSize - level.step.length + step.length
      })
    )
  }

  const commandOf = (command: { readonly _tag: string }): { readonly _tag: string } => {
    if (ItemCommand.guards.EditItem(command)) {
      // The solver supplies text, but the server decodes it as a complete edit. Keep the actual stored
      // fields for refusal stories, including unreadable legacy records. The directed edit uses a readable one.
      return O.match(ItemValues.FromJson.decodeOption(command.values), {
        onSome: () => command,
        onNone: () => {
          const values = valuesOf({ name: `verify-${indexOf(command.values)}`, unitCost: "3", quantityOnHand: 4 })
          return ItemCommand.cases.EditItem.make(Struct.assign(command, { values }))
        }
      })
    }
    if (StageImport.Command.is(command)) {
      return StageImport.Command.make({ ...command, columns: columnsOf(command.columns) })
    }
    if (MatchColumn.Command.is(command)) {
      return MatchColumn.Command.make({
        ...command,
        columns: columnsOf(command.columns),
        step: O.map(command.step, uuidOf)
      })
    }
    if (DecideRow.Command.is(command)) {
      return DecideRow.Command.make({ ...command, flags: flagsOf(command.flags), notice: noticeOf(command.notice) })
    }
    if (DecideGroup.Command.is(command)) {
      return DecideGroup.Command.make({
        ...command,
        patch: patchOf(command.patch),
        rows: rowsOf(command.rows),
        notice: noticeOf(command.notice)
      })
    }
    if (UndoRowStep.Command.is(command)) {
      return UndoRowStep.Command.make({ ...command, next: nextOf(command.next) })
    }
    return command
  }

  const eventWithTexts = (event: ThenEvent) => {
    if (ImportStaged.Event.is(event)) {
      return ImportStaged.Event.make({ ...event, columns: columnsOf(event.columns) })
    }
    if (ColumnMatched.Event.is(event)) {
      return ColumnMatched.Event.make({ ...event, columns: columnsOf(event.columns) })
    }
    if (RowDecided.Event.is(event)) {
      return RowDecided.Event.make({ ...event, flags: flagsOf(event.flags) })
    }
    if (ActCounted.Event.is(event)) {
      // A row that holds no decision has no flags to read.
      return O.match(event.holds, {
        onNone: () => event,
        onSome: () =>
          ActCounted.Event.make({
            ...event,
            flags: flagsOf(event.flags),
            notice: noticeOf(event.notice)
          })
      })
    }
    if (GroupDecided.Event.is(event)) {
      return GroupDecided.Event.make({
        ...event,
        patch: patchOf(event.patch),
        rows: rowsOf(event.rows),
        notice: noticeOf(event.notice)
      })
    }
    if (StepUndone.Event.is(event)) {
      return StepUndone.Event.make({ ...event, next: nextOf(event.next) })
    }
    return event
  }

  const stepWithTexts = Match.type<Step>().pipe(
    Match.tags({
      When: (step): Step => ({ ...step, command: commandWithUuid(commandOf(step.command)) }),
      Then: (step): Step => ({
        ...step,
        events: A.map(step.events, (event) => eventWithUuid(eventWithTexts(event)))
      })
    }),
    Match.orElse((step): Step => step)
  )
  return story(...A.map(steps, stepWithTexts))
}

layer(NodeServices.layer)("Catalog", (it) => {
  it.effect(
    "every rule the lock keeps of a kind a proof covers is proved, the others hold in every sequence of up to three commands, and every command can be taken",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Verify.VerifyError | Effect.Error<typeof afterTakeBackWitness>,
      FileSystem.FileSystem | Path.Path
    > {
      const keepUnwitnessed = yield* afterTakeBackWitness
      const proved = yield* lockedProved()
      // The number the verification guide states for the rules that must stay proved. It is read from the lock as it
      // stood before this run: a rule added or taken out on purpose changes it here and there, with the lock.
      expect(proved.length).toBe(177)
      const report = yield* Verify.replayed(Catalog, {
        apis: [CatalogApi],
        opaque: [canMergeItemValues, mergeItemValues, sameItemValues],
        story: replay,
        source: new URL("../src/Catalog.model.ts", import.meta.url),
        depth: DEPTH,
        instances: INSTANCES,
        lock: "./Catalog.lock.json",
        require: { proved },
        // Explore cannot follow WriteOnConfirm, a policy that decodes the confirm's id; ImportsTwin and the Worker stack
        // exercise its registered route from ConfirmImport through ItemsWritten. The search says nothing
        // of TakeBackItemsOnTakenBack: it is idle, as no sequence here records an ImportTakenBack. Its route from
        // TakeBackImport through ItemsTakenBack is run by TakeBackHosted.test.ts on the hosted Catalog (the walk, a kept
        // item named by its row, the reopen after it), by TakeBackItems.test.ts, by the take-back stories and
        // takeBackWitness.ts, and by the catalog-22 case of the hosted take-back test on the app's harness.
        // SuggestOnAsk reads the import through its aggregate client and SuggestionDeadline encodes the pass's outcome:
        // SuggestionPass.api.test.ts and the model's SuggestionPass.story.test.ts run a press through the pass to its
        // outcome, and SuggestionDeadline.story.test.ts a pass that never reports.
        // MailOnConfirm, TellTheChannel and TellTheChannelWhenWritten are not skipped but idle: no sequence here
        // records an ItemsWritten, an ImportTakenBack or an ItemsTakenBack. MailOnConfirm.story.test.ts runs both of
        // the mail's notices and TellTheChannel.story.test.ts both of the channel's.
        allow: { skipped: skippedCatalogPolicies }
      })
      const said = Verify.render(report)
      expect(A.difference(report.explored.systems, stubNames), said).toEqual([])
      expect(
        A.sort(
          A.map(report.explored.skipped, (entry) => entry.policy),
          Order.String
        ),
        said
      ).toEqual(skippedCatalogPolicies)
      // The policies no sequence recorded an event for: nothing in this report is evidence for them.
      expect(A.sort(report.explored.idle, Order.String), said).toEqual([
        "MailOnConfirm",
        "TakeBackItemsOnTakenBack",
        "TellTheChannel",
        "TellTheChannelWhenWritten"
      ])
      // The bound a checked rule and a reached rule stand on.
      expect(report.explored.depth, said).toBe(DEPTH)
      // The directed stories cover missing reachability and the JSON predicates on real edits. A broken rule,
      // lock change, missing proof, unread step or any other solver failure still fails here.
      const undone = yield* keepUnwitnessed({ reasons: report.undone, undecided: report.explored.undecided })
      const questions = A.map(report.explored.undecided, ({ reason, times }) => `${times} times: ${reason}`)
      expect(undone, A.join([said, ...questions], "\n")).toEqual([])
      expect(Verify.verified({ ...report, undone }), said).toBe(true)
      // Set only by UPDATE_VERIFY_LOCK=1: a run that relocked a rule is not a run that checked it.
      expect(report.relocked, said).toEqual([])
      // What every line above takes for granted, in Verify's own words. The fourth is why the session is tested
      // apart: a proof holds for every actor the schema allows, and says nothing of who is let in. The last also names nine
      // invariants: the search reads them, and only the proof over the whole model takes them as given.
      expect(report.assumptions).toEqual([
        "whole numbers are exact: a number stays within ±2^53, and a bigint has no limit",
        "a duration an input holds is a whole number of milliseconds",
        "a list, a hash set or a hash map an input holds has up to 2 items more than its schema asks for",
        "an external system answers what its schema allows, and nothing else",
        "middleware lets every caller in: who sends a command is anyone its request context allows",
        "what a projection writes, and what a stream or a query gives, is not checked: only what a projection is given",
        "a decision's events commit on every instance it recorded on, or on none: how a platform commits them is not checked",
        "canMergeItemValues, mergeItemValues, sameItemValues, NoTwoRowsHoldTheSameChange, NoRowAndGroupHoldTheSameChange, NoTwoGroupsHoldTheSameChange, AGroupsChangeIsOneItsImportGave, ARowsChangeIsOneItsImportGave, AGroupsUndoComesAfterIt, TheLastGroupInForceIsInForce, NoGroupInForceIsLaterThanTheLastInForce, NoGroupActIsLaterThanTheImportsLast are each a pure function: the same result for the same arguments, nothing changed, and a result its place in a state or an event allows"
      ])
    }),
    3_000_000
  )
})
