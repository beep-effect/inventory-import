/**
 * Erase an organization in dependency order. Keep each address until the owning model and all
 * consumers have confirmed its deletion. The operator can retry after any lost response.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type * as Domain from "@alchemy.run/domain"
import type * as Rewrite from "@alchemy.run/domain/Rewrite"

import { ForgetMember } from "@inventory/access-domain/Member/ForgetMember.rewrite"
import { Member } from "@inventory/access-domain/Member/Member.aggregate"
import { ForgetMemberAccount } from "@inventory/access-domain/MemberAccount/ForgetMemberAccount.rewrite"
import { MemberAccount } from "@inventory/access-domain/MemberAccount/MemberAccount.aggregate"
import { ForgetOrganization } from "@inventory/access-domain/Organization/ForgetOrganization.rewrite"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import { ForgetGroup } from "@inventory/catalog-domain/Group/ForgetGroup.rewrite"
import { Group } from "@inventory/catalog-domain/Group/Group.aggregate"
import { ForgetImport } from "@inventory/catalog-domain/Import/ForgetImport.rewrite"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { CatalogueKey } from "@inventory/catalog-domain/Import/values/CatalogueEntry.value"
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
import { DepartureStatus, OwnedAggregate } from "@inventory/kernel/OrganizationRecords"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { ForgetWorkItem } from "@inventory/knowledge-domain/WorkItem/ForgetWorkItem.rewrite"
import { WorkItem } from "@inventory/knowledge-domain/WorkItem/WorkItem.aggregate"
import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import { ForgetAllowance } from "@inventory/usage-domain/Allowance/ForgetAllowance.rewrite"

import { orderedStreams } from "./DepartureSettlement.host.ts"
import type { HostedModelsShape } from "./Models.host.ts"

const initialPass = 1
const verificationPass = 2

type Failure = Rewrite.InvariantBroken | Domain.ConsistencyTimeout
type Erase = (input: { readonly key: OrganizationRecordKey; readonly pass: number }) => Effect.Effect<void, Failure>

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
  return ({ key, pass }) => {
    const options = {
      rewriteId: pass === initialPass ? `departure/${key.organizationId}` : `departure/${key.organizationId}/verify`
    }
    return OwnedAggregate.match(key.aggregate, {
      Member: () =>
        member
          .rewrite(key.instance, ForgetMember.make({}), options)
          .pipe(Effect.flatMap((receipt) => member.rewritten(receipt, { timeout: "45 seconds" }))),
      MemberAccount: () =>
        memberAccount
          .rewrite(key.instance, ForgetMemberAccount.make({}), options)
          .pipe(Effect.flatMap((receipt) => memberAccount.rewritten(receipt, { timeout: "45 seconds" }))),
      Organization: () =>
        organization
          .rewrite(key.organizationId, ForgetOrganization.make({}), options)
          .pipe(Effect.flatMap((receipt) => organization.rewritten(receipt, { timeout: "45 seconds" }))),
      Row: () =>
        row
          .rewrite(key.instance, ForgetRow.make({}), options)
          .pipe(Effect.flatMap((receipt) => row.rewritten(receipt, { timeout: "45 seconds" }))),
      Group: () =>
        group
          .rewrite(key.instance, ForgetGroup.make({}), options)
          .pipe(Effect.flatMap((receipt) => group.rewritten(receipt, { timeout: "45 seconds" }))),
      Item: () =>
        item
          .rewrite(key.instance, ForgetItem.make({}), options)
          .pipe(Effect.flatMap((receipt) => item.rewritten(receipt, { timeout: "45 seconds" }))),
      Import: () =>
        imports
          .rewrite(CatalogueKey.fields.importId.make(key.instance), ForgetImport.make({}), options)
          .pipe(Effect.flatMap((receipt) => imports.rewritten(receipt, { timeout: "45 seconds" }))),
      Upload: () =>
        upload
          .rewrite(CatalogueKey.fields.importId.make(key.instance), ForgetUpload.make({}), options)
          .pipe(Effect.flatMap((receipt) => upload.rewritten(receipt, { timeout: "45 seconds" }))),
      WorkItem: () =>
        workItem
          .rewrite(key.instance, ForgetWorkItem.make({}), options)
          .pipe(Effect.flatMap((receipt) => workItem.rewritten(receipt, { timeout: "45 seconds" }))),
      Allowance: () =>
        allowance
          .rewrite(key.organizationId, ForgetAllowance.make({}), options)
          .pipe(Effect.flatMap((receipt) => allowance.rewritten(receipt, { timeout: "45 seconds" })))
    })
  }
}

const inStreamOrder = (keys: ReadonlyArray<OrganizationRecordKey>) => {
  const streams = A.map(keys, (key) => `${key.aggregate}/${key.instance}`)
  return O.exists(orderedStreams(streams), (sorted) => A.every(streams, (stream, index) => sorted[index] === stream))
}

/**
 * Both passes order the full aggregate/id stream, just like the decision kernel. This places
 * each primary before its participants, even for two different Members. Pass two uses fresh
 * ids for every address so a changed primary always has its participants revisited, even
 * after a retry. Eight addresses is the maximum across both passes in a request.
 * @category programs
 */
export const eraseRecords = Effect.fn("OrganizationRecords.erase")(function* ({
  request,
  records,
  erase,
  renew,
  ...lease
}: {
  readonly request: DepartureRequest
  readonly records: OrganizationRecordsShape
  readonly erase: Erase
  readonly renew: Effect.Effect<void, StorageUnavailable>
  readonly holder?: string
}): Effect.fn.Return<O.Option<DepartureStatus>, Failure | StorageUnavailable> {
  let budget = 8
  for (const pass of [initialPass, verificationPass]) {
    yield* renew
    const keys = yield* records.page({ request, pass })
    if (!inStreamOrder(keys)) return O.some(DepartureStatus.make({ reason: "StillSettling" }))
    for (const key of keys) {
      if (budget === 0) return O.some(DepartureStatus.make({ reason: "More" }))
      yield* erase({ key, pass })
      yield* records.acknowledge({ ...lease, request, key, pass })
      budget -= 1
    }
  }
  return O.none()
})
