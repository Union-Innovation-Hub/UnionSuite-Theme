#!/usr/bin/env node
/* Builds the agreement page's quick add flows from Flowz exports: the
   saves of its composers (Theme/UnionSuite/Scripts/ActionDefinitions.js).
   Each is built from the owner's copy of the cases flow (exports of
   7 December 2026): the same steps for an agreement. The copy's ids are
   kept, so importing the result overwrites the copy, not the cases flow.

     node prototypes/wip/agreement-page/flows/build-flows.cjs <Flowz export.json> [output.json] [--flow=<cases endpoint>]

   The export's endpoint says which flow it is. An export of several flows
   (the cases Quick Add Workflows folder) needs --flow to name the one:

   /cases/quick-add/task → CA: Quick Add Task (/ca/quick-add/task)
     dist/Imports/Agreement-Quick-Add-Task-Flow.json
     Body {AgreementID, AgreementNum, Task, DueDate}; answers {"Ordinal": n}.
     The task is the agreement's: AgreementOrdinal in Zen_CloudFiles_Notes,
     iMIS and CloudToolz, where the cases flow writes CaseOrdinal (and CaseID
     in iMIS). The log names the agreement and logs the task's Title; the
     cases flow lists ActionedNotes, which it never sets, and leaves Title out.

   /cases/quick-add/note → CA: Quick Add Note (/ca/quick-add/note)
     dist/Imports/Agreement-Quick-Add-Note-Flow.json
     Body {AgreementID, AgreementNum, Note, Category, FollowUp, FollowUpDate};
     answers {"Ordinal": n}. From the owner's copy of Cases: Quick Add Note
     (export of 7 December 2026, 23:40). The note is the agreement's:
     AgreementOrdinal in Zen_CloudFiles_Notes, iMIS and CloudToolz, where
     the cases flow writes CaseOrdinal (and CaseID in iMIS). A follow-up
     note is a task (TaskStatus New), as the case's is. A note with no
     follow-up date stores no Deadline; the cases flow stores a blank one.

   /cases/quick-add/meeting → CA: Quick Add Meeting (/ca/quick-add/meeting)
     dist/Imports/Agreement-Quick-Add-Meeting-Flow.json
     Body {AgreementID, AgreementNum, Title, Date, Time, DateTime, Location};
     answers {"Ordinal": n}. The meeting goes to MEETINGS (below), iMIS and
     CloudToolz, with AgreementOrdinal where the cases flow writes
     CaseOrdinal to i4u_UT_Cases_Meetings. It writes the meeting's Title,
     which the table may not have yet: see MEETINGS.

   /cases/quick-update/set-lead-staff → CA: Quick Update - Set Lead Staff
   (/ca/quick-update/set-lead-staff)
     dist/Imports/Agreement-Set-Lead-Staff-Flow.json
     Body {AgreementID, AgreementNum, StaffID, ContactOrdinal}; answers
     {"Ordinal": ContactOrdinal}. The save of the crown on an agreement
     contact (agreements.set-lead; owner, 7 December 2026). It sets the
     agreement's StaffLeadID, in iMIS and CloudToolz, as the cases flow sets
     the case's, and logs the change with the old lead. It also checks that
     StaffID is a contact on the agreement (ContactId in CONTACTS, below),
     which the cases flow does not. Built from the owner's copy (export of
     8 December 2026) it keeps the copy's ids, as the two above do. Built
     straight from the cases flow it gets ids of its own (the same on every
     build, so a second import overwrites the first and never the cases
     flow) and lands in the folder of the other two (FOLDER).

   /cases/quick-update/remove-staff → CA: Quick Update - Remove Contact
   (/ca/quick-update/remove-contact)
     dist/Imports/Agreement-Remove-Contact-Flow.json
     Body {AgreementID, AgreementNum, ContactID, ContactOrdinal}; answers
     {"ContactOrdinal": n, "WasLead": bool, "AlreadyRemoved": bool}. The
     save of the trash icon on an agreement contact
     (agreements.remove-contact; owner, 8 December 2026), from the owner's
     copy of Cases: Quick Update - Remove Staff (export of 7 December 2026),
     whose ids it keeps. It deletes the contact row (CONTACTS), in iMIS and
     CloudToolz, and when that person was the agreement's lead staff member
     it blanks the agreement's StaffLeadID in both (owner: "if removed staff
     is lead, it will need to blank out agreements.leadstaff") and logs that
     as a second entry. A row already gone answers 200 without writing.

   All check CA.i4u_UT_CA_CollectiveAgreements (AgreementID, Ordinal,
   EntityCode; owner, 7 December 2026) where the cases flows read
   Cases.i4u_UT_Cases (CaseID, Ordinal, OrgCode). Output is ignored by Git. */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../../..');
const args = process.argv.slice(2);
const wantedFlow = args.find(arg => arg.startsWith('--flow='))?.slice('--flow='.length);
const [source, givenTarget] = args.filter(arg => !arg.startsWith('--'));
if (!source) {
  console.error('Usage: node build-flows.cjs <Flowz export.json> [output.json] [--flow=<cases endpoint>]');
  process.exit(1);
}

const AGREEMENTS = 'CA.i4u_UT_CA_CollectiveAgreements';
// The agreement meetings table: the iMIS data source, and the same table in
// CloudToolz's CA schema. Read from the form's flow, CA: Add Meeting
// Optimized (/ca/create-meeting; owner's export, 7 December 2026), which
// writes AgreementOrdinal, AdditionalAttendees, ExternalLink, Location,
// Matter, MeetingDate, MeetingType, Notes, Outcome and the created and
// updated stamps (FirstCreateOn in CloudToolz, FirstCreatedOn in iMIS), and
// AgreementContacts in iMIS. It writes no Title: the cases table gained one
// on 21 October 2026, and this flow needs the same column in both places.
const MEETINGS = 'i4u_UT_CA_Meetings';

