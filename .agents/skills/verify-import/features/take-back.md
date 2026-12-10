# Take back an import

While the items an import created are unchanged, a person can take the whole import back in one step; an item changed
since is kept and named, and the take-back is recorded in the import's history.

## Sub-features

- `take-back-ready` the Result step's **Take back this import** is enabled once the import's writes are done.
- `take-back-confirm` the confirm says what it removes and keeps.
- `take-back-done` the Result step reads "Took back items_messy.csv" and the Review comes back with every decision.
- `take-back-kept` a changed item is kept and listed.

## How to get to it (user POV)

- After an import, on the Result step, press **Take back this import**.

## Driving it with the headless browser

Preconditions:

- `import-sample` passed on this stack and its Result step is open. No journey drives this yet.

- **Ready.** Wait until the status "Checking whether this import can be taken back." is gone and **Take back this
  import** is enabled.
- **Take back.** Press it; the confirm names the items it removes. Confirm it. The heading reads "Took back
  items_messy.csv".
- **Stored, a second view.** Open `<origin>/items`: no item of the sample is listed.
- **Proof.** Save a screenshot of the confirm and of the result to `.scratch/shots/verify-import/take-back/`.

## Gotchas

- The button is disabled while the take-back is being checked; wait for it, do not click through.
- This feature has no journey: its proof rests on what the agent read and wrote down.
