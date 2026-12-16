/**
 * The Result step while the confirm's items are being written: who confirmed and when, and no count until every item
 * is stored. The one thing not to break: nothing here counts, and nothing offers to take the import back.
 *
 * @packageDocumentation
 */

import type * as Data from "effect/Data"
import * as O from "effect/Option"

import { PageHeader, PageHeaderContent, PageHeaderLine, PageHeaderTitle } from "@inventory/ui/PageHeader.component"
import { Spinner } from "@inventory/ui/components/spinner"

import type { ResultAnswer } from "./ResultRead.atoms.ts"
import { writingTitle } from "./ResultWords.data.ts"
import { writingLine, writingSentence } from "./ResultWords.rules.ts"

/**
 * The file the items come from, and who confirmed it and when, when the model said so.
 *
 * @category models
 */
export type ResultWritingProps = {
  readonly fileName: string
  readonly confirmed: Data.TaggedEnum.Value<ResultAnswer, "Writing">["confirmed"]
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
      <div role="status" className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground sm:px-9">
        <Spinner aria-hidden />
        <p className="min-w-0">{writingSentence(props.fileName)}</p>
      </div>
    </div>
  )
}
