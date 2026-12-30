/**
 * `Import.predict` against the memory host: for any run of an import's acts, sent by an editor, a viewer or a member of
 * another organization, each act predicted from the state and cursor the member's screen reads is what the host then
 * does with the same send: the same events at the same numbers and the state after them, or the same rejection. A
 * screen shows a press's change from `predict` (`makeModelAtoms`' `predicted`), so a prediction that differs from the
 * host shows the person something that will not happen. Said plainly: a property test over generated runs, not a
 * proof. The staging itself is not predicted: it is decided across the upload and the import (`Staging`), and a
 * decision's command has no `predict`, so each run starts from an import Ana staged.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type { RpcClientError } from "effect/rpc/RpcClientError"
import * as TestClock from "effect/testing/TestClock"

import type { ClientOf } from "@alchemy.run/domain/Api"
import * as InMemory from "@alchemy.run/domain/InMemory"
import type { ConsistencyTimeout } from "@alchemy.run/domain/View"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import type { ImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import type { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as MarkItemsTakenBack from "@inventory/catalog-domain/Import/commands/MarkItemsTakenBack.command"
import * as MarkItemsWritten from "@inventory/catalog-domain/Import/commands/MarkItemsWritten.command"
import * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import * as RecordSuggestion from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
import * as RemoveImport from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
import * as ReopenImport from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ItemsTakenBack from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
import * as SuggestionPassEnded from "@inventory/catalog-domain/Import/events/SuggestionPassEnded.event"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { ImportCommand } from "../src/Import/commands/ImportCommand.union.ts"
import { ImportEvent } from "../src/Import/events/ImportEvent.union.ts"
import { columnsByHeading, skuInA, skuInB } from "./columnTexts.ts"
import { CatalogHandlersAnyone, sessionAs } from "./session.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c58")

/** Who may send an act: an editor of the import's organization, a viewer of it, and an admin of another. */
const actors = {
  ana: Actor.make({ organizationId: "org_prairie", memberId: "ana", name: "Ana", role: "editor", agent: O.none() }),
  priya: Actor.make({
    organizationId: "org_prairie",
    memberId: "priya",
    name: "Priya",
    role: "viewer",
    agent: O.none()
  }),
  elena: Actor.make({
    organizationId: "org_northline",
    memberId: "elena",
    name: "Elena",
    role: "admin",
    agent: O.none()
  })
}

type Who = keyof typeof actors

/**
 * Who sends an act, as a number a run is generated with: Ana four times in six, so a run gets past its first refusal,
 * then Priya and Elena.
 */
const Sender = S.Int.check(S.isBetween({ minimum: 0, maximum: 5 }))
const whoOf = (sender: number): Who => (sender < 4 ? "ana" : sender === 4 ? "priya" : "elena")

/**
 * How far a number a screen sends is from the one the state holds: one behind, the same three times in five, one
 * ahead. A screen that is behind or ahead is refused; only the same is taken.
 */
const Off = S.Int.check(S.isBetween({ minimum: 0, maximum: 4 }))
const offOf = (off: number): number => (off === 0 ? -1 : off === 4 ? 1 : 0)
const Small = S.Int.check(S.isBetween({ minimum: 0, maximum: 3 }))

/** One act of the run, with what its command is made from. */
const Step = S.TaggedUnion({
  Match: { who: Sender, inB: S.Boolean, saw: Off, opening: Off },
  Suggest: { who: Sender },
  Confirm: {
    who: Sender,
    seen: Off,
    planAt: Off,
    asShown: S.Boolean,
    created: Small,
    updated: Small,
    already: Small,
    addsUp: S.Boolean
  },
  MarkWritten: { who: Sender, plan: S.String },
  TakeBack: { who: Sender, seen: Off, kept: Small, keptReplaced: Small },
  MarkTakenBack: { who: Sender },
  Reopen: { who: Sender, seen: Off },
  Remove: { who: Sender, seen: Off }
})
type Step = typeof Step.Type

/** The acts after Ana staged the file: up to eight, anyone's, in any order. */
const Rest = S.Array(Step).check(S.isMaxLength(8))

type Clients = {
  readonly member: ClientOf<typeof CatalogMemberApi>
  readonly server: ClientOf<typeof CatalogServerApi>
}

