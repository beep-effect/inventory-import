/**
 * Let a member's browser read its organization's model-call count. The view's `validate` establishes who may read
 * each key. This API explicitly excludes commands so a browser cannot spend the allowance directly.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Usage } from "./Usage.model.ts"
import { $I } from "./internal/identity.ts"

/**
 * What a member may read of the usage model: their organization's count of the day's model calls
 *
 * **Details**
 *
 * A member's Api over the usage model: their organization's `AllowanceToday`, and no command.
 *
 * @category models
 */
export class UsageMemberApi extends Domain.Api(
  "UsageMemberApi",
  { model: Usage, commands: [], views: ["AllowanceToday"], streams: [], queries: [] },
  $I.named("UsageMemberApi", {
    description: "What a member may read of the usage model: their organization's count of the day's model calls"
  })
) {}
