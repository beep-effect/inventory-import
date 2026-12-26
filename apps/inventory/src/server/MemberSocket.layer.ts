/**
 * The models with their live reads served on sockets the site Worker makes itself.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import type { SocketEnds } from "./MemberSocket.rules.ts"
import { served } from "./MemberSocket.rules.ts"
import type { ModelsShape } from "./Models.service.ts"
import { Models } from "./Models.service.ts"

/**
 * The models with every live read served on a socket made by `ends`. Calls pass as they are.
 *
 * @category layers
 */
export const liveReadsOn = (ends: () => SocketEnds) =>
  Layer.effect(
    Models,
    Effect.gen(function* () {
      const models = yield* Models
      const assistant: ModelsShape["assistant"] = models.assistant
      const usageServer: ModelsShape["usageServer"] = models.usageServer
      const catalogServer: ModelsShape["catalogServer"] = models.catalogServer
      const catalogMcp: ModelsShape["catalogMcp"] = models.catalogMcp
      const catalogMember: ModelsShape["catalogMember"] = models.catalogMember
      const member: ModelsShape["member"] = (call) =>
        O.isNone(call.addressedMember)
          ? models.member(call)
          : Effect.flatMap(served({ call, member: models.member, ends }), ({ answer }) => answer)
      const accessServer: ModelsShape["accessServer"] = models.accessServer
      const accessMember: ModelsShape["accessMember"] = models.accessMember
      const knowledgeServer: ModelsShape["knowledgeServer"] = models.knowledgeServer
      const knowledgeMember: ModelsShape["knowledgeMember"] = models.knowledgeMember
      const removeOrganization: ModelsShape["removeOrganization"] = models.removeOrganization
      const found: ModelsShape["found"] = models.found
      const forgets: ModelsShape["forgets"] = models.forgets
      return Models.of({
        assistant,
        usageServer,
        catalogServer,
        catalogMember,
        catalogMcp,
        member,
        accessServer,
        accessMember,
        knowledgeServer,
        knowledgeMember,
        removeOrganization,
        found,
        forgets
      })
    })
  )
