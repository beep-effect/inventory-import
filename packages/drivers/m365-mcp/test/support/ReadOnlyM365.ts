/**
 * A Microsoft 365 driver double for the read-only server's tests: every read verb returns one fixed item, and every
 * verb the server never exposes dies.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { M365Shape } from "@beep/m365/M365"
import {
  M365,
  M365DownloadedContent,
  M365DriveCollection,
  M365DriveItemCollection,
  M365DriveItemVersionCollection,
  M365EventCollection,
  M365MessageCollection,
  M365SiteCollection
} from "@beep/m365/M365"
import {
  GraphDrive,
  GraphDriveItem,
  GraphDriveItemVersion,
  GraphEvent,
  GraphListItem,
  GraphMessage,
  GraphSite
} from "@beep/m365/M365Graph"

import { $I } from "../../src/internal/identity.ts"

class NotExposedByMcp extends S.TaggedError<NotExposedByMcp, { readonly brand: unique symbol }>(
  $I.id("NotExposedByMcp")
)("NotExposedByMcp", {}, { description: "A test called a Microsoft 365 verb the read-only server never exposes." }) {}

/**
 * Composite id of the fixed site.
 *
 * @category constants
 */
export const SiteId = "contoso.sharepoint.com,site,web"

/**
 * Id of the fixed drive.
 *
 * @category constants
 */
export const DriveId = "drive-id"

/**
 * The fixed site every site read returns.
 *
 * @category constants
 */
export const site = GraphSite.make({ id: SiteId, name: O.some("Contoso") })

const encoder = new TextEncoder()

const drive = GraphDrive.make({ id: DriveId, name: O.some("Documents") })
const item = GraphDriveItem.make({ id: "item-id", name: O.some("Quarterly.pdf"), size: O.some(12) })
const version = GraphDriveItemVersion.make({ id: "version-id", size: O.some(12) })
const message = GraphMessage.make({ id: "message-id", subject: O.some("Review") })
const event = GraphEvent.make({ id: "event-id", subject: O.some("Planning") })
const listItem = GraphListItem.make({ id: "list-item-id", fields: O.none() })

const notExposedByMcp = () => Effect.die(NotExposedByMcp.make({}))

const deltaDriveItems: M365Shape["deltaDriveItems"] = () =>
  Effect.succeed(M365DriveItemCollection.make({ value: [item] }))
const downloadDriveItemContent: M365Shape["downloadDriveItemContent"] = () =>
  Effect.succeed(M365DownloadedContent.make({ bytes: encoder.encode("ok"), item }))
const getEvent: M365Shape["getEvent"] = () => Effect.succeed(event)
const getListItem: M365Shape["getListItem"] = () => Effect.succeed(listItem)
const getMessage: M365Shape["getMessage"] = () => Effect.succeed(message)
const getSite: M365Shape["getSite"] = () => Effect.succeed(site)
const listDriveItemVersions: M365Shape["listDriveItemVersions"] = () =>
  Effect.succeed(M365DriveItemVersionCollection.make({ value: [version] }))
const listDrives: M365Shape["listDrives"] = () => Effect.succeed(M365DriveCollection.make({ value: [drive] }))
const listEvents: M365Shape["listEvents"] = () => Effect.succeed(M365EventCollection.make({ value: [event] }))
const listMessages: M365Shape["listMessages"] = () => Effect.succeed(M365MessageCollection.make({ value: [message] }))
const listSites: M365Shape["listSites"] = () => Effect.succeed(M365SiteCollection.make({ value: [site] }))

const addMessageAttachment: M365Shape["addMessageAttachment"] = notExposedByMcp
const createContact: M365Shape["createContact"] = notExposedByMcp
const createContactFolder: M365Shape["createContactFolder"] = notExposedByMcp
const createDraftMessage: M365Shape["createDraftMessage"] = notExposedByMcp
const createEvent: M365Shape["createEvent"] = notExposedByMcp
const createMasterCategory: M365Shape["createMasterCategory"] = notExposedByMcp
const deleteContact: M365Shape["deleteContact"] = notExposedByMcp
const deleteContactFolder: M365Shape["deleteContactFolder"] = notExposedByMcp
const deleteDraftMessage: M365Shape["deleteDraftMessage"] = notExposedByMcp
const deleteEvent: M365Shape["deleteEvent"] = notExposedByMcp
const downloadMessageAttachment: M365Shape["downloadMessageAttachment"] = notExposedByMcp
const ensureMasterCategories: M365Shape["ensureMasterCategories"] = notExposedByMcp
const findEventsByIdempotencyKey: M365Shape["findEventsByIdempotencyKey"] = notExposedByMcp
const getMailFolder: M365Shape["getMailFolder"] = notExposedByMcp
const getMessageAuthoredText: M365Shape["getMessageAuthoredText"] = notExposedByMcp
const listContactFolders: M365Shape["listContactFolders"] = notExposedByMcp
const listContacts: M365Shape["listContacts"] = notExposedByMcp
const listMasterCategories: M365Shape["listMasterCategories"] = notExposedByMcp
const listMessageAttachments: M365Shape["listMessageAttachments"] = notExposedByMcp
const sendDraftMessage: M365Shape["sendDraftMessage"] = notExposedByMcp
const updateEvent: M365Shape["updateEvent"] = notExposedByMcp
const updateMessageCategories: M365Shape["updateMessageCategories"] = notExposedByMcp

/**
 * The driver double as a layer.
 *
 * @category layers
 */
export const ReadOnlyM365Layer: Layer.Layer<M365> = Layer.succeed(
  M365,
  M365.of({
    deltaDriveItems,
    downloadDriveItemContent,
    getEvent,
    getListItem,
    getMessage,
    getSite,
    listDriveItemVersions,
    listDrives,
    listEvents,
    listMessages,
    listSites,
    addMessageAttachment,
    createContact,
    createContactFolder,
    createDraftMessage,
    createEvent,
    createMasterCategory,
    deleteContact,
    deleteContactFolder,
    deleteDraftMessage,
    deleteEvent,
    downloadMessageAttachment,
    ensureMasterCategories,
    findEventsByIdempotencyKey,
    getMailFolder,
    getMessageAuthoredText,
    listContactFolders,
    listContacts,
    listMasterCategories,
    listMessageAttachments,
    sendDraftMessage,
    updateEvent,
    updateMessageCategories
  })
)
