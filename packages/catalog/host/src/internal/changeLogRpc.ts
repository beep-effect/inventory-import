/**
 * The change log's operations as calls over HTTP. The relay runs in another process than the one that holds D1, so it
 * reads the log through the Worker.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Rpc from "effect/rpc/Rpc"
import * as RpcGroup from "effect/rpc/RpcGroup"

import { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import { ScopeHead, SourceCut } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { UnreadableItem } from "@inventory/catalog-domain/Comparison/UnreadableItem.rejection"
import { LogPage } from "@inventory/catalog-domain/Comparison/values/LogPage.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

const organizationPage = { after: S.OptionFromNullOr(OrganizationId), take: S.Natural }
const Unread = S.Union([StorageUnavailable, UnreadableItem])

/**
 * One call for each operation of `ChangeLog`, and one for the organizations that have no log yet.
 *
 * @category constants
 */
export const ChangeLogRpc = RpcGroup.make(
  Rpc.make("Organizations", {
    payload: organizationPage,
    success: S.Array(OrganizationId),
    error: StorageUnavailable
  }),
  Rpc.make("WithoutLog", {
    payload: organizationPage,
    success: S.Array(OrganizationId),
    error: StorageUnavailable
  }),
  Rpc.make("Head", { payload: OrganizationId, success: S.OptionFromNullOr(ScopeHead), error: StorageUnavailable }),
  Rpc.make("Open", { payload: OrganizationId, success: S.OptionFromNullOr(ScopeHead), error: StorageUnavailable }),
  Rpc.make("Read", {
    payload: { organizationId: OrganizationId, after: LogPosition, take: S.Natural },
    success: S.OptionFromNullOr(LogPage),
    error: StorageUnavailable
  }),
  Rpc.make("Acknowledge", { payload: ScopeHead, error: StorageUnavailable }),
  Rpc.make("Prune", {
    payload: { organizationId: OrganizationId, take: S.Natural },
    success: S.Natural,
    error: StorageUnavailable
  }),
  Rpc.make("Scan", {
    payload: { organizationId: OrganizationId, after: S.OptionFromNullOr(S.String), take: S.Natural },
    success: S.Array(ItemFields),
    error: Unread
  }),
  Rpc.make("Cut", { payload: OrganizationId, success: S.OptionFromNullOr(SourceCut), error: Unread })
)
