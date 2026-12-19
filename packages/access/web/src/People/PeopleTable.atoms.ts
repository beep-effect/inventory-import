/**
 * The People table's bindings ({@link peopleBinding} and {@link adminPeopleBinding}): its rows
 * ({@link peopleTableRows}) read from {@link peopleRows}, its words ({@link peopleWords}), and the two columns the
 * screen draws beside the row's own (the email, and {@link PeopleTableRemove}, which only an admin's table has).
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
import type { DisplayColumn } from "@inventory/data-table/HeldTable.rules"

import { people, peopleRows } from "./People.atoms.ts"
import { PeopleTableRemove } from "./PeopleTable.component.tsx"
import { peopleTable, peopleWords } from "./PeopleTable.data.ts"

/**
 * The People table's rows, one {@link PeopleRow} for each person in {@link peopleRows}, with each optimistic
 * change on top.
 *
 * @category getters
 */
export const peopleTableRows = Atom.readable((get): ReadonlyArray<PeopleRow> =>
  A.map(get(peopleRows), ({ person }) =>
    PeopleRow.make({
      memberId: person.memberId,
      name: person.name,
      email: person.email,
      role: person.role,
      joined: person.joinedAt
    })
  )
)

// The list is being asked again: the search box shows it is working.
const working = Atom.map(people, (list) => list.waiting)

// Remove, which asks first: only an admin's table has it, held at the end, with room for why it is held beside it.
const removeColumn: DisplayColumn<PeopleRow> = {
  id: "actions",
  label: "Remove",
  width: 160,
  pin: "End",
  cell: (row) => React.createElement(PeopleTableRemove, { memberId: row.memberId }),
  blank: () => false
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
 * For non-admins, build the table with {@link heldTableOf} if {@link peopleTable} passes validation.
 * Otherwise, return its failure. Only {@link adminPeopleBinding} includes Remove.
 *
 * @category constants
 */
export const peopleBinding = bindingWith([])

/**
 * The People table as an admin sees it: {@link PeopleTableRemove} at the end of each row, omitted from
 * {@link peopleBinding}.
 *
 * @category constants
 */
export const adminPeopleBinding = bindingWith([removeColumn])
