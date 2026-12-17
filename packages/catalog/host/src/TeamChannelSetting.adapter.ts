/**
 * The model reads the same organization row that administrators edit through the website.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as SqlSchema from "effect/sql/SqlSchema"

import { eq } from "drizzle-orm"

import { D1, NoRows } from "@beep/d1/D1"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import type {
  TeamChannelSettingShape,
  TeamChannelWriterShape
} from "@inventory/catalog-domain/Import/TeamChannelSetting.port"
import { TeamChannelSetting, TeamChannelWriter } from "@inventory/catalog-domain/Import/TeamChannelSetting.port"
import { OrganizationId } from "@inventory/kernel/Ids"

import { teamChannel } from "./TeamChannel.table.ts"
import { catalogRows } from "./internal/catalogRows.ts"
import { storageRefused } from "./internal/storage.ts"

/**
 * Look up one organization's destination, leaving a missing row unset.
 *
 * @category layers
 */
export const TeamChannelSettingD1 = Layer.effect(
  TeamChannelSetting,
  Effect.gen(function* () {
    const query = yield* drizzleReads
    const find = SqlSchema.findOneOption({
      Request: OrganizationId,
      Result: catalogRows.teamChannel,
      execute: (id) => query((db) => db.select().from(teamChannel).where(eq(teamChannel.organizationId, id)))
    })
    const channelOf: TeamChannelSettingShape["channelOf"] = (id) =>
      find(id).pipe(
        Effect.map(O.map((row) => row.channelId)),
        storageRefused({ step: "TeamChannel.channelOf", during: "Read" })
      )
    return TeamChannelSetting.of({ channelOf })
  })
).pipe(Layer.provide(Drizzle.layer))

/**
 * Replace the channel and its attribution together, or delete the organization's row.
 *
 * @category layers
 */
export const TeamChannelWriterD1 = Layer.effect(
  TeamChannelWriter,
  Effect.gen(function* () {
    const { run } = yield* D1
    const save = yield* Drizzle.statement({
      Request: catalogRows.teamChannel,
      Result: NoRows,
      build: ({ db, request }) =>
        db
          .insert(teamChannel)
          .values(request)
          .onConflictDoUpdate({
            target: teamChannel.organizationId,
            set: { channelId: request.channelId, setBy: request.setBy, setAt: request.setAt }
          })
    })
    const remove = yield* Drizzle.statement({
      Request: OrganizationId,
      Result: NoRows,
      build: ({ db, request }) => db.delete(teamChannel).where(eq(teamChannel.organizationId, request))
    })
    const setChannel: TeamChannelWriterShape["setChannel"] = ({ organizationId, channelId, setBy }) =>
      DateTime.now.pipe(
        Effect.flatMap((setAt) => run(save(catalogRows.teamChannel.make({ organizationId, channelId, setBy, setAt })))),
        Effect.asVoid,
        storageRefused({ step: "TeamChannel.setChannel", during: "Write" })
      )
    const clearChannel: TeamChannelWriterShape["clearChannel"] = (id) =>
      run(remove(id)).pipe(Effect.asVoid, storageRefused({ step: "TeamChannel.clearChannel", during: "Write" }))
    return TeamChannelWriter.of({ setChannel, clearChannel })
  })
).pipe(Layer.provide(Drizzle.layer))
