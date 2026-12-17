/**
 * Organization isolation and replacement on the migrated test database.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import { TeamChannelSetting, TeamChannelWriter } from "@inventory/catalog-domain/Import/TeamChannelSetting.port"
import { TeamChannelSettingD1, TeamChannelWriterD1 } from "@inventory/catalog-host/TeamChannelSettingD1"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { TestDatabase } from "./support/app.ts"

const settings = Layer.merge(TeamChannelSettingD1, TeamChannelWriterD1).pipe(Layer.provide(TestDatabase))

layer(settings)("team channel on D1", (it) => {
  it.effect(
    "replaces and clears only the caller's organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, TeamChannelSetting | TeamChannelWriter> {
      const read = yield* TeamChannelSetting
      const write = yield* TeamChannelWriter
      const prairie = OrganizationId.make("org_prairie")
      const north = OrganizationId.make("org_northline")
      const dana = MemberId.make("mem_dana")
      const unset = yield* read.channelOf(prairie)
      expect(unset).toEqual(O.none())
      yield* write.setChannel(prairie, "12345678901234567890", dana)
      const longest = yield* read.channelOf(prairie)
      expect(longest).toEqual(O.some("12345678901234567890"))
      const otherUnset = yield* read.channelOf(north)
      expect(otherUnset).toEqual(O.none())
      yield* write.setChannel(north, "345", MemberId.make("mem_elena"))
      yield* write.setChannel(prairie, "234", dana)
      const replaced = yield* read.channelOf(prairie)
      expect(replaced).toEqual(O.some("234"))
      yield* write.clearChannel(prairie)
      const cleared = yield* read.channelOf(prairie)
      expect(cleared).toEqual(O.none())
      const otherKept = yield* read.channelOf(north)
      expect(otherKept).toEqual(O.some("345"))
    })
  )
})
