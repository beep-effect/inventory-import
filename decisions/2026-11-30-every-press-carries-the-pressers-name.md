---
type: Decision
title: Every press carries the presser's name
date: 2026-11-30
state: answered
governs:
  - packages/catalog/domain/src/Actor/Actor.context.ts#Actor
---

#407 put the presser's display name on the catalog's `Actor` as an optional value, so every command of the model
branched on "a name or none". The catalog's proof went red on main: DecideRow went from 450 paths to 570, the proof of
`ARowBelongsToItsImportsOrganization` across it passed the prover's fixed limit of 4,096 paths, and the search of
every sequence of three commands stopped at its budget after two.

I chose to make the name required at the press: the session always has one, so the `Actor`'s name is a plain string,
and the commands no longer branch on it. The events keep their optional name, because a record saved before #407
holds none. No stored row changes. The agent recommended the same.

Then the three actors no person presses (the create-items saga, the take-back saga and the confirm-plan sweep) needed
a name. Handing the presser's name on was not possible, because the confirm and take-back events saved before #407
hold none. I chose to name the machinery: "Create items", "Take back items" and "Confirm plan sweep". None of the
commands they send records a name today. The agent recommended the same; a second request context for the name alone
was set aside.

Two other ways were set aside: raising the prover's limits by a patch to the vendored library (a slower search, and
no promise 8,192 paths would do), and proving less (the relation only searched, the search allowed to stop at two
commands).
