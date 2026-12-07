# Agreement note and task form (WIP)

The case note and task form, on an agreement. Owner, 8 December 2026:
"implement the note/task form from cases into the agreements. Keep the same
format and form details, but change the workflows to be the agreement
workflows."

**Status:** built, ready to import. Not yet imported or run on iMIS.
Attachments are left out until the upload is wired (below).

It is the same form, not a copy of it: the fields and the form's script are
the case form's (`prototypes/wip/note-task-form/beyondformz/`), built with
the agreement's profile. A change to the case form reaches this one on its
next build. What the form does, field by field, is in
`prototypes/wip/note-task-form/README.md`.

## Files

| Path | What |
|---|---|
| `build-form.cjs` | Builds the BeyondFormz import: the case form's builder (`buildForm`) with the agreement's profile |
| `build-flows.cjs` | Builds the two flows into a Flowz export, on the case flows' shared pieces (`note-task-form/flows/flow-kit.cjs`) |

## Build and import

```bash
node prototypes/wip/agreement-page/note-form/build-form.cjs <BeyondFormz export.json>
```

```bash
node prototypes/wip/agreement-page/note-form/build-flows.cjs <Flowz export.json>
```

They write `dist/Imports/Agreement-Note-Form.json` and
`dist/Imports/Agreement-Note-Flows.json` (ignored by Git). The exports are
the owner's of 7 December 2026: their copies of the case form (`UnionSuite
Cases: Note - Copy`) and its two flows (`US Case Form: Note - Copy`, `US
Case Form Prefill: Note - Copy`). Both builds keep the copies' ids, so
importing overwrites the copies, and gives them their agreement names:

| Copy | Becomes | Path |
|---|---|---|
| UnionSuite Cases: Note - Copy | **UnionSuite Agreements: Note** | the `Agreements_CreateNote` shortcut |
| US Case Form: Note - Copy | **US CA Form: Note** | `/ca/US/note` |
| US Case Form Prefill: Note - Copy | **US CA Form Prefill: Note** | `/ca/US/note/Prefill` |

The form imports disabled, as the copy was exported: enable it. The flows
import published.

To try it first: build, start the `static-node` preview and open
`/prototypes/wip/note-task-form/beyondformz/preview.html?form=agreement`
(with the case preview's other parameters: `&Type=task`, `&Ordinal=9874`,
`&save=ok|warn|fail`, `&scheme=dark`).

## What differs from the case form

| | Case | Agreement |
|---|---|---|
| Link | `/Cases_CreateNote?CaseID=C217&CaseNum=214` | `/Agreements_CreateNote?AgreementID=A107&AgreementNum=123` (`&Type=task`, `&Ordinal=…` as the case's) |
| Record line | Case **C217** · the member | Agreement **A107** · the agreement's name |
| Flows | `cases/US/note`, `cases/US/note/Prefill` | `ca/US/note`, `ca/US/note/Prefill` |
| The record | `Cases.i4u_UT_Cases` (`CaseID`, `Ordinal`, `OrgCode`) | `CA.i4u_UT_CA_CollectiveAgreements` (`AgreementID`, `Ordinal`, `EntityCode`) |
| The note's record | `CaseOrdinal` (and `CaseID` in iMIS) | `AgreementOrdinal` |
| A note's Category | `Case` | `Agreement` |
| Access to open and save | Entity, then the case's access, then the note's | **Entity only** (owner, 8 December 2026) |
| Assign to | The flow `flow/sharepoint/AssignStaff` | The agreement's staff contacts, from an IQA the form's script reads |
| Tags, Subtags | The case note tag lists | The agreement's own lists (owner, 8 December 2026) |
| A tag row's `ContactID` | The case's primary contact | Blank: an agreement has none |
| Attachments | Filed through `Zidebar: Fileupload` | Left out for now |
| Change log | `Case C217: Add Note` …, profile the `CaseID` | `Agreement A107: Add Note` …, profile the `AgreementID` |

**Access.** Anyone whose entities include the agreement
(`UnionTemplate.EntityAccess`) can open and save any of its notes through
this form, whatever the note's Access. The note's Access is still saved,
and the agreement page's Show note (`/ca/note-access`) still applies it in
the Notes list. So a Team or Individual note is hidden in the list from
someone who can still open it with the pencil. The form's Access hints
describe the list's rule.

**Attachments.** The case flow hands each file to `Zidebar: Fileupload`
with a `Case` block and the case's primary contact. What that flow expects
for an agreement isn't known, so `ATTACHMENTS` in `build-form.cjs` is
`false`: the form leaves the Attachments field out, and the save flow names
any file sent anyway as not saved. Once the owner sends that flow's export:
set `ATTACHMENTS` to `true`, and put the upload steps back in
`build-flows.cjs` (the case flow's `ForEach_File` to `JS_FileStatus`) with
the agreement's input.

## The theme

Release `1.0.63` (`Scripts/ActionDefinitions.js`): on the agreement page,
these open the form on the `Agreements_CreateNote` shortcut.

| Action | Opens |
|---|---|
| `agreements.add-note` (Add note) | The form on Note. From release `1.0.65` the Notes heading's Add is a quick add composer (`/ca/quick-add/note`, built by `../flows/build-flows.cjs`); the form is its More options and the banner's `agreements.add-note-form` |
| `agreements.add-task-form` (the Tasks composer's More options, and the banner's Add task) | The form on Task (`Type=task`) |
| `agreements.view-note`, `agreements.preview-note` (a note's pencil) | The note (`Ordinal`) |
| `agreements.view-task`, `agreements.edit-task`, `agreements.preview-task` (a task's pencil) | The task (`Ordinal`) |

They were the Zidebar Add Note form (`Add-Note-New.aspx`) and the note
details page (`NoteDetails.aspx`). Milestones and Upload attachment still
use those. Closing the form refreshes the list or the row, as before.

## To set up in iMIS

1. **The shortcut** `Agreements_CreateNote`: a page holding the BeyondFormz
   form UnionSuite Agreements: Note, as `Cases_CreateNote` holds the case
   form.
2. **Three IQAs**, in `$/_i4u_/Core/CA/v2/Form Data/`:
   - `API - Value List - Note Tags`: the agreement note tags, shaped like
     the case list `$/_i4u_/Core/Cases/UnionSuite/Form Data/API - Value
     List - Note Tags` (BeyondFormz fills the Tags list from it).
   - `API - Value List - Note Subtags`: `Ordinal`, `TagName`, `TagStatus`
     (false is not offered) and `ParentTagOrdinal`, with an optional
     `ParentTagOrdinal` filter that returns every row when blank, as the
     case list.
   - `API - Value List - Agreement Staff`: the agreement's contacts whose
     type is Staff. Columns `ID` (the person's iMIS ID) and `Name`; a
     filter with the prompt `AgreementNum` on the contact's
     `AgreementOrdinal`.
3. **Access's list** is the case forms' (`$/_i4u_/Core/Cases/UnionSuite/Form
   Data/API - Value List - Case Access Level`): Open, Team, Individual.
4. **FormFields rules**, if any: Module `Agreements`, Area `Note`.

## To confirm on dev

- **The iMIS data source `Zen_CloudFiles_Notes` takes `AgreementOrdinal`**
  on insert, as CA: Quick Add Task relies on. This flow writes no agreement
  ID to it.
- **`i4u_UT_Tags` takes a blank `ContactID`**, in iMIS and in CloudToolz
  (`[Cases].[i4u_UT_Tags]`).
- **The agreement's name.** The prefill reads the first of `AgreementName`,
  `Name`, `Title`, `Description` that `CA.i4u_UT_CA_CollectiveAgreements`
  has; the column isn't confirmed. With none, the record line shows the
  AgreementID alone. Tell me the column and I'll name it.
- **The history.** That an `Agreement A107: Add Note` entry shows in the
  agreement's change log.
- **Assign to.** A task saved with an assignee who is no longer among the
  agreement's staff keeps them, shown by ID.
- Everything the case form's README lists under "To confirm on dev" that
  isn't about attachments.
