# Cross River Game — Manual Test Matrix

Run the app with `npm run dev`, then follow these test cases in the browser.

---

## 1. Success path (valid solve)

| Step | Action | Expected |
|------|--------|----------|
| 1 | Select **sheep**, click **Travel** | Boat + sheep cross to right. Status: Playing. |
| 2 | Click **Travel** (alone) | Boat returns to left. Status: Playing. |
| 3 | Select **wolf**, click **Travel** | Boat + wolf cross to right. Status: Playing. |
| 4 | Select **sheep**, click **Travel** | Boat + sheep return to left. Status: Playing. |
| 5 | Select **carrot**, click **Travel** | Boat + carrot cross to right. Status: Playing. |
| 6 | Click **Travel** (alone) | Boat returns to left. Status: Playing. |
| 7 | Select **sheep**, click **Travel** | Boat + sheep cross to right. Status: **You won!** Feedback: "All on the right bank. You won!" |

---

## 2. Failure path: wolf + sheep left alone

| Step | Action | Expected |
|------|--------|----------|
| 1 | Select **sheep**, click **Travel** | Boat + sheep on right. |
| 2 | Click **Travel** (alone) | Boat on left. |
| 3 | Select **wolf**, click **Travel** | Boat + wolf on right (wolf + sheep on right with boat). |
| 4 | Click **Travel** (alone) | Boat returns to left; wolf + sheep left alone on right → **You lost!** Feedback: "Wolf ate sheep or sheep ate carrot. You lost!" |

---

## 3. Failure path: sheep + carrot left alone

| Step | Action | Expected |
|------|--------|----------|
| 1 | Select **sheep**, click **Travel** | Boat + sheep on right. |
| 2 | Click **Travel** (alone) | Boat on left. |
| 3 | Select **carrot**, click **Travel** | Boat + carrot on right (sheep + carrot on right with boat). |
| 4 | Click **Travel** (alone) | Boat returns to left; sheep + carrot left alone on right → **You lost!** |

---

## 4. Restart from playing

| Step | Action | Expected |
|------|--------|----------|
| 1 | Move once (e.g. sheep right). | Playing. |
| 2 | Click **Restart** | Status: Playing. All entities and boat on left. Feedback: "Game restarted." |

---

## 5. Restart from win

| Step | Action | Expected |
|------|--------|----------|
| 1 | Complete the success path (section 1). | You won! |
| 2 | Click **Restart** | Status: Playing. All on left. Can play again. |

---

## 6. Restart from loss

| Step | Action | Expected |
|------|--------|----------|
| 1 | Trigger a loss (e.g. section 2 or 3). | You lost! |
| 2 | Click **Restart** | Status: Playing. All on left. Can play again. |

---

## 7. Invalid move attempts

| Step | Action | Expected |
|------|--------|----------|
| 1 | Select **sheep**, click **Travel**. | Sheep on right. |
| 2 | Click **wolf** (on left bank). | Feedback: "Select an entity on the same bank as the boat." (Boat is on right.) |
| 3 | Click **Travel** without selecting. | Boat crosses alone (valid). |
| 4 | With boat on left, click **boat** in scene. | Feedback: "Use the Travel button to cross the river." |
| 5 | During boat animation, click an entity. | Feedback: "Boat is crossing..." |

---

## 8. Resize

| Step | Action | Expected |
|------|--------|----------|
| 1 | Resize browser window (wider/narrower, portrait/landscape). | Canvas and view update; no broken layout or errors. |

---

**Programmatic verification:** Run `npm run verify-mvp` to execute the same success/failure/restart logic in Node (no UI).
