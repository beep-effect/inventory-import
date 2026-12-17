/**
 * Ensures the organization from a founding is readable on a PostgreSQL auth stage.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { BetterAuth } from "@beep/better-auth/BetterAuth"

import type { OrganizationMirrorShape } from "@inventory/access-domain/People/OrganizationMirror.port"
import { OrganizationMirror } from "@inventory/access-domain/People/OrganizationMirror.port"
import { storageUnreachable } from "@inventory/kernel/Storage"

/**
 * Implements {@link OrganizationMirror} by writing only the organization row through the {@link BetterAuth}
 * browser adapter. The D1 batch still owns the member.
 *
 * @category layers
 */
export const OrganizationMirrorBetterAuth = Layer.effect(
  OrganizationMirror,
  Effect.gen(function* () {
    const { adapter } = yield* BetterAuth
    const founded: OrganizationMirrorShape["founded"] = Effect.fn("OrganizationMirror.founded")((row) =>
      adapter
        .createOne({
          model: "organization",
          data: {
            id: row.organizationId,
            name: row.name,
            slug: row.organizationId,
            createdAt: DateTime.toDateUtc(row.at)
          }
        })
        .pipe(
          Effect.catchTag("BetterAuthError", (failure) => storageUnreachable({ during: "Write", failure })),
          Effect.asVoid
        )
    )
    return OrganizationMirror.of({ founded })
  })
)
