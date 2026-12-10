---
name: decode-the-active-form-submission
subject: "A browser form supplying values to an action."
requirement: "Submit managed forms through their existing field codecs. In a native form submit handler, pass the form element to one schema-backed reader for the active step. That reader must return the complete action payload with secrets already redacted. Reading a field with FormData.get in the handler, assembling the payload across callbacks, or wrapping a raw secret in the submit handler violates this rule."
applicability: "Browser submissions with named user inputs."
purpose: "Each action receives the values its current step needs through one boundary."
---

A password reset that passes a live form to a callback to read the password splits one confirmation across two reads. Decode the code and password in the confirmation step, then pass the redacted values to the action. A managed item editor already receives its payload through its field codecs and submit definition.

In a submit handler, `new FormData(form).get("handoff")` followed by a string guard and `Redacted.make` reconstructs the payload field by field. Two `.get` calls on a local snapshot for a code and an address do the same. A step-specific reader can decode both controls and return the complete redacted payload. Calling a managed editor's `form.handleSubmit()` already uses its owning definition.

```tsx
// The action rebuilds a two-field payload in its submit handler.
const fields = new FormData(event.currentTarget)
const code = fields.get("code")
const email = fields.get("email")
if (typeof code === "string" && typeof email === "string") {
  submit({ code: Redacted.make(code), email: Redacted.make(email) })
}
```

```tsx
// The step's reader returns its typed payload in one operation.
const payload = readAddressChange(event.currentTarget)
if (O.isSome(payload)) submit(payload.value)
```
