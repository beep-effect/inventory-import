/**
 * The catalog on Cloudflare: its stores on D1 and
 * the day's allowance through the usage context. One Layer for the app to compose; it needs the database and the usage context's gateway.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import { AssistantLogD1 } from "./AssistantLog.adapter.ts"
import { ImportStoreD1 } from "./ImportStore.adapter.ts"
import { ModelAllowanceViaUsage } from "./ModelAllowance.adapter.ts"
import { SuggestionStoreD1 } from "./SuggestionStore.adapter.ts"
import { TakeBackPreviewStoreD1 } from "./TakeBackPreviewStore.adapter.ts"
import { TeamChannelSettingD1, TeamChannelWriterD1 } from "./TeamChannelSetting.adapter.ts"
import { UploadAttemptsD1 } from "./UploadAttempts.adapter.ts"

/**
 * The catalog stores and allowance. The site supplies the table reader through its model binding.
 *
 * @category layers
 */
export const CatalogLive = Layer.mergeAll(
  ImportStoreD1,
  UploadAttemptsD1,
  TeamChannelSettingD1,
  TeamChannelWriterD1,
  SuggestionStoreD1,
  TakeBackPreviewStoreD1,
  AssistantLogD1,
  ModelAllowanceViaUsage
)
