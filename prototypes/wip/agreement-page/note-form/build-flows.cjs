#!/usr/bin/env node
/* Builds the agreement note form's flows into one Flowz export.

   node build-flows.cjs <flowz-export.json> [<flowz-export.json>…] [--out=output.json]

   The case note and task form's two flows, for an agreement (owner,
   8 December 2026: "change the workflows to be the agreement workflows").
   The export is the owner's (7 December 2026) of their copies of the case
   flows. Each copy found in it is built over: its definitionId and
   versionId are kept, so importing the output overwrites the copy;
   everything inside is replaced, and it takes its agreement name:

   - US Case Form Prefill: Note - Copy → US CA Form Prefill: Note
                                         POST /ca/US/note/Prefill (the form's autoexecute)
   - US Case Form: Note - Copy         → US CA Form: Note
                                         POST /ca/US/note (the form's Save)

   Each path matches its caller exactly, case and all. They follow the case
   flows step for step (prototypes/wip/note-task-form/flows/build-flows.cjs,
   whose activity shapes and checks they share through flow-kit.cjs). What
   differs:

   - The record is the agreement: CA.i4u_UT_CA_CollectiveAgreements
     (AgreementID, Ordinal, EntityCode), and the note carries
     AgreementOrdinal where a case note carries CaseOrdinal.
   - Access is the entity only (owner, 8 December 2026): anyone whose
     entities include the agreement can open and save any of its notes,
     whatever the note's Access. The case flows' staff and role checks are
     not here. The note's Access is still saved, and the agreement page's
     Show note (/ca/note-access) still applies it in the list.
   - A note's tags are i4u_UT_Tags rows with no ContactID: an agreement has
     no primary contact. The tags themselves are the agreement's own lists
     (the form's).
   - Attachments are not filed yet: Zidebar: Fileupload's input for an
     agreement isn't known (owner to send that flow's export). The form
     leaves its Attachments field out; a file sent anyway is named in the
     answer as not saved.

   Writes to --out, or dist/Imports/Agreement-Note-Flows.json at the project
   root. Activity IDs are derived from each activity's name, so a rebuild
   keeps them. Edit this script, never the export. */

'use strict';

const fs = require('fs');
const path = require('path');
const {build, assemble, check, MESSAGE, HELPERS, ENTRY, ROW} = require('../../note-task-form/flows/flow-kit.cjs');

const args = process.argv.slice(2);
const sources = args.filter(arg => !arg.startsWith('--out='));
const target = (args.find(arg => arg.startsWith('--out=')) || '').slice(6) ||
  path.join(__dirname, '..', '..', '..', '..', 'dist', 'Imports', 'Agreement-Note-Flows.json');

if (!sources.length) {
  console.error('Usage: node build-flows.cjs <flowz-export.json> [<flowz-export.json>…] [--out=output.json]');
  process.exit(1);
}

// Every export's flows, as one.
const inputs = sources.map(source => JSON.parse(fs.readFileSync(source, 'utf8')));
const exported = {
  ...inputs[0],
  hierarchies: inputs.flatMap(entry => entry.hierarchies || []),
  flowz: inputs.flatMap(entry => entry.flowz || [])
};

const PREFILL_PATH = '/ca/US/note/Prefill';
const SAVE_PATH = '/ca/US/note';

// The agreements, in CloudToolz (as the agreement quick add flows read it).
const AGREEMENTS = '[CA].[i4u_UT_CA_CollectiveAgreements]';
// A note's Category where a case note's is Case.
const NOTE_CATEGORY = 'Agreement';

/* ======================================================================
   Prefill: what the form needs before it shows.
   Answers {ReqVals, AgreementNum, RecordName}, and when editing {Note,
   NoteTags, Files}. Error: the agreement or the note can't be opened by
   this user. A part that can't be read is left out, so the form still
   opens.
   ====================================================================== */

