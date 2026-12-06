---
id: case-queries-and-endpoints
title: IQAs and endpoints the case page calls
section: Technical
answer: The theme runs core IQAs by path through `GET /api/query`, and saves through CloudToolz endpoints under `/cases/`. One flow has a hook for a site's own steps: Create case runs `Client_Cases_Create`.
asks:
  - which IQAs does the case page use
  - what endpoints does the case page call
  - are there hooks in the case flows
  - what saves a case task
keywords: [technical, IQA, api, query, endpoint, endpoints, CloudToolz, flow, flows, hook, hooks, quick-add, quick-update]
related: [case-page-parts, case-shortcuts-and-popups, where-case-settings-live, add-steps-when-a-case-is-created]
verify:
  - The Create case hook (`Client_Cases_Create`) is built but has not run on a site. See the notes on *Add a site's steps when a case is created*.
  - Re-list these after any theme change that adds a case lookup or save.
  - The access check's entity rule is new (5 December 2026): before importing, confirm every user who should open cases, sysadmins and managers included, has a `UnionTemplate.EntityAccess` row for the cases' entity.
  - The quick Add task flow and the Tasks IQA now use `Title` (owner, 5 December 2026); not checked in the repo or on the site. The task title is unreleased, so no site has tasks to move across.
  - The case access check sends `CaseID` with the `CaseNum` from 1.0.53, and the rebuilt flow (`dist/Imports/Case-Access-Check-Flow.json`) answers 400 *Case not valid:* with the reason when they are not one case, and *Restricted* to a user outside the case's entity. Import the flow with the theme, never before it, and confirm on the site with an address whose `CaseID` and `CaseNum` belong to different cases.
  - The note form's notice and the Form Data note tag paths need the rebuilt form imported (`dist/Imports/Case-Note-Form.json`) and theme 1.0.53.
  - The staff removal check, set-staff-role and remove-staff are proposed: the theme calls them from 1.0.28, but they are not built yet. Mark them built once they are.
  - The party removal check and remove-party are new in 1.0.41: the flow is `Cases-Quick-Update-Remove-Party.flow.json` in the case page prototype, and the IQA is still to be built. Mark them built once they are on the site.
  - Check that a keepalive removal sent as the page closes reaches CloudToolz through the theme's call.
---
**IQAs the theme runs by path** (`GET /api/query`), all in `$/_i4u_/Core/Cases/UnionSuite/Manage Case` unless noted

| IQA | Used by |
| --- | --- |
| `API - Manage Case - Primary Contacts Workplaces` | Choosing the case's workplace |
| `API - Manage Case - Contact List - Primary Workplace` | **Add party**'s list |
| `API - Value List - Case Status` | The status menu, open or closed, and the banner's status colour (`Code`, `Description`, `Closed Status`, `Colour`), from the lookup tables `i4u_UT_CASE_STATUS` and `i4u_UT_CASE_STATUSCOLOUR`. See [Add or change the case statuses](#change-the-case-statuses) |
| `API - Communication Recipient List - Parties` | **Email parties**' recipients |
| `API - Case Email Logs` | Matching a sent email to the case |
| `$/_i4u_/Core/Cases/Value Lists/Case - Form Data/Case Value List - Case Contact Types` | **Add staff**'s roles, and the role menu on a staff card (`value`, `label`; was `Get Case Staff Member Types`) |
| `API - Manage Case - Staff Removal Check` (proposed) | **Remove from case**'s check: one row per staff member, prompt `CaseNum`; `Ordinal`, `IsLead`, `CaseAccess` (Open, Team or Individual), optional `CanOpen` ('false' for a row that doesn't let that person open an Individual case) |
| `API - Manage Case - Case Check` | **Add party**'s check of the case: one row for the case, prompt `CaseNum`; `NoWorkplace` ('true' when the case's `PrimaryWorkplaceID` is blank: it isn't about a workplace) |
| `API - Manage Case - Party Removal Check` (proposed) | A party's **Remove from case** check: one row per party on the case, prompt `CaseNum`; `Ordinal` (the case contact row) and `IsPrimary` ('true' for the primary party) |
| `$/_i4u_/Core/Shared/API - Communication Details` | A sent email's recipients on its activity card |
| `$/_i4u_/Core/Cases/UnionSuite/Form Data/API - Value List - Note Tags` | The note and task form's **Tags** list, read by BeyondFormz (was `Case Value List - Note Tags` in `$/_i4u_/Core/Cases/Value Lists/Case - Form Data`) |
| `$/_i4u_/Core/Cases/UnionSuite/Form Data/API - Value List - Note Subtags` | The form's **Subtags**, read by the form's script once a tag is chosen: `Ordinal`, `TagName`, `TagStatus` (false leaves the row out) and `ParentTagOrdinal` (the tag it belongs to) |
| `$/_i4u_/Core/Shared/API - Zen Attachment Tags` | Attachment tag suggestions in the Add note form, and in an attachment's edit when `/cases/quick-add/AttachmentTagList` cannot be reached |