// The agreement's contacts: one row per contact, ContactId the person's
// iMIS ID (the contacts Query Template's data-us-contact-id). Not confirmed
// against the tenant: check the table and column names before importing.
const CONTACTS = 'CA.i4u_UT_CA_Contacts';
// The Flowz folder of the owner's agreement quick add flows (the parentId
// of CA: Quick Add Task, export of 7 December 2026).
const FOLDER = 1986;

const crlf = text => text.replace(/\r?\n/g, '\r\n');

// The agreement table in CloudToolz spells the column LastUpdateOn, as the
// cases table does (owner, 8 December 2026).
// Set lead staff: the cases flow's check, with the staff member's place on
// the agreement, and the lead as it was, for the log.
const LEAD_VALIDATION_SQL = crlf(`DECLARE @EntityCode AS varchar(20) = COALESCE(
  (SELECT EntityCode FROM ${AGREEMENTS} WHERE Ordinal = @AgreementOrdinal), -- the agreement's entity
  (SELECT EntityCode FROM [ZenCrm].[Individuals] WHERE ImisId = @LoggedInUser),  -- the user's
  (SELECT OrgCode FROM UnionTemplate.Entities WHERE IsDefault = 1) -- Final fallback, default org code
);
DECLARE @localTimestamp datetime = COALESCE([UnionTemplate].fn_GetDateTimeWithTimeZone(@EntityCode), GETUTCDATE());

DECLARE @valid int = 1
DECLARE @message varchar(4000) = ''

-- check if agreement exists
IF NOT EXISTS (
	SELECT *
	FROM ${AGREEMENTS}
	WHERE AgreementID = @AgreementID
		AND Ordinal = @AgreementOrdinal
)
    SET @message += 'Agreement is not valid. | '

-- check if users entity matches agreement
IF NOT EXISTS (
	SELECT *
	FROM ${AGREEMENTS} C
	INNER JOIN UnionTemplate.EntityAccess A
		ON C.EntityCode = A.EntityCode
	WHERE C.AgreementID = @AgreementID
		AND C.Ordinal = @AgreementOrdinal
		AND A.StaffimisID = @loggedInUser
)
    SET @message += 'Unauthorised entity | '

-- check the new lead is a contact on this agreement
IF NOT EXISTS (
	SELECT *
	FROM ${CONTACTS}
	WHERE Ordinal = @ContactOrdinal
		AND AgreementOrdinal = @AgreementOrdinal
		AND ContactId = @LeadStaff
)
    SET @message += 'Staff member is not a contact on the agreement. | '

IF @message <> ''
	SET @valid = 0

SELECT
	@valid AS [Valid],
	@message AS [Message],
	CONVERT(varchar(23), @localTimestamp, 126) AS [Timestamp],
	(SELECT TOP 1 CAST(StaffLeadID AS varchar(50)) FROM ${AGREEMENTS}
		WHERE Ordinal = @AgreementOrdinal AND AgreementID = @AgreementID) AS [OldStaffLeadID];
`);

// Remove contact: the cases flow's check for an agreement. It reads the
// contact row and the agreement's lead as they are before the change.
const REMOVE_VALIDATION_SQL = crlf(`DECLARE @AgreementOrd int = TRY_CAST(@AgreementOrdinal AS int);
DECLARE @ContactOrd int = TRY_CAST(@ContactOrdinal AS int);

DECLARE @EntityCode AS varchar(20) = COALESCE(
  (SELECT TOP 1 EntityCode FROM ${AGREEMENTS} WHERE Ordinal = @AgreementOrd),
  (SELECT TOP 1 EntityCode FROM [ZenCrm].[Individuals] WHERE ImisId = @LoggedInUser),
  (SELECT TOP 1 OrgCode FROM UnionTemplate.Entities WHERE IsDefault = 1) -- Final fallback, default org code
);
DECLARE @localTimestamp datetime = COALESCE([UnionTemplate].fn_GetDateTimeWithTimeZone(@EntityCode), GETUTCDATE());

DECLARE @message varchar(4000) = '';

-- check if agreement exists
IF NOT EXISTS (
	SELECT *
	FROM ${AGREEMENTS}
	WHERE AgreementID = @AgreementID
		AND Ordinal = @AgreementOrd
)
	SET @message += 'Agreement is not valid. | ';

-- check if users entity matches agreement
IF NOT EXISTS (
	SELECT *
	FROM ${AGREEMENTS} C
	INNER JOIN UnionTemplate.EntityAccess A
		ON C.EntityCode = A.EntityCode
	WHERE C.AgreementID = @AgreementID
		AND C.Ordinal = @AgreementOrd
		AND A.StaffimisID = @LoggedInUser
)
	SET @message += 'Unauthorised entity | ';

-- The contact row, on this agreement only, as it is before the change.
DECLARE @Found int = 0;
DECLARE @RowContactId varchar(20) = NULL;
SELECT TOP 1
	@Found = 1,
	@RowContactId = LTRIM(RTRIM(CAST(ContactId AS varchar(20))))
FROM ${CONTACTS}
WHERE Ordinal = @ContactOrd
	AND AgreementOrdinal = @AgreementOrd;

-- The agreement's lead before the change: cleared below when it is this person.
DECLARE @OldLeadId varchar(20) = (
	SELECT TOP 1 LTRIM(RTRIM(CAST(StaffLeadID AS varchar(20))))
	FROM ${AGREEMENTS}
	WHERE Ordinal = @AgreementOrd
		AND AgreementID = @AgreementID
);

-- The row is there but for someone else: the page is out of date.
IF @Found = 1 AND ISNULL(@RowContactId, '') <> LTRIM(RTRIM(ISNULL(@ContactID, '')))
	SET @message += 'Contact not on this agreement. | ';

-- No row: already removed (another tab, or a resend as the page closed).
-- Valid, and the flow answers 200 without writing or logging.
SELECT
	CASE WHEN @message = '' THEN 1 ELSE 0 END AS [Valid],
	@message AS [Message],
	CONVERT(varchar(23), @localTimestamp, 126) AS [Timestamp],
	CASE WHEN @Found = 0 THEN 1 ELSE 0 END AS [AlreadyRemoved],
	CASE WHEN @Found = 1 AND NULLIF(@OldLeadId, '') = @RowContactId THEN 1 ELSE 0 END AS [WasLead],
	@RowContactId AS [ContactId],
	@OldLeadId AS [OldStaffLeadID];
`);

