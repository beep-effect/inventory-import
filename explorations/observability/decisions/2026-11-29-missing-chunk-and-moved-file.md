---
type: Decision
title: "A missing code chunk and a moved file are typed failures with their own words"
date: 2026-11-29
state: answered
reversal: "Let both be defects again."
---

Question: whether `failures-said` takes the page that cannot load a code chunk after a deploy, and the chosen file
that was moved or deleted. Both are defects today (`Effect.promise` around a dynamic `import()` and
`file.arrayBuffer()`) and read "Something went wrong" or "could not be read".

Answer: yes, in step 3. "A newer version is out. Reload to carry on", with a Reload button, and "The file was moved
or changed, choose it again". The page never reloads on its own. "I chose; the agent recommended the same."

Rationale: an unsaved decision is not lost without the person pressing, and saved progress brings them back to
their step. Rejected: reloading automatically (where the browser would not keep progress the chosen file is lost
without a word), and leaving both as defects (reported as a bug each time a deploy meets an open page).
