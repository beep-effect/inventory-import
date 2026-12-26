/**
 * The People writer read through the site's session-scoped HTTP contract on the D1 fixture.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as SqlClient from "effect/sql/SqlClient"

import { PeopleWritePath } from "@inventory/access-contract/People/PeopleWritePath.read"
import { Founded, Unfounded } from "@inventory/access-domain/Organization/Organization.state"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { Api } from "../../src/api/v1/Api.contract.ts"
import type { ModelsShape } from "../../src/server/Models.service.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { ModelsInMemory, as, testAppOn } from "./support/app.ts"

const prairie = OrganizationId.make("org_prairie")
const northline = OrganizationId.make("org_northline")
const recordFounding = MutableRef.make<O.Option<boolean>>(O.some(true))
const recordReads = MutableRef.make<ReadonlyArray<OrganizationId>>([])
const unreachable = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({ message: "Network connection lost.", cause: "unreachable" })
})

type AccessServer = Effect.Success<ModelsShape["accessServer"]>

const AccessRecordFixture = Layer.effect(
  Models,
  Effect.gen(function* () {
    const real = yield* Models
    const assistant: ModelsShape["assistant"] = real.assistant
    const usageServer: ModelsShape["usageServer"] = real.usageServer
    const catalogServer: ModelsShape["catalogServer"] = real.catalogServer
    const catalogMcp: ModelsShape["catalogMcp"] = real.catalogMcp
    const catalogMember: ModelsShape["catalogMember"] = real.catalogMember
    const member: ModelsShape["member"] = real.member
    const accessMember: ModelsShape["accessMember"] = real.accessMember
    const knowledgeServer: ModelsShape["knowledgeServer"] = real.knowledgeServer
    const knowledgeMember: ModelsShape["knowledgeMember"] = real.knowledgeMember
    const removeOrganization: ModelsShape["removeOrganization"] = real.removeOrganization
    const found: ModelsShape["found"] = real.found
    const forgets: ModelsShape["forgets"] = real.forgets
    const get: AccessServer["OrganizationRecord"]["get"] = (organization) =>
      Effect.suspend(() => {
        MutableRef.update(recordReads, A.append(organization))
        return recordFounding.pipe(
          MutableRef.get,
          O.match({
            onNone: () => Effect.fail(unreachable),
            onSome: (founded): Effect.Effect<Founded | Unfounded> =>
              Effect.succeed(founded && organization === prairie ? Founded.make({ admins: 1 }) : Unfounded.make({}))
          })
        )
      })
    const accessServer: ModelsShape["accessServer"] = Effect.map(real.accessServer, (client) =>
      Struct.assign(client, { OrganizationRecord: Struct.assign(client.OrganizationRecord, { get }) })
    )
    return Models.of({
      assistant,
      usageServer,
      catalogServer,
      catalogMember,
      catalogMcp,
      member,
      accessMember,
      knowledgeServer,
      knowledgeMember,
      removeOrganization,
      found,
      forgets,
      accessServer
    })
  })
).pipe(Layer.provide(ModelsInMemory))

layer(testAppOn(AccessRecordFixture))("People write path", (it) => {
  it.effect(
    "reads each actor's organization, using either founding signal and failing when the record cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, TestApiNeeds<"people"> | SqlClient.SqlClient> {
      const client = yield* HttpApiTest.groups(Api, ["people"])
      const sql = yield* SqlClient.SqlClient
      const dana = as("mem_dana")
      const elena = as("mem_elena")
      const encode = S.encodeEffect(PeopleWritePath)

      const recordOnly: PeopleWritePath.Encoded = yield* client.people
        .writePath()
        .pipe(dana, Effect.flatMap(encode), Effect.orDie)
      const unfounded: PeopleWritePath.Encoded = yield* client.people
        .writePath()
        .pipe(elena, Effect.flatMap(encode), Effect.orDie)
      expect(PeopleWritePath.guards.Model(recordOnly)).toBe(true)
      expect(PeopleWritePath.guards.Stored(unfounded)).toBe(true)
      expect(MutableRef.get(recordReads)).toEqual([prairie, northline])

      yield* sql`INSERT INTO accessProjectionMarker (organizationId, projection, stream, seq)
        VALUES (${prairie}, 'MemberRows', 'Organization/org_prairie', 1)`.pipe(Effect.orDie)
      MutableRef.set(recordFounding, O.some(false))
      const markerOnly = yield* client.people.writePath().pipe(dana, Effect.orDie)
      expect(PeopleWritePath.guards.Model(markerOnly)).toBe(true)
      expect(MutableRef.get(recordReads)).toEqual([prairie, northline])

      MutableRef.set(recordFounding, O.none())
      const failed = yield* client.people.writePath().pipe(elena, Effect.flip, Effect.orDie)
      expect(failed).toEqual(StorageUnavailable.make({ during: "Read" }))
    })
  )
})
