/**
 * Every verb of the Microsoft 365 driver answered one way: the base a driver double starts from before it scripts the
 * verbs its tests call.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"

import type { M365 } from "@beep/m365/M365"

/**
 * A double's verbs as `M365.of` takes them, each answering with the given effect, for a double to override verb by
 * verb; the contact verbs are left out, so `M365.of` answers them as unavailable.
 *
 * @category constructors
 */
export const everyVerb = (answer: () => Effect.Effect<never>): Parameters<typeof M365.of>[0] => ({
  addMessageAttachment: answer,
  createDraftMessage: answer,
  createEvent: answer,
  createMasterCategory: answer,
  deleteDraftMessage: answer,
  deleteEvent: answer,
  deltaDriveItems: answer,
  downloadDriveItemContent: answer,
  downloadMessageAttachment: answer,
  ensureMasterCategories: answer,
  findEventsByIdempotencyKey: answer,
  getEvent: answer,
  getListItem: answer,
  getMailFolder: answer,
  getMessage: answer,
  getMessageAuthoredText: answer,
  getSite: answer,
  listDriveItemVersions: answer,
  listDrives: answer,
  listEvents: answer,
  listMasterCategories: answer,
  listMessageAttachments: answer,
  listMessages: answer,
  listSites: answer,
  sendDraftMessage: answer,
  updateEvent: answer,
  updateMessageCategories: answer
})
