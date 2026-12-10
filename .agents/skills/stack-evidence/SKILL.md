---
name: stack-evidence
description: Name the stack of a target app (frameworks, libraries, hosting, services) from saved captures and public records, each finding citing its evidence and marked Observed or Inferred. Use when mapping what a target app is built with, after `map capture` saved a capture, or when a finding about a target's technology needs its proof. Not for this repository's own dependencies, which package.json already names.
---

# Stack evidence

A finding about a target app's stack is a claim about someone else's system. It is worth only its evidence: what
was read, where, and when. This skill is the checklist of the public records to read and the one way each finding
cites them. It never adds a request to the target: everything here is read from a saved capture, from the one DNS
query per apex that `map stack` makes, or from public pages that are not the target app.

## 1. Run `map stack` on the saved capture

```sh
bun run beep map stack --target <target.json> --capture <run>/requests.har --bundles <folder of saved scripts>
```

It prints a JSON report and sends no request to the target. Its only requests are the pinned rules, fetched once
into `~/.cache/app-map/stack` (change it with `--cache`, never to a folder inside a repository), and one
`dig +short +tries=1 <apex> TXT` per apex of the target's hosts. What it reads:

| Reader | Reads | Kind |
| --- | --- | --- |
| Fingerprint rules (enthec/webappanalyzer at a pinned commit, GPL-3.0, never committed) | reply headers, cookie names, page HTML and meta tags, script addresses and texts, page and request addresses, TXT answers | Observed; what a match implies is Inferred |
| Host list (third-party-web) | the hosts the capture requested outside the target's own | Inferred |
| Library signatures (retire.js at a pinned commit) | the text of each saved script, with the known vulnerabilities of the version found | Observed |
| Page keys | public keys in a page or script: a publishable key that encodes a host, a public token with no subject and its issuer, a keyed error-reporting address | Inferred |
| Framework markers (this package's `StackMarkers.data.ts`) | the text of each saved script: strings a UI framework writes into its own build and a minifier keeps (`Symbol.for` keys, `__reactFiber$`, the version it exports), for React, React DOM and Radix UI | Observed |

Session values never reach the report: `set-cookie` headers are skipped, cookies are read by name only, a key is
shown by its first twelve characters, and a token that carries a subject (a person's) is not decoded.

## 2. The public records, in this order

Read each only where it is public: no sign-in, no form, no application, no account. Never through the guarded
capture browser, and never a request to the target's own hosts that a capture did not already make.

1. **Reply headers** in the saved capture: `server`, `via`, `x-powered-by`, cache and edge headers, `content-security-policy` (its
   allowed hosts name services), `report-to`. `map stack` reads them; read the CSP's hosts yourself.
2. **DNS**: the TXT answers `map stack` printed for each apex (SPF `include:` hosts name the mail service;
   `*-verification=` tokens name services the domain proved itself to). No second query and no other record type:
   one per apex is the rule.
3. **Job posts** of the target's owner on public job boards: the stack they ask candidates for. Cite the page, the
   date read and the quoted words.
4. **Status page**: its components and the providers it names, and incident notes that name a dependency.
5. **Public documentation, changelog and engineering posts**: what the owner says it runs.
6. **Public package registries and repositories** the owner publishes under: an SDK or a library shows its own
   dependencies.

## 3. How a finding cites its evidence

Every finding has a name, a kind and at least one piece of evidence; a finding with none is not written down.

- **Observed**: the evidence itself names the technology (a header value, a version banner in a script, a job post
  that names it).
- **Inferred**: it is derived: implied by another finding, an owner from a host list, a service named inside a
  decoded key, a provider guessed from an IP range. Say what it was derived from.

The forms, matching `map stack`'s report (`packages/tooling/tool/app-map/src/Stack.schema.ts`, `Evidence`):

| Evidence | Fields |
| --- | --- |
| Capture | the capture file, the entry index, the part (Header, Cookie, Html, Meta, ScriptSource, Script, Url, Request, Key), the header or meta name, the rule id, the matched string (at most 200 characters) |
| Bundle | the saved script file, the part, the rule id, the matched string |
| Dns | the apex, the rule id, the TXT answer |
| Implied | the finding that implies it, and the rule id of its `implies` |
| Public record (by hand) | Header, Dns, JobPost, StatusPage, PublicDoc or Registry; the address; the date read (YYYY-MM-DD); the quoted words, at most 200 characters |

A rule id is `file#name.field[index]`, for example `technologies/v.json#Vite.html[0]`, so the rule can be read at its
pinned commit. Two findings that disagree (two hosting providers, two versions) are both kept, each with its
evidence; the disagreement is written down, not settled by guess.

## 4. Where the findings go

Into the target's map folder (the target file's `folders.map`), outside every repository. This repository is
public: no target's name, host, owner or finding enters it, in code, tests, documents or commit messages. Speak of
"a target app".