const REMOVE_DELETE_SQL = crlf(`SET XACT_ABORT ON;
BEGIN TRANSACTION;

DELETE
FROM ${CONTACTS}
WHERE Ordinal = @ContactOrdinal
	AND AgreementOrdinal = @AgreementOrdinal;

-- They were the lead: the agreement has no lead until someone is made lead.
IF @WasLead = '1'
	UPDATE ${AGREEMENTS}
	SET StaffLeadID = NULL,
		LastUpdatedBy = @LoggedInUser,
		LastUpdateOn = @LocalTimestamp
	WHERE Ordinal = @AgreementOrdinal;

COMMIT TRANSACTION;`);

const REMOVE_LOG_SCRIPT = crlf(`// UPDATE LOG CONTEXT HERE
var endpoint = activities.EndpointData.Output();
var body = endpoint.Body;
var contact = activities.SQL_Validation.ResultSet()[0]; // the contact row and the agreement's lead, read before the delete

var logContext = {
    "Note": "Agreement " + body.AgreementID + ": Remove Contact (" + contact.ContactId + ")", // UPDATE HERE
    "Table": "i4u_UT_CA_Contacts", // UPDATE HERE
    "UpdateReason": "Delete", // UPDATE HERE
    "workflowDefinitionId": workflowDefinitionId, // DON'T UPDATE, VARIABLE IS PROVIDED BY CLOUDTOOLZ
    "sourceOrdinal": String(body.ContactOrdinal) // the removed contact row's ordinal
}
// EMPTY: DELETE - the logging flow writes one row for the removal. A Delete's
// change-history card shows its Note as the summary.
var fieldsToCompare = [];

// The removed row's value, under the i4u_UT_CA_Contacts column name.
var logBody = {
    "ContactId": String(contact.ContactId ?? "")
}

// compile all variables into one object
var logChanges = {
    "logContext": logContext, // DON'T CHANGE
    "fieldsToCompare": fieldsToCompare, // DON'T CHANGE
    "body": logBody,
    "profileID": String(body.AgreementID), // the agreement the change belongs to
    "updatedByID": endpoint.Headers.loggedinpartyid
}
setVariable('logChanges', logChanges);

// When they were the lead, a second entry on the agreement: StaffLeadID old -> blank.
// Sent by LogLeadChangeToIMIS only when WasLead.
setVariable('logLeadChange', {
    "logContext": {
        "Note": "Agreement " + body.AgreementID + ": Clear Lead Staff",
        "Table": "i4u_UT_CA_CollectiveAgreements",
        "UpdateReason": "Edit",
        "workflowDefinitionId": workflowDefinitionId,
        "sourceOrdinal": String(body.AgreementNum) // the agreement's ordinal
    },
    "fieldsToCompare": ["StaffLeadID"],
    "body": {
        "StaffLeadID": "",
        "OldValue": JSON.stringify({ "StaffLeadID": String(contact.OldStaffLeadID ?? "") })
    },
    "profileID": String(body.AgreementID),
    "updatedByID": endpoint.Headers.loggedinpartyid
});`);

const LEAD_UPDATE_SQL = crlf(`UPDATE ${AGREEMENTS}
SET StaffLeadID = @LeadStaff,
	LastUpdatedBy = @LoggedInUser,
	LastUpdateOn = @LocalTimestamp
WHERE Ordinal = @AgreementOrdinal
	AND AgreementID = @AgreementID
`);

const LEAD_LOG_SCRIPT = crlf(`// UPDATE LOG CONTEXT HERE
var endpoint = activities.EndpointData.Output();
var body = endpoint.Body;

var logContext = {
    "Note": "Agreement " + body.AgreementID + ": Set Lead Staff", // UPDATE HERE
    "Table": "i4u_UT_CA_CollectiveAgreements", // UPDATE HERE
    "UpdateReason": "Edit", // UPDATE HERE
    "workflowDefinitionId": workflowDefinitionId, // DON'T UPDATE, VARIABLE IS PROVIDED BY CLOUDTOOLZ
    "sourceOrdinal": String(body.AgreementNum) // the agreement's ordinal
}
// UPDATE FIELDS YOU WANT TO COMPARE HERE - names must match the keys in logBody below
var fieldsToCompare = ["StaffLeadID"];

// The lead staff member's iMIS ID, new and as it was (SQL_Validation reads it
// before the update), under the agreement table's column name.
var logBody = {
    "StaffLeadID": String(body.StaffID ?? ""),
    "OldValue": JSON.stringify({ "StaffLeadID": String(activities.SQL_Validation.ResultSet()[0].OldStaffLeadID ?? "") })
}

// compile all variables into one object
var logChanges = {
    "logContext": logContext, // DON'T CHANGE
    "fieldsToCompare": fieldsToCompare, // DON'T CHANGE
    "body": logBody,
    "profileID": String(body.AgreementID), // the agreement the change belongs to
    "updatedByID": endpoint.Headers.loggedinpartyid
}
setVariable('logChanges', logChanges);`);

