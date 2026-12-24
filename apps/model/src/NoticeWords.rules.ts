/**
 * The subject and text of each automatic notice, put together from the approved words.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"

import * as English from "@beep/locale/English"

import type { Mailer } from "@inventory/access-domain/People/Mailer.external"
import type { ImportMailer } from "@inventory/catalog-domain/Import/ImportMailer.external"
import { ImportNotice } from "@inventory/catalog-domain/Import/values/ImportNotice.value"
import { NoticeText, noticeTexts } from "@inventory/kernel/NoticeCatalog"

type Added = Pick<Parameters<Context.Service.Shape<typeof Mailer>["added"]>[0], "organizationName" | "role">
type Counted = Pick<Parameters<Context.Service.Shape<typeof ImportMailer>["send"]>[0], "organizationName" | "notice">
type Words = { readonly subject: string; readonly text: string }

const texts = NoticeText.cases
const letter = ({
  subject,
  paragraphs
}: {
  readonly subject: NoticeText
  readonly paragraphs: ReadonlyArray<NoticeText>
}): Words => ({
  subject: English.words.say(subject, noticeTexts),
  text: A.join(A.map([...paragraphs, texts.Automatic.make({})], English.words.say(noticeTexts)), "\n\n")
})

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
    ImportIn: ({ created, updated, already, notImported }) =>
      letter({
        subject: texts.CompleteSubject.make({}),
        paragraphs: [
          texts.ImportComplete.make({ organizationName }),
          texts.CompleteCounts.make({
            created,
            updated,
            already,
            notImported,
            all: created + updated + already + notImported
          }),
          ...(notImported === 0 ? [] : [texts.WhyNotImported.make({ count: notImported })])
        ]
      }),
    ImportTakenBack: ({ confirmedAt, removed, restored, kept: keptCreated, keptReplaced }) => {
      const kept = keptCreated + keptReplaced
      return letter({
        subject: texts.CorrectionSubject.make({}),
        paragraphs: [
          texts.ImportTakenBack.make({ organizationName, day: confirmedAt, time: confirmedAt }),
          texts.TakenBackCounts.make({ removed, restored, kept }),
          ...(kept === 0 ? [] : [texts.WhyKept.make({ count: kept })])
        ]
      })
    }
  })

/**
 * The subject and text for a person an administrator added, with the role recorded when they joined.
 *
 * **Details**
 *
 * decision: 2026-12-24-words-for-import-and-membership-mail
 *
 * @category formatting
 */
export const membershipWords = ({ organizationName, role }: Added): Words =>
  letter({
    subject: texts.MembershipSubject.make({}),
    paragraphs: [texts.MemberAdded.make({ organizationName, role }), texts.WhereToSignIn.make({ organizationName })]
  })
