---
type: Decision
title: "the published reference is a public site"
date: 2026-12-03
state: answered
---

Raised by research [08](../research/08-json-ld-and-llms-txt.md): the reference documents 35 packages, all private,
none on npm; Google reads little of the JSON-LD and ignores `llms.txt`, so agents and a graph check are its
readers. He was asked by dialog, with the recommended option first, and chose it.

- Question: who can open the published reference?
- Answer: "Public, like the repository's showcase (Recommended)". A public site on Cloudflare, deployed by the
  existing Alchemy stack on a merge to `main`.
- Rationale: JSON-LD, `llms.txt` and the `.md` twins get outside readers, and the provenance ban keeps names and
  dates out of the text. Rejected: "Behind Cloudflare Access" (Access is not enabled on the account, and outside
  agents cannot read it); "Built, not deployed yet".
- Not given here: the deploy itself. A deploy is still his to ask for, as `CLAUDE.md` says.
- Reverse: put the site behind Access in the stack, or stop at the build.
