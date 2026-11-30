---
type: Decision
title: "Move 3: where the staged file's name lives (catalog-05)"
date: 2026-11-29
state: answered
---

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| `ImportStaged` records rows and columns but not the file's name, and the Activity line reads "<file>: N rows staged, nothing imported yet". Where does the name live? | In `ImportStaged`: the event gains the file's name before any event is stored, so a rebuilt projection writes the same line after the upload rows are gone; read from the upload: no new field, and `DraftRows` reads the name from the upload row when it writes | "In ImportStaged" |

I chose; the agent recommended the same. `ImportStaged` gains the file's name. The count of rows needing a decision
at the start is worked out from the staged file, and the person's name is read when the line is written (Q6). A
rebuilt `DraftRows` writes the same Activity line after the upload's rows are gone. Rejected: reading the name from
the upload row, which a rebuild after the upload is deleted cannot recover. Reverse: a new decision by him.
