/**
 * Erase an organization in dependency order. Keep each address until the owning model and all
 * consumers have confirmed its deletion. The operator can retry after any lost response.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"

import type * as Domain from "@alchemy.run/domain"
import type * as Rewrite from "@alchemy.run/domain/Rewrite"

import { ForgetMember } from "@inventory/access-domain/Member/ForgetMember.rewrite"
import { Member } from "@inventory/access-domain/Member/Member.aggregate"
import { ForgetMemberAccount } from "@inventory/access-domain/MemberAccount/ForgetMemberAccount.rewrite"
import { MemberAccount } from "@inventory/access-domain/MemberAccount/MemberAccount.aggregate"
import { ForgetOrganization } from "@inventory/access-domain/Organization/ForgetOrganization.rewrite"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ForgetGroup } from "@inventory/catalog-domain/Group/ForgetGroup.rewrite"
import { Group } from "@inventory/catalog-domain/Group/Group.aggregate"
import { ForgetImport } from "@inventory/catalog-domain/Import/ForgetImport.rewrite"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { ForgetItem } from "@inventory/catalog-domain/Item/ForgetItem.rewrite"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { ForgetRow } from "@inventory/catalog-domain/Row/ForgetRow.rewrite"
import { Row } from "@inventory/catalog-domain/Row/Row.aggregate"
import { ForgetUpload } from "@inventory/catalog-domain/Upload/ForgetUpload.rewrite"
import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"
import type {
  DepartureRequest,
  OrganizationRecordKey,
  OrganizationRecordsShape
} from "@inventory/kernel/OrganizationRecords"
import { OwnedAggregate } from "@inventory/kernel/OrganizationRecords"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { ForgetWorkItem } from "@inventory/knowledge-domain/WorkItem/ForgetWorkItem.rewrite"
import { WorkItem } from "@inventory/knowledge-domain/WorkItem/WorkItem.aggregate"
import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import { ForgetAllowance } from "@inventory/usage-domain/Allowance/ForgetAllowance.rewrite"

import type { HostedModelsShape } from "./Models.host.ts"

type Failure = Rewrite.InvariantBroken | Domain.ConsistencyTimeout
type Erase = (key: OrganizationRecordKey) => Effect.Effect<void, Failure>

/**
 * The key selects an internal model client. No member or server Api receives a rewrite.
 *
 * @category constructors
 */
export const eraseOn = (models: HostedModelsShape): Erase => {
  const member = Context.get(models.access, Member)
  const memberAccount = Context.get(models.access, MemberAccount)
  const organization = Context.get(models.access, Organization)
  const row = Context.get(models.catalog, Row)
  const group = Context.get(models.catalog, Group)
  const item = Context.get(models.catalog, Item)
  const imports = Context.get(models.catalog, Import)
  const upload = Context.get(models.catalog, Upload)
  const workItem = Context.get(models.knowledge, WorkItem)
  const allowance = Context.get(models.usage, Allowance)
  return (key) => {
    const options = { rewriteId: `departure/${key.organizationId}` }
    return OwnedAggregate.match(key.aggregate, {
      Member: () =>
        member
          .rewrite(key.instance, ForgetMember.make({}), options)
          .pipe(Effect.flatMap((receipt) => member.rewritten(receipt))),
      MemberAccount: () =>
        memberAccount
          .rewrite(key.instance, ForgetMemberAccount.make({}), options)
          .pipe(Effect.flatMap((receipt) => memberAccount.rewritten(receipt))),
      Organization: () =>
        organization
          .rewrite(key.organizationId, ForgetOrganization.make({}), options)
          .pipe(Effect.flatMap((receipt) => organization.rewritten(receipt))),
      Row: () =>
        row
          .rewrite(key.instance, ForgetRow.make({}), options)
          .pipe(Effect.flatMap((receipt) => row.rewritten(receipt))),
      Group: () =>
        group
          .rewrite(key.instance, ForgetGroup.make({}), options)
          .pipe(Effect.flatMap((receipt) => group.rewritten(receipt))),
      Item: () =>
        item
          .rewrite(key.instance, ForgetItem.make({}), options)
          .pipe(Effect.flatMap((receipt) => item.rewritten(receipt))),
      Import: () =>
        imports
          .rewrite(ImportId.make(key.instance), ForgetImport.make({}), options)
          .pipe(Effect.flatMap((receipt) => imports.rewritten(receipt))),
      Upload: () =>
        upload
          .rewrite(ImportId.make(key.instance), ForgetUpload.make({}), options)
          .pipe(Effect.flatMap((receipt) => upload.rewritten(receipt))),
      WorkItem: () =>
        workItem
          .rewrite(key.instance, ForgetWorkItem.make({}), options)
          .pipe(Effect.flatMap((receipt) => workItem.rewritten(receipt))),
      Allowance: () =>
        allowance
          .rewrite(key.organizationId, ForgetAllowance.make({}), options)
          .pipe(Effect.flatMap((receipt) => allowance.rewritten(receipt)))
    })
  }
}

/**
 * The D1 list is the restart point. Rewriting a page never advances a cursor over an unacknowledged key.
 *
 * @category programs
 */
export const eraseRecords = Effect.fn("OrganizationRecords.erase")(function* ({
  request,
  records,
  erase
}: {
  readonly request: DepartureRequest
  readonly records: OrganizationRecordsShape
  readonly erase: Erase
}): Effect.fn.Return<void, Failure | StorageUnavailable> {
  for (const aggregate of OwnedAggregate.literals) {
    const read = records.page({ request, aggregate })
    let keys = yield* read
    while (A.isReadonlyArrayNonEmpty(keys)) {
      for (const key of keys) {
        yield* erase(key)
        yield* records.acknowledge({ request, key })
      }
      keys = yield* read
    }
  }
})
