/**
 * One immutable file for one completion. Retries after a lost response must return the original commit.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import { CatalogueEntry } from "./values/CatalogueEntry.value.ts"

/**
 * Write the final result of an import or take-back to the owning organization's history.
 *
 * **Details**
 *
 * The owner, import and change in the entry identify the write. The host must reject different
 * content under the same key, even when newer changes have since arrived. None ends delivery
 * when departure has closed admission or the organization has already been removed.
 *
 * @see {@link CatalogueEntry} for the content allowed in a history file
 * @category models
 */
export class CatalogueHistory extends Domain.ExternalSystem(
  "CatalogueHistory",
  {
    write: {
      args: { entry: CatalogueEntry },
      success: S.OptionFromNullOr(
        S.Struct({
          commit: S.String.check(S.isPattern(/^[0-9a-f]{40}$/)).annotateKey({
            description: "The Git object id of the first commit for this key"
          })
        })
      ),
      error: StorageUnavailable
    }
  },
  $I.named("CatalogueHistory", { description: "The organization's immutable import and take-back history" })
) {}
