import { useQueryClient } from "@tanstack/react-query"
import { PencilIcon } from "lucide-react"
import { useId, useState } from "react"
import { toast } from "sonner"
import { Code } from "@/components/app/Code"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { cacheChange, useOptimisticWrite } from "@/lib/optimistic"
import {
  type RecordEdit,
  type RecordForm,
  type RecordFormProblems,
  readRecordForm,
  type StoredRecord,
  units
} from "../../domain/Record.ts"
import type { RecordPage } from "../../domain/RecordQuery.ts"
import { sayError } from "@/lib/errors"
import { queryKeys } from "@/lib/queries"

const cents = (value: number | null): string => (value === null ? "" : (value / 100).toFixed(2))

const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6, useGrouping: false })

const formOf = (record: StoredRecord): RecordForm => ({
  name: record.name,
  quantity: amount.format(record.quantity),
  unit: record.unit,
  price: cents(record.priceCents),
  date: record.date,
  note: record.note ?? ""
})

/** The record with an edit's values in it: what the table shows the moment the person saves. */
const withEdit = (record: StoredRecord, edit: RecordEdit): StoredRecord => {
  const { revision: _revision, ...values } = edit
  return { ...record, ...values }
}

/** Every fetched page of records, with `record` in place of the row that has its id. */
const putRecord = (page: RecordPage, record: StoredRecord): RecordPage => ({
  ...page,
  data: page.data.map((row) => (row.id === record.id ? record : row))
})

/** `RecordChanged`: someone saved this record between the person opening it and saving it. */
const changedMeanwhile = (error: unknown): StoredRecord | undefined =>
  typeof error === "object" && error !== null && "_tag" in error && error._tag === "RecordChanged" && "record" in error
    ? (error.record as StoredRecord)
    : undefined

/**
 * Changes one record: every value but the code, with every problem in the form said at once. Saving is optimistic: the
 * dialog closes and the row shows the new values at once; a refusal puts the row back and offers "Edit again" with
 * what the person typed. Saving names the revision the person saw, so a change someone else made in between is shown
 * rather than overwritten. A record that has been changed is kept if the import that created it is taken back.
 */