/** What sending an act can fail with: each command's refusals, and what its Api adds. */
type Refused =
  | Effect.Error<ReturnType<Clients["server"]["StageImport"]>>
  | Effect.Error<ReturnType<Clients["member"]["MatchColumn"]>>
  | Effect.Error<ReturnType<Clients["member"]["RecordSuggestion"]>>
  | Effect.Error<ReturnType<Clients["server"]["ConfirmImport"]>>
  | Effect.Error<ReturnType<Clients["server"]["MarkItemsWritten"]>>
  | Effect.Error<ReturnType<Clients["server"]["TakeBackImport"]>>
  | Effect.Error<ReturnType<Clients["server"]["MarkItemsTakenBack"]>>
  | Effect.Error<ReturnType<Clients["member"]["ReopenImport"]>>
  | Effect.Error<ReturnType<Clients["server"]["RemoveImport"]>>

/** What reading the import back can fail with, an import not there for Ana included. */
type ReadFailed =
  | Effect.Error<ReturnType<Clients["member"]["ImportStatus"]["snapshot"]>>
  | Effect.Error<ReturnType<Clients["member"]["ImportStatus"]["list"]>>
  | Effect.Error<ReturnType<Clients["member"]["ImportStatus"]["get"]>>
  | Cause.NoSuchElementError

/** What one act is: its command, as `predict` takes it, and its send through the Api that serves it. */
interface Act {
  readonly command: ImportCommand
  readonly send: {
    (options: SendOptions): (clients: Clients) => Effect.Effect<Sent, Refused>
    (clients: Clients, options: SendOptions): Effect.Effect<Sent, Refused>
  }
}

/**
 * How each act is sent: under the id its prediction was made with, and `strong`, so it answers once the view has
 * applied it. A read is judged on the key's state before any wait for `atLeast` (`@alchemy.run/domain/src/Api.ts`,
 * `judgedRead`), and the organization is in the state: a read that overtakes the staging is refused.
 */
interface SendOptions {
  readonly commandId: string
  readonly consistency: "strong"
}

/** The part of a command's answer the test reads: what it committed. */
interface Sent {
  readonly commits: ReadonlyArray<{ readonly stream: string; readonly version: number }>
}

/** The import's numbers a screen reads them by; an import not staged, or removed, has none. */
interface Numbers {
  readonly changes: number
  readonly rows: number
  readonly matching: number
  readonly confirms: number
}
const numbersOf = (state: ImportState.State): Numbers =>
  ImportState.guards.Unstaged(state) || ImportState.guards.Removed(state)
    ? { changes: 0, rows: 0, matching: 0, confirms: 0 }
    : { changes: state.changes, rows: state.rows, matching: state.matching, confirms: state.confirms }

