/**
 * The Result step while the confirm's items are being written: who confirmed and when, no count until every item is
 * stored, and after an hour that the wait is a problem on our side. The one thing not to break: nothing here counts,
 * and nothing offers to take the import back.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import type * as Data from "effect/Data"
import * as O from "effect/Option"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { PageHeader, PageHeaderContent, PageHeaderLine, PageHeaderTitle } from "@inventory/ui/PageHeader.component"
import { Spinner } from "@inventory/ui/components/spinner"

import type { ResultAnswer } from "./ResultRead.atoms.ts"
import { writingLongOf } from "./ResultRead.atoms.ts"
import { writingLongSentence, writingTitle } from "./ResultWords.data.ts"
import { writingLine, writingSentence } from "./ResultWords.rules.ts"

/**
 * The import and the file its items come from, and who confirmed it and when, when the model said so.
 *
 * @category models
 */
export type ResultWritingProps = {
  readonly importId: ImportId
  readonly fileName: string
  readonly confirmed: Data.TaggedEnum.Value<ResultAnswer, "Writing">["confirmed"]
}

/**
 * The import whose items are being written.
 *
 * @category models
 */
type WritingLongProps = { readonly importId: ImportId }

function WritingLong(props: WritingLongProps) {
  const long = useAtomValue(writingLongOf(props.importId))
  // Under the sentence above it, past the spinner.
  return long ? <p className="ps-6">{writingLongSentence}</p> : null
}

/**
 * Wait for the items to be written: the step says so, and shows the counts once they are read back from what is stored.
 *
 * @category constructors
 */
export function ResultWriting(props: ResultWritingProps) {
  return (
    <div className="flex h-full flex-col">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>{writingTitle}</PageHeaderTitle>
          {O.match(props.confirmed, {
            onNone: () => null,
            onSome: (confirmed) => <PageHeaderLine>{writingLine(confirmed)}</PageHeaderLine>
          })}
        </PageHeaderContent>
      </PageHeader>
      <div role="status" className="grid gap-2 px-4 py-6 text-sm text-muted-foreground sm:px-9">
        <div className="flex items-center gap-2">
          <Spinner aria-hidden />
          <p className="min-w-0">{writingSentence(props.fileName)}</p>
        </div>
        {O.match(props.confirmed, {
          onNone: () => null,
          onSome: () => <WritingLong importId={props.importId} />
        })}
      </div>
    </div>
  )
}
