/**
 * The filter popup: the column's name, the conditions its kit offers in words, the value input the chosen one needs,
 * then Cancel and Apply filter. Apply reads every value with the port's codec for the column; a value it cannot read
 * is said under its field and the popup stays open.
 *
 * @packageDocumentation
 */
import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import type * as Atom from "effect/reactivity/Atom"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import * as React from "react"

import { Button } from "@inventory/ui/components/button"
import { Checkbox } from "@inventory/ui/components/checkbox"
import { Input } from "@inventory/ui/components/input"
import { Label } from "@inventory/ui/components/label"
import { NativeSelect, NativeSelectOption } from "@inventory/ui/components/native-select"
import { PopoverClose, PopoverContent, PopoverHeader, PopoverTitle } from "@inventory/ui/components/popover"
import { ToggleGroup, ToggleGroupItem } from "@inventory/ui/components/toggle-group"

import { PropertyType } from "../core/Property/Property.model.ts"
import { ConditionOperator } from "../table/Condition.ts"
import {
  DraftProblem,
  applyCondition,
  conditionOfDraft,
  conditionsOf,
  operatorsFor,
  toFilter
} from "../table/QueryEdit.rules.ts"
import type { TableQuery } from "../table/TableQuery.ts"
import type { Draft, FilterPopupInput } from "./FilterDraft.rules.ts"
import { chooseOperator, tickValue, typeValue, withProblem } from "./FilterDraft.rules.ts"
import { FilterPopupScope } from "./FilterPopup.atoms.ts"
import { focusSelectors, found, keepFocus } from "./Focus.runtime.ts"
import { queryWords } from "./QueryWords.data.ts"
import { problemSentence } from "./QueryWords.rules.ts"

const isOperator = S.is(ConditionOperator)
const isDayBound = S.is(ConditionOperator.pick(["OnOrAfter", "OnOrBefore"]))
const isNumberBound = S.is(ConditionOperator.pick(["AtLeast", "AtMost"]))

/**
 * What {@link FilterPopup} and {@link FilterForm} take: the column, the chip it edits, and the query it writes.
 *
 * @category models
 */
export interface FilterPopupProps extends FilterPopupInput {
  readonly query: Atom.Writable<TableQuery>
}

/**
 * The popup's content, inside a `Popover` its caller owns (a chip's, or a heading's): its draft is made each time it
 * opens. A popup with no trigger to give the focus back to (a heading's, whose menu has closed) says where it goes.
 *
 * @category components
 */
export const FilterPopup = (
  props: FilterPopupProps & { readonly onCloseAutoFocus?: (event: Event) => void }
) => (
  <PopoverContent
    align="start"
    collisionPadding={16}
    aria-label={`${queryWords.filterDialog} ${props.column.label}`}
    className="flex w-80 flex-col gap-3"
    {...(props.onCloseAutoFocus === undefined ? {} : { onCloseAutoFocus: props.onCloseAutoFocus })}
  >
    <FilterPopupScope.Provider value={{ column: props.column, editing: props.editing }}>
      <FilterForm query={props.query} column={props.column} editing={props.editing} />
    </FilterPopupScope.Provider>
  </PopoverContent>
)

interface ValueProps {
  readonly props: FilterPopupProps
  readonly draft: Draft
  readonly operator: ConditionOperator
  readonly set: (change: (draft: Draft) => Draft) => void
  readonly ids: { readonly value: string; readonly problem: string }
}

// Whether the field at a place is the one Apply found wrong: the value it could not read, or either end of a range.
const invalid = (draft: Draft, index: number): boolean =>
  O.exists(draft.problem, (problem) =>
    DraftProblem.$match(problem, {
      Unreadable: (found) => found.index === index,
      NoneChosen: () => false,
      OneEnd: () => true,
      Reversed: () => true
    })
  )

// The field's own description: the problem under it, when Apply found one.
const described = (draft: Draft, id: string) => (O.isSome(draft.problem) ? { "aria-describedby": id } : {})

const OneValue = ({ draft, set, ids, operator, props }: ValueProps) => {
  const type = props.column.property.definition.dataType
  const day = isDayBound(operator)
  const numeric = isNumberBound(operator)
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={ids.value}>{queryWords.value}</Label>
      <Input
        id={ids.value}
        type={day ? "date" : "text"}
        {...(numeric ? { inputMode: "decimal" as const } : {})}
        autoComplete="off"
        spellCheck={PropertyType.isAnyOf(["String", "Array"])(type)}
        value={O.getOrElse(A.get(draft.values, 0), () => "")}
        aria-invalid={invalid(draft, 0)}
        {...described(draft, ids.problem)}
        onChange={(event) => set(typeValue(0, event.target.value))}
      />
    </div>
  )
}

const TwoValues = ({ draft, set, ids, operator }: ValueProps) => {
  const day = ConditionOperator.is.DateBetween(operator)
  return (
    <div className="grid grid-cols-2 gap-2">
      {A.map([queryWords.from, queryWords.to], (label, index) => (
        <div key={label} className="flex flex-col gap-1.5">
          <Label htmlFor={`${ids.value}-${index}`}>{label}</Label>
          <Input
            id={`${ids.value}-${index}`}
            type={day ? "date" : "text"}
            {...(day ? {} : { inputMode: "decimal" as const })}
            autoComplete="off"
            value={O.getOrElse(A.get(draft.values, index), () => "")}
            aria-invalid={invalid(draft, index)}
            {...described(draft, ids.problem)}
            onChange={(event) => set(typeValue(index, event.target.value))}
          />
        </div>
      ))}
    </div>
  )
}

