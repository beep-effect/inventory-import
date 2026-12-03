---
name: literals-are-pascal-case
subject: "A member of a literal union or a discriminated union's tag defined in this repository: a LiteralKit, S.Literals or S.Literal member, a Tagged* or S.tag tag, a Data.TaggedEnum member, or a member of a TypeScript string-literal union."
requirement: >-
  Each string member is PascalCase (`SignIn`, `RawMaterials`, `TakenBack`), with an acronym cased as one word (`Csv`, `Sku`, `HttpError`), so it reads as a property (`ShownForm.Enum.SignIn`, `ShownForm.is.SignIn`) and matches Effect's own tags. It is never kebab-case, snake_case, camelCase or lower case (`"sign-in"`, `"taken_back"`, `"takenBack"`, `"open"`).
applicability: >-
  File types: TypeScript (.ts, .tsx). Never test files. Not a value a third party defines or reads as written: an HTTP method or header, a MIME type, a Better Auth role, endpoint or field, an ISO or UN code (a currency, a unit), a CSS or DOM value, a value a person types on a command line, an OpenTelemetry attribute, a provider's API value. Not a member that mirrors a name it must equal (a property key, a column, a file or folder name, an API group or endpoint), a word people write by hand in our Markdown or package.json, or a word in a page's address. A member kept for any of these carries the law's mark saying why. Text shown to a person comes from a words map, never from the member itself.
purpose: "One spelling for every tag, read as an accessor and never as a quoted key."
---
A breach: the members are kebab-case, so every reader quotes them.

```ts
export const ShownForm = LiteralKit(["sign-in", "sign-up"])
const next = ShownForm.match(current, { "sign-in": () => ShownForm.Enum["sign-up"], "sign-up": () => ShownForm.Enum["sign-in"] })
```

Kept: PascalCase members, read as properties.

```ts
export const ShownForm = LiteralKit(["SignIn", "SignUp"])
const next = ShownForm.match(current, { SignIn: () => ShownForm.Enum.SignUp, SignUp: () => ShownForm.Enum.SignIn })
```