const prefill = assemble('agreement-note-prefill', [
  ['EndpointData', 'HTTP Endpoint', build.endpoint(PREFILL_PATH), 0, 0],

  // A site without the FormFields table gets no rules rather than an error.
  ['SQL_FormFields', 'SQL - Form field rules', build.sql(`
-- The FormFields rules for this form: which fields show and can be changed.
-- Without the UnionTemplate.FormFields table (not on every site yet) the
-- answer is no rules, and the form shows as designed.
IF OBJECT_ID(N'UnionTemplate.FormFields', N'U') IS NOT NULL
  SELECT IsRequired, Visible, FieldName, Editable
  FROM UnionTemplate.FormFields
  WHERE Module = 'Agreements'
    AND Area = 'Note';
ELSE
  SELECT
    CAST(NULL AS bit) AS IsRequired,
    CAST(NULL AS bit) AS Visible,
    CAST(NULL AS varchar(100)) AS FieldName,
    CAST(NULL AS bit) AS Editable
  WHERE 1 = 0;
`, 'JSON.stringify([])'), 0, 1],

  ['SQL_Note', 'SQL - The Agreement And The Note', build.sql(`
-- The agreement (by AgreementNum, or by AgreementID when the link gave only
-- that), whether the signed-in user's entities include it (as the agreement
-- quick add flows check), and when editing, the note on that agreement with
-- its note tags (i4u_UT_Tags rows whose ModuleOrdinal is the note). One row.
DECLARE @AgreementOrd int = COALESCE(
  TRY_CAST(NULLIF(@AgreementNum, '') AS int),
  (SELECT TOP 1 Ordinal FROM ${AGREEMENTS} WHERE AgreementID = @AgreementID)
);
DECLARE @NoteOrd int = TRY_CAST(NULLIF(@Ordinal, '') AS int);
DECLARE @Allowed bit = CASE WHEN EXISTS (
  SELECT 1
  FROM ${AGREEMENTS} C
  INNER JOIN UnionTemplate.EntityAccess A
    ON C.EntityCode = A.EntityCode
  WHERE C.Ordinal = @AgreementOrd
    AND C.AgreementID = @AgreementID
    AND A.StaffimisID = @LoggedInUser
) THEN 1 ELSE 0 END;

SELECT
  @AgreementOrd AS AgreementNum,
  @Allowed AS Allowed,
  N.Ordinal,
  N.FollowUpRequired,
  N.Title,
  N.Note,
  N.ActionedNotes,
  CONVERT(varchar(19), N.Deadline, 126) AS Deadline,
  N.PrimaryStaffLead,
  N.HighPriority,
  N.Actioned,
  N.Access,
  CONVERT(varchar(19), N.FirstCreatedOn, 126) AS CreatedOn,
  (SELECT STRING_AGG(CAST(T.TagOrdinal AS varchar(20)), ',')
   FROM [Cases].[i4u_UT_Tags] T
   WHERE T.ModuleOrdinal = N.Ordinal) AS NoteTags
FROM (SELECT 1 AS One) AS One
LEFT JOIN [ZideBar].[Zen_CloudFiles_Notes] N
  ON @Allowed = 1
  AND N.Ordinal = @NoteOrd
  AND N.AgreementOrdinal = @AgreementOrd;
`, `
JSON.stringify([
  {Name: "@AgreementNum", Value: String(activities.EndpointData.Output().Body.AgreementNum ?? "")},
  {Name: "@AgreementID", Value: String(activities.EndpointData.Output().Body.AgreementID ?? "")},
  {Name: "@Ordinal", Value: String(activities.EndpointData.Output().Body.Ordinal ?? "")},
  {Name: "@LoggedInUser", Value: String(activities.EndpointData.Output().Headers.loggedinpartyid ?? "")}
])
`), 0, 2],

  // The agreement's name for the record line. The column's name isn't
  // confirmed against the tenant, so the first of these the table has is
  // read; with none, the line shows the AgreementID alone.
  ['SQL_Name', 'SQL - The Agreement\'s Name', build.sql(`
DECLARE @Column sysname = (
  SELECT TOP 1 Candidate
  FROM (VALUES (1, 'AgreementName'), (2, 'Name'), (3, 'Title'), (4, 'Description')) AS Names(Position, Candidate)
  WHERE COL_LENGTH('CA.i4u_UT_CA_CollectiveAgreements', Candidate) IS NOT NULL
  ORDER BY Position
);
IF @Column IS NOT NULL
BEGIN
  DECLARE @Sql nvarchar(max) = N'SELECT TOP 1 CAST(' + QUOTENAME(@Column) + N' AS nvarchar(400)) AS RecordName
    FROM ${AGREEMENTS} WHERE AgreementID = @AgreementID';
  EXEC sp_executesql @Sql, N'@AgreementID varchar(50)', @AgreementID = @AgreementID;
END
ELSE
  SELECT CAST('' AS nvarchar(400)) AS RecordName;
`, `
JSON.stringify([
  {Name: "@AgreementID", Value: String(activities.EndpointData.Output().Body.AgreementID ?? "")}
])
`), 1, 2],

  ['IF_Editing', 'IF: Editing A Note On The Agreement', build.when(`
(function () {
  try {
    var note = activities.SQL_Note.ResultSet()[0];
    return !!(note && note.Ordinal);
  } catch (error) {
    return false;
  }
})()
`), 0, 3],

  // The note's attachments, with their tags (not the system ones). Only
  // where the storage table links files to notes (NoteOrdinal); otherwise
  // none are listed.
  ['SQL_Files', 'SQL - The Note\'s Attachments', build.sql(`
IF COL_LENGTH('ZideBar.Zen_CloudFiles_Storage', 'NoteOrdinal') IS NOT NULL
  EXEC sp_executesql N'
    SELECT
      F.Ordinal,
      F.FileName,
      ISNULL((SELECT STRING_AGG(T.TagName, '', '') WITHIN GROUP (ORDER BY T.TagName)
              FROM [ZideBar].[Zen_CloudFiles_Tags] FT
              INNER JOIN [ZideBar].[Zen_Tags] T ON T.Ordinal = FT.TagOrdinal
              WHERE FT.ZCFS_Ordinal = F.Ordinal
                AND T.Ordinal > 11), '''') AS Tags
    FROM [ZideBar].[Zen_CloudFiles_Storage] F
    WHERE F.NoteOrdinal = @NoteOrd
    ORDER BY F.FileName',
    N'@NoteOrd int',
    @NoteOrd = @NoteOrdinal;
ELSE
  SELECT
    CAST(NULL AS int) AS Ordinal,
    CAST(NULL AS varchar(400)) AS FileName,
    CAST(NULL AS varchar(4000)) AS Tags
  WHERE 1 = 0;
`, `
JSON.stringify([
  {Name: "@NoteOrdinal", Value: String(activities.SQL_Note.ResultSet()[0].Ordinal ?? "")}
])
`), 1, 3],

  ['Response', 'HTTP Response', build.respond(`
// Each part is read on its own: one that did not run or failed is left out.
var body = activities.EndpointData.Output().Body;
var read = function (fn) { try { return fn(); } catch (error) { return null; } };
${HELPERS}
var rules = read(function () { return activities.SQL_FormFields.ResultSet(); }) || [];
var row = read(function () { return activities.SQL_Note.ResultSet()[0]; }) || {};
var named = read(function () { return activities.SQL_Name.ResultSet()[0]; }) || {};
var files = read(function () { return activities.SQL_Files.ResultSet(); }) || [];

var answer = {
  ReqVals: rules,
  AgreementNum: text(row.AgreementNum),
  RecordName: text(named.RecordName)
};

// The entity is the whole check (owner, 8 December 2026).
if (!on(row.Allowed)) {
  answer.Error = "This agreement couldn't be opened: it may not exist, or you don't have access to it.";
  return answer;
}

if (text(body.Ordinal) !== '') {
  if (!row.Ordinal) {
    answer.Error = "This note couldn't be opened. It may have been deleted, or be on another agreement.";
    return answer;
  }
  answer.Note = {
    Ordinal: text(row.Ordinal),
    FollowupRequired: on(row.FollowUpRequired),
    Title: text(row.Title),
    Note: String(row.Note ?? ''),
    ActionedNotes: String(row.ActionedNotes ?? ''),
    Deadline: text(row.Deadline),
    PrimaryStaffLead: text(row.PrimaryStaffLead),
    HighPriority: on(row.HighPriority),
    Actioned: on(row.Actioned),
    Access: text(row.Access) || 'Open',
    CreatedOn: text(row.CreatedOn)
  };
  answer.NoteTags = text(row.NoteTags);
  answer.Files = files.map(function (file) { return {FileName: text(file.FileName), Tags: text(file.Tags)}; });
}
return answer;
`), 0, 4]
], [
  ['EndpointData', 'Done', 'SQL_FormFields'],
  ['SQL_FormFields', 'Done', 'SQL_Note'],
  ['SQL_FormFields', 'Error', 'SQL_Note'],
  ['SQL_Note', 'Done', 'SQL_Name'],
  ['SQL_Note', 'Error', 'SQL_Name'],
  ['SQL_Name', 'Done', 'IF_Editing'],
  ['SQL_Name', 'Error', 'IF_Editing'],
  ['IF_Editing', 'True', 'SQL_Files'],
  ['IF_Editing', 'False', 'Response'],
  ['SQL_Files', 'Done', 'Response'],
  ['SQL_Files', 'Error', 'Response']
]);