/** The act a step makes, on the state the sender's screen holds. */
const actOf: {
  (state: ImportState.State): (step: Step) => Act
  (step: Step, state: ImportState.State): Act
} = dual(2, (step: Step, state: ImportState.State): Act => {
  const { changes, confirms, matching, rows } = numbersOf(state)
  const last = (off: number): number => changes + offOf(off)
  return Step.match(step, {
    Match: ({ inB, opening, saw }): Act => {
      const input = {
        importId,
        columns: inB ? skuInB : skuInA,
        saw: matching + offOf(saw),
        opening: confirms + offOf(opening),
        step: O.none()
      }
      return {
        command: MatchColumn.Command.make(input),
        send: dual(2, (c: Clients, o: SendOptions) => c.member.MatchColumn(input, o))
      }
    },
    Suggest: (): Act => {
      const input = { importId }
      return {
        command: RecordSuggestion.Command.make(input),
        send: dual(2, (c: Clients, o: SendOptions) => c.member.RecordSuggestion(input, o))
      }
    },
    Confirm: ({ addsUp, already, asShown, created, planAt, seen, updated }): Act => {
      const rest = rows - created - updated - already
      const input = {
        importId,
        seen: last(seen),
        planAt: last(planAt),
        shown: "plan-1",
        plan: asShown ? "plan-1" : "plan-2",
        planId: `confirm-${last(seen) + 1}`,
        created,
        updated,
        already,
        notImported: addsUp && rest >= 0 ? rest : 1
      }
      return {
        command: ConfirmImport.Command.make(input),
        send: dual(2, (c: Clients, o: SendOptions) => c.server.ConfirmImport(input, o))
      }
    },
    MarkWritten: ({ plan }): Act => {
      const input = { importId, plan, created: 0, updated: 0, skipped: [] }
      return {
        command: MarkItemsWritten.Command.make(input),
        send: dual(2, (c: Clients, o: SendOptions) => c.server.MarkItemsWritten(input, o))
      }
    },
    TakeBack: ({ kept, keptReplaced, seen }): Act => {
      const input = { importId, seen: last(seen), kept, keptReplaced }
      return {
        command: TakeBackImport.Command.make(input),
        send: dual(2, (c: Clients, o: SendOptions) => c.server.TakeBackImport(input, o))
      }
    },
    MarkTakenBack: (): Act => {
      // The walk of the import's last take-back, saying it removed and kept what the take-back did.
      const taken = ImportState.guards.TakenBack(state)
      const input = {
        importId,
        takeBack: ImportState.guards.Unstaged(state) || ImportState.guards.Removed(state) ? 0 : state.tookBackAt,
        removed: taken ? state.removed : 0,
        restored: 0,
        kept: taken ? state.kept : 0,
        keptReplaced: 0,
        keptRows: [],
        undoneRows: []
      }
      return {
        command: MarkItemsTakenBack.Command.make(input),
        send: dual(2, (c: Clients, o: SendOptions) => c.server.MarkItemsTakenBack(input, o))
      }
    },
    Reopen: ({ seen }): Act => {
      const input = { importId, seen: last(seen) }
      return {
        command: ReopenImport.Command.make(input),
        send: dual(2, (c: Clients, o: SendOptions) => c.member.ReopenImport(input, o))
      }
    },
    Remove: ({ seen }): Act => {
      const input = { importId, seen: last(seen) }
      return {
        command: RemoveImport.Command.make(input),
        send: dual(2, (c: Clients, o: SendOptions) => c.server.RemoveImport(input, o))
      }
    }
  })
})

/** The model on a memory host of its own, and a client of each Api for each of the three. */
const hosted: Effect.Effect<R.ReadonlyRecord<Who, Clients>, never, Scope.Scope> = Effect.gen(function* () {
  const model = yield* Layer.build(Catalog.layer(CatalogHandlersAnyone).pipe(Layer.provide(InMemory.make().layer)))
  const clientsAs = Effect.fnUntraced(function* (
    session: Layer.Layer<Session>
  ): Effect.fn.Return<Clients, never, Scope.Scope> {
    const over = Layer.merge(session, Layer.succeedContext(model))
    const member = yield* Layer.build(CatalogMemberApi.layerClientInProcess.pipe(Layer.provide(over)))
    const server = yield* Layer.build(CatalogServerApi.layerClientInProcess.pipe(Layer.provide(over)))
    return {
      member: Context.get(member, CatalogMemberApi.Client),
      server: Context.get(server, CatalogServerApi.Client)
    }
  })
  return {
    ana: yield* clientsAs(sessionAs(actors.ana)),
    priya: yield* clientsAs(sessionAs(actors.priya)),
    elena: yield* clientsAs(sessionAs(actors.elena))
  }
})

/**
 * Wait until the import's view holds the walk of its last take-back (`ItemsTakenBack`), as a screen that follows it
 * live does once the walk is recorded.
 *
 * A committed take-back starts its walk (`TakeBackItemsOnTakenBack`), which records `ItemsTakenBack` in the background,
 * under its own command id. Unwaited, it can land after the screen's snapshot and before the next act's send: that act
 * is then predicted from a state the host no longer holds (CI run 46574806047: the step that marks the walk was
 * predicted to record it, and the host, the walk already recorded, recorded nothing). The walk runs in memory, on no
 * clock; one not recorded within a minute of real time is a broken walk, and dies saying so. A press of Suggest fixes
 * starts its pass the same way (`SuggestOnAsk`), which records `SuggestionPassEnded` under its own id: it is waited for
 * here too.
 */
