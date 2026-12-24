/**
 * The words of the automatic notices: an import that is complete, a result that was taken back and a new membership.
 * A notice names the organization and the counts. It never names a file, another person or a row's contents.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"

import type { Mailer } from "@inventory/access-domain/People/Mailer.external"
import type { ImportMailer } from "@inventory/catalog-domain/Import/ImportMailer.external"
import { ImportNotice } from "@inventory/catalog-domain/Import/values/ImportNotice.value"
import { Role } from "@inventory/kernel/Role"

type Added = Pick<Parameters<Context.Service.Shape<typeof Mailer>["added"]>[0], "organizationName" | "role">
type Counted = Pick<Parameters<Context.Service.Shape<typeof ImportMailer>["send"]>[0], "organizationName" | "notice">
type Words = { readonly subject: string; readonly text: string }

const letter = (paragraphs: ReadonlyArray<string>): string =>
  A.join([...paragraphs, "This is an automatic message. Replies are not read."], "\n\n")

const whyLeftOut = (rows: number): ReadonlyArray<string> => {
  if (rows === 0) return []
  const which = rows === 1 ? "1 row was" : `${rows} rows were`
  return [`Open the Result step in Inventory to see why ${which} not imported.`]
}

const whyKept = (items: number): ReadonlyArray<string> => {
  if (items === 0) return []
  const which = items === 1 ? "1 item because it" : `${items} items because they`
  return [`Inventory kept ${which} changed after the import.`]
}

const confirmedOn = (at: DateTime.Utc): string => {
  const day = DateTime.formatUtc(at, { locale: "en-US", month: "long", day: "numeric" })
  const time = DateTime.formatUtc(at, { locale: "en-US", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
  return `${day} at ${time} UTC`
}

/**
 * The subject and text for the person whose import finished or was taken back.
 *
 * **Details**
 *
 * The four counts of a finished import add up to the rows in the file. Kept counts created and replaced items alike,
 * since both stayed for the same reason. The sentence after the counts is left out when it would name none.
 *
 * decision: 2026-12-24-words-for-import-and-membership-mail
 *
 * @category formatting
 */
export const importWords = ({ organizationName, notice }: Counted): Words =>
  ImportNotice.match(notice, {
    ImportIn: ({ created, updated, already, notImported }) => ({
      subject: "Your import is complete",
      text: letter([
        `Your import in ${organizationName} is complete.`,
        A.join(
          [
            `Imported ${created}`,
            `Updated ${updated}`,
            `Already there ${already}`,
            `Not imported ${notImported}`,
            `All ${created + updated + already + notImported}`
          ],
          "\n"
        ),
        ...whyLeftOut(notImported)
      ])
    }),
    ImportTakenBack: ({ confirmedAt, removed, restored, kept, keptReplaced }) => ({
      subject: "Correction to your import result",
      text: letter([
        `The import you confirmed in ${organizationName} on ${confirmedOn(confirmedAt)} was taken back.`,
        A.join([`Removed ${removed}`, `Restored ${restored}`, `Kept ${kept + keptReplaced}`], "\n"),
        ...whyKept(kept + keptReplaced)
      ])
    })
  })

/**
 * The subject and text for a person an administrator added, with the role recorded when they joined.
 *
 * decision: 2026-12-24-words-for-import-and-membership-mail
 *
 * @category formatting
 */
export const membershipWords = ({ organizationName, role }: Added): Words => {
  const as = Role.match(role, { viewer: () => "a Viewer", editor: () => "an Editor", admin: () => "an Admin" })
  return {
    subject: "You’ve been added to an organization in Inventory",
    text: letter([
      `You’ve been added to ${organizationName} as ${as}.`,
      `Sign in to Inventory with this email address. If another organization opens, choose ${organizationName} in the sidebar.`
    ])
  }
}