/* ======================================================================
   Save: one note or task, added or edited. In order:
   1. JS_Prepare reads the form; IF_Valid refuses what's missing.
   2. SQL_Check: the agreement, the user's entity, the note on it (editing),
      the note's tags as they are, and the entity's local time. JS_Values
      works out the row; a saved task stays a task. IF_Allowed refuses
      otherwise.
   3. The note: iMIS first, then CloudToolz (insert, or update by Ordinal).
   4. Its tags in i4u_UT_Tags (ModuleOrdinal: the note): new ones added,
      dropped ones removed (only tags the form offered).
   5. New attachments: not filed yet (see the top), so each is named in the
      answer.
   6. LogChangesToIMIS: an Add with what was set, an Edit with what changed.
   ====================================================================== */

const NOTE_COLUMNS = `
  {Name: "@Ordinal", Value: String(getVariable('NoteOrdinal') ?? "")},
  {Name: "@AgreementOrdinal", Value: entry.agreementNum},
  {Name: "@Title", Value: row.Title},
  {Name: "@Note", Value: row.Note},
  {Name: "@ActionedNotes", Value: row.ActionedNotes},
  {Name: "@Category", Value: row.Category},
  {Name: "@Access", Value: row.Access},
  {Name: "@CrmID", Value: String(getVariable('CrmID') ?? "")},
  {Name: "@FollowUp", Value: row.FollowupRequired ? "1" : "0"},
  {Name: "@Deadline", Value: row.Deadline},
  {Name: "@StaffLead", Value: row.PrimaryStaffLead},
  {Name: "@HighPriority", Value: row.HighPriority ? "1" : "0"},
  {Name: "@Actioned", Value: row.Actioned ? "1" : "0"},
  {Name: "@TaskStatus", Value: row.TaskStatus},
  {Name: "@LoggedInUser", Value: entry.me},
  {Name: "@LocalTimestamp", Value: String(getVariable('Timestamp') ?? "")}`;

