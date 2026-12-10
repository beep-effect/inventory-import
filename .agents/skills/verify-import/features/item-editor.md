# Edit an item

A person corrects one stored item on the Items page: a refused value keeps what they typed and marks the box, and a
corrected value is saved and still there after a reload.

## Sub-features

- `edit-open` opens an item's editor from its row ("Edit Oak Foam Insert").
- `edit-refused` a refused save names the field and reopens with **Edit again**, focus on the marked box.
- `edit-saved` a corrected save says "Saved SHH-9574" and survives a reload.

## How to get to it (user POV)

- **Items** in the sidebar, then the row's **Edit** button.

## Driving it with the item-editor journey

Preconditions:

- The skill's stack is running with `items_clean.csv` imported in Example Works (test): on the first screen press
  **Use items_clean.csv** and confirm its import. `import-sample` imports the messy file, not this one.

- **Refuse, then save.** Run `bun run beep app journey item-editor --origin <origin>`. It prints
  `SHH-9574: saw Saving, the refusal on Unit cost, focus on that box, and the corrected cost after reload.`

## Gotchas

- The refusal is staged by the journey in the browser (a 400 for one request); the corrected save reaches the real
  server.
- It keeps no screenshot.