const TASK_VALIDATION_SQL = crlf(`
DECLARE @valid int = 1
DECLARE @message varchar(4000) = ''

-- check if agreement exists
IF NOT EXISTS (
	SELECT *
	FROM ${AGREEMENTS}
	WHERE AgreementID = @AgreementID
		AND Ordinal = @AgreementOrdinal
)
    SET @message += 'Agreement is not valid. | '

-- check if users entity matches agreement
IF NOT EXISTS (
	SELECT *
	FROM ${AGREEMENTS} C
	INNER JOIN UnionTemplate.EntityAccess A
		ON C.EntityCode = A.EntityCode
	WHERE C.AgreementID = @AgreementID
		AND C.Ordinal = @AgreementOrdinal
		AND A.StaffimisID = @loggedInUser
)
    SET @message += 'Unauthorised entity | '

IF @message <> ''
	SET @valid = 0

SELECT
	@valid AS [Valid],
	@message AS [Message]
`);

const TASK_INSERT_SQL = crlf(`DECLARE @EntityCode AS varchar(20) = COALESCE(
  (SELECT EntityCode FROM ${AGREEMENTS} WHERE Ordinal = @AgreementOrdinal), -- the agreement's entity
  (SELECT EntityCode FROM [ZenCrm].[Individuals] WHERE ImisId = @LoggedInUser),  -- the user's
  (SELECT OrgCode FROM UnionTemplate.Entities WHERE IsDefault = 1) -- Final fallback, default org code
);
DECLARE @localTimestamp datetime = COALESCE([UnionTemplate].fn_GetDateTimeWithTimeZone(@EntityCode), GETUTCDATE());

INSERT INTO ZideBar.Zen_CloudFiles_Notes (
	Ordinal,
	AgreementOrdinal,
	Title,
	Deadline,
	FollowupRequired,

	Actioned,
	TaskStatus,
	Category,

	Access,
	FirstCreatedBy,
	FirstCreatedOn,
	LastUpdatedBy,
	LastUpdatedOn
) VALUES (

	@TaskOrdinal,
	CAST(@AgreementOrdinal AS int),
	@Task,
	CASE WHEN @Deadline = '' THEN NULL ELSE @Deadline END,
	1,

	0,
	'New',
	'Task',

	'Open',
	@LoggedInUser,
	@localTimestamp,
	@LoggedInUser,
	@localTimestamp

)`);

const TASK_LOG_SCRIPT = crlf(`// UPDATE LOG CONTEXT HERE
var endpoint = activities.EndpointData.Output();
var body = endpoint.Body;

var logContext = {
    "Note": "Agreement " + body.AgreementID + ": Quick Add Task", // UPDATE HERE
    "Table": "Zen_CloudFiles_Notes", // UPDATE HERE
    "UpdateReason": "Add", // UPDATE HERE
    "workflowDefinitionId": workflowDefinitionId, // DON'T UPDATE, VARIABLE IS PROVIDED BY CLOUDTOOLZ
    "sourceOrdinal": activities.iMIS_TaskInsert.ImisOrdinal() // the new task's ordinal
}
// UPDATE FIELDS YOU WANT TO COMPARE HERE - names must match the keys in logBody below
var fieldsToCompare = ["Category", "Title", "Deadline", "FollowupRequired", "TaskStatus"];

// The values as written to Zen_CloudFiles_Notes, under its column names. Category
// Task makes the change history read "Task added". No OldValue: an Add.
var logBody = {
    "Category": "Task",
    "Title": String(body.Task ?? ""),
    "Deadline": String(body.DueDate ?? ""),
    "FollowupRequired": "true",
    "TaskStatus": "New"
}
// An Add logs only the values given: the logging flow writes a row for every
// field listed, blank or not.
fieldsToCompare = fieldsToCompare.filter(field => logBody[field] !== "");

// compile all variables into one object
var logChanges = {
    "logContext": logContext, // DON'T CHANGE
    "fieldsToCompare": fieldsToCompare, // DON'T CHANGE
    "body": logBody,
    "profileID": String(body.AgreementID), // the agreement the change belongs to
    "updatedByID": endpoint.Headers.loggedinpartyid
}
setVariable('logChanges', logChanges);`);

// The cases flow's check, which also answers the entity's local time for the
// meeting's created and updated stamps.
const MEETING_VALIDATION_SQL = crlf(`DECLARE @EntityCode AS varchar(20) = COALESCE(
  (SELECT EntityCode FROM ${AGREEMENTS} WHERE Ordinal = @AgreementOrdinal), -- the agreement's entity
  (SELECT EntityCode FROM [ZenCrm].[Individuals] WHERE ImisId = @LoggedInUser),  -- the user's
  (SELECT OrgCode FROM UnionTemplate.Entities WHERE IsDefault = 1) -- Final fallback, default org code
);
DECLARE @localTimestamp datetime = COALESCE([UnionTemplate].fn_GetDateTimeWithTimeZone(@EntityCode), GETUTCDATE());

DECLARE @valid int = 1
DECLARE @message varchar(4000) = ''

-- check if agreement exists
IF NOT EXISTS (
	SELECT *
	FROM ${AGREEMENTS}
	WHERE AgreementID = @AgreementID
		AND Ordinal = @AgreementOrdinal
)
    SET @message += 'Agreement is not valid. | '

-- check if users entity matches agreement
IF NOT EXISTS (
	SELECT *
	FROM ${AGREEMENTS} C
	INNER JOIN UnionTemplate.EntityAccess A
		ON C.EntityCode = A.EntityCode
	WHERE C.AgreementID = @AgreementID
		AND C.Ordinal = @AgreementOrdinal
		AND A.StaffimisID = @loggedInUser
)
    SET @message += 'Unauthorised entity | '

IF @message <> ''
	SET @valid = 0

SELECT
	@valid AS [Valid],
	@message AS [Message],
	CONVERT(varchar(23), @localTimestamp, 126) AS [Timestamp];
`);