export function RecordEditor(props: {
  record: StoredRecord
  /** What opens it: a small pencil in a table's row, or a full-size "Edit" button on a phone's card. */
  trigger: "icon" | "button"
}) {
  const queryClient = useQueryClient()
  const ids = {
    name: useId(),
    quantity: useId(),
    unit: useId(),
    price: useId(),
    date: useId(),
    note: useId()
  }
  const [open, setOpen] = useState(false)
  const [base, setBase] = useState(props.record)
  const [form, setForm] = useState<RecordForm>(() => formOf(props.record))
  const [problems, setProblems] = useState<RecordFormProblems>({})
  const [notice, setNotice] = useState<string | null>(null)
  const set = <K extends keyof RecordForm>(key: K, value: RecordForm[K]) =>
    setForm((before) => ({ ...before, [key]: value }))

  const recordId = props.record.id
  const save = useOptimisticWrite({
    name: "record-edit",
    write: (client, edit: RecordEdit) => client.records.edit({ params: { id: recordId }, payload: edit }),
    changes: (edit) => [
      cacheChange<RecordPage, RecordEdit>({
        key: queryKeys.recordsPages,
        apply: (page) => {
          const row = page.data.find((entry) => entry.id === recordId)
          return row === undefined ? page : putRecord(page, withEdit(row, edit))
        },
        undo: (now, before) => {
          const was = before.data.find((entry) => entry.id === recordId)
          return was === undefined ? now : putRecord(now, was)
        }
      })
    ],
    failed: () => `${base.name} was not saved.`,
    // The form still holds what the person typed: open it again rather than make them type it again.
    retry: () => ({ label: "Edit again", onClick: () => setOpen(true) }),
    // The import that created it can no longer take it back, the filters' values may have moved, and an audit line
    // was written.
    settled: () => [queryKeys.imports, queryKeys.recordFacets, queryKeys.activity],
    onAnswer: (saved) => {
      queryClient.setQueriesData<RecordPage>({ queryKey: queryKeys.recordsPages }, (page) =>
        page === undefined ? page : putRecord(page, saved)
      )
      setBase(saved)
      toast.success(`Saved ${saved.code}`)
    },
    // Someone saved it meanwhile: the table shows their values, and the form keeps the person's, on top of their
    // revision, so saving again puts the person's values over theirs on purpose.
    onRefused: (error) => {
      const now = changedMeanwhile(error)
      if (now === undefined) return false
      queryClient.setQueriesData<RecordPage>({ queryKey: queryKeys.recordsPages }, (page) =>
        page === undefined ? page : putRecord(page, now)
      )
      setBase(now)
      setNotice(sayError(error).sentence)
      toast.error("Changed by someone else", {
        description: `${now.name} was changed by someone else just before you saved, so your change was not saved. Their values are showing.`,
        action: { label: "Edit again", onClick: () => setOpen(true) }
      })
      return true
    }
  })

  const submit = () => {
    const read = readRecordForm({ form, revision: base.revision })
    setNotice(null)
    if (read._tag === "Problems") {
      setProblems(read.problems)
      return
    }
    setProblems({})
    // Optimistic: the row shows the new values now; the dialog closes without waiting for the server.
    setOpen(false)
    save.mutate(read.edit)
  }

  const invalid = (key: keyof RecordFormProblems) => (problems[key] === undefined ? {} : { "aria-invalid": true })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) {
          setBase(props.record)
          setForm(formOf(props.record))
          setProblems({})
          setNotice(null)
          save.reset()
        }
      }}
    >
      {/* While a save is on its way the row already shows it; the next edit waits for the server's answer. */}
      <DialogTrigger asChild>
        {props.trigger === "button" ? (
          <Button variant="outline" size="touch" disabled={save.isPending}>
            Edit<span className="sr-only"> {props.record.name}</span>
          </Button>
        ) : (
          <Button variant="ghost" size="icon-xs" title={`Edit ${props.record.name}`} disabled={save.isPending}>
            <PencilIcon aria-hidden />
            <span className="sr-only">Edit {props.record.name}</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-screen overflow-y-auto">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <DialogHeader>
            <DialogTitle>Edit {base.name}</DialogTitle>
            <DialogDescription>
              Code <Code>{base.code}</Code> stays as it is. A record you change stays if its import is taken back.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="my-4">
            {notice === null ? null : (
              <Alert>
                <AlertTitle>Changed by someone else</AlertTitle>
                <AlertDescription>{notice}</AlertDescription>
              </Alert>
            )}
            <Field>
              <FieldLabel htmlFor={ids.name}>Name</FieldLabel>
              <Input
                id={ids.name}
                value={form.name}
                onChange={(event) => set("name", event.target.value)}
                {...invalid("name")}
              />
              <FieldError>{problems.name}</FieldError>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor={ids.quantity}>Quantity</FieldLabel>
                <Input
                  id={ids.quantity}
                  inputMode="decimal"
                  value={form.quantity}
                  onChange={(event) => set("quantity", event.target.value)}
                  {...invalid("quantity")}
                />
                <FieldError>{problems.quantity}</FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor={ids.unit}>Unit</FieldLabel>
                <NativeSelect
                  id={ids.unit}
                  value={form.unit}
                  onChange={(event) => {
                    const unit = units.find((entry) => entry === event.target.value)
                    if (unit !== undefined) set("unit", unit)
                  }}
                >
                  {units.map((unit) => (
                    <NativeSelectOption key={unit} value={unit}>
                      {unit}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor={ids.price}>Price</FieldLabel>
                <Input
                  id={ids.price}
                  inputMode="decimal"
                  placeholder="Not set"
                  value={form.price}
                  onChange={(event) => set("price", event.target.value)}
                  {...invalid("price")}
                />
                <FieldError>{problems.price}</FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor={ids.date}>Date</FieldLabel>
                <Input
                  id={ids.date}
                  type="date"
                  value={form.date}
                  onChange={(event) => set("date", event.target.value)}
                  {...invalid("date")}
                />
                <FieldError>{problems.date}</FieldError>
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor={ids.note}>Note</FieldLabel>
              <Textarea
                id={ids.note}
                rows={3}
                value={form.note}
                onChange={(event) => set("note", event.target.value)}
                {...invalid("note")}
              />
              <FieldError>{problems.note}</FieldError>
            </Field>
            {save.error === null || notice !== null ? null : (
              <Alert variant="destructive">
                <AlertTitle>Not saved</AlertTitle>
                <AlertDescription>{sayError(save.error).sentence}</AlertDescription>
              </Alert>
            )}
          </FieldGroup>
          <DialogFooter>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
