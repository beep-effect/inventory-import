/**
 * The record of who holds the orchestrator role (goals/orchestrate, step 1): one `orchestrator.json` on the ref
 * `refs/beep/orchestrator` of `origin`, which every machine and provider reads with git. A claim is a commit on the
 * ref's tip, pushed without force, so two claims at once cannot both win.
 *
 * **Details**
 *
 * Must not break: the record is public, as the repository is. It holds only what a pull request's provenance footer
 * already publishes (session and thread ids, titles, harness, model) and a machine's name. No field holds an
 * environment id, a host address, a token or a brief, and none may be added.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { SessionFacts } from "../Pr/Provenance.schema.ts"

/**
 * The ref the record lives on, on `origin`.
 *
 * @category constants
 */
export const roleRef = "refs/beep/orchestrator"

/**
 * The file the record is, at the root of the ref's tree.
 *
 * @category constants
 */
export const roleFile = "orchestrator.json"

/**
 * The sweep's interval in minutes when a record does not say otherwise: 30 (goals/orchestrate, decisions).
 *
 * @category constants
 */
export const defaultSweepMinutes = 30

/**
 * A machine's name, as `uname -n` prints it
 *
 * @category models
 */
export const MachineName = S.String.check(S.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$/)).pipe(
  $I.annotate("MachineName", { description: "A machine's name, as uname -n prints it" })
)

export type MachineName = typeof MachineName.Type

export declare namespace MachineName {
  /**
   * The encoded form accepted by the `MachineName` schema.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Which holding of the role a record is: 1 for the first claim, one more at each claim after
 *
 * @category models
 */
export const Generation = S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
  $I.annotate("Generation", { description: "Which holding of the role a record is, counted from 1" })
)

export type Generation = typeof Generation.Type

export declare namespace Generation {
  /**
   * The encoded form accepted by the `Generation` schema.
   *
   * @category models
   */
  export type Encoded = number
}

/**
 * How the holder came to hold the role
 *
 * **Details**
 *
 * `Claimed` from an empty or released record, `LeaseLapsed` from a holder that stopped renewing, `HandedOver` from the
 * holder's own handover (step 2).
 *
 * @category models
 */
export const Taken = LiteralKit(["Claimed", "LeaseLapsed", "HandedOver"]).pipe(
  $I.annotate("Taken", { description: "How the holder came to hold the role" })
)

export type Taken = typeof Taken.Type

export declare namespace Taken {
  /**
   * The encoded form accepted by the `Taken` schema.
   *
   * @category models
   */
  export type Encoded = Taken
}

/**
 * The session that holds the role, and the machine it runs on
 *
 * @category models
 */
export class Holder extends S.Opaque<Holder, { readonly brand: unique symbol }>()(
  S.Struct({
    session: SessionFacts.pipe(S.annotateKey({ description: "The session, as its provenance footer names it" })),
    machine: MachineName.pipe(S.annotateKey({ description: "The machine the session runs on" }))
  }).pipe($I.annotate("Holder", { description: "The session that holds the role, and the machine it runs on" }))
) {}

export declare namespace Holder {
  /**
   * The encoded form accepted by the `Holder` schema.
   *
   * @category models
   */
  export interface Encoded {
    readonly session: SessionFacts.Encoded
    readonly machine: string
  }
}

/**
 * The record of who holds the orchestrator role
 *
 * **Details**
 *
 * The lease lapses twice the sweep's interval after `renewedAt` (goals/orchestrate, decision "a lease lapses after
 * two missed sweeps"). A released record keeps its last holder and generation so the next claim counts on from it.
 *
 * @category models
 */
