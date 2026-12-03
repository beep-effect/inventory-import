/**
 * What lies under a row's decision: nothing, a level that was let go, or a decision kept in full. The one thing not to
 * break: the stored and sent level keeps its fields, with the change 0 for nothing and -1 for a level let go, as
 * `noLevel` and `letGo` write them.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"
import { Level, letGo, noLevel } from "./Level.value.ts"

/**
 * What lies under a row's decision.
 *
 * @category models
 * @since 0.0.0
 */
export const LevelKind = LiteralKit(["none", "letGo", "kept"]).pipe($I.annotate("LevelKind", {
  description: "What lies under a row's decision: nothing, a level let go, or a decision kept in full"
}))
/**
 * The decoded value of `LevelKind`.
 *
 * @category models
 * @since 0.0.0
 */
export type LevelKind = typeof LevelKind.Type
/** `LevelKind` on the wire. */
export declare namespace LevelKind {
  export type Encoded = "none" | "letGo" | "kept"
}

/**
 * Nothing under a row's decision: it is the row's first.
 *
 * @category models
 * @since 0.0.0
 */
export class NoLevel extends S.Opaque<NoLevel, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("none") }).pipe($I.annotate("NoLevel", {
    description: "Nothing under a row's decision"
  }))
) {}
/** `NoLevel` in memory. */
export declare namespace NoLevel {
  export interface Encoded {
    readonly kind: "none"
  }
}

/**
 * A level that was let go: an undo stops here and says so.
 *
 * @category models
 * @since 0.0.0
 */
export class LetGo extends S.Opaque<LetGo, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("letGo") }).pipe($I.annotate("LetGo", {
    description: "A level under a row's decision that was let go"
  }))
) {}
/** `LetGo` in memory. */
export declare namespace LetGo {
  export interface Encoded {
    readonly kind: "letGo"
  }
}

/** A change that names a decision: changes are numbered from 1. */
const ChangeFromOne = Level.fields.change.check(S.isGreaterThanOrEqualTo(1))

/**
 * A decision kept in full under the current one: the change that recorded it (from 1), who made it, in which step,
 * its flags, the matching it was made on, its label and the sizes of its texts.
 *
 * @category models
 * @since 0.0.0
 */
export class KeptLevel extends S.Opaque<KeptLevel, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("kept"),
    ...Level.fields,
    change: ChangeFromOne.pipe(S.annotateKey({ description: "The change that recorded it, from 1" }))
  }).pipe($I.annotate("KeptLevel", { description: "A decision kept in full under the current one" }))
) {}
/** `KeptLevel` in memory. */
export declare namespace KeptLevel {
  export interface Encoded {
    readonly kind: "kept"
    readonly change: number
    readonly by: string
    readonly step: string
    readonly flags: string
    readonly madeOn: number
    readonly label: string
    readonly bySize: number
    readonly stepSize: number
    readonly flagsSize: number
    readonly labelSize: number
  }
}

/**
 * What lies under a row's decision, as a union read with its own `match` and `guards`.
 *
 * @category models
 * @since 0.0.0
 */
export const LevelState = LevelKind.mapMembers(() => Tuple.make(NoLevel, LetGo, KeptLevel)).pipe(
  S.toTaggedUnion("kind")
)
/**
 * The decoded value of `LevelState`.
 *
 * @category models
 * @since 0.0.0
 */
export type LevelState = typeof LevelState.Type
/** `LevelState` in memory. */
export declare namespace LevelState {
  export type Encoded = NoLevel.Encoded | LetGo.Encoded | KeptLevel.Encoded
}

/** The level `noLevel` writes, field by field: nothing else reads as nothing under. */
class NoLevelFields extends S.Opaque<NoLevelFields, { readonly brand: unique symbol }>()(
  S.Struct({
    change: S.Literal(noLevel.change),
    by: S.Literal(noLevel.by),
    step: S.Literal(noLevel.step),
    flags: S.Literal(noLevel.flags),
    madeOn: S.Literal(noLevel.madeOn),
    label: S.Literal(noLevel.label),
    bySize: S.Literal(noLevel.bySize),
    stepSize: S.Literal(noLevel.stepSize),
    flagsSize: S.Literal(noLevel.flagsSize),
    labelSize: S.Literal(noLevel.labelSize)
  }).pipe($I.annotate("NoLevelFields", { description: "The level noLevel writes, field by field" }))
) {}
/** `NoLevelFields` on the wire. */
declare namespace NoLevelFields {
  export interface Encoded {
    readonly change: number
    readonly by: string
    readonly step: string
    readonly flags: string
    readonly madeOn: number
    readonly label: string
    readonly bySize: number
    readonly stepSize: number
    readonly flagsSize: number
    readonly labelSize: number
  }
}