const save = assemble('agreement-note-save', [
  ['EndpointData', 'HTTP Endpoint', build.endpoint(SAVE_PATH), 0, 0],

  ['JS_Prepare', 'JS: Read And Check The Form', build.script(`
// The form checks these too; this is the safety net. BeyondFormz sends
// every value as text; a multi-select as one comma-joined value.
var endpoint = activities.EndpointData.Output();
var body = endpoint.Body;
${HELPERS}
var json = function (value, fallback) {
  try { return JSON.parse(text(value) || 'null') ?? fallback; } catch (error) { return fallback; }
};

var task = on(body.FollowupRequired);
var entry = {
  agreementId: text(body.AgreementID),
  agreementNum: text(body.AgreementNum),
  ordinal: text(body.Ordinal),
  task: task,
  // A note carries no task fields.
  title: task ? text(body.Title) : '',
  note: String(body.Note ?? '').trim(),
  actionedNotes: task ? String(body.ActionedNotes ?? '').trim() : '',
  deadline: task ? text(body.Deadline) : '',
  staff: task ? text(body.PrimaryStaffLead) : '',
  staffName: task ? text(body.PrimaryStaffLeadName) : '',
  highPriority: task && on(body.HighPriority),
  actioned: task && on(body.Actioned),
  access: text(body.Access) || 'Open',
  tags: list(body['Tags[]']).concat(list(body['Subtags[]'])),
  known: list(body.NoteTagOptions),
  me: text(endpoint.Headers.loggedinpartyid)
};

// The new attachments, uploaded by the form: [{UploadName, Uuid, TagOrdinals}].
var files = json(body.Files, []);
files = (Array.isArray(files) ? files : []).filter(function (file) {
  return file && text(file.Uuid) !== '' && text(file.UploadName) !== '';
}).map(function (file) {
  return {UploadName: text(file.UploadName), Uuid: text(file.Uuid), TagOrdinals: text(file.TagOrdinals)};
});

var problems = [];
if (entry.agreementId === '' || !/^\\d+$/.test(entry.agreementNum)) {
  problems.push('The agreement is missing: open this from the agreement.');
}
if (entry.ordinal !== '' && !/^\\d+$/.test(entry.ordinal)) {
  problems.push("This note couldn't be found.");
}
if (task && entry.title === '') {
  problems.push('Say what needs doing.');
}
if (!task && entry.note === '') {
  problems.push('Write the note.');
}
if (entry.deadline !== '' && !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(:\\d{2})?$/.test(entry.deadline)) {
  problems.push("The due date isn't a date.");
}
if (['Open', 'Team', 'Individual'].indexOf(entry.access) === -1) {
  problems.push('Choose who can see it.');
}

setVariable('EntryJson', JSON.stringify(entry));
setVariable('FilesJson', JSON.stringify(files));
setVariable('TagLabelsJson', JSON.stringify(json(body.TagLabels, {})));
setVariable('ProblemsJson', JSON.stringify(problems));
setVariable('TagProblemsJson', '[]');
setVariable('FileProblemsJson', '[]');
setVariable('NoteOrdinal', entry.ordinal);
`), 0, 1],

  ['IF_Valid', 'IF: Nothing Missing', build.when(`
JSON.parse(getVariable('ProblemsJson')).length === 0
`), 0, 2],

  ['Response_Invalid', 'HTTP Response - Missing Fields', build.respond(`
return {
  Error: true,
  "class-html-Message": ${MESSAGE('error', "JSON.parse(getVariable('ProblemsJson')).join(' ')")}
};
`), 1, 2],

  ['SQL_Check', 'SQL - Agreement, Note And Timestamp', build.sql(`
-- The agreement exists and the signed-in user's entities include it (as the
-- agreement quick add flows check); when editing, the note is on this
-- agreement. Then the entity's local time, the user's CRM ID (CrmID), and
-- the note as it is now: the log's old values, and its tags among those the
-- form offered.
DECLARE @AgreementOrd int = TRY_CAST(@AgreementNum AS int);
DECLARE @NoteOrd int = TRY_CAST(NULLIF(@Ordinal, '') AS int);
DECLARE @EntityCode varchar(20) = COALESCE(
  (SELECT TOP 1 EntityCode FROM ${AGREEMENTS} WHERE Ordinal = @AgreementOrd),
  (SELECT TOP 1 EntityCode FROM [ZenCrm].[Individuals] WHERE ImisId = @LoggedInUser),
  (SELECT TOP 1 OrgCode FROM UnionTemplate.Entities WHERE IsDefault = 1)
);
DECLARE @LocalTimestamp datetime = COALESCE([UnionTemplate].fn_GetDateTimeWithTimeZone(@EntityCode), GETUTCDATE());
DECLARE @Message varchar(4000) = '';

IF NOT EXISTS (SELECT 1 FROM ${AGREEMENTS} WHERE AgreementID = @AgreementID AND Ordinal = @AgreementOrd)
  SET @Message += 'This agreement couldn''t be found. ';
ELSE IF NOT EXISTS (
  SELECT 1
  FROM ${AGREEMENTS} C
  INNER JOIN UnionTemplate.EntityAccess A
    ON C.EntityCode = A.EntityCode
  WHERE C.AgreementID = @AgreementID
    AND C.Ordinal = @AgreementOrd
    AND A.StaffimisID = @LoggedInUser
)
  SET @Message += 'You don''t have access to this agreement. ';

IF @NoteOrd IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM [ZideBar].[Zen_CloudFiles_Notes] WHERE Ordinal = @NoteOrd AND AgreementOrdinal = @AgreementOrd
)
  SET @Message += 'This note isn''t on the agreement. ';

SELECT
  CASE WHEN @Message = '' THEN 1 ELSE 0 END AS Valid,
  @Message AS [Message],
  CONVERT(varchar(23), @LocalTimestamp, 126) AS [Timestamp],
  (SELECT TOP 1 ID FROM [ZenCRM].[Individuals] WHERE ImisId = @LoggedInUser) AS CrmID,
  N.FollowUpRequired AS OldFollowUp,
  N.Title AS OldTitle,
  N.Note AS OldNote,
  N.ActionedNotes AS OldActionedNotes,
  CONVERT(varchar(19), N.Deadline, 126) AS OldDeadline,
  N.PrimaryStaffLead AS OldStaffLead,
  N.HighPriority AS OldHighPriority,
  N.Actioned AS OldActioned,
  N.Access AS OldAccess,
  N.Category AS OldCategory,
  N.TaskStatus AS OldTaskStatus,
  (SELECT STRING_AGG(CAST(T.TagOrdinal AS varchar(20)), ',')
   FROM [Cases].[i4u_UT_Tags] T
   WHERE T.ModuleOrdinal = @NoteOrd
     AND CAST(T.TagOrdinal AS varchar(20)) IN (
       SELECT LTRIM(RTRIM(value)) FROM STRING_SPLIT(@KnownTags, ',') WHERE LTRIM(RTRIM(value)) <> ''
     )) AS OldTags
FROM (SELECT 1 AS One) AS One
LEFT JOIN [ZideBar].[Zen_CloudFiles_Notes] N
  ON N.Ordinal = @NoteOrd
  AND N.AgreementOrdinal = @AgreementOrd;
`, `
(function () {
  ${ENTRY}
  return JSON.stringify([
    {Name: "@AgreementNum", Value: entry.agreementNum},
    {Name: "@AgreementID", Value: entry.agreementId},
    {Name: "@Ordinal", Value: entry.ordinal},
    {Name: "@LoggedInUser", Value: entry.me},
    {Name: "@KnownTags", Value: entry.known.join(',')}
  ]);
})()
`), 0, 3],

  ['Response_Failed', 'HTTP Response - Not Saved', build.respond(`
return {
  Error: true,
  "class-html-Message": ${MESSAGE('error', "'It wasn’t saved: nothing was changed. Try again; if it keeps happening, contact an administrator.'")}
};
`), 2, 3],

  ['JS_Values', 'JS: Work Out The Row', build.script(`
// The row as it will be saved, under Zen_CloudFiles_Notes's column names.
${ENTRY}
${HELPERS}
var check = activities.SQL_Check.ResultSet()[0] || {};
var problems = [];
if (!on(check.Valid)) {
  problems.push(text(check.Message) || "This agreement or note couldn't be found.");
}

var editing = entry.ordinal !== '';
var wasTask = editing && on(check.OldFollowUp);
// A saved task stays a task (owner, 18 November 2026).
if (wasTask && !entry.task) {
  problems.push('A saved task stays a task.');
}

// TaskStatus as Complete Task sets it: Complete once actioned; a task not
// actioned keeps its status (New when it had none, or was Complete).
var oldStatus = text(check.OldTaskStatus);
var status = !entry.task ? ''
  : entry.actioned ? 'Complete'
  : wasTask && oldStatus !== '' && !/^complete$/i.test(oldStatus) ? oldStatus
  : 'New';

var row = {
  FollowupRequired: entry.task,
  Title: entry.title,
  Note: entry.note,
  ActionedNotes: entry.actionedNotes,
  Deadline: entry.deadline,
  PrimaryStaffLead: entry.staff,
  HighPriority: entry.highPriority,
  Actioned: entry.actioned,
  TaskStatus: status,
  // Task for a task, as CA: Quick Add Task writes it; a note keeps its
  // own, or ${NOTE_CATEGORY}.
  Category: entry.task ? 'Task' : (editing ? text(check.OldCategory) || '${NOTE_CATEGORY}' : '${NOTE_CATEGORY}'),
  // A task has no access setting: a new one is Open, a saved one keeps its
  // own (the form sends it back as it was).
  Access: entry.access
};

// The note's tags: add the new, remove the dropped (only among the tags
// the form offered, so another record's tag sharing the ordinal is never
// touched).
var oldTags = list(check.OldTags);
var newTags = entry.tags.filter(function (tag, index) { return entry.tags.indexOf(tag) === index; });
var add = newTags.filter(function (tag) { return oldTags.indexOf(tag) === -1; });
var remove = oldTags.filter(function (tag) { return newTags.indexOf(tag) === -1; });

setVariable('RowJson', JSON.stringify(row));
setVariable('OldTagsJson', JSON.stringify(oldTags));
setVariable('TagsToAddJson', JSON.stringify(add));
setVariable('TagsToRemove', remove.join(','));
setVariable('ProblemsJson', JSON.stringify(problems));
setVariable('Timestamp', text(check.Timestamp));
setVariable('CrmID', text(check.CrmID));
`), 0, 4],

  ['IF_Allowed', 'IF: Agreement And Note Allowed', build.when(`
JSON.parse(getVariable('ProblemsJson')).length === 0
`), 0, 5],

  ['Response_Refused', 'HTTP Response - Not Allowed', build.respond(`
return {
  Error: true,
  "class-html-Message": ${MESSAGE('error', "JSON.parse(getVariable('ProblemsJson')).join(' ')")}
};
`), 1, 5],

  ['IF_Editing', 'IF: Editing', build.when(`
JSON.parse(getVariable('EntryJson')).ordinal !== ''
`), 0, 6],

  /* --- A new note --- */

  // As CA: Quick Add Task writes an agreement's task: AgreementOrdinal, and
  // no record ID (the data source has a CaseID, for cases).
  ['iMIS_Insert', 'iMIS Insert - Zen_CloudFiles_Notes', build.insert('Zen_CloudFiles_Notes', `
(function () {
  ${ENTRY}
  ${ROW}
  var stamp = String(getVariable('Timestamp') ?? '');
  return JSON.stringify([
    {Name: "AgreementOrdinal", Value: entry.agreementNum},
    {Name: "Title", Value: row.Title},
    {Name: "Note", Value: row.Note},
    {Name: "ActionedNotes", Value: row.ActionedNotes},
    {Name: "Category", Value: row.Category},
    {Name: "Access", Value: row.Access},
    {Name: "imisID", Value: entry.me},
    {Name: "FollowupRequired", Value: String(row.FollowupRequired)},
    {Name: "Deadline", Value: row.Deadline},
    {Name: "PrimaryStaffLead", Value: row.PrimaryStaffLead},
    {Name: "HighPriority", Value: String(row.HighPriority)},
    {Name: "Actioned", Value: String(row.Actioned)},
    {Name: "TaskStatus", Value: row.TaskStatus},
    {Name: "FirstCreatedBy", Value: entry.me},
    {Name: "FirstCreatedOn", Value: stamp},
    {Name: "LastUpdatedBy", Value: entry.me},
    {Name: "LastUpdatedOn", Value: stamp}
  ]);
})()
`), 0, 7],

  ['JS_Added', 'JS: The New Note\'s Ordinal', build.script(`
setVariable('NoteOrdinal', String(activities.iMIS_Insert.ImisOrdinal()));
`), 0, 8],

  ['SQL_Insert', 'SQL: CT Insert - Zen_CloudFiles_Notes', build.sql(`
-- The same row in CloudToolz, under iMIS's Ordinal.
INSERT INTO [ZideBar].[Zen_CloudFiles_Notes] (
  Ordinal,
  AgreementOrdinal,
  Title,
  Note,
  ActionedNotes,
  Category,
  Access,
  CrmID,
  FollowUpRequired,
  Deadline,
  PrimaryStaffLead,
  HighPriority,
  Actioned,
  TaskStatus,
  FirstCreatedBy,
  FirstCreatedOn,
  LastUpdatedBy,
  LastUpdatedOn
) VALUES (
  CAST(@Ordinal AS int),
  CAST(@AgreementOrdinal AS int),
  NULLIF(@Title, ''),
  @Note,
  NULLIF(@ActionedNotes, ''),
  @Category,
  @Access,
  NULLIF(@CrmID, ''),
  CAST(@FollowUp AS bit),
  CASE WHEN @Deadline = '' THEN NULL ELSE CAST(@Deadline AS datetime) END,
  NULLIF(@StaffLead, ''),
  CAST(@HighPriority AS bit),
  CAST(@Actioned AS bit),
  NULLIF(@TaskStatus, ''),
  @LoggedInUser,
  @LocalTimestamp,
  @LoggedInUser,
  @LocalTimestamp
);

SELECT CAST(@Ordinal AS int) AS Ordinal;
`, `
(function () {
  ${ENTRY}
  ${ROW}
  return JSON.stringify([${NOTE_COLUMNS}
  ]);
})()
`), 0, 9],

  /* --- An edited note --- */

  ['iMIS_Update', 'iMIS Update - Zen_CloudFiles_Notes', build.bulk('Standalone|Zen_CloudFiles_Notes|Multi', 'Update', `
(function () {
  ${ENTRY}
  ${ROW}
  return [{
    Ordinal: entry.ordinal,
    Title: row.Title,
    Note: row.Note,
    ActionedNotes: row.ActionedNotes,
    Category: row.Category,
    Access: row.Access,
    FollowupRequired: row.FollowupRequired,
    Deadline: row.Deadline,
    PrimaryStaffLead: row.PrimaryStaffLead,
    HighPriority: row.HighPriority,
    Actioned: row.Actioned,
    TaskStatus: row.TaskStatus,
    LastUpdatedBy: entry.me,
    LastUpdatedOn: String(getVariable('Timestamp') ?? '')
  }];
})()
`), 1, 7],

  ['SQL_Update', 'SQL: CT Update - Zen_CloudFiles_Notes', build.sql(`
UPDATE [ZideBar].[Zen_CloudFiles_Notes]
SET Title = NULLIF(@Title, ''),
    Note = @Note,
    ActionedNotes = NULLIF(@ActionedNotes, ''),
    Category = @Category,
    Access = @Access,
    FollowUpRequired = CAST(@FollowUp AS bit),
    Deadline = CASE WHEN @Deadline = '' THEN NULL ELSE CAST(@Deadline AS datetime) END,
    PrimaryStaffLead = NULLIF(@StaffLead, ''),
    HighPriority = CAST(@HighPriority AS bit),
    Actioned = CAST(@Actioned AS bit),
    TaskStatus = NULLIF(@TaskStatus, ''),
    LastUpdatedBy = @LoggedInUser,
    LastUpdatedOn = @LocalTimestamp
WHERE Ordinal = CAST(@Ordinal AS int)
  AND AgreementOrdinal = CAST(@AgreementOrdinal AS int);

SELECT CAST(@Ordinal AS int) AS Ordinal;
`, `
(function () {
  ${ENTRY}
  ${ROW}
  return JSON.stringify([${NOTE_COLUMNS}
  ]);
})()
`), 1, 8],

  // iMIS has the note but CloudToolz doesn't: saving again would add a
  // second note, so the answer says not to.
  ['Response_PartlySaved', 'HTTP Response - Partly Saved', build.respond(`
var ordinal = String(getVariable('NoteOrdinal') ?? '');
return {
  Error: true,
  Partial: true,
  Ordinal: ordinal,
  "class-html-Message": ${MESSAGE('error', "'It was saved in iMIS (note ' + ordinal + '), but CloudToolz couldn’t be updated. Don’t save again: contact an administrator.'")}
};
`), 2, 8],

  /* --- Its tags (i4u_UT_Tags, ModuleOrdinal: the note; no ContactID) --- */

  ['ForEach_TagAdd', 'For Each: Tag To Add', build.forEach(`
JSON.parse(getVariable('TagsToAddJson'))
`), 0, 10],

  ['iMIS_TagInsert', 'iMIS Insert - i4u_UT_Tags', build.insert('i4u_UT_Tags', `
(function () {
  ${ENTRY}
  return JSON.stringify([
    {Name: "ModuleOrdinal", Value: String(getVariable('NoteOrdinal') ?? "")},
    {Name: "ContactID", Value: ""},
    {Name: "TagOrdinal", Value: String(activities.ForEach_TagAdd.Output() ?? "")},
    {Name: "LastUpdatedBy", Value: entry.me}
  ]);
})()
`), 1, 10],

  ['SQL_TagInsert', 'SQL: CT Insert - i4u_UT_Tags', build.sql(`
INSERT INTO [Cases].[i4u_UT_Tags] (
  Ordinal,
  ModuleOrdinal,
  ContactID,
  TagOrdinal,
  LastUpdateBy,
  [Action]
) VALUES (
  CAST(@Ordinal AS int),
  CAST(@NoteOrdinal AS int),
  '',
  @TagOrdinal,
  @LoggedInUser,
  'INSERT'
);
`, `
(function () {
  ${ENTRY}
  return JSON.stringify([
    {Name: "@Ordinal", Value: String(activities.iMIS_TagInsert.ImisOrdinal() ?? "")},
    {Name: "@NoteOrdinal", Value: String(getVariable('NoteOrdinal') ?? "")},
    {Name: "@TagOrdinal", Value: String(activities.ForEach_TagAdd.Output() ?? "")},
    {Name: "@LoggedInUser", Value: entry.me}
  ]);
})()
`), 2, 10],

  ['JS_TagFailed', 'JS: Note The Tag That Failed', build.script(`
var failed = JSON.parse(getVariable('TagProblemsJson'));
var labels = JSON.parse(getVariable('TagLabelsJson'));
var tag = String(activities.ForEach_TagAdd.Output() ?? '');
failed.push(labels[tag] || tag);
setVariable('TagProblemsJson', JSON.stringify(failed));
`), 1, 11],

  // The dropped tags' rows: removed from iMIS first, then CloudToolz.
  ['SQL_TagRows', 'SQL - The Tags To Remove', build.sql(`
SELECT T.Ordinal
FROM [Cases].[i4u_UT_Tags] T
WHERE T.ModuleOrdinal = CAST(@NoteOrdinal AS int)
  AND CAST(T.TagOrdinal AS varchar(20)) IN (
    SELECT LTRIM(RTRIM(value)) FROM STRING_SPLIT(@Remove, ',') WHERE LTRIM(RTRIM(value)) <> ''
  );
`, `
JSON.stringify([
  {Name: "@NoteOrdinal", Value: String(getVariable('NoteOrdinal') ?? "")},
  {Name: "@Remove", Value: String(getVariable('TagsToRemove') ?? "")}
])
`), 0, 12],

  ['iMIS_TagRemove', 'iMIS Delete - i4u_UT_Tags', build.bulk('Standalone|i4u_UT_Tags|Multi', 'Delete', `
activities.SQL_TagRows.ResultSet()
`), 0, 13],

  ['SQL_TagRemove', 'SQL: CT Delete - i4u_UT_Tags', build.sql(`
DELETE T
FROM [Cases].[i4u_UT_Tags] T
WHERE T.ModuleOrdinal = CAST(@NoteOrdinal AS int)
  AND CAST(T.TagOrdinal AS varchar(20)) IN (
    SELECT LTRIM(RTRIM(value)) FROM STRING_SPLIT(@Remove, ',') WHERE LTRIM(RTRIM(value)) <> ''
  );
`, `
JSON.stringify([
  {Name: "@NoteOrdinal", Value: String(getVariable('NoteOrdinal') ?? "")},
  {Name: "@Remove", Value: String(getVariable('TagsToRemove') ?? "")}
])
`), 0, 14],

  ['JS_TagRemoveFailed', 'JS: Note The Tags Not Removed', build.script(`
var failed = JSON.parse(getVariable('TagProblemsJson'));
var labels = JSON.parse(getVariable('TagLabelsJson'));
String(getVariable('TagsToRemove') ?? '').split(',').filter(Boolean).forEach(function (tag) {
  failed.push((labels[tag] || tag) + ' (removing)');
});
setVariable('TagProblemsJson', JSON.stringify(failed));
`), 1, 13],

  /* --- Its new attachments: not filed yet --- */

  // The form sends none (its Attachments field is left out). One sent
  // anyway is named in the answer rather than dropped without a word. The
  // upload goes here once Zidebar: Fileupload's agreement input is known
  // (the case flow's ForEach_File … JS_FileStatus).
  ['JS_NoUpload', 'JS: Note The Files Not Uploaded', build.script(`
var failed = JSON.parse(getVariable('FileProblemsJson'));
JSON.parse(getVariable('FilesJson')).forEach(function (file) { failed.push(file.UploadName); });
setVariable('FileProblemsJson', JSON.stringify(failed));
`), 0, 15],

  /* --- The change log --- */

  ['JS_CreateLogContext', 'JS: Create Log Context', build.script(`
// One entry against the agreement: an Add with what was set, an Edit with
// each changed column, old and new (OldValue). A restricted note's text is
// not logged (as the case form's flow).
${ENTRY}
${ROW}
${HELPERS}
var check = activities.SQL_Check.ResultSet()[0] || {};
var labels = JSON.parse(getVariable('TagLabelsJson'));
var editing = entry.ordinal !== '';

// A deadline as "YYYY-MM-DD HH:mm", or the date alone at midnight.
var due = function (value) {
  var match = text(value).match(/^(\\d{4}-\\d{2}-\\d{2})(?:T(\\d{2}:\\d{2}))?/);
  return match ? match[1] + (match[2] && match[2] !== '00:00' ? ' ' + match[2] : '') : '';
};
var tagNames = function (tags) {
  return tags.map(function (tag) { return labels[tag] || tag; }).sort().join(', ');
};
var flag = function (value) { return value ? 'true' : 'false'; };

var after = {
  FollowupRequired: flag(row.FollowupRequired),
  Title: row.Title,
  Note: row.Note,
  ActionedNotes: row.ActionedNotes,
  Deadline: due(row.Deadline),
  PrimaryStaffLead: row.PrimaryStaffLead,
  HighPriority: flag(row.HighPriority),
  Actioned: flag(row.Actioned),
  TaskStatus: row.TaskStatus,
  Category: row.Category,
  Access: row.Access,
  Tags: tagNames(entry.tags)
};
var before = {
  FollowupRequired: flag(on(check.OldFollowUp)),
  Title: text(check.OldTitle),
  Note: String(check.OldNote ?? '').trim(),
  ActionedNotes: String(check.OldActionedNotes ?? '').trim(),
  Deadline: due(check.OldDeadline),
  PrimaryStaffLead: text(check.OldStaffLead),
  HighPriority: flag(on(check.OldHighPriority)),
  Actioned: flag(on(check.OldActioned)),
  TaskStatus: text(check.OldTaskStatus),
  Category: text(check.OldCategory),
  Access: text(check.OldAccess),
  Tags: tagNames(JSON.parse(getVariable('OldTagsJson')))
};

var fields = Object.keys(after).filter(function (field) {
  return editing ? before[field] !== after[field] : after[field] !== '' && after[field] !== 'false';
});
var restricted = row.Access !== 'Open' || (editing && before.Access !== '' && before.Access !== 'Open');
if (restricted) {
  fields = fields.filter(function (field) { return ['Title', 'Note', 'ActionedNotes'].indexOf(field) === -1; });
}

// The assignee as "Name (ID)" where the form named them.
var person = function (id) {
  return id === '' ? '' : id === row.PrimaryStaffLead && entry.staffName ? entry.staffName + ' (' + id + ')' : id;
};
var logBody = {};
var oldValue = {};
fields.forEach(function (field) {
  logBody[field] = field === 'PrimaryStaffLead' ? person(after[field]) : after[field];
  oldValue[field] = field === 'PrimaryStaffLead' ? person(before[field]) : before[field];
});
if (editing) {
  logBody.OldValue = JSON.stringify(oldValue);
}

var what = row.FollowupRequired ? 'Task' : 'Note';
setVariable('HasChanges', fields.length > 0);
setVariable('logChanges', {
  "logContext": {
    "Note": "Agreement " + entry.agreementId + ": " + (editing ? 'Update ' : 'Add ') + what,
    "Table": "Zen_CloudFiles_Notes",
    "UpdateReason": editing ? "Edit" : "Add",
    "workflowDefinitionId": workflowDefinitionId, // provided by CloudToolz
    "sourceOrdinal": String(getVariable('NoteOrdinal'))
  },
  "fieldsToCompare": fields,
  "body": logBody,
  "profileID": entry.agreementId, // the agreement the change belongs to
  "updatedByID": entry.me
});
`), 0, 16],

  ['IF_HasChanges', 'IF: Anything To Log', build.when(`
getVariable('HasChanges') === true
`), 0, 17],

  ['LogChangesToIMIS', 'Log Changes To IMIS', build.runWorkflow(
    "getWorkflowDefinitionIdByName('LogChangesToIMIS')", "getVariable('logChanges')", 'FireAndForget'), 1, 17],

  ['Response_Saved', 'HTTP Response - Saved', build.respond(`
// Saved. A tag or an attachment that didn't save is named; the note is.
${ROW}
var tags = JSON.parse(getVariable('TagProblemsJson'));
var files = JSON.parse(getVariable('FileProblemsJson'));
var what = row.FollowupRequired ? 'Task' : 'Note';
var warnings = [];
if (tags.length) {
  warnings.push((tags.length === 1 ? 'a tag' : tags.length + ' tags') + ' (' + tags.join(', ') + ')');
}
if (files.length) {
  warnings.push((files.length === 1 ? 'an attachment' : files.length + ' attachments') + ' (' + files.join(', ') + ')');
}

if (warnings.length) {
  var warning = what + ' saved, but ' + warnings.join(' and ') + ' couldn’t be saved. Edit it to try again.';
  return {
    Success: true,
    Ordinal: String(getVariable('NoteOrdinal')),
    Warning: warning,
    "class-html-Message": ${MESSAGE('error', 'warning')}
  };
}
return {
  Success: true,
  Ordinal: String(getVariable('NoteOrdinal')),
  "class-html-Message": ${MESSAGE('success', "what + ' saved.'")}
};
`), 0, 18]
], [
  ['EndpointData', 'Done', 'JS_Prepare'],
  ['JS_Prepare', 'Done', 'IF_Valid'],
  ['IF_Valid', 'True', 'SQL_Check'],
  ['IF_Valid', 'False', 'Response_Invalid'],
  ['SQL_Check', 'Done', 'JS_Values'],
  ['SQL_Check', 'Error', 'Response_Failed'],
  ['JS_Values', 'Done', 'IF_Allowed'],
  ['IF_Allowed', 'True', 'IF_Editing'],
  ['IF_Allowed', 'False', 'Response_Refused'],

  ['IF_Editing', 'False', 'iMIS_Insert'],
  ['iMIS_Insert', 'True', 'JS_Added'],
  ['iMIS_Insert', 'False', 'Response_Failed'],
  ['JS_Added', 'Done', 'SQL_Insert'],
  ['SQL_Insert', 'Done', 'ForEach_TagAdd'],
  ['SQL_Insert', 'Error', 'Response_PartlySaved'],

  ['IF_Editing', 'True', 'iMIS_Update'],
  ['iMIS_Update', 'Successful', 'SQL_Update'],
  ['iMIS_Update', 'NoRecords', 'SQL_Update'],
  ['iMIS_Update', 'Failed', 'Response_Failed'],
  ['SQL_Update', 'Done', 'ForEach_TagAdd'],
  ['SQL_Update', 'Error', 'Response_PartlySaved'],

  ['ForEach_TagAdd', 'Iterate', 'iMIS_TagInsert'],
  ['iMIS_TagInsert', 'True', 'SQL_TagInsert'],
  ['iMIS_TagInsert', 'False', 'JS_TagFailed'],
  ['SQL_TagInsert', 'Error', 'JS_TagFailed'],
  ['ForEach_TagAdd', 'Done', 'SQL_TagRows'],

  ['SQL_TagRows', 'Done', 'iMIS_TagRemove'],
  ['SQL_TagRows', 'Error', 'JS_TagRemoveFailed'],
  ['iMIS_TagRemove', 'Successful', 'SQL_TagRemove'],
  ['iMIS_TagRemove', 'NoRecords', 'SQL_TagRemove'],
  ['iMIS_TagRemove', 'Failed', 'JS_TagRemoveFailed'],
  ['SQL_TagRemove', 'Done', 'JS_NoUpload'],
  ['SQL_TagRemove', 'Error', 'JS_TagRemoveFailed'],
  ['JS_TagRemoveFailed', 'Done', 'JS_NoUpload'],

  ['JS_NoUpload', 'Done', 'JS_CreateLogContext'],
  ['JS_CreateLogContext', 'Done', 'IF_HasChanges'],
  ['IF_HasChanges', 'True', 'LogChangesToIMIS'],
  ['IF_HasChanges', 'False', 'Response_Saved'],
  ['LogChangesToIMIS', 'Done', 'Response_Saved'],
  ['LogChangesToIMIS', 'Not Found', 'Response_Saved']
]);

