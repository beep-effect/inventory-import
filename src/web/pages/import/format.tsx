import { NotSet } from "@/components/app/NotSet"
import { StatusPill, type Tone } from "@/components/app/StatusPill"
import type { ReviewWords } from "@/components/review"
import { type Field, fieldLabels, fields } from "../../../domain/RecordImport.ts"

/** A cell's text, or "Not set" in grey when the file left it empty. */
export function Text(props: { value: string }) {
  return props.value.trim() === "" ? <NotSet /> : <>{props.value}</>
}

/** The fields after the name, in the record's order, with their widths and which are numbers. */
export const fieldColumns: ReadonlyArray<{ field: Field; label: string; width: number; align?: "right" }> = fields
  .filter((field) => field !== "name")
  .map((field) => ({
    field,
    label: fieldLabels[field],
    width: field === "note" ? 260 : field === "code" ? 160 : field === "price" || field === "date" ? 116 : 96,
    ...(field === "price" || field === "quantity" ? { align: "right" as const } : {})
  }))

/**
 * Every status word of the import, set once: the result's pills and tabs and the review's tabs and tags read them from
 * here. A brief with its own words ("Will be created") changes them here and nowhere else.
 */
export const importWords = {
  created: "Created",
  already: "Already there",
  notImported: "Not imported",
  takenBack: "Taken back",
  all: "All"
} as const

/**
 * The review's words for this import (`words` on the region): the ones it shares with the result come from
 * `importWords`; the rest keep the region's own defaults.
 */
export const reviewStepWords: Partial<ReviewWords> = { stored: importWords.already, all: importWords.all }

const outcomeTone = {
  created: "success",
  already: "neutral",
  notImported: "danger",
  takenBack: "outline"
} as const satisfies Record<string, Tone>

/** Where a row stands, in words and colour. */
export function OutcomePill(props: { outcome: keyof typeof outcomeTone }) {
  return <StatusPill tone={outcomeTone[props.outcome]}>{importWords[props.outcome]}</StatusPill>
}

// The date helpers live in their own module so the upload screen can show a date without loading the table code
// this file brings in.
export { day, when } from "@/lib/dates"

/** Saves text as a file from the browser. */
export const download = (fileName: string, text: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}
