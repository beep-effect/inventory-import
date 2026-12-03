/**
 * One block of every kind `@alchemy.run/domain` has, each given `$I.named("<the block's name>", { description })` as
 * its annotation argument where it takes one. The type-checker (`bun run scratch:check`) is the first half of the
 * proof: every call below compiles. `blocks.test.ts` reads what reached each block at run time.
 *
 * Two makers take no annotation at all, so nothing names them this way: `Domain.Relation` (an object, keyed by the
 * model's `relations` record) and `Domain.RequestContext` (a key, which is an Effect service key: `$I.id` fits it, and
 * changes the value the catalog's `CurrentActor` carries in every command's metadata today).
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "./internal/identity.ts"

/**
 * @category events
 * @since 0.0.0
 */
export class Filled extends Domain.Event(
  "Filled",
  { bin: S.String, held: S.Int },
  $I.named("Filled", { description: "A bin was filled: how many it holds now" })
) {}

/**
 * @category events
 * @since 0.0.0
 */
export class BinBroughtForward extends Domain.Event(
  "BinBroughtForward",
  { held: S.Int },
  $I.named("BinBroughtForward", { description: "A bin's history, rolled up into what it holds" })
) {}

/**
 * @category rejections
 * @since 0.0.0
 */
export class BinFull extends Domain.Rejection(
  "BinFull",
  {},
  $I.named("BinFull", { description: "The bin already holds as many as it may", httpApiStatus: 409 })
) {}

/**
 * @category commands
 * @since 0.0.0
 */
export class FillBin extends Domain.Command(
  "FillBin",
  { input: { bin: S.String }, events: [Filled], rejects: [BinFull] },
  $I.named("FillBin", { description: "Fill a bin by one" })
) {}

/**
 * @category aggregates
 * @since 0.0.0
 */
export class Bin extends Domain.Aggregate(
  "Bin",
  {
    id: S.String,
    state: S.Struct({ held: S.Int }),
    initial: { held: 0 },
    events: [Filled, BinBroughtForward],
    evolve: {
      Filled: (_, event) => ({ held: event.held }),
      BinBroughtForward: (_, event) => ({ held: event.held })
    }
  },
  $I.named("Bin", { description: "A bin and how many it holds" })
) {}

/**
 * @category decisions
 * @since 0.0.0
 */
export class Filling extends Domain.Decision(
  FillBin,
  {
    reads: { bin: Bin },
    keyOf: (cmd: FillBin) => ({ bin: cmd.bin }),
    decide: ({ bin }, cmd) =>
      bin.state.held >= 3 ? BinFull.make({}) : [bin.record(Filled.make({ bin: cmd.bin, held: bin.state.held + 1 }))]
  },
  $I.named("Filling", { description: "Fill a bin, read as it is" })
) {}

/**
 * @category views
 * @since 0.0.0
 */
export class BinLevel extends Domain.View(
  "BinLevel",
  {
    from: [Bin],
    key: Bin,
    state: S.Struct({ held: S.Int }),
    initial: { held: 0 },
    evolve: { Filled: (_, event) => ({ held: event.held }) }
  },
  $I.named("BinLevel", { description: "How full a bin is, as a client reads it" })
) {}

/**
 * @category projections
 * @since 0.0.0
 */
export class BinLedger extends Domain.Projection(
  "BinLedger",
  { from: [Bin], key: Bin, on: [Filled] },
  $I.named("BinLedger", { description: "Every fill, as rows somewhere else" })
) {}

/**
 * @category queries
 * @since 0.0.0
 */
export class BinsFilled extends Domain.Query(
  "BinsFilled",
  { input: { bin: S.String }, success: S.Int, waitsFor: [BinLedger] },
  $I.named("BinsFilled", { description: "How many fills a bin has had" })
) {}

/**
 * @category streams
 * @since 0.0.0
 */
export class BinFeed extends Domain.Stream(
  "BinFeed",
  { key: Bin, entries: [Filled] },
  $I.named("BinFeed", { description: "A bin's fills, as a feed a client follows" })
) {}

/**
 * @category external systems
 * @since 0.0.0
 */
export class Pager extends Domain.ExternalSystem(
  "Pager",
  { page: { args: { bin: S.String } } },
  $I.named("Pager", { description: "Whoever is paged when a bin is full" })
) {}

/**
 * @category policies
 * @since 0.0.0
 */
export class PageWhenFull extends Domain.Policy(
  "PageWhenFull",
  { from: Bin, on: [Filled] },
  $I.named("PageWhenFull", { description: "Pages once a bin is full" })
) {}

/**
 * @category sagas
 * @since 0.0.0
 */
export class EmptyBin extends Domain.Saga(
  "EmptyBin",
  { key: S.String, input: { bin: S.String } },
  $I.named("EmptyBin", { description: "Empties a bin across the systems that hold it" })
) {}

/**
 * @category compactions
 * @since 0.0.0
 */
export class BringBinForward extends Domain.Compaction(
  "BringBinForward",
  { of: Bin, rollup: (bin) => [BinBroughtForward.make({ held: bin.held })] },
  $I.named("BringBinForward", { description: "Rolls a bin's fills up into what it holds" })
) {}

/**
 * @category rewrites
 * @since 0.0.0
 */
export class ForgetFills extends Domain.Rewrite(
  "ForgetFills",
  { of: Bin, events: { Filled: () => null } },
  $I.named("ForgetFills", { description: "Drops every fill of a bin" })
) {}

/**
 * Takes no annotation: the model's `relations` record keys it.
 *
 * @category relations
 * @since 0.0.0
 */
export const BinsAreNeverOverfull = Domain.Relation({
  over: { bin: Bin },
  holds: ({ bin }) => bin.state.held <= 3
})

/**
 * Takes no annotation, and a key where a name is: Effect's service key, which `$I.id` fits.
 *
 * @category request contexts
 * @since 0.0.0
 */
export class CurrentBinKeeper extends Domain.RequestContext<CurrentBinKeeper>()(
  $I.id("CurrentBinKeeper"),
  S.Struct({ keeper: S.String })
) {}

/**
 * @category models
 * @since 0.0.0
 */
export class Bins extends Domain.Model(
  "Bins",
  {
    aggregates: [Bin],
    decisions: [Filling],
    views: [BinLevel],
    projections: [BinLedger],
    queries: [BinsFilled],
    streams: [BinFeed],
    policies: [PageWhenFull],
    sagas: [EmptyBin],
    compactions: [BringBinForward]
  },
  $I.named("Bins", { description: "The bins: every kind of block, each named by the composer" })
) {}

/**
 * @category apis
 * @since 0.0.0
 */
export class BinsApi extends Domain.Api(
  "BinsApi",
  { model: Bins },
  $I.named("BinsApi", { description: "What a client may send and read of the bins" })
) {}