const MEETING_INSERT_SQL = crlf(`INSERT INTO [CA].[${MEETINGS}] (
	Ordinal,
	AgreementOrdinal,

	Title,
	Location,
	MeetingDate,
	MeetingType,

	FirstCreatedBy,
	FirstCreateOn,
	LastUpdatedBy,
	LastUpdatedOn
) VALUES (
	@imisOrdinal,
	CAST(@AgreementOrdinal AS int),

	@MeetingTitle,
	@Location,
	@MeetingDate,
	'General',

	@LoggedInUser,
	@LocalTimestamp,
	@LoggedInUser,
	@LocalTimestamp

)`);

const MEETING_LOG_SCRIPT = crlf(`// UPDATE LOG CONTEXT HERE
var endpoint = activities.EndpointData.Output();
var body = endpoint.Body;

var logContext = {
    "Note": "Agreement " + body.AgreementID + ": Quick Add Meeting", // UPDATE HERE
    "Table": "${MEETINGS}", // UPDATE HERE
    "UpdateReason": "Add", // UPDATE HERE
    "workflowDefinitionId": workflowDefinitionId, // DON'T UPDATE, VARIABLE IS PROVIDED BY CLOUDTOOLZ
    "sourceOrdinal": activities.iMIS_Insert.ImisOrdinal() // the new meeting's ordinal
}
// UPDATE FIELDS YOU WANT TO COMPARE HERE - names must match the keys in logBody below
var fieldsToCompare = ["AgreementOrdinal", "Title", "Location", "MeetingDate", "MeetingType"];

// The values exactly as written to ${MEETINGS}, under its column names,
// so the log reads MeetingDate rather than the form's DateTime. No OldValue: an Add.
var logBody = {
    "AgreementOrdinal": String(body.AgreementNum ?? ""),
    "Title": String(body.Title ?? ""),
    "Location": String(body.Location ?? ""),
    "MeetingDate": String(body.DateTime ?? ""),
    "MeetingType": "General"
}

// compile all variables into one object
var logChanges = {
    "logContext": logContext, // DON'T CHANGE
    "fieldsToCompare": fieldsToCompare, // DON'T CHANGE
    "body": logBody,
    "profileID": String(body.AgreementID), // the agreement the meeting was added to
    "updatedByID": endpoint.Headers.loggedinpartyid
}
setVariable('logChanges', logChanges);`);

// The cases flow's insert, for an agreement.
const NOTE_INSERT_SQL = crlf(`INSERT INTO [Zidebar].[Zen_CloudFiles_Notes] (
	Ordinal,
	AgreementOrdinal,

	Note,
	Category,
	Access,
	CrmID,
	FollowUpRequired,
	Deadline,
	TaskStatus,

	FirstCreatedBy,
	FirstCreatedOn,
	LastUpdatedBy,
	LastUpdatedOn
) VALUES (
	@imisOrdinal,
	CAST(@AgreementOrdinal AS int),

	@Note,
	@Category,
	'Open',
	(SELECT ID FROM ZenCRM.Individuals WHERE imisID = @LoggedInUser),
	@FollowUpRequired,
	CASE WHEN @Deadline = '' THEN NULL ELSE @Deadline END,
	@TaskStatus,

	@LoggedInUser,
	@LocalTimestamp,
	@LoggedInUser,
	@LocalTimestamp

)`);

const NOTE_LOG_SCRIPT = crlf(`// UPDATE LOG CONTEXT HERE
var endpoint = activities.EndpointData.Output();
var body = endpoint.Body;

var logContext = {
    "Note": "Agreement " + body.AgreementID + ": Quick Add Note", // UPDATE HERE
    "Table": "Zen_CloudFiles_Notes", // UPDATE HERE
    "UpdateReason": "Add", // UPDATE HERE
    "workflowDefinitionId": workflowDefinitionId, // DON'T UPDATE, VARIABLE IS PROVIDED BY CLOUDTOOLZ
    "sourceOrdinal": activities.iMIS_Insert.ImisOrdinal() // the new note's ordinal
}
// UPDATE FIELDS YOU WANT TO COMPARE HERE - names must match the keys in logBody below
var fieldsToCompare = ["Note", "Category", "FollowupRequired", "Deadline", "TaskStatus"];

// The values as written to Zen_CloudFiles_Notes, under its column names. A plain
// note logs no follow-up fields (blank values are not shown). No OldValue: an Add.
// Quick-add notes are always Open; a restricted note's text must not be logged.
var logBody = {
    "Note": String(body.Note ?? ""),
    "Category": String(body.Category ?? ""),
    "FollowupRequired": String(body.FollowUp).toLowerCase() === "true" ? "true" : "",
    "Deadline": String(body.FollowUp).toLowerCase() === "true" ? String(body.FollowUpDate ?? "") : "",
    "TaskStatus": String(getVariable("taskStatus") ?? "")
}
// An Add logs only the values given: the logging flow writes a row for every
// field listed, blank or not.
fieldsToCompare = fieldsToCompare.filter(field => logBody[field] !== "");

// compile all variables into one object
var logChanges = {
    "logContext": logContext, // DON'T CHANGE
    "fieldsToCompare": fieldsToCompare, // DON'T CHANGE
    "body": logBody,
    "profileID": String(body.AgreementID), // the agreement the change belongs to
    "updatedByID": endpoint.Headers.loggedinpartyid
}
setVariable('logChanges', logChanges);`);

