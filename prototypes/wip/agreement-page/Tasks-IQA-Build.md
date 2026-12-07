# Agreement Tasks IQA: build notes

Owner, 7 December 2026: the agreement's Tasks panel works as the case's.
This is what `$/_i4u_/Core/CA/v2/Query Template - Manage Agreement - Tasks`
needs to match `$/_i4u_/Core/Cases/UnionSuite/Manage Case/Query Template -
Manage Case - Case Tasks`. Both were read from the owner's exports of
7 December 2026.

## What the live IQA has today

- Sources: `_I4u_UT_CA_Tasks` left joined to `_i4u_UT_Contact_Name` on
  `PrimaryStaffLead` = `ID`. Keep both.
- Filter: `AgreementOrdinal` Equal `@url:AgreementNum`. Keep it.
- Sort: `Deadline` ascending. **Remove it** (the case IQA has none): tasks
  then list in the order they were created, so a task added in the panel
  lands at the end of the outstanding ones, where its holding row opens.
- Columns: the first design's (`Note`, `Deadline`, `OverdueText`,
  `AssignedTo`, `TAskCheckCSS`, `TaskStatusCSS`, `PriorityBadge` and the
  raw fields). Replace them with the list below.
- Template: the first design's row, with the title as a link
  (`agreements.view-task`) and the eye (`agreements.preview-task`). Replace
  it with `templates/Agreement-Tasks-Query-Template.html`.

## Columns

Eleven columns, each a custom SQL expression with the alias shown, the same
names as the case IQA. The expressions are the case IQA's with the
agreement's business object (`vBo_I4u_UT_CA_Tasks`).

| Alias | Expression |
|---|---|
| `TaskOrdinal` | `CAST([vBo_I4u_UT_CA_Tasks].[Ordinal] AS varchar(20))` |
| `IsCompleted` | `CASE WHEN [vBo_I4u_UT_CA_Tasks].[Actioned] = 1 THEN 'true' ELSE 'false' END` |
| `DueState` | see below |
| `TaskDateLabel` | see below |
| `DueLabel` | see below |
| `AssignedToName` | `ISNULL([vBo_i4u_UT_Contact_Name].[FULL_NAME], 'Unassigned')` |
| `AssignedToID` | `[vBo_i4u_UT_Contact_Name].[ID]` |
| `TaskNote` | see Title, below |
| `PriorityBadge` | `CASE WHEN [vBo_I4u_UT_CA_Tasks].[HighPriority] = 1 THEN 'High Priority' ELSE '' END` |
| `TaskTags` | `''` |
| `TaskTitle` | see Title, below |

`DueState`:

```sql
CASE
  WHEN [vBo_I4u_UT_CA_Tasks].[Actioned] = 1 OR [vBo_I4u_UT_CA_Tasks].[Deadline] IS NULL THEN 'none'
  WHEN CAST([vBo_I4u_UT_CA_Tasks].[Deadline] AS date) < CAST(dbo.asi_GetAppDatetime() AS date) THEN 'overdue'
  WHEN CAST([vBo_I4u_UT_CA_Tasks].[Deadline] AS date) = CAST(dbo.asi_GetAppDatetime() AS date) THEN 'today'
  ELSE 'soon'
END
```

