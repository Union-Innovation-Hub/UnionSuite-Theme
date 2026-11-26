---
id: remove-a-party
title: Remove a member or employer from the case
section: People on the case
answer: On the **Parties** tab, choose them and press the bin (**Remove from case**) beside **View profile**. They go at once, with **Undo** for a few seconds. The primary party can't be removed until you make someone else primary.
asks:
  - how do I remove a member from a case
  - take the employer off the case
  - remove a party
  - I added the wrong member to the case
  - undo removing a party
  - why can't I remove the main member
keywords: [remove, remove party, remove member, remove employer, take off, delete, bin, trash, parties, undo, wrong member, wrong person]
related: [add-a-party, change-the-primary-party, remove-staff]
verify:
  - In the theme from 1.0.41, but its save (/cases/quick-update/remove-party, the Cases-Quick-Update-Remove-Party flow) and the check behind it (API - Manage Case - Party Removal Check) aren't on the site yet. Confirm both work before staff rely on this topic.
---
1. Open the **Parties** tab and choose the member or employer.
2. Press the bin beside **View profile**: **Remove from case**.

The case is checked first, so the bin shows a spinner for a moment.

**Removed, with Undo**

Their card closes up in the list, and in its place a line says *Josh Kemp · Removed from the case* with **Undo**. A thin bar along its foot runs down while it waits. The other side of the tab moves on to the next party.

- Press **Undo** to put them back. Nothing has changed: it isn't saved, and it doesn't appear in the case's history.
- Do nothing, and the removal saves when the bar runs out, after about 4 seconds. It waits while your pointer or keyboard is on the line.
- If you leave or refresh the page before then, the removal saves straight away.
- If it couldn't save, their card comes back with a red line under it saying so. Press **Dismiss** and try again.

**The primary party stays**

The primary party (the crown) has no bin: the banner, the member card and the case's emails all follow them. To take them off, first [make someone else primary](#change-the-primary-party), then remove them.

> **Tip:** If the card says they're *no longer on this case*, someone removed them somewhere else. If it says they're *the primary party now*, someone made them primary. Press **OK** and the list shows the case as it is now.
