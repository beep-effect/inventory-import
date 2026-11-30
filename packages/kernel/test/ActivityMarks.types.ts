/**
 * Compile-only (report 14 sections 3.5 and 6.6): the marks `Model.fieldEvolve` puts on `Activity`'s four `Field`s
 * change no type (`reference`'s database variants also start as None, below). For each variant each field has, the decoded type, the encoded type and the constructor's input of
 * `Activity`'s variant field equal the unmarked field's, each way round; the insert variant of `id` is among them, so
 * `Activity.insert.make` still takes a value with no `id`. Not a `*.test.ts` file, so Vitest never collects it;
 * `tsconfig.test.json` compiles it, and a type that drifted makes an alias below fail to compile.
 *
 * @packageDocumentation
 */

import type * as S from "effect/Schema"
import type * as Types from "effect/Types"
import * as Model from "effect/schema/Model"

import { Activity } from "@inventory/kernel/Activity"
import { ActivityId, TraceId } from "@inventory/kernel/Ids"
import { DisplayName } from "@inventory/kernel/Text"

const id = Model.UuidV4Insert(ActivityId)
const agent = Model.FieldOption(DisplayName)
const createdAt = Model.DateTimeInsert
const reference = Model.FieldOption(TraceId)

/** Every side of two schemas agrees, compared in both directions. */
type Agree<Marked extends S.Top, Unmarked extends S.Top> = [
  Types.Equals<Marked["Type"], Unmarked["Type"]>,
  Types.Equals<Unmarked["Type"], Marked["Type"]>,
  Types.Equals<Marked["Encoded"], Unmarked["Encoded"]>,
  Types.Equals<Unmarked["Encoded"], Marked["Encoded"]>,
  Types.Equals<Marked["~type.make.in"], Unmarked["~type.make.in"]>,
  Types.Equals<Unmarked["~type.make.in"], Marked["~type.make.in"]>
] extends [true, true, true, true, true, true]
  ? true
  : false

type Holds<T extends true> = T

/** `id`: select, insert, update and json. */
export type IdVariants = readonly [
  Holds<Agree<typeof Activity.select.fields.id, typeof id.schemas.select>>,
  Holds<Agree<typeof Activity.insert.fields.id, typeof id.schemas.insert>>,
  Holds<Agree<typeof Activity.update.fields.id, typeof id.schemas.update>>,
  Holds<Agree<typeof Activity.json.fields.id, typeof id.schemas.json>>
]

/** `agent`: all six. */
export type AgentVariants = readonly [
  Holds<Agree<typeof Activity.select.fields.agent, typeof agent.schemas.select>>,
  Holds<Agree<typeof Activity.insert.fields.agent, typeof agent.schemas.insert>>,
  Holds<Agree<typeof Activity.update.fields.agent, typeof agent.schemas.update>>,
  Holds<Agree<typeof Activity.json.fields.agent, typeof agent.schemas.json>>,
  Holds<Agree<typeof Activity.jsonCreate.fields.agent, typeof agent.schemas.jsonCreate>>,
  Holds<Agree<typeof Activity.jsonUpdate.fields.agent, typeof agent.schemas.jsonUpdate>>
]

/** `createdAt`: select, insert and json. */
export type CreatedAtVariants = readonly [
  Holds<Agree<typeof Activity.select.fields.createdAt, typeof createdAt.schemas.select>>,
  Holds<Agree<typeof Activity.insert.fields.createdAt, typeof createdAt.schemas.insert>>,
  Holds<Agree<typeof Activity.json.fields.createdAt, typeof createdAt.schemas.json>>
]

/**
 * `reference`: the json variants as the unmarked field's; the database variants as it, but that their constructor
 * takes no `reference` (it starts as None).
 */
export type ReferenceVariants = readonly [
  Holds<Types.Equals<(typeof Activity.select.fields.reference)["Type"], (typeof reference.schemas.select)["Type"]>>,
  Holds<
    Types.Equals<(typeof Activity.select.fields.reference)["Encoded"], (typeof reference.schemas.select)["Encoded"]>
  >,
  Holds<
    Types.Equals<(typeof Activity.insert.fields.reference)["Encoded"], (typeof reference.schemas.insert)["Encoded"]>
  >,
  Holds<Agree<typeof Activity.json.fields.reference, typeof reference.schemas.json>>,
  Holds<Agree<typeof Activity.jsonCreate.fields.reference, typeof reference.schemas.jsonCreate>>,
  Holds<Agree<typeof Activity.jsonUpdate.fields.reference, typeof reference.schemas.jsonUpdate>>
]

/** `Activity.make` takes a value with no `reference`: the line of anything but a failed attempt leaves it out. */
export type MakeTakesNoReference = Holds<
  Types.Equals<{} extends Pick<(typeof Activity)["~type.make.in"], "reference"> ? true : false, true>
>

/** The class itself is the select variant's fields: its own constructor takes the same `id`. */
export type ClassId = Holds<Agree<(typeof Activity.fields)["id"], typeof id.schemas.select>>

/** `Activity.insert.make` takes a value with no `id`: the key is optional in its input. */
export type InsertTakesNoId = Holds<
  Types.Equals<{} extends Pick<(typeof Activity.insert)["~type.make.in"], "id"> ? true : false, true>
>