/** The level `letGo` writes, field by field: nothing else reads as a level let go. */
class LetGoFields extends S.Opaque<LetGoFields, { readonly brand: unique symbol }>()(
  S.Struct({
    change: S.Literal(letGo.change),
    by: S.Literal(letGo.by),
    step: S.Literal(letGo.step),
    flags: S.Literal(letGo.flags),
    madeOn: S.Literal(letGo.madeOn),
    label: S.Literal(letGo.label),
    bySize: S.Literal(letGo.bySize),
    stepSize: S.Literal(letGo.stepSize),
    flagsSize: S.Literal(letGo.flagsSize),
    labelSize: S.Literal(letGo.labelSize)
  }).pipe($I.annotate("LetGoFields", { description: "The level letGo writes, field by field" }))
) {}
/** `LetGoFields` on the wire. */
declare namespace LetGoFields {
  export interface Encoded {
    readonly change: number
    readonly by: string
    readonly step: string
    readonly flags: string
    readonly madeOn: number
    readonly label: string
    readonly bySize: number
    readonly stepSize: number
    readonly flagsSize: number
    readonly labelSize: number
  }
}

/** A level whose change names a decision, from 1. */
class KeptFields extends S.Opaque<KeptFields, { readonly brand: unique symbol }>()(
  S.Struct({ ...Level.fields, change: ChangeFromOne }).pipe($I.annotate("KeptFields", {
    description: "A level whose change names a decision, from 1"
  }))
) {}
/** `KeptFields` on the wire. */
declare namespace KeptFields {
  export interface Encoded {
    readonly change: number
    readonly by: string
    readonly step: string
    readonly flags: string
    readonly madeOn: number
    readonly label: string
    readonly bySize: number
    readonly stepSize: number
    readonly flagsSize: number
    readonly labelSize: number
  }
}

/**
 * A level as a row keeps it, read as what lies under the decision, and written back as the same fields: `noLevel` is
 * nothing, `letGo` a level let go, and a level whose change is from 1 a decision kept in full. Any other level (a
 * change of 0 or -1 with texts, a change below -1) is refused.
 *
 * **Details**
 *
 * The stored and sent level keeps its fields. The model's lock reads `under.change` as 0, -1 or a change as written:
 * family B of step 9 of schema-and-unions moves those bodies to this union.
 *
 * @category models
 * @since 0.0.0
 */
export const LevelStateFromLevel = S.Union([
  NoLevelFields.pipe(
    S.decodeTo(NoLevel, {
      decode: SchemaGetter.transform(() => NoLevel.make({})),
      encode: SchemaGetter.transform(() => NoLevelFields.make({ ...noLevel }))
    })
  ),
  LetGoFields.pipe(
    S.decodeTo(LetGo, {
      decode: SchemaGetter.transform(() => LetGo.make({})),
      encode: SchemaGetter.transform(() => LetGoFields.make({ ...letGo }))
    })
  ),
  KeptFields.pipe(
    S.decodeTo(KeptLevel, {
      decode: SchemaGetter.transform((level) => KeptLevel.make({ ...level })),
      encode: SchemaGetter.transform(({ kind: _kind, ...level }: KeptLevel.Encoded) => KeptFields.make(level))
    })
  )
]).pipe($I.annotate("LevelStateFromLevel", {
  description: "A row's level read as nothing under, a level let go, or a decision kept in full"
}))
/**
 * The decoded value of `LevelStateFromLevel`.
 *
 * @category models
 * @since 0.0.0
 */
export type LevelStateFromLevel = typeof LevelStateFromLevel.Type
/** `LevelStateFromLevel` on the wire: a level's fields. */
export declare namespace LevelStateFromLevel {
  export type Encoded = Level.Encoded
}