// A grid row whose value is a JavaScript expression, or literal text.
const js = (name, expression) => ({Name: {syntax: 'Literal', expressions: {Literal: name, JavaScript: ''}}, Value: {syntax: 'JavaScript', expressions: {Literal: '', JavaScript: expression}}});
const literal = (name, value) => ({Name: {syntax: 'Literal', expressions: {Literal: name, JavaScript: ''}}, Value: {syntax: 'Literal', expressions: {Literal: value, JavaScript: ''}}});

// A grid property holds its rows twice: the designer's grid, and the
// JavaScript the engine runs (as Flowz writes it from the grid).
function setGrid(property, rows) {
  property.expressions.Grid = JSON.stringify(rows);
  property.expressions.JavaScript = 'JSON.stringify([' + rows.map(row => {
    const name = JSON.stringify(row.Name.expressions.Literal);
    const value = row.Value.syntax === 'JavaScript'
      ? 'String((' + row.Value.expressions.JavaScript + ') ?? "")'
      : JSON.stringify(row.Value.expressions.Literal);
    return '{"Name":' + name + ',"Value":' + value + '}';
  }).join(',') + '])';
}

const BODY = 'activities.EndpointData.Output().Body.';
const USER = 'activities.EndpointData.Output().Headers.loggedinpartyid';

const TIMESTAMP = 'activities.SQL_Validation.ResultSet()[0].Timestamp';

let flow;
const activity = (match, label) => {
  const found = flow.activities.filter(match);
  if (found.length !== 1) throw new Error('Expected one activity: ' + label + ' (found ' + found.length + ')');
  return found[0];
};
const named = name => activity(entry => entry.name === name, name);
const shown = displayName => activity(entry => entry.displayName === displayName, displayName);
const property = (entry, name) => {
  const found = entry.properties.find(item => item.name === name);
  if (!found) throw new Error((entry.name || entry.displayName) + ' has no ' + name + ' property.');
  return found;
};

// The agreement check, in place of the case's.
function validation(sql) {
  const check = named('SQL_Validation');
  property(check, 'Script').expressions.Literal = sql;
  setGrid(property(check, 'Parameters'), [
    js('@AgreementOrdinal', BODY + 'AgreementNum'),
    js('@AgreementID', BODY + 'AgreementID'),
    js('@loggedInUser', USER)
  ]);
  return check;
}

function renameValidity() {
  shown('IF: Case Valid').displayName = 'IF: Agreement Valid';
  const notValid = shown('HTTP Response - Case Not Valid');
  notValid.displayName = 'HTTP Response - Agreement Not Valid';
  property(notValid, 'Content').expressions.Literal = 'Agreement not valid';
}

// Ids of the built flow's own, from the cases flow's: the same on every
// build. definitionId and versionId are 32 hex characters; an activity's
// is a dashed GUID.
const crypto = require('crypto');
const hex = seed => crypto.createHash('md5').update('agreement-set-lead:' + seed).digest('hex');
const guid = seed => hex(seed).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');

function ownIds(hierarchy) {
  const definitionId = hex(flow.definitionId);
  const versionId = hex(flow.versionId);
  const ids = new Map(flow.activities.map(entry => [entry.activityId, guid(entry.activityId)]));
  flow.activities.forEach(entry => { entry.activityId = ids.get(entry.activityId); });
  flow.connections.forEach(link => {
    link.sourceActivityId = ids.get(link.sourceActivityId);
    link.targetActivityId = ids.get(link.targetActivityId);
  });
  flow.definitionId = definitionId;
  flow.versionId = versionId;
  if ('id' in flow) flow.id = versionId;
  flow.version = 1;
  flow.isPublished = false;
  flow.createdAt = new Date().toISOString();
  Object.assign(hierarchy, {
    id: null, parentId: FOLDER, definitionId, version: 1, isPublished: false,
    createdAt: flow.createdAt, lastExecutedAt: null, avgRuntime: null, latestInstanceStatus: null
  });
}

// Every expression of a property, whichever syntax holds it (an export
// keeps a value under Literal, Liquid or JavaScript, sometimes two).
function setAll(entry, name, value) {
  const expressions = property(entry, name).expressions;
  let set = false;
  ['Literal', 'Liquid', 'JavaScript'].forEach(syntax => {
    if (typeof expressions[syntax] === 'string') { expressions[syntax] = value; set = true; }
  });
  if (!set) throw new Error((entry.name || entry.displayName) + ': ' + name + ' has no expression to set.');
}

