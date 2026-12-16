/**
 * The boundary between directory assertions and an admin's membership decisions.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as SecureRandom from "effect/crypto/SecureRandom"

import type { DirectoryChangeRefused } from "@inventory/access-contract/People/HeldDirectoryChange.rejection"
import type {
  HeldDirectoryChange,
  HeldDirectoryKey
} from "@inventory/access-contract/People/values/HeldDirectoryChange.value"
import type { Forbidden } from "@inventory/kernel/AccessError"
import type { CurrentActor } from "@inventory/kernel/Actor"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { MemberCommands } from "./MemberCommands.port.ts"
import type { PeopleStore } from "./PeopleStore.port.ts"

/** Holds directory changes and gives the current organization's admins control over them.
 *
 * @category services
 */
export interface HeldDirectoryChangesShape {
  /** Keep an assertion pending. Replaying the same directory revision holds it only once. */
  readonly hold: (change: HeldDirectoryChange) => Effect.Effect<void, StorageUnavailable>
  /** Read pending changes for the current admin's organization; anyone who is not an admin reads none. */
  readonly list: Effect.Effect<ReadonlyArray<HeldDirectoryChange>, StorageUnavailable, CurrentActor>
  /** Apply the change as the current admin through the organization’s People writer, then mark it confirmed. */
  readonly confirm: (
    key: HeldDirectoryKey
  ) => Effect.Effect<
    void,
    DirectoryChangeRefused | Forbidden | StorageUnavailable,
    CurrentActor | MemberCommands | PeopleStore | SecureRandom.SecureRandom
  >
  /** Dismiss the held change without changing membership. */
  readonly dismiss: (
    key: HeldDirectoryKey
  ) => Effect.Effect<void, DirectoryChangeRefused | Forbidden | StorageUnavailable, CurrentActor>
}

/** The pending directory changes an admin can confirm or dismiss.
 *
 * @category services
 */
export class HeldDirectoryChanges extends Context.Service<HeldDirectoryChanges, HeldDirectoryChangesShape>()(
  $I.id("HeldDirectoryChanges")
) {}
