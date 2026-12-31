/**
 * What the first screen says about uploads not finished: the files loaded earlier that could not be listed, a file
 * whose upload stopped with the page, and how many older files the list leaves out.
 *
 * @packageDocumentation
 */

import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import type { OpenImportLine } from "@inventory/catalog-contract/Import/values/OpenImportLine.value"
import { sayError } from "@inventory/client/SayError.rules"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@inventory/ui/components/item"

import { openImports } from "../Import/Imports.atoms.ts"
import { countLanded } from "./OpenCounts.atoms.ts"
import { OpenImport } from "./OpenImport.component.tsx"
import { olderSentence } from "./UploadStep.rules.ts"

/**
 * Why the files loaded earlier could not be listed, if they could not.
 *
 * @category models
 */
export type UploadOpenErrorProps = { readonly error: O.Option<unknown> }

/**
 * Not knowing is not the same as none: without this the screen would look as if no file were waiting.
 *
 * @category constructors
 */
export function UploadOpenError(props: UploadOpenErrorProps) {
  const askAgain = useAtomRefresh(openImports)
  return O.match(props.error, {
    onNone: () => null,
    onSome: (error) => (
      <Alert>
        <AlertTitle>Files loaded earlier could not be listed</AlertTitle>
        <AlertDescription>
          <p>They are safe. {sayError(error, { fields: {} }).sentence}</p>
          <Button variant="outline" size="sm" onClick={askAgain}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    )
  })
}

/**
 * The stopped file's name, and what Start again and Continue do.
 *
 * @category models
 */
export type UploadOpenStoppedProps = {
  readonly name: string
  readonly onStartAgain: () => void
  readonly onContinue: () => void
}

/**
 * A file whose upload stopped before it was saved: Continue reads it again from this browser.
 *
 * @category constructors
 */
export function UploadOpenStopped(props: UploadOpenStoppedProps) {
  return (
    <Item variant="outline" className="flex-wrap">
      <ItemContent className="min-w-56">
        <ItemTitle className="max-w-full">
          <span className="truncate">{props.name}</span>
        </ItemTitle>
        <ItemDescription>Stopped before it was saved. Continue reads it again from this browser.</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button variant="ghost" onClick={props.onStartAgain}>
          Start again
        </Button>
        <Button onClick={props.onContinue}>
          Continue<span className="sr-only"> {props.name}</span>
        </Button>
      </ItemActions>
    </Item>
  )
}

/**
 * The imports not confirmed yet, how many older ones the list leaves out once known, whether Continue is the screen's
 * filled button, and whether the reader may import.
 *
 * @category models
 */
export type UploadOpenListProps = {
  readonly lines: ReadonlyArray<OpenImportLine>
  readonly older: O.Option<number>
  readonly offered: boolean
  readonly canImport: boolean
}

/**
 * Every file somebody loaded and has not confirmed, each on its own, then the older files not shown and what makes
 * them show.
 *
 * @category constructors
 */
export function UploadOpenList(props: UploadOpenListProps) {
  const landed = useAtomValue(countLanded)
  const older = O.filter(props.older, (count) => count > 0)
  return (
    <>
      {/* One for the list, there before a count lands: a card that said its own would talk over the others. */}
      <p role="status" className="sr-only">
        {landed}
      </p>
      {A.isReadonlyArrayEmpty(props.lines) ? null : (
        <ul aria-label="Files not imported yet" className="flex flex-col gap-2">
          {A.map(props.lines, (line, index) => (
            <li key={line.id}>
              <OpenImport line={line} lead={index === 0 && !props.offered} canImport={props.canImport} />
            </li>
          ))}
        </ul>
      )}
      {O.match(older, {
        onNone: () => null,
        onSome: (count) => (
          <p className="text-sm text-muted-foreground">{olderSentence({ count, canImport: props.canImport })}</p>
        )
      })}
    </>
  )
}