check('Prefill', prefill, 'EndpointData');
check('Save', save, 'EndpointData');

/* ---------- The export ---------- */

// Built over the owner's copy (its ids), under the agreement flow's name.
function flowFrom(copyName, displayName, endpointPath, built) {
  const flow = exported.flowz.find(entry => entry.displayName === copyName || entry.displayName === displayName);
  const hierarchy = exported.hierarchies.find(entry => entry.displayName === copyName || entry.displayName === displayName);
  if (!flow || !hierarchy) {
    console.warn('Not in the export, so not built: ' + copyName);
    return null;
  }
  return {
    hierarchy: {...hierarchy, displayName, endpointPath, isPublished: true, lastExecutedAt: null, latestInstanceStatus: null},
    flow: {...flow, name: displayName, displayName, isPublished: true, isLatest: true, variables: {data: {}}, activities: built.activities, connections: built.connections}
  };
}

const flows = [
  flowFrom('US Case Form Prefill: Note - Copy', 'US CA Form Prefill: Note', PREFILL_PATH, prefill),
  flowFrom('US Case Form: Note - Copy', 'US CA Form: Note', SAVE_PATH, save)
].filter(Boolean);

if (!flows.length) {
  console.error('The exports hold neither copy of the note flows.');
  process.exit(1);
}

const output = {
  ...exported,
  hierarchies: flows.map(entry => entry.hierarchy),
  flowz: flows.map(entry => entry.flow)
};

fs.mkdirSync(path.dirname(target), {recursive: true});
fs.writeFileSync(target, JSON.stringify(output, null, 2));
console.log('Wrote ' + target);
flows.forEach(entry => console.log('  ' + entry.flow.displayName + ': ' + entry.flow.activities.length + ' activities, ' + entry.hierarchy.endpointPath));
