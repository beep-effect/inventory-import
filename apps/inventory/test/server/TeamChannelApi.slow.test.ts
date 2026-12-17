/**
 * Authorization and validation through the catalog's HTTP handlers on D1.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpApiTest from "effect/http-api/HttpApiTest"

import { InvalidTeamChannel } from "@inventory/catalog-contract/Catalog.contract"
import { Forbidden } from "@inventory/kernel/AccessError"

import { Api } from "../../src/api/v1/Api.contract.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"

layer(TypedApp)("team channel permissions", (it) => {
  it.effect(
    "a member reads the channel, only admins replace or clear it, and a bad ID leaves it intact",
    // literal-case: HttpApi group name.
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestApiNeeds<"imports">> {
      const { imports } = yield* HttpApiTest.groups(Api, ["imports"])
      const admin = as("mem_dana")
      const editor = as("mem_marcus")
      const save = (channelId: string) => imports.setTeamChannel({ payload: { channelId } })
      yield* save("123456789012345678").pipe(admin, Effect.orDie)
      const read = yield* imports.teamChannel().pipe(editor, Effect.orDie)
      expect(read.channelId).toEqual(O.some("123456789012345678"))
      const refusedSave = yield* save("456").pipe(editor, Effect.flip, Effect.orDie)
      expect(S.is(Forbidden)(refusedSave)).toBe(true)
      const refusedClear = yield* imports.clearTeamChannel().pipe(editor, Effect.flip, Effect.orDie)
      expect(S.is(Forbidden)(refusedClear)).toBe(true)
      for (const value of ["", "#general", "123456789012345678901"]) {
        const failure = yield* save(value).pipe(admin, Effect.flip, Effect.orDie)
        expect(InvalidTeamChannel.is(failure)).toBe(true)
      }
      const saved = yield* imports.teamChannel().pipe(admin, Effect.orDie)
      expect(saved.channelId).toEqual(O.some("123456789012345678"))
      yield* imports.clearTeamChannel().pipe(admin, Effect.orDie)
      const cleared = yield* imports.teamChannel().pipe(admin, Effect.orDie)
      expect(cleared.channelId).toEqual(O.none())
    })
  )
})
