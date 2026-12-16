/**
 * The atoms of a held list: one scope per drawn list, holding its config and its column definitions.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import type { RowData } from "@tanstack/react-table"

import type { ListInput } from "./ListTable.runtime.ts"
import { makeList } from "./ListTable.runtime.ts"

/**
 * One list's atoms, made when it is first drawn from the columns and rows it is given.
 *
 * @category constants
 */
export const ListScope = ScopedAtom.make((input: ListInput<RowData>) => Atom.make(makeList(input)))
