/**
 * The refusals of the catalog's model that a screen does not say in words of its own, because no screen meets them
 * from the model: each is met only where the server sends its command, and a handler or a saga answers it. The one
 * thing not to break: a refusal stays here only while no screen can meet it, so a refusal a screen can meet gets
 * decided words, never a place on this list.
 *
 * @packageDocumentation
 */

/**
 * Refusals of the commands only a `/api/v1` handler sends to the model (an upload's beginning, stage, confirm, take
 * back, reopen, remove, and an item's edit). The handler answers most in the site's own errors (`DraftBusy`, `DraftMoved`), whose sentences
 * the screen shows, or with the import as it is; the rest guard what the server works out itself (a confirm's counts,
 * a take-back's kept counts, an import's id), which no press can send wrong. The person never reads the model's
 * refusal itself: an edit someone else changed meanwhile is refused by the endpoint's own `ItemChanged`, from D1,
 * before the model is told, and the model's `ItemChanged` is answered by sending the edit again on the version it
 * names.
 *
 * @category constants
 */
export const metOnlyOverApiV1 = [
  "AlreadyBegun",
  "AlreadyStaged",
  "ConfirmPlanExpired",
  "CountsDoNotAddUp",
  "HasItemsInForce",
  "ItemChanged",
  "ItemsStillBeingWritten",
  "MoreKeptThanInForce",
  "NotClosed",
  "NotImported",
  "NotWhatWasShown",
  "PlanBehind",
  "StillBeingTakenBack"
] as const

/**
 * Refusals of the item commands only the catalog's sagas send: the saga catches each one and goes on, so no person is
 * answered with it.
 *
 * @category constants
 */
export const metOnlyBySagas = ["ChangedSince", "ItemNotFound"] as const

/**
 * Commands the member's Api serves that the screen still sends through a `/api/v1` endpoint, not through the model's
 * client: their refusals reach the screen as the endpoint's errors.
 *
 * @category constants
 */
export const sentOverApiV1 = ["ReopenImport"] as const
