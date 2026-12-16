/**
 * Where a member's dismissals of a match's take-backs are kept: a file of its own, so that what keeps them in this
 * browser (`Draft.runtime.ts`, `MatchNotices.atoms.ts`) reads none of the draft's transition, which loads with the Review
 * step.
 *
 * @packageDocumentation
 */

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

import type { MemberRef } from "./values/MemberRef.value.ts"

/**
 * Where one member's dismissals of one import's take-backs are kept.
 *
 * @category getters
 */
export const dismissalsKey = (of: { readonly actor: MemberRef; readonly id: ImportId }): string =>
  progressKey({ organizationId: of.actor.organizationId, memberId: of.actor.id, screen: `import:${of.id}:takenBack` })
