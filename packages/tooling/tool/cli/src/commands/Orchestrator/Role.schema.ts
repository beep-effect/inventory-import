/**
 * The record of who holds the orchestrator role: one `orchestrator.json` on the ref
 * `roleRef` of `origin`, which every machine and provider reads with git. A claim is a commit on the
 * ref's tip, pushed without force, so two claims at once cannot both win.
 *
 * **Details**
 *
 * Must not break: the record is public, as the repository is. It holds only what a pull request's provenance footer
 * already publishes (session and thread ids, titles, harness, model) and a machine's name. No field holds an
 * environment id, a host address, a token or a brief, and none may be added. The register's free text refuses a web
 * address, a host address and a token as it is decoded.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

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
 * The sweep's interval in minutes when a record does not say otherwise: 30.
 *
 * @category constants
 */
export const defaultSweepMinutes = 30

/**
 * A machine's name, as uname -n prints it
 *
 * @see {@link MachineName.Encoded} for the machine name supplied as a string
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
   * @see {@link MachineName} for the schema that checks the machine name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Which holding of the role a record is, counted from 1
 *
 * **Details**
 *
 * 1 for the first claim, one more at each claim after.
 *
 * @see {@link Generation.Encoded} for the generation supplied as a number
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
   * @see {@link Generation} for the schema that checks the generation supplied as a number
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
 * holder's own handover.
 *
 * @see {@link Taken.Encoded} for the accepted taken values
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
   * @see {@link Taken} for the schema that checks the accepted taken values
   * @category models
   */
  export type Encoded = Taken
}

/**
 * The session that holds the role, and the machine it runs on
 *
 * @see {@link RoleHolder.Encoded} for the `session` and `machine` fields
 * @see {@link MachineName} for the rules for naming the host
 * @category models
 */
export class RoleHolder extends S.Opaque<RoleHolder, { readonly brand: unique symbol }>()(
  S.Struct({
    session: SessionFacts.pipe(S.annotateKey({ description: "The session, as its provenance footer names it" })),
    machine: MachineName.pipe(S.annotateKey({ description: "The machine the session runs on" }))
  }).pipe($I.annotate("RoleHolder", { description: "The session that holds the role, and the machine it runs on" }))
) {}

export declare namespace RoleHolder {
  /**
   * The encoded form accepted by the `RoleHolder` schema.
   *
   * @see {@link RoleHolder} for the schema that checks the `session` and `machine` fields
   * @category models
   */
  export interface Encoded {
    readonly session: SessionFacts.Encoded
    readonly machine: string
  }
}

/** A web address, a host's numeric address, or the start of a token a provider issues. */
const privateWords =
  /(?:[a-z][a-z0-9+.-]*:\/\/|\b\d{1,3}(?:\.\d{1,3}){3}\b|\b(?:gh[pousr]_|github_pat_|sk-|xox[abpr]-|AKIA|AIza)[A-Za-z0-9_-]{8,})/iu

const publicOnly = S.makeFilter((text: string) => O.isNone(Str.match(privateWords)(text)), {
  description: "no web address, host address or token, since the record is public"
})

/**
 * A unit's name in the register
 *
 * **Details**
 *
 * Letters, digits, `.`, `_` and `-`, unique among the register's rows.
 *
 * @see {@link RegisterUnitId.Encoded} for the register unit id supplied as a string
 * @category models
 */
export const RegisterUnitId = S.String.check(S.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/)).pipe(
  $I.annotate("RegisterUnitId", { description: "A unit's name in the register" })
)

export type RegisterUnitId = typeof RegisterUnitId.Type

