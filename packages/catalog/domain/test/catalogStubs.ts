/**
 * The outside calls that a replay of a catalog story can answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import { CallAllowance } from "@inventory/catalog-domain/Answer/CallAllowance.external"
import { ImportMailer } from "@inventory/catalog-domain/Import/ImportMailer.external"
import { TeamChannel } from "@inventory/catalog-domain/Import/TeamChannel.external"
import { Decider } from "@inventory/catalog-domain/Suggestion/Decider.external"
import { DeciderStatus } from "@inventory/catalog-domain/Suggestion/DeciderStatus.external"
import { Suggester } from "@inventory/catalog-domain/Suggestion/Suggester.external"
import { SuggesterStatus } from "@inventory/catalog-domain/Suggestion/SuggesterStatus.external"

/** Every system a catalog handler requires. Verify replays with no other implementation of these services. */
export const catalogStubs = [
  Suggester,
  SuggesterStatus,
  CallAllowance,
  Decider,
  DeciderStatus,
  TeamChannel,
  ImportMailer
] as const

/** The names as the search records them, including systems that only the dedicated stories reach today. */
export const stubNames = A.map(catalogStubs, (system) => system.systemName)