const walkRecorded = Effect.fnUntraced(function* (member: Clients["member"]): Effect.fn.Return<void> {
  yield* member.ImportStatus.watch(importId).pipe(
    Stream.map(({ state }) => state),
    Stream.filter(
      (state) => P.isNotNull(state) && !ImportState.itemsBeingTakenBack(state) && !ImportState.suggesting(state)
    ),
    Stream.runHead,
    Effect.orDie,
    Effect.timeoutOrElse({
      duration: "60 seconds",
      orElse: () =>
        Effect.die(
          Invariant.make({
            message: "The model did not record the take-back's walk or the pass's end within 60 seconds"
          })
        )
    }),
    TestClock.withLive,
    Effect.scoped
  )
})

/**
 * Every act of a run on a file of `rows` rows Ana uploaded and staged, each predicted from what Ana's screen holds and
 * then sent: what the host does is what was predicted. Answers how many acts were taken.
 */
const sameAsTheHost: {
  (rows: number): (steps: ReadonlyArray<Step>) => Effect.Effect<number, ReadFailed, Scope.Scope>
  (steps: ReadonlyArray<Step>, rows: number): Effect.Effect<number, ReadFailed, Scope.Scope>
} = dual(
  2,
  Effect.fnUntraced(function* (
    steps: ReadonlyArray<Step>,
    rows: number
  ): Effect.fn.Return<number, ReadFailed, Scope.Scope> {
    const clients = yield* hosted
    const ana = clients.ana.member
    yield* clients.ana.server.BeginUpload({ uploadId: importId, rows, pieces: 1 }).pipe(Effect.orDie)
    const staging = yield* clients.ana.server
      .StageImport(
        { importId, fileName: "items.csv", rows, columns: columnsByHeading },
        { commandId: "staging", consistency: "strong" }
      )
      .pipe(Effect.orDie)
    const initial: { readonly last: O.Option<Sent["commits"]>; readonly accepted: number } = {
      last: O.some(staging.commits),
      accepted: 0
    }
    const { accepted } = yield* Effect.reduce(
      steps,
      () => initial,
      Effect.fnUntraced(function* (state, step, index): Effect.fn.Return<typeof initial, ReadFailed> {
        // What Ana's screen holds: the view's state and cursor once it has every write so far.
        const held = yield* O.match(state.last, {
          onNone: () => Effect.succeed({ state: Import.definition.initial, cursor: 0 }),
          onSome: (commits) => {
            const read = ana.ImportStatus.snapshot(importId, { atLeast: commits }).pipe(
              Effect.flatMap(({ cursor, state }) =>
                O.fromNullOr(state).pipe(
                  Effect.fromOption,
                  Effect.map((state) => ({ state, cursor }))
                )
              )
            )
            // A take-back's walk records `ItemsTakenBack` on its own, some time after the press. The screen waits for
            // it before predicting, as the slow tests' `itemsTakenBack` does: a walk landing between this read and the
            // send would answer an act predicted from a state it has since changed. A walk not recorded within a minute
            // of real time is a broken walk, and dies saying so.
            const walked = ana.ImportStatus.watch(importId).pipe(
              Stream.filter(({ state }) => P.isNotNull(state) && !ImportState.itemsBeingTakenBack(state)),
              Stream.runHead,
              Effect.orDie,
              Effect.timeoutOrElse({
                duration: "60 seconds",
                orElse: () =>
                  Effect.die(Invariant.make({ message: "The take-back's walk was not recorded within 60 seconds" }))
              }),
              TestClock.withLive
            )
            return Effect.filterOrElse(
              read,
              (first) => !ImportState.itemsBeingTakenBack(first.state),
              () => Effect.andThen(walked, read)
            )
          }
        })
        const act = actOf(step, held.state)
        const commandId = `step-${index}`
        const now = yield* DateTime.now
        const prediction = Import.predict(held.state, act.command, {
          now,
          version: held.cursor,
          commandId,
          context: Context.make(CurrentActor, actors[whoOf(step.who)])
        })
        const sent = yield* Effect.result(act.send(clients[whoOf(step.who)], { commandId, consistency: "strong" }))
        if ("rejection" in prediction) {
          expect(sent).toEqual(Result.fail(prediction.rejection))
          return state
        }
        // A prediction the model cannot make here is a failure too: every `decide` of an import runs synchronously.
        expect("events" in prediction ? "Accepted" : prediction).toBe("Accepted")
        if (!("events" in prediction)) return state
        const receipt = yield* Result.match(sent, {
          onFailure: (refused) => Effect.die(refused),
          onSuccess: Effect.succeed
        })
        // An act that leaves a walk to do (a take-back) is followed until the walk is recorded, so the next act is
        // predicted from what the host then holds.
        if (ImportState.itemsBeingTakenBack(prediction.state) || ImportState.suggesting(prediction.state)) {
          yield* walkRecorded(ana)
        }
        const recorded = yield* ana.ImportStatus.list(importId, { atLeast: receipt.commits, after: held.cursor })
        // What the act itself recorded; a take-back's walk records `ItemsTakenBack` after it under its own id, which no
        // prediction of the screen's act holds: it is folded onto the prediction.
        const own = A.filter(recorded.entries, ({ envelope }) => envelope.commandId === commandId)
        const after = A.filter(recorded.entries, ({ envelope }) => envelope.commandId !== commandId)
        expect(A.map(own, ({ event }) => event)).toEqual(prediction.events)
        expect(A.map(own, ({ envelope }) => [envelope.seq, envelope.commandId])).toEqual(
          A.map(prediction.envelopes, (envelope) => [envelope.seq, envelope.commandId])
        )
        const walks = A.filter(
          after,
          ({ event }) => ImportEvent.guards.ItemsTakenBack(event) || ImportEvent.guards.SuggestionPassEnded(event)
        )
        expect(A.map(after, ({ envelope }) => envelope.commandId)).toEqual(
          A.map(walks, ({ envelope }) => envelope.commandId)
        )
        const expected = A.reduce(walks, prediction.state, (held, { event }) =>
          ImportEvent.guards.ItemsTakenBack(event)
            ? ItemsTakenBack.evolve(held, event)
            : ImportEvent.guards.SuggestionPassEnded(event)
              ? SuggestionPassEnded.evolve(held, event)
              : held
        )
        const status = yield* ana.ImportStatus.get(importId, { atLeast: receipt.commits })
        expect(status).toEqual(expected)
        return { last: O.some(receipt.commits), accepted: state.accepted + 1 }
      })
    )
    return accepted
  })
)