export declare namespace RegisterUnitId {
  /**
   * The encoded form accepted by the `RegisterUnitId` schema.
   *
   * @see {@link RegisterUnitId} for the schema that checks the register unit id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * What kind of unit a register row is
 *
 * **Details**
 *
 * `thread` is a T3 thread (a lane before its pull request, a Codex lane), `child-task` a task a thread started,
 * `background-job` a process left running on a machine, `timer` a systemd timer, `scheduled-task` a T3 scheduled wake.
 *
 * @see {@link RegisterKind.Encoded} for the accepted register kind values
 * @category models
 */
// literal-case: typed on the command line (`beep orchestrator register add --kind child-task`)
export const RegisterKind = LiteralKit(["thread", "child-task", "background-job", "timer", "scheduled-task"]).pipe(
  $I.annotate("RegisterKind", { description: "What kind of unit a register row is" })
)

export type RegisterKind = typeof RegisterKind.Type

export declare namespace RegisterKind {
  /**
   * The encoded form accepted by the `RegisterKind` schema.
   *
   * @see {@link RegisterKind} for the schema that checks the accepted register kind values
   * @category models
   */
  export type Encoded = RegisterKind
}

/**
 * Where a unit is reached
 *
 * **Details**
 *
 * A T3 thread id, a task id, a systemd unit's name or a scheduled task's id: one word, never an environment id, a web
 * address or a host address.
 *
 * @see {@link RegisterAddress.Encoded} for the register address supplied as a string
 * @category models
 */
export const RegisterAddress = S.String.check(S.isPattern(/^[A-Za-z0-9][A-Za-z0-9._:@/-]{0,127}$/), publicOnly).pipe(
  $I.annotate("RegisterAddress", { description: "Where a unit is reached" })
)

export type RegisterAddress = typeof RegisterAddress.Type

export declare namespace RegisterAddress {
  /**
   * The encoded form accepted by the `RegisterAddress` schema.
   *
   * @see {@link RegisterAddress} for the schema that checks the register address supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Where a unit stands
 *
 * **Details**
 *
 * `running` while it works, `waiting` while something it waits on holds it, `stopped` once it ended and before it is
 * retired.
 *
 * @see {@link RegisterState.Encoded} for the accepted register state values
 * @category models
 */
// literal-case: typed on the command line (`beep orchestrator register add --state waiting`)
export const RegisterState = LiteralKit(["running", "waiting", "stopped"]).pipe(
  $I.annotate("RegisterState", { description: "Where a unit stands" })
)

export type RegisterState = typeof RegisterState.Type

export declare namespace RegisterState {
  /**
   * The encoded form accepted by the `RegisterState` schema.
   *
   * @see {@link RegisterState} for the schema that checks the accepted register state values
   * @category models
   */
  export type Encoded = RegisterState
}

/**
 * One public line of the register
 *
 * **Details**
 *
 * What a unit owns, what it waits on, or its orphan plan: one printable line, trimmed, 1 to 200 characters, with no
 * web address, host address or token, since the record is public.
 *
 * @see {@link RegisterText.Encoded} for the register text supplied as a string
 * @see {@link RegisterUnit} for how a unit records its responsibilities and dependencies
 * @category models
 */
export const RegisterText = S.String.check(
  S.isTrimmed(),
  S.isBetweenCodePoints(1, 200),
  S.isPattern(/^[^\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069]+$/u),
  publicOnly
).pipe(
  $I.annotate("RegisterText", { description: "One public line of the register" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type RegisterText = typeof RegisterText.Type

export declare namespace RegisterText {
  /**
   * The encoded form accepted by the `RegisterText` schema.
   *
   * @see {@link RegisterText} for the schema that checks the register text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A unit the orchestrator coordinates that no pull request names
 *
 * **Details**
 *
 * A lane before its pull request, a child task, a background job, a timer or a scheduled wake: where it is reached,
 * on which machine, what it owns, where it stands, what it waits on, when it was last heard from, and what to do
 * when nobody can reach it. The orphan plan is written with the unit's first row, before it is needed.
 *
 * @see {@link RegisterUnit.Encoded} for fields such as `id` and `kind`
 * @category models
 */
export class RegisterUnit extends S.Opaque<RegisterUnit, { readonly brand: unique symbol }>()(
  S.Struct({
    id: RegisterUnitId.pipe(S.annotateKey({ description: "The unit's name, unique in the register" })),
    kind: RegisterKind.pipe(S.annotateKey({ description: "What kind of unit it is" })),
    address: RegisterAddress.pipe(S.annotateKey({ description: "Where it is reached" })),
    machine: MachineName.pipe(S.annotateKey({ description: "The machine it runs on" })),
    owns: RegisterText.pipe(S.annotateKey({ description: "What it owns" })),
    state: RegisterState.pipe(S.annotateKey({ description: "Where it stands" })),
    waitsOn: RegisterText.pipe(S.annotateKey({ description: "What it waits on" }), S.OptionFromOptionalKey),
    lastContact: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When it was last heard from" })),
    orphanPlan: RegisterText.pipe(S.annotateKey({ description: "What to do when nobody can reach it" }))
  }).pipe(
    $I.annotate("RegisterUnit", { description: "A unit the orchestrator coordinates that no pull request names" })
  )
) {}

export declare namespace RegisterUnit {
  /**
   * The encoded form accepted by the `RegisterUnit` schema.
   *
   * @see {@link RegisterUnit} for the schema that checks fields such as `id` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly kind: RegisterKind.Encoded
    readonly address: string
    readonly machine: string
    readonly owns: string
    readonly state: RegisterState.Encoded
    readonly waitsOn?: string
    readonly lastContact: string
    readonly orphanPlan: string
  }
}

/**
 * The record of who holds the orchestrator role
 *
 * **Details**
 *
 * The lease lapses twice the sweep's interval after `renewedAt`, so a holder that misses two sweeps loses the role.
 * A released record keeps its last holder and generation so the next claim counts on from it. The register moves
 * with the role: every write copies it forward, and a record written before the register existed reads as an empty
 * one.
 *
 * @see {@link RoleRecord.Encoded} for fields such as `version` and `generation`
 * @see {@link RegisterUnit} for the entries that move with the role
 * @category models
 */
export class RoleRecord extends S.Opaque<RoleRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.Literal(1).pipe(S.annotateKey({ description: "The record's format" })),
    generation: Generation.pipe(S.annotateKey({ description: "Which holding of the role this is" })),
    holder: RoleHolder,
    taken: Taken.pipe(S.annotateKey({ description: "How the holder came to hold it" })),
    takenAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the holder took it" })),
    renewedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the holder last renewed the lease" })),
    released: S.Boolean.pipe(S.annotateKey({ description: "Whether the holder let the role go" })),
    sweepMinutes: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The sweep's interval in minutes; the lease lapses after two of them" })
    ),
    predecessor: S.OptionFromOptionalKey(RoleHolder),
    register: S.Array(RegisterUnit).pipe(
      S.annotateKey({ description: "The units the role coordinates that no pull request names" }),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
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
   * @see {@link RoleRecord} for the schema that checks fields such as `version` and `generation`
   * @category models
   */
  export interface Encoded {
    readonly version: 1
    readonly generation: number
    readonly holder: RoleHolder.Encoded
    readonly taken: Taken.Encoded
    readonly takenAt: string
    readonly renewedAt: string
    readonly released: boolean
    readonly sweepMinutes: number
    readonly predecessor?: RoleHolder.Encoded
    readonly register?: ReadonlyArray<RegisterUnit.Encoded>
  }
}

/**
 * The ref's tip as read, and the record it holds
 *
 * **Details**
 *
 * The commit the ref points at and the record that commit holds are both absent before the first claim.
 * A write names the tip it read; the push is refused when the ref has moved since, which is what keeps two claims from
 * both winning.
 *
 * @see {@link RoleTip.Encoded} for the `commit` and `record` fields
 * @see {@link RoleRecord} for the record stored at this commit
 * @category models
 */
export class RoleTip extends S.Opaque<RoleTip, { readonly brand: unique symbol }>()(
  S.Struct({
    commit: S.String.check(S.isPattern(/^[0-9a-f]{40,64}$/)).pipe(
      S.annotateKey({ description: "The commit the ref points at" }),
      S.OptionFromOptionalKey
    ),
    record: S.OptionFromOptionalKey(RoleRecord)
  }).pipe($I.annotate("RoleTip", { description: "The ref's tip as read, and the record it holds" }))
) {}

export declare namespace RoleTip {
  /**
   * The encoded form accepted by the `RoleTip` schema.
   *
   * @see {@link RoleTip} for the schema that checks the `commit` and `record` fields
   * @category models
   */
  export interface Encoded {
    readonly commit?: string
    readonly record?: RoleRecord.Encoded
  }
}

const generationKey = Generation.pipe(S.annotateKey({ description: "The generation of the record" }))
const atKey = S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "The instant" }))
const saidKey = S.String.pipe(S.annotateKey({ description: "What git or the record said, on one line" }))
const unitKey = RegisterUnitId.pipe(S.annotateKey({ description: "The unit's name in the register" }))

/**
 * What an orchestrator command found or did
 *
 * @see {@link RoleFinding.Encoded} for the cases tagged `Empty` and `Held` among others
 * @category models
 */
export const RoleFinding = S.TaggedUnion({
  Empty: {},
  Held: { generation: generationKey, holder: RoleHolder, lapsesAt: atKey },
  Lapsed: { generation: generationKey, holder: RoleHolder, lapsedAt: atKey },
  Released: { generation: generationKey, holder: RoleHolder },
  Claimed: { generation: generationKey, holder: RoleHolder, lapsesAt: atKey },
  Renewed: { generation: generationKey, lapsesAt: atKey },
  LetGo: { generation: generationKey },
  HandedOver: { generation: generationKey, holder: RoleHolder, lapsesAt: atKey },
  HeldByAnother: { generation: generationKey, holder: RoleHolder, lapsesAt: atKey },
  NotHolder: { generation: generationKey, holder: RoleHolder },
  DelegatedThread: {},
  Unidentified: {},
  StaleTip: {},
  StoreFailed: { said: saidKey },
  UnitAdded: { generation: generationKey, id: unitKey },
  UnitRetired: { generation: generationKey, id: unitKey },
  UnitConverted: { generation: generationKey, id: unitKey },
  UnitListed: { unit: RegisterUnit },
  RegisterEmpty: { generation: generationKey },
  NoOrphanPlan: { id: unitKey },
  UnitExists: { id: unitKey },
  NoSuchUnit: { id: unitKey }
}).pipe($I.annotate("RoleFinding", { description: "What an orchestrator command found or did" }))

export type RoleFinding = typeof RoleFinding.Type

export declare namespace RoleFinding {
  /**
   * What an orchestrator command found or did, written out
   *
   * @see {@link RoleFinding} for the schema that checks the cases tagged `Empty` and `Held` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Empty" }
    | {
        readonly _tag: "Held"
        readonly generation: number
        readonly holder: RoleHolder.Encoded
        readonly lapsesAt: string
      }
    | {
        readonly _tag: "Lapsed"
        readonly generation: number
        readonly holder: RoleHolder.Encoded
        readonly lapsedAt: string
      }
    | { readonly _tag: "Released"; readonly generation: number; readonly holder: RoleHolder.Encoded }
    | {
        readonly _tag: "Claimed"
        readonly generation: number
        readonly holder: RoleHolder.Encoded
        readonly lapsesAt: string
      }
    | { readonly _tag: "Renewed"; readonly generation: number; readonly lapsesAt: string }
    | { readonly _tag: "LetGo"; readonly generation: number }
    | {
        readonly _tag: "HandedOver"
        readonly generation: number
        readonly holder: RoleHolder.Encoded
        readonly lapsesAt: string
      }
    | {
        readonly _tag: "HeldByAnother"
        readonly generation: number
        readonly holder: RoleHolder.Encoded
        readonly lapsesAt: string
      }
    | { readonly _tag: "NotHolder"; readonly generation: number; readonly holder: RoleHolder.Encoded }
    | { readonly _tag: "DelegatedThread" }
    | { readonly _tag: "Unidentified" }
    | { readonly _tag: "StaleTip" }
    | { readonly _tag: "StoreFailed"; readonly said: string }
    | { readonly _tag: "UnitAdded"; readonly generation: number; readonly id: string }
    | { readonly _tag: "UnitRetired"; readonly generation: number; readonly id: string }
    | { readonly _tag: "UnitConverted"; readonly generation: number; readonly id: string }
    | { readonly _tag: "UnitListed"; readonly unit: RegisterUnit.Encoded }
    | { readonly _tag: "RegisterEmpty"; readonly generation: number }
    | { readonly _tag: "NoOrphanPlan"; readonly id: string }
    | { readonly _tag: "UnitExists"; readonly id: string }
    | { readonly _tag: "NoSuchUnit"; readonly id: string }
}
