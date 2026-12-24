/**
 * Private notices about one committed event. Addresses are resolved outside the history.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { Email } from "@beep/schema/Email"

import { noticeFields, noticeReceipt } from "@inventory/kernel/Notice"

import { $I } from "../internal/identity.ts"
import { ImportNotice } from "./values/ImportNotice.value.ts"

const delivery = {
  ...noticeFields,
  notice: ImportNotice,
  to: Email.pipe(S.annotateKey({ description: "The intended recipient's current account address" }))
}

/**
 * Tell the confirmer what the import wrote or took back
 *
 * **Details**
 *
 * The completion event supplies the retry key. Only the delivery attempt needs an address.
 *
 * @category models
 */
export class ImportMailer extends Domain.ExternalSystem(
  "ImportMailer",
  {
    send: { args: delivery, success: noticeReceipt }
  },
  $I.named("ImportMailer", { description: "Tell the confirmer what the import wrote or took back" })
) {}
