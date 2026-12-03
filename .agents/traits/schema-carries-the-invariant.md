---
name: schema-carries-the-invariant
subject: "A rule about a decoded value's own fields that code tests again after the value was decoded."
requirement: >-
  A rule that is always true of a value is declared in its schema (a check, a brand, or a tagged union whose members declare only their own fields). Code that holds the decoded value does not test that rule again with an `if`, a guard function, a filter, or a function that returns a problem message.
applicability: >-
  File types: TypeScript (.ts, .tsx). Never test files. Not a rule that needs data from outside the value (a stored record, the clock, another row). Not escaping, sanitising or injection guards at a trust boundary: those stay explicit. Not reading a raw value where it enters and classifying it (a blank setting treated as absent) before any schema value exists. Not a rule that is only described in a comment or an annotation, with no code testing it.
purpose: "A rule stated once in the schema holds everywhere the value goes, and business logic reads as intent."
---
A breach: `ItemEdit` is a schema, and its rules are tested by hand on the decoded value.

```ts
export const editProblem = (edit: ItemEdit): string | null => {
  if (Str.trim(edit.name) === "") return "Name is empty."
  return edit.discontinuedOn !== null && edit.isActive ? "A discontinued item is not active." : null
}
```

Kept: the schema refuses both, so no such function exists.

```ts
export const ItemEdit = S.Struct({ name: S.Trim.check(S.isNonEmpty()), state: ItemState })
```