const FLOWS = {
  '/cases/quick-update/remove-staff': {
    source: 'Cases: Quick Update - Remove Staff', name: 'CA: Quick Update - Remove Contact',
    endpoint: '/ca/quick-update/remove-contact', file: 'Agreement-Remove-Contact-Flow.json',
    build() {
      const check = validation(REMOVE_VALIDATION_SQL);
      setGrid(property(check, 'Parameters'), [
        js('@AgreementOrdinal', BODY + 'AgreementNum'),
        js('@AgreementID', BODY + 'AgreementID'),
        js('@ContactOrdinal', BODY + 'ContactOrdinal'),
        js('@ContactID', BODY + 'ContactID'),
        js('@LoggedInUser', USER)
      ]);
      property(shown('HTTP Response - Case Not Valid'), 'Content').expressions.JavaScript = crlf(
        `// The validation's messages, without the trailing separator.
String(activities.SQL_Validation.ResultSet()[0].Message || 'Agreement not valid').replace(/\\s*\\|\\s*$/, '')`);

      const remove = named('iMIS_Delete');
      remove.displayName = 'iMIS Delete - i4u_UT_CA_Contacts';
      setAll(remove, 'NameOfDataSource', 'i4u_UT_CA_Contacts');
      setAll(remove, 'PartyId', BODY + 'ContactOrdinal');
      property(shown('HTTP Response - iMIS delete failure'), 'Content').expressions.JavaScript = crlf(
        `['The contact could not be removed in iMIS.',
 activities.iMIS_Delete.Exception(),
 activities.iMIS_Delete.InnerException()].filter(Boolean).join(' ')`);

      const clear = named('iMIS_ClearLead');
      clear.displayName = 'iMIS Update - i4u_UT_CA_CollectiveAgreements (clear lead)';
      setAll(clear, 'NameOfDataSource', 'i4u_UT_CA_CollectiveAgreements');
      setAll(clear, 'PartyId', BODY + 'AgreementNum');
      property(shown('HTTP Response - iMIS lead failure'), 'Content').expressions.JavaScript = crlf(
        `['The contact was removed, but the agreement\\'s lead could not be cleared in iMIS.',
 activities.iMIS_ClearLead.Exception(),
 activities.iMIS_ClearLead.InnerException()].filter(Boolean).join(' ')`);

      const sql = named('SQL_Delete');
      sql.displayName = 'SQL: CT Delete - i4u_UT_CA_Contacts';
      property(sql, 'Script').expressions.Literal = REMOVE_DELETE_SQL;
      setGrid(property(sql, 'Parameters'), [
        js('@ContactOrdinal', BODY + 'ContactOrdinal'),
        js('@AgreementOrdinal', BODY + 'AgreementNum'),
        js('@WasLead', 'activities.SQL_Validation.ResultSet()[0].WasLead'),
        js('@LoggedInUser', USER),
        js('@LocalTimestamp', TIMESTAMP)
      ]);
      property(named('CreateLogContext'), 'Script').expressions.Literal = REMOVE_LOG_SCRIPT;
      property(shown('HTTP Response'), 'Content').expressions.JavaScript = crlf(`JSON.stringify({
  ContactOrdinal: Number(activities.EndpointData.Output().Body.ContactOrdinal),
  WasLead: activities.SQL_Validation.ResultSet()[0].WasLead == 1,
  AlreadyRemoved: activities.SQL_Validation.ResultSet()[0].AlreadyRemoved == 1
})`);
    }
  },
  '/cases/quick-update/set-lead-staff': {
    source: 'Cases: Quick Update - Set Lead Staff', name: 'CA: Quick Update - Set Lead Staff',
    endpoint: '/ca/quick-update/set-lead-staff', file: 'Agreement-Set-Lead-Staff-Flow.json', ownIds: true,
    build() {
      const check = validation(LEAD_VALIDATION_SQL);
      setGrid(property(check, 'Parameters'), [
        js('@AgreementOrdinal', BODY + 'AgreementNum'),
        js('@AgreementID', BODY + 'AgreementID'),
        js('@ContactOrdinal', BODY + 'ContactOrdinal'),
        js('@LeadStaff', BODY + 'StaffID'),
        js('@loggedInUser', USER)
      ]);
      // The answer: the contact row that now leads.
      const answer = shown('HTTP Response');
      property(answer, 'Content').expressions.JavaScript = 'JSON.stringify({ Ordinal: ' + BODY + 'ContactOrdinal })';
      const imis = named('iMIS_Update');
      imis.displayName = 'Update iMIS - i4u_UT_CA_CollectiveAgreements';
      property(imis, 'NameOfDataSource').expressions.Literal = 'i4u_UT_CA_CollectiveAgreements';
      setGrid(property(imis, 'DataMapping'), [js('StaffLeadID', BODY + 'StaffID')]);
      const party = property(imis, 'PartyId').expressions;
      party.Literal = BODY + 'AgreementNum';
      party.JavaScript = BODY + 'AgreementNum';
      const update = named('SQL_Insert');
      update.displayName = 'SQL: CT Update - i4u_UT_CA_CollectiveAgreements';
      property(update, 'Script').expressions.Literal = LEAD_UPDATE_SQL;
      setGrid(property(update, 'Parameters'), [
        js('@AgreementOrdinal', BODY + 'AgreementNum'),
        js('@AgreementID', BODY + 'AgreementID'),
        js('@LeadStaff', BODY + 'StaffID'),
        js('@LoggedInUser', USER),
        js('@LocalTimestamp', TIMESTAMP)
      ]);
      property(named('CreateLogContext'), 'Script').expressions.Literal = LEAD_LOG_SCRIPT;
    }
  },
  '/cases/quick-add/task': {
    source: 'Cases: Quick Add Task', name: 'CA: Quick Add Task', endpoint: '/ca/quick-add/task', file: 'Agreement-Quick-Add-Task-Flow.json',
    build() {
      validation(TASK_VALIDATION_SQL);
      setGrid(property(named('iMIS_TaskInsert'), 'DataMapping'), [
        js('AgreementOrdinal', BODY + 'AgreementNum'),
        js('FollowupRequired', 'true'),
        js('Title', BODY + 'Task'),
        js('Deadline', BODY + 'DueDate'),
        js('Actioned', 'false'),
        literal('TaskStatus', 'New'),
        literal('Category', 'Task'),
        js('FirstCreatedBy', USER)
      ]);
      const insert = named('SQL_TaskInsert');
      property(insert, 'Script').expressions.Literal = TASK_INSERT_SQL;
      setGrid(property(insert, 'Parameters'), [
        js('@TaskOrdinal', 'TaskOrdinal'),
        js('@AgreementOrdinal', BODY + 'AgreementNum'),
        js('@Task', BODY + 'Task'),
        js('@Deadline', BODY + 'DueDate'),
        js('@LoggedInUser', USER)
      ]);
      property(named('CreateLogContext'), 'Script').expressions.Literal = TASK_LOG_SCRIPT;
    }
  },
  '/cases/quick-add/note': {
    source: 'Cases: Quick Add Note', name: 'CA: Quick Add Note', endpoint: '/ca/quick-add/note', file: 'Agreement-Quick-Add-Note-Flow.json',
    build() {
      // The check that also answers the entity's local time, as the note
      // flow's does.
      validation(MEETING_VALIDATION_SQL);
      setGrid(property(named('iMIS_Insert'), 'DataMapping'), [
        js('AgreementOrdinal', BODY + 'AgreementNum'),
        js('Note', BODY + 'Note'),
        js('Category', BODY + 'Category'),
        literal('Access', 'Open'),
        js('imisID', USER),
        js('FollowupRequired', BODY + 'FollowUp'),
        js('Deadline', BODY + 'FollowUpDate'),
        js('TaskStatus', 'taskStatus'),
        js('FirstCreatedBy', USER),
        js('FirstCreatedOn', TIMESTAMP),
        js('LastUpdatedBy', USER),
        js('LastUpdatedOn', TIMESTAMP)
      ]);
      const insert = named('SQL_Insert');
      property(insert, 'Script').expressions.Literal = NOTE_INSERT_SQL;
      setGrid(property(insert, 'Parameters'), [
        js('@imisOrdinal', 'activities.iMIS_Insert.ImisOrdinal()'),
        js('@AgreementOrdinal', BODY + 'AgreementNum'),
        js('@Note', BODY + 'Note'),
        js('@Category', BODY + 'Category'),
        js('@FollowUpRequired', BODY + 'FollowUp'),
        js('@Deadline', BODY + 'FollowUpDate'),
        js('@TaskStatus', 'taskStatus'),
        js('@LoggedInUser', USER),
        js('@LocalTimestamp', TIMESTAMP)
      ]);
      property(named('CreateLogContext'), 'Script').expressions.Literal = NOTE_LOG_SCRIPT;
    }
  },
  '/cases/quick-add/meeting': {
    source: 'Cases: Quick Add Meeting', name: 'CA: Quick Add Meeting', endpoint: '/ca/quick-add/meeting', file: 'Agreement-Quick-Add-Meeting-Flow.json',
    build() {
      validation(MEETING_VALIDATION_SQL);
      const imis = named('iMIS_Insert');
      imis.displayName = 'iMIS Insert - ' + MEETINGS;
      property(imis, 'NameOfDataSource').expressions.Literal = MEETINGS;
      setGrid(property(imis, 'DataMapping'), [
        js('AgreementOrdinal', BODY + 'AgreementNum'),
        js('Title', BODY + 'Title'),
        js('Location', BODY + 'Location'),
        js('MeetingDate', BODY + 'DateTime'),
        literal('MeetingType', 'General'),
        js('FirstCreatedBy', USER),
        js('FirstCreatedOn', TIMESTAMP),
        js('LastUpdatedBy', USER),
        js('LastUpdatedOn', TIMESTAMP)
      ]);
      const insert = named('SQL_Insert');
      insert.displayName = 'SQL: CT Insert - ' + MEETINGS;
      property(insert, 'Script').expressions.Literal = MEETING_INSERT_SQL;
      setGrid(property(insert, 'Parameters'), [
        js('@imisOrdinal', 'activities.iMIS_Insert.ImisOrdinal()'),
        js('@AgreementOrdinal', BODY + 'AgreementNum'),
        js('@MeetingTitle', BODY + 'Title'),
        js('@Location', BODY + 'Location'),
        js('@MeetingDate', BODY + 'DateTime'),
        js('@LoggedInUser', USER),
        js('@LocalTimestamp', TIMESTAMP)
      ]);
      property(named('CreateLogContext'), 'Script').expressions.Literal = MEETING_LOG_SCRIPT;
    }
  }
};