describe("Import.predict, against the memory host", () => {
  it.effect(
    "a staged import matched, confirmed, taken back, opened again and removed: each as predicted",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | ConsistencyTimeout
      | ImportNotFound
      | Cause.NoSuchElementError
      | NotPermitted
      | NotSignedIn
      | RpcClientError
      | StorageUnavailable,
      Scope.Scope
    > {
      const accepted = yield* sameAsTheHost(3)([
        Step.cases.Match.make({ who: 0, inB: false, saw: 2, opening: 2 }),
        // The same columns again: taken, with nothing recorded.
        Step.cases.Match.make({ who: 0, inB: false, saw: 2, opening: 2 }),
        Step.cases.Confirm.make({
          who: 0,
          seen: 2,
          planAt: 2,
          asShown: true,
          created: 2,
          updated: 1,
          already: 0,
          addsUp: true
        }),
        Step.cases.MarkWritten.make({ who: 0, plan: "confirm-2" }),
        // Nothing kept, so nothing stays in force and the import can be removed.
        Step.cases.TakeBack.make({ who: 0, seen: 2, kept: 0, keptReplaced: 0 }),
        // Its walk is recorded by now (`TakeBackItemsOnTakenBack`), so the screen's mark of it is a repeat: taken, with
        // nothing recorded.
        Step.cases.MarkTakenBack.make({ who: 0 }),
        Step.cases.Reopen.make({ who: 0, seen: 2 }),
        Step.cases.Remove.make({ who: 0, seen: 2 })
      ])
      expect(accepted).toBe(8)
    }, Effect.scoped)
  )

  it.effect.prop(
    "an act predicted from what the screen holds is what the host does with the same send",
    { rows: Small, rest: Rest },
    Effect.fnUntraced(function* ({
      rest,
      rows
    }): Effect.fn.Return<
      void,
      | ConsistencyTimeout
      | ImportNotFound
      | Cause.NoSuchElementError
      | NotPermitted
      | NotSignedIn
      | RpcClientError
      | StorageUnavailable,
      Scope.Scope
    > {
      const accepted = yield* sameAsTheHost(rest, rows)
      // Every act of the run was compared; one refused as predicted is not counted.
      expect(accepted).toBeLessThanOrEqual(rest.length)
    }, Effect.scoped),
    { arbitrary: { runs: 60 } }
  )
})