`TaskDateLabel` (the agreement's business object names the column
`UpdatedOn`, where the case's is `LastUpdatedOn`):

```sql
CASE
  WHEN [vBo_I4u_UT_CA_Tasks].[Actioned] = 1 THEN 'Actioned' + ISNULL(' ' + FORMAT([vBo_I4u_UT_CA_Tasks].[UpdatedOn], 'd MMMM yyyy', 'en-AU'), '')
  WHEN [vBo_I4u_UT_CA_Tasks].[Deadline] IS NULL THEN ''
  WHEN CAST([vBo_I4u_UT_CA_Tasks].[Deadline] AS date) = CAST(dbo.asi_GetAppDatetime() AS date) THEN 'Due today'
  WHEN CAST([vBo_I4u_UT_CA_Tasks].[Deadline] AS date) < CAST(dbo.asi_GetAppDatetime() AS date) THEN 'Overdue ' + FORMAT([vBo_I4u_UT_CA_Tasks].[Deadline], 'd MMMM yyyy', 'en-AU')
  ELSE 'Due ' + FORMAT([vBo_I4u_UT_CA_Tasks].[Deadline], 'd MMMM yyyy', 'en-AU')
END
```

`DueLabel`:

```sql
CASE
  WHEN [vBo_I4u_UT_CA_Tasks].[Deadline] IS NULL THEN ''
  WHEN CAST([vBo_I4u_UT_CA_Tasks].[Deadline] AS date) = CAST(dbo.asi_GetAppDatetime() AS date) THEN 'Due today'
  WHEN CAST([vBo_I4u_UT_CA_Tasks].[Deadline] AS date) < CAST(dbo.asi_GetAppDatetime() AS date) THEN 'Overdue ' + FORMAT([vBo_I4u_UT_CA_Tasks].[Deadline], 'd MMMM yyyy', 'en-AU')
  ELSE 'Due ' + FORMAT([vBo_I4u_UT_CA_Tasks].[Deadline], 'd MMMM yyyy', 'en-AU')
END
```

### Title

A case task has a `Title` (what needs doing) and a `Note` (its details); the
case IQA shows the word "Task" when the title is blank. Agreement tasks so
far hold their text in `Note` and have no title, so the agreement IQA shows
the note as the title for those, and only a titled task has details:

`TaskTitle`:

```sql
CASE
  WHEN ISNULL([vBo_I4u_UT_CA_Tasks].[Title], '') = '' THEN [vBo_I4u_UT_CA_Tasks].[Note]
  ELSE [vBo_I4u_UT_CA_Tasks].[Title]
END
```

`TaskNote`:

```sql
CASE
  WHEN ISNULL([vBo_I4u_UT_CA_Tasks].[Title], '') = '' THEN ''
  ELSE [vBo_I4u_UT_CA_Tasks].[Note]
END
```

**To check:** that `_I4u_UT_CA_Tasks` has a `Title` property. The export
doesn't show the business object's properties, only the ones the IQA
selects, and `Title` isn't among them. If it has none, add it (both task
objects sit over `Zen_CloudFiles_Notes`, which has the column), or until
then use `[vBo_I4u_UT_CA_Tasks].[Note]` for `TaskTitle` and `''` for
`TaskNote`.

## The quick add

Add task's composer posts to CloudToolz `/ca/quick-add/task`: the flow
**CA: Quick Add Task**, the cases flow `/cases/quick-add/task` for an
agreement. `flows/build-flows.cjs` builds it from the owner's Flowz export
(7 December 2026) of their copy of the cases flow, into
`dist/Imports/Agreement-Quick-Add-Task-Flow.json`. It keeps the copy's ids,
so importing it overwrites the copy. It imports unpublished, as the copy was.

- Body: `{AgreementID, AgreementNum, Task, DueDate}` (`DueDate` is
  `yyyy-mm-dd`, or blank).
- It checks the agreement (`CA.i4u_UT_CA_CollectiveAgreements`, by
  `AgreementID` and `Ordinal`) and that the user has its entity
  (`EntityCode`), writes the task to iMIS and CloudToolz (`Title` the
  task, `Category` `Task`, `FollowUpRequired` 1, `TaskStatus` `New`,
  `Deadline` the due date, `AgreementOrdinal` the agreement), logs the
  change against the `AgreementID` and answers `{"Ordinal": n}`.
- Writing the task's text to `Title` matches the case flow. If agreement
  tasks should keep their text in `Note`, the `TaskTitle` expression above
  shows either.

**To check on the first run:** that the iMIS data source
`Zen_CloudFiles_Notes` takes `AgreementOrdinal` (the cases flow also
writes `CaseID` there; this one writes no agreement ID), and that the
change shows in the agreement's history.

Until the flow is published, Save in the composer says "The task could not
be added. Try again."; More options and the banner's Add task still open the
full form.
