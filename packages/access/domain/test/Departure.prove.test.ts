/**
 * A delete leaves the initial state. Prove checks only that limited claim for each rewrite.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"

import * as Prove from "@alchemy.run/domain/Prove"

import { ForgetMember } from "../src/Member/ForgetMember.rewrite.ts"
import { ForgetMemberAccount } from "../src/MemberAccount/ForgetMemberAccount.rewrite.ts"
import { ForgetOrganization } from "../src/Organization/ForgetOrganization.rewrite.ts"

layer(NodeServices.layer)("Departure", (it) => {
  it.effect(
    "each access rewrite deletes the selected instance",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Prove.ProveError | Prove.RewriteNotProved,
      FileSystem.FileSystem | Path.Path
    > {
      const organization = yield* Prove.rewrite(ForgetOrganization, {
        source: new URL("../src/Organization/ForgetOrganization.rewrite.ts", import.meta.url)
      })
      expect(organization.deletes).toBe(true)
      const member = yield* Prove.rewrite(ForgetMember, {
        source: new URL("../src/Member/ForgetMember.rewrite.ts", import.meta.url)
      })
      expect(member.deletes).toBe(true)
      const memberAccount = yield* Prove.rewrite(ForgetMemberAccount, {
        source: new URL("../src/MemberAccount/ForgetMemberAccount.rewrite.ts", import.meta.url)
      })
      expect(memberAccount.deletes).toBe(true)
    })
  )
})
