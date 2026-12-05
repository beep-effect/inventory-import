/**
 * Records the UTC day of each diary entry. The model reads the clock when deciding a command so a replay that starts
 * on a different day from the search produces a different event.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

/** A UTC day, in milliseconds. */
const dayMs = Duration.toMillis(Duration.days(1))

/** An entry was written on this UTC day, as days since the Unix epoch. */
export class EntryWritten extends Domain.Event("EntryWritten", { day: S.Int }) {}

/** Write an entry today. */
export class WriteEntry extends Domain.Command("WriteEntry", { input: {}, events: [EntryWritten] }) {}

/** One diary: the day of its last entry, or none. */
export class Diary extends Domain.Aggregate("Diary", {
  id: S.String,
  state: S.Struct({ day: S.Int }),
  initial: { day: -1 },
  commands: [WriteEntry],
  keyOf: () => "diary",
  decide: {
    WriteEntry: Effect.fn("Diary.WriteEntry")(function* (
      _s,
      _cmd,
      { now }
    ): Effect.fn.Return<ReadonlyArray<EntryWritten>> {
      return [EntryWritten.make({ day: Math.floor(DateTime.toEpochMillis(now) / dayMs) })]
    })
  },
  evolve: {
    EntryWritten: (_s, e) => ({ day: e.day })
  }
}) {}

/** The diary as a model of its own. */
export class Diaries extends Domain.Model("Diaries", { aggregates: [Diary] }) {}

/** What a client may send: an entry. */
export class DiaryApi extends Domain.Api("DiaryApi", {
  model: Diaries,
  commands: ["WriteEntry"],
  views: [],
  streams: [],
  queries: []
}) {}