const data = JSON.parse(fs.readFileSync(source, 'utf8'));
const endpointOf = entry => entry.activities.filter(item => item.type === 'HttpEndpoint')
  .map(item => item.properties.find(prop => prop.name === 'Path')?.expressions.Literal)
  .find(pathname => FLOWS[pathname] && (!wantedFlow || pathname === wantedFlow));
flow = data.flowz.find(endpointOf);
if (!flow) throw new Error('No flow with one of the endpoints ' + Object.keys(FLOWS).join(', ') + ' in ' + source);
const spec = FLOWS[endpointOf(flow)];
const hierarchy = data.hierarchies.find(entry => entry.definitionId === flow.definitionId);
if (!hierarchy) throw new Error('The export has no hierarchy entry for the flow.');
if (spec.ownIds && flow.name === spec.source) ownIds(hierarchy);
else if (flow.name === spec.source) {
  throw new Error('This is the cases flow itself, not a copy: importing the result would overwrite it. Copy it in Flowz and export the copy.');
}
const target = givenTarget || path.join(ROOT, 'dist/Imports', spec.file);
const NAME = spec.name;
const ENDPOINT = spec.endpoint;

// Only the built flow goes in the file.
data.hierarchies = [hierarchy];
data.flowz = [flow];
data.schedules = [];

hierarchy.displayName = NAME;
hierarchy.endpointPath = ENDPOINT;
flow.name = NAME;
flow.displayName = NAME;
property(named('EndpointData'), 'Path').expressions.Literal = ENDPOINT;
spec.build();
renameValidity();

// Nothing of the case may be left behind.
const built = JSON.stringify(data);
const leftovers = built.match(/[^"\\ ]*(?:CaseID|CaseNum|CaseOrdinal|i4u_UT_Cases|\/cases\/)[^"\\ ]*/g);
if (leftovers) throw new Error('The built flow still names the case: ' + [...new Set(leftovers)].join(', '));

fs.mkdirSync(path.dirname(target), {recursive: true});
fs.writeFileSync(target, built);
console.log('Built ' + path.relative(ROOT, target) + ': ' + NAME + ' (' + ENDPOINT + '), definition ' + flow.definitionId + '.');