export class RoleRecord extends S.Opaque<RoleRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.Literal(1).pipe(S.annotateKey({ description: "The record's format" })),
    generation: Generation.pipe(S.annotateKey({ description: "Which holding of the role this is" })),
    holder: Holder.pipe(S.annotateKey({ description: "Who holds the role, or held it last when released" })),
    taken: Taken.pipe(S.annotateKey({ description: "How the holder came to hold it" })),
    takenAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the holder took it" })),
    renewedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the holder last renewed the lease" })),
    released: S.Boolean.pipe(S.annotateKey({ description: "Whether the holder let the role go" })),
    sweepMinutes: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The sweep's interval in minutes; the lease lapses after two of them" })
    ),
    predecessor: Holder.pipe(
      S.annotateKey({ description: "Who held the role before this generation" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("RoleRecord", { description: "The record of who holds the orchestrator role" }))
) {
  static readonly FromJson = S.fromJsonString(RoleRecord).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace RoleRecord {
  /**
   * The encoded form accepted by the `RoleRecord` schema.
   *
   * @category models
   */
  export interface Encoded {
    readonly version: 1
    readonly generation: number
    readonly holder: Holder.Encoded
    readonly taken: Taken.Encoded
    readonly takenAt: string
    readonly renewedAt: string
    readonly released: boolean
    readonly sweepMinutes: number
    readonly predecessor?: Holder.Encoded
  }
}

/**
 * The ref's tip as read: the commit it points at and the record that commit holds, both absent before the first claim
 *
 * **Details**
 *
 * A write names the tip it read; the push is refused when the ref has moved since, which is what keeps two claims from
 * both winning.
 *
 * @category models
 */
export class RoleTip extends S.Opaque<RoleTip, { readonly brand: unique symbol }>()(
  S.Struct({
    commit: S.String.check(S.isPattern(/^[0-9a-f]{40,64}$/)).pipe(
      S.annotateKey({ description: "The commit the ref points at" }),
      S.OptionFromOptionalKey
    ),
    record: RoleRecord.pipe(S.annotateKey({ description: "The record that commit holds" }), S.OptionFromOptionalKey)
  }).pipe($I.annotate("RoleTip", { description: "The ref's tip as read, and the record it holds" }))
) {}

export declare namespace RoleTip {
  /**
   * The encoded form accepted by the `RoleTip` schema.
   *
   * @category models
   */
  export interface Encoded {
    readonly commit?: string
    readonly record?: RoleRecord.Encoded
  }
}

const generationKey = Generation.pipe(S.annotateKey({ description: "The generation of the record" }))
const holderKey = Holder.pipe(S.annotateKey({ description: "The session that holds the role" }))
const atKey = S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "The instant" }))
const saidKey = S.String.pipe(S.annotateKey({ description: "What git or the record said, on one line" }))

/**
 * What an orchestrator command found or did, one line each
 *
 * @category models
 */
export const RoleFinding = S.TaggedUnion({
  Empty: {},
  Held: { generation: generationKey, holder: holderKey, lapsesAt: atKey },
  Lapsed: { generation: generationKey, holder: holderKey, lapsedAt: atKey },
  Released: { generation: generationKey, holder: holderKey },
  Claimed: { generation: generationKey, holder: holderKey, lapsesAt: atKey },
  Renewed: { generation: generationKey, lapsesAt: atKey },
  LetGo: { generation: generationKey },
  HeldByAnother: { generation: generationKey, holder: holderKey, lapsesAt: atKey },
  NotHolder: { generation: generationKey, holder: holderKey },
  Unidentified: {},
  StaleTip: {},
  StoreFailed: { said: saidKey }
}).pipe($I.annotate("RoleFinding", { description: "What an orchestrator command found or did" }))

export type RoleFinding = typeof RoleFinding.Type

export declare namespace RoleFinding {
  /**
   * What an orchestrator command found or did, written out
   *
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Empty" }
    | { readonly _tag: "Held"; readonly generation: number; readonly holder: Holder.Encoded; readonly lapsesAt: string }
    | {
        readonly _tag: "Lapsed"
        readonly generation: number
        readonly holder: Holder.Encoded
        readonly lapsedAt: string
      }
    | { readonly _tag: "Released"; readonly generation: number; readonly holder: Holder.Encoded }
    | {
        readonly _tag: "Claimed"
        readonly generation: number
        readonly holder: Holder.Encoded
        readonly lapsesAt: string
      }
    | { readonly _tag: "Renewed"; readonly generation: number; readonly lapsesAt: string }
    | { readonly _tag: "LetGo"; readonly generation: number }
    | {
        readonly _tag: "HeldByAnother"
        readonly generation: number
        readonly holder: Holder.Encoded
        readonly lapsesAt: string
      }
    | { readonly _tag: "NotHolder"; readonly generation: number; readonly holder: Holder.Encoded }
    | { readonly _tag: "Unidentified" }
    | { readonly _tag: "StaleTip" }
    | { readonly _tag: "StoreFailed"; readonly said: string }
}