The client IQAs are in [Where a site's case settings live](#where-case-settings-live).

**CloudToolz endpoints**

| Endpoint | Does |
| --- | --- |
| `/Cases/US/Create-Case-Staff`, `/Cases/US/Create-Case-Staff/Prefill` | The Create case form (`Cases_CreateCase`): its save and its prefill. After the save it runs the site's `Client_Cases_Create` flow, if there is one. See *Hooks* below |
| `/cases/quick-add/note`, `task`, `meeting`, `attachment`, `contact`, `staff` | The add forms' saves |
| `/cases/quick-add/StaffList` | The case's staff, for pickers |
| `/cases/quick-add/AttachmentTagList` | The attachment tags (`[{Ordinal, TagName}]`), for **Upload** and an attachment's edit |
| `/cases/quick-update/attachment` | An attachment's edit: `{CaseID, CaseNum, FileOrdinal, FileName, NewTagOrdinals, RemovedTagOrdinals}`; checks the case, logs *Case <CaseID>: Update Attachment (<name>)* against it. Agreements keep `/ca/update-attachment` |
| `/cases/quick-update/set-status`, `set-lead-staff`, `set-primary-party`, `set-primary-workplace` | Changes made in place |
| `/cases/quick-update/set-staff-role` (proposed) | The role menu on a staff card: `{CaseID, CaseNum, StaffOrdinal, Role}`, logged as *Staff updated* |
| `/cases/quick-update/remove-staff` (proposed) | **Remove from case**: `{CaseID, CaseNum, StaffID, StaffOrdinal}`; removes the row, clears the case's lead if it was this person, logs *Staff removed* |
| `/cases/quick-update/remove-party` (proposed) | A party's **Remove from case**: `{CaseID, CaseNum, ContactID, PartyOrdinal}`; refuses the primary party, removes the case contact row, logs *Case <CaseID>: Remove Contact (<ID>)*. A party already gone answers 200 without a change |
| `/cases/complete-task` | Ticking a task |
| `/cases/quick-update/reopen` | **Reopen case**: `{CaseID, CaseNum}`. Sets the status the case had before it was resolved (the newest `Status` change in `i4u_UT_Logging`, through `API - Manage Case - Reopen - Get Previous Status`) if that is still an open status, otherwise `InProgress`; keeps the resolution; logs the status change. An already open case answers 200 without a change |
| `/cases/case-access` | Whether the user may see the case: `{CaseID, CaseOrdinal}` (the CaseNum), answering `{Access: "Granted" or "Restricted", MemberID}`. See *How the case access check runs* below |
| `/cases/attachment-access` | Whether the user may see a restricted file |
| `/cases/quick/note-access` | **Show note** on a restricted note: `{NoteOrdinal}`. Answers the text only to someone who may open both the note's case and the note (Open: anyone who can open the case; Team: the case team role; Individual: staff assigned to the case; sysadmin and manager always) |
| `/cases/US/note`, `/cases/US/note/Prefill` | The note and task form (`Cases_CreateNote`): its save and its prefill, with the same access checks. A prefill that refuses puts a notice in place of the fields, with **Close** and no Save: *Restricted note*, *No access* (the case) or *Note not found* (deleted, or on another case). The text under the heading is the flow's own `Error` message |

**How Remove from case's Undo works:** the theme checks the case first (the check IQA above), so changes made in another tab count. With nothing to warn about, the card closes up and a line with **Undo** takes its place in the Case team; the remove request is only sent when it runs out (4 seconds, paused while the pointer or focus is on it). **Undo** cancels the wait, so nothing is sent and nothing is logged: the change log can't be deleted from, so there is no remove-then-re-add. The ZenToken CloudToolz needs is stored as the card closes, so leaving, hiding or refreshing the page sends any waiting removal at once (`fetch` with `keepalive`). A send that fails brings the card back with an error line under it. With a warning (the lead, the last staff on an Individual case, or removing yourself), the card asks first and **Remove** sends straight away.

**How the case access check runs:** as the manage case page loads (`Cases_ManageCase`, or any page carrying the class `us-case-page`), the theme asks `/cases/case-access` with the address's `CaseID` and `CaseNum`. The flow first checks the two are one case, as the quick add flows do. When they are not it answers 400 with *Case not valid:* and the reason (*There is no case numbered 229.*, *Case number 229 is not case C230.* or *The address has no case ID or case number.*), and the page shows a *Case not found* notice with that reason and **Back to home**. Next it checks the user has the case's entity (`UnionTemplate.EntityAccess`, also as the quick add flows do); a user outside it is answered *Restricted* whatever their role, without `MemberID`. The page's `.main` is hidden from first paint, and only *Granted* shows it. *Restricted* replaces the page with `Cases_NoAccess`, carrying the case's member as `ID` when the flow answers `MemberID` (the rebuilt flow does; the earlier one answered `Access` alone). **Back to member** on that page opens the member, and isn't shown when the address has no `ID`. Anything else (an error, an answer that is neither, or nothing within 20 seconds) keeps the case hidden under *Error fetching case details* with **Try again**, and writes a `[cases.case-access]` warning with the reason to the browser console. If the theme script never runs, the page stays hidden and says the same after 15 seconds. From 1.0.53 the check waits for the page's `__ClientContext` before it stores its ZenToken; before that it could ask too early, be refused (`POST /api/ZenTokens` answering 400, *ID property is missing*), and show a restricted case. The check only hides the page: the case's IQAs and endpoints must still refuse a user without access.

**Where a note's and a task's text is kept** (`Zen_CloudFiles_Notes`): a task is a note with follow-up on (`FollowUpRequired`).

| Column | Holds | Written by |
| --- | --- | --- |
| `Title` | A task's title | The note and task form (`/cases/US/note`); the quick **Add task** (`/cases/quick-add/task`) |
| `Note` | A note's text, and a task's details | The note and task form; the quick **Add note** |
| `ActionedNotes` | What was done, when a task is actioned | The note and task form |

The Tasks panel's IQA reads a task's title (`TaskTitle`, and `TaskTitleGeneric`, which the template doesn't use) from `Title`, and both ways of adding a task write it there (owner, 5 December 2026: the IQA and the quick add flow were changed together; before that the quick add wrote the title to `ActionedNotes`). The task title is unreleased, so no site has older tasks to move across.

**Note tags:** a note's tags and subtags are saved to `i4u_UT_Tags` and show again in the note form. Nothing else on the case page shows them: the Tasks panel has a place for them (`TaskTags`, a comma-separated list), but its IQA returns that column blank, and the activity cards read no tags. Attachment tags are a separate list.

**Hooks:** a hook is a flow of the site's own that a core flow runs by name, so a site adds its steps without changing the core flow. A site without that flow sees no change. Hooks are named `Client_<Module>_<Event>`.

| Hook | Run by | When | Given | Answers |
| --- | --- | --- | --- | --- |
| `Client_Cases_Create` | Create case (`/Cases/US/Create-Case-Staff`) | After the case, its staff, tags, note and change log are saved. The create flow waits for it | `{Event: "Cases.Create", CaseID, CaseNum, MemberID, UserID, Body}`; `Body` is the form's whole post | `{Saved: true}`, or `{Saved: false, Message}`. No answer counts as saved |

Not saved answers the form `Partial`, with `FailedStep` *the additional details* and the hook's message in `Detail`: the case exists, and the form says its additional details could not be saved. How to build one is in [Add a site's steps when a case is created](#add-steps-when-a-case-is-created).

No other flow has a hook yet. The quick add and quick update flows, the note form and Resolve case can't take a site's own steps without being changed. `Client_Cases_Update` is planned for the update form.
