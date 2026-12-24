/**
 * The Items page reads its table from the address and shows the corresponding catalog rows.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { wordsLeftOut } from "@inventory/catalog-domain/Item/ItemSearch.rules"
import { member } from "@inventory/client/Member.atoms"
import { hasRole } from "@inventory/kernel/Role"
import { PageHeader, PageHeaderActions, PageHeaderContent, PageHeaderTitle } from "@inventory/ui/PageHeader.component"
import { navigate } from "@inventory/ui/Route.browser"
import { Button } from "@inventory/ui/components/button"

import { resultOf } from "../Catalog/Drawn.rules.ts"
import { itemFacets } from "./ItemColumns.atoms.ts"
import { itemsPage, itemsQuestion } from "./Items.atoms.ts"
import { tooLongOf } from "./ItemsPage.rules.ts"
import { ItemsPageBody } from "./ItemsPageBody.component.tsx"
import { ItemsPageLine } from "./ItemsPageLine.component.tsx"
import { ItemsPageToolbar } from "./ItemsPageToolbar.component.tsx"
import { itemsSettledFollowed } from "./ItemsSettled.atoms.ts"
import { useItemsTable } from "./ItemsTable.hook.ts"

/**
 * The items the organization has now, a page at a time. The server sorts and filters them (one question in the
 * address, one answer with a page of rows and the page count), so a long list is never sent whole to be sorted
 * here. Items are created by confirming an import, and while the page is open it asks again for every import or
 * take-back of the organization that finishes, whoever made it.
 *
 * @category constructors
 */
export function ItemsPage() {
  useAtomMount(itemsSettledFollowed)
  const signedIn = useAtomValue(member)
  const canImport = O.exists(signedIn, (actor) => hasRole(actor.role, "editor"))
  // The table writes its state into the address and the question for the server is read from the same address,
  // so the two cannot disagree.
  const { searching, config, query } = useAtomValue(itemsQuestion)
  const page = resultOf(useAtomValue(itemsPage))
  const all = O.map(resultOf(useAtomValue(itemFacets)).data, (data) => data.total)
  const table = useItemsTable({
    canImport,
    config,
    rows: page.data.pipe(O.match({ onNone: A.empty, onSome: (data) => data.data })),
    pageCount: O.map(page.data, (data) => data.pageCount)
  })
  const searched = query.globalFilter
  const tooLong = tooLongOf({ searched, filters: query.filters })
  return (
    <div className="flex h-full flex-col">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>Items</PageHeaderTitle>
          <ItemsPageLine
            total={O.map(page.data, (data) => data.total)}
            all={all}
            quiet={O.isSome(page.error) || O.isSome(tooLong)}
            bestFirst={searching && A.isReadonlyArrayEmpty(query.sorting)}
            leftOut={wordsLeftOut(searched)}
          />
        </PageHeaderContent>
        {/* A viewer cannot import: the button would lead to a screen that says so. */}
        {canImport ? (
          <PageHeaderActions>
            <Button onClick={() => navigate("/", { replace: false })}>Import a file</Button>
          </PageHeaderActions>
        ) : null}
      </PageHeader>
      <ItemsPageBody
        table={table}
        canImport={canImport}
        tooLong={tooLong}
        error={page.error}
        loaded={O.isSome(page.data)}
        all={all}
        searching={searching}
        searched={searched}
        filtered={A.isReadonlyArrayNonEmpty(query.filters)}
        toolbar={<ItemsPageToolbar table={table} working={page.updating} />}
      />
    </div>
  )
}
