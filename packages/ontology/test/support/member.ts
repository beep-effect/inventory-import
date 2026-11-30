/**
 * A Member schema with selected fields replaced for a gate or lift fixture.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Member } from "@inventory/kernel/Member"
import { aboutClass, aboutPath } from "@inventory/kernel/TermsPointer"

/** Build the test record afresh so a replacement field keeps its own annotations. */
export const memberWith = (fields: Partial<typeof Member.fields>) =>
  S.Struct({ ...Member.fields, ...fields }).pipe(S.annotate(aboutClass("inv:Member")))

/** Two well-formed node steps that form a valid route individually, followed by a value step. */
export const twoNodePath = aboutPath([
  { property: "inv:grantedTo", node: "inv:Grant", reverse: true, fixed: [] },
  { property: "inv:grantedTo", node: "inv:Member", fixed: [] },
  { property: "inv:name" }
])
