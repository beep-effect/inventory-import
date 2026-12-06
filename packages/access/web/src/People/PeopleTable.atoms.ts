/**
 * The People table's bindings: its rows, read from the people list, its words, and the two columns the screen draws
 * beside the row's own (the email, and Remove, which only an admin's table has).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Result from "effect/Result"
import * as Atom from "effect/reactivity/Atom"

import * as React from "react"

import { PeopleRow } from "@inventory/access-contract/People/values/PeopleRow.value"
import { readerLanguage } from "@inventory/client/Reader.atoms"
import { heldTableOf } from "@inventory/data-table/HeldTable.atoms"
import type { DisplayColumn, HeldTableWords } from "@inventory/data-table/HeldTable.rules"

import { people, peopleRows } from "./People.atoms.ts"
import { PeopleTableEmail, PeopleTableRemove } from "./PeopleTable.component.tsx"
import { peopleTable } from "./PeopleTable.data.ts"

/**
 * The rows of the People table, one for each person the list shows, with each optimistic change on top.
 *
 * @category getters
 */
export const peopleTableRows = Atom.readable((get): ReadonlyArray<PeopleRow> =>
  A.map(get(peopleRows), ({ person }) =>
    PeopleRow.make({ memberId: person.memberId, name: person.name, role: person.role, joined: person.joinedAt })
  )
)

// The list is being asked again: the search box shows it is working.
const working = Atom.map(people, (list) => list.waiting)

// The email, drawn by the screen: an email is redacted, and the table reads no redacted value. Held at the start
// beside the name, so it stays the second column.
const emailColumn: DisplayColumn<PeopleRow> = {
  id: "email",
  label: "Email",
  width: 280,
  pin: "Start",
  cell: (row) => React.createElement(PeopleTableEmail, { memberId: row.memberId }),
  blank: () => false
}

// Remove, which asks first: only an admin's table has it, held at the end.
const removeColumn: DisplayColumn<PeopleRow> = {
  id: "actions",
  label: "Remove",
  width: 120,
  pin: "End",
  cell: (row) => React.createElement(PeopleTableRemove, { memberId: row.memberId }),
  blank: () => false
}

const peopleWords: HeldTableWords = {
  noun: { one: "person", many: "people" },
  search: "Search people",
  noneMatch: "Nothing matches these filters.",
  noneMatchSearch: { before: "Nothing matches “", after: "”", withFilters: " with these filters", end: "." },
  clearSearch: "Clear the search",
  none: "Nobody is here yet."
}

// The page's gutters and the table's frame: what the table cannot use of the page beside its columns, as on Items.
const aroundTable = 74

const bindingWith = (display: ReadonlyArray<DisplayColumn<PeopleRow>>) =>
  Result.map(peopleTable, (table) =>
    heldTableOf({
      id: "people",
      label: "People in the organization",
      table,
      rows: peopleTableRows,
      locale: readerLanguage,
      around: aroundTable,
      words: peopleWords,
      display,
      // The list had pages: a link that names one is set aside with a note, and the rest of it is read.
      pageKeys: ["page", "perPage"],
      working
    })
  )

/**
 * The People table as anyone but an admin sees it: no Remove.
 *
 * @category constants
 */
export const peopleBinding = bindingWith([emailColumn])

/**
 * The People table as an admin sees it: Remove at the end of each row.
 *
 * @category constants
 */
export const adminPeopleBinding = bindingWith([emailColumn, removeColumn])
