---
id: add-steps-when-a-case-is-created
title: Add a site's steps when a case is created
section: Technical
answer: Build a CloudToolz flow named `Client_Cases_Create`. Create case runs it after it has saved the case, hands it the case and the form's post, and waits for its answer. A site without that flow sees no change.
asks:
  - how do I add extra steps when a case is created
  - is there a hook when a case is created
  - save extra fields when a case is created
  - run a site flow after create case
  - what is Client_Cases_Create
  - what does the create case hook send
keywords: [technical, hook, hooks, Client_Cases_Create, Client_Cases_Update, create, created, flow, flows, CloudToolz, RunWorkflow, custom, extra fields, additional details, Partial]
related: [case-queries-and-endpoints, create-a-case, where-case-settings-live]
verify:
  - Built, not yet run on a site. Confirm all four before a site relies on it: no client flow (the case is created as ever), a client flow that answers saved, one that answers not saved, and one that faults.
  - Confirm the create flow can wait for a client flow (`RunWorkflow` in Blocking mode) and read its Finish output back; where CloudToolz puts that output is unproven.
  - What the form is told when a client flow faults is not known. Say so here once it is.
  - The base form has no way to add a site's own fields yet; say how here once it does.
---
The Create case flow (`/Cases/US/Create-Case-Staff`) looks for a flow named `Client_Cases_Create`. If the site has one, it runs after every case is created. If not, nothing changes.

Use it for anything a site needs beyond the core save: its own fields in its own table, say. The core flow is not edited, so a new base version does not undo the site's work.

**When it runs**

After the core save is finished: the case, its staff, its types and subtypes, the note or interaction it was created from, and the change log. The create flow then waits for the client flow to end before it answers the form.

**What it is given**

| Value | Holds |
| --- | --- |
| `Event` | `Cases.Create` |
| `CaseID` | The case's ID, such as `C49` |
| `CaseNum` | The case's number: its `Ordinal` in `i4u_UT_Cases` |
| `MemberID` | The member the case was created for |
| `UserID` | The staff member who created it |
| `Body` | The form's whole post, as the create flow received it. Each value is text by its field name; a list with several chosen is joined with commas |

**What it answers**

The output of its Finish activity:

| Answer | What the form does |
| --- | --- |
| `{Saved: true}` | Opens the new case, as usual |
| `{Saved: false, Message: "…"}` | Says the case was created but its additional details could not be saved, with a link to the case. The case is not undone |
| Nothing | Counts as saved |

**To add one**

1. Create a flow named exactly `Client_Cases_Create`. Give it no HTTP endpoint: only the create flow reaches it.
2. Read what it is given in its first activity, as `input`.
3. Check the values it uses. The core flow has checked only the core fields.
4. Do the site's work: write its own table, linked to the case by `CaseNum`, say.
5. End with a Finish activity whose output is the answer.
6. Set that Finish activity's output to be stored on the workflow instance (`propertyStorageProviders: {"Output": "WorkflowInstance"}`). Without it the create flow can't read the answer.
7. Create a case and check the site's work was done.

**Rules**

- A site's own fields are named `client_…`. Core's field names are reserved.
- A site's own fields are not stored in `i4u_UT_Cases`. Keep them in the site's own table.
- Keep the flow short. The person who pressed **Create case** waits for it.
- Don't change the input or the answer's shape: they stay the same across base versions.

**Other hooks**

This is the only one so far. Hooks are named `Client_<Module>_<Event>`; `Client_Cases_Update` is planned for the update form. They are listed in [IQAs and endpoints the case page calls](#case-queries-and-endpoints).

> **Tip:** While the flow exists, every case created runs it. Unpublishing it is not enough to be sure: delete or rename it to turn the hook off.