const PickValues = ({ draft, set, ids, props }: ValueProps) => {
  const options = O.getOrElse(props.column.property.definition.options, (): ReadonlyArray<string> => [])
  const wordsOf = (code: string) =>
    O.getOrElse(
      O.flatMap(props.column.words, (words) => words(code)),
      () => code
    )
  return (
    <fieldset className="flex flex-col gap-2" {...described(draft, ids.problem)}>
      <legend className="sr-only">{queryWords.value}</legend>
      {A.map(options, (code, index) => (
        <div key={code} className="flex items-center gap-2">
          <Checkbox
            id={`${ids.value}-${index}`}
            checked={A.contains(draft.values, code)}
            onCheckedChange={(checked) => set(tickValue(code, checked === true))}
          />
          <Label htmlFor={`${ids.value}-${index}`} className="font-normal">
            {wordsOf(code)}
          </Label>
        </div>
      ))}
    </fieldset>
  )
}

const YesNo = ({ draft, set, ids }: ValueProps) => (
  <div className="flex flex-col gap-1.5">
    <span id={`${ids.value}-label`} className="text-sm font-medium">
      {queryWords.value}
    </span>
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      aria-labelledby={`${ids.value}-label`}
      value={O.getOrElse(A.get(draft.values, 0), () => "")}
      {...described(draft, ids.problem)}
      onValueChange={(value) => set(typeValue(0, value))}
    >
      <ToggleGroupItem value="true">{queryWords.yes}</ToggleGroupItem>
      <ToggleGroupItem value="false">{queryWords.no}</ToggleGroupItem>
    </ToggleGroup>
  </div>
)

// The value input each operator needs: text for the text conditions and "has", ticks of the column's values for a
// list, two fields for a range, a day for the day conditions, yes or no, and nothing for "is set".
const valueInput: { readonly [K in ConditionOperator]: (props: ValueProps) => React.ReactNode } = {
  Contains: OneValue,
  StartsWith: OneValue,
  EndsWith: OneValue,
  Has: OneValue,
  IsAnyOf: PickValues,
  IsNoneOf: PickValues,
  Between: TwoValues,
  AtLeast: OneValue,
  AtMost: OneValue,
  OnOrAfter: OneValue,
  OnOrBefore: OneValue,
  DateBetween: TwoValues,
  Is: YesNo,
  IsNotSet: () => null,
  IsSet: () => null
}

/**
 * The popup's form, read from its scope's draft: drawn inside {@link FilterPopup}, and on its own by a test.
 *
 * @category components
 */
export const FilterForm = (props: FilterPopupProps) => {
  const draftAtom = FilterPopupScope.use()
  const draft = useAtomValue(draftAtom)
  const set = useAtomSet(draftAtom)
  const query = useAtomValue(props.query)
  const setQuery = useAtomSet(props.query)
  const id = React.useId()
  const ids = { operator: `${id}-operator`, value: `${id}-value`, problem: `${id}-problem` }
  const operators = operatorsFor(props.column)
  // Reads the whole draft; true when the condition was written, so the popup may close.
  const apply = (): boolean =>
    O.match(draft.operator, {
      onNone: () => false,
      onSome: (operator) =>
        Result.match(conditionOfDraft(props.column, operator, draft.values), {
          onFailure: (problem) => {
            set(withProblem(problem))
            return false
          },
          onSuccess: (condition) => {
            const editing = O.map(props.editing, ({ index }) => index)
            // The chip this writes: in the place of the one edited, or after the others.
            const written = O.getOrElse(editing, () => conditionsOf(query).length)
            setQuery((now) => applyCondition(now, editing, toFilter(condition)))
            keepFocus([
              found({ selector: focusSelectors.chip(written) }),
              found({ selector: focusSelectors.removeChip(written) })
            ])
            return true
          }
        })
    })
  return (
    <>
      <PopoverHeader>
        <PopoverTitle>{props.column.label}</PopoverTitle>
      </PopoverHeader>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={ids.operator}>{queryWords.operator}</Label>
        <NativeSelect
          id={ids.operator}
          className="w-full"
          value={O.getOrElse(draft.operator, () => "")}
          onChange={(event) => {
            const chosen = event.target.value
            if (isOperator(chosen)) set(chooseOperator(chosen))
          }}
        >
          {A.map(operators, (operator) => (
            <NativeSelectOption key={operator} value={operator}>
              {queryWords.operators[operator]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {O.match(draft.operator, {
        onNone: () => null,
        onSome: (operator) => valueInput[operator]({ props, draft, operator, set, ids })
      })}
      {O.match(draft.problem, {
        onNone: () => null,
        onSome: (problem) => (
          <p id={ids.problem} role="alert" className="text-sm text-destructive">
            {problemSentence(problem)}
          </p>
        )
      })}
      <div className="flex justify-end gap-2">
        <PopoverClose asChild>
          <Button variant="ghost" size="sm">
            {queryWords.cancel}
          </Button>
        </PopoverClose>
        <PopoverClose asChild>
          <Button
            size="sm"
            onClick={(event) => {
              // A draft Apply cannot write keeps the popup open, its problem said under the field.
              if (!apply()) event.preventDefault()
            }}
          >
            {queryWords.applyFilter}
          </Button>
        </PopoverClose>
      </div>
    </>
  )
}
