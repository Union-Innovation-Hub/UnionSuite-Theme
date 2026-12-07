#!/usr/bin/env node
/* Builds CA: Quick Update - Reorder Milestones
   (POST /ca/quick-update/reorder-milestones): the save of Save order on the
   agreement page's Milestones (US-MILESTONE-ORDER in zUnionSuite.js;
   UnionSuiteAgreements.saveMilestoneOrder in Scripts/ActionDefinitions.js).

     node prototypes/wip/agreement-page/flows/build-reorder-milestones-flow.cjs <Flowz export.json> [output.json]

   The export is the owner's copy of CA: Quick Update - Set Lead Staff
   ("… - Copy", export of 7 December 2026). Its ids are kept, so importing
   the result overwrites that copy and never the Set Lead Staff flow.

   Body {AgreementID, AgreementNum, Milestones: [{Ordinal, SortOrder}]},
   SortOrder 1 for the first milestone. Answers
   {"AgreementID": "…", "Milestones": n}, n the milestones written.

   What changes from the copy (owner, 8 December 2026: "keep the same
   checks … apply those values in CT SQL and imis via bulk update
   activity"):

   - SQL_Validation keeps the agreement and entity checks and drops the
     lead's "is a contact" check. It also answers one row per milestone
     sent that is a note of this agreement, with its new and old sort
     order; a milestone of another agreement is left out, so it is never
     written.
   - iMIS_Update becomes a Bulk Data Source Operation (Update) on
     Zen_CloudFiles_Notes, as Cases: Complete Task's is: one item per
     milestone, {Ordinal, <SORT_COLUMN>}.
   - SQL_Insert updates the same column in CloudToolz from the array.
   - The log is one entry on the agreement: the milestones' ordinals in
     their new order, and as they were.

   SORT_COLUMN is where the order is kept. For now it is CaseOrdinal, which
   an agreement's notes do not use (owner, 8 December 2026: a placeholder
   until the notes table gains a field of its own). Change it here and
   rebuild when that field exists; the Milestones IQA sorts on the same
   column.

   Writes dist/Imports/Agreement-Reorder-Milestones-Flow.json at the
   project root (ignored by Git). Edit this script, never the export. */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../../..');
const [source, givenTarget] = process.argv.slice(2);
if (!source) {
  console.error('Usage: node build-reorder-milestones-flow.cjs <Flowz export.json> [output.json]');
  process.exit(1);
}

const SOURCE_ENDPOINT = '/ca/quick-update/set-lead-staff';
const SOURCE_NAME = 'CA: Quick Update - Set Lead Staff';
const NAME = 'CA: Quick Update - Reorder Milestones';
const ENDPOINT = '/ca/quick-update/reorder-milestones';
const AGREEMENTS = 'CA.i4u_UT_CA_CollectiveAgreements';
const NOTES = 'ZideBar.Zen_CloudFiles_Notes';
const SORT_COLUMN = 'CaseOrdinal';

const crlf = text => text.replace(/\r?\n/g, '\r\n');

const VALIDATION_SQL = crlf(`DECLARE @EntityCode AS varchar(20) = COALESCE(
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

-- One row per milestone sent that is a note of this agreement, in the new
-- order; one row with no Ordinal when there is none. SortOrder is the new
-- value, OldSortOrder as it is before the update.
SELECT
	@valid AS [Valid],
	@message AS [Message],
	CONVERT(varchar(23), @localTimestamp, 126) AS [Timestamp],
	M.Ordinal AS [Ordinal],
	M.SortOrder AS [SortOrder],
	M.OldSortOrder AS [OldSortOrder]
FROM (SELECT 1 AS [One]) X
LEFT JOIN (
	SELECT
		N.Ordinal,
		J.SortOrder,
		N.${SORT_COLUMN} AS [OldSortOrder]
	FROM OPENJSON(@Milestones) WITH (Ordinal int '$.Ordinal', SortOrder int '$.SortOrder') J
	INNER JOIN ${NOTES} N
		ON N.Ordinal = J.Ordinal
	WHERE N.AgreementOrdinal = TRY_CAST(@AgreementOrdinal AS int)
		AND J.SortOrder IS NOT NULL
) M
	ON 1 = 1
ORDER BY M.SortOrder, M.Ordinal;
`);

const UPDATE_SQL = crlf(`UPDATE N
SET N.${SORT_COLUMN} = J.SortOrder
FROM ${NOTES} N
INNER JOIN OPENJSON(@Milestones) WITH (Ordinal int '$.Ordinal', SortOrder int '$.SortOrder') J
	ON J.Ordinal = N.Ordinal
WHERE N.AgreementOrdinal = CAST(@AgreementOrdinal AS int)
	AND J.SortOrder IS NOT NULL
`);

// The collection the bulk update writes: one item per milestone, keyed by
// the note's Ordinal, as Cases: Complete Task's is.
const COLLECTION_SCRIPT = crlf(`// Each milestone's new sort order, keyed by its Ordinal, from SQL_Validation
// (only notes of this agreement).
(() => {
  return activities.SQL_Validation.ResultSet()
    .filter(row => row.Ordinal != null)
    .map(row => ({ Ordinal: row.Ordinal, ${SORT_COLUMN}: row.SortOrder }));
})()`);

const LOG_SCRIPT = crlf(`// UPDATE LOG CONTEXT HERE
var endpoint = activities.EndpointData.Output();
var body = endpoint.Body;
var milestones = activities.SQL_Validation.ResultSet().filter(row => row.Ordinal != null); // in the new order; OldSortOrder read before the update

var logContext = {
    "Note": "Agreement " + body.AgreementID + ": Reorder Milestones", // UPDATE HERE
    "Table": "Zen_CloudFiles_Notes", // UPDATE HERE
    "UpdateReason": "Edit", // UPDATE HERE
    "workflowDefinitionId": workflowDefinitionId, // DON'T UPDATE, VARIABLE IS PROVIDED BY CLOUDTOOLZ
    "sourceOrdinal": String(body.AgreementNum) // the agreement's ordinal
}
// UPDATE FIELDS YOU WANT TO COMPARE HERE - names must match the keys in logBody below
var fieldsToCompare = ["MilestoneOrder"];

// The milestones' ordinals in their new order, and as they were: by the old
// sort order, those without one last, then by ordinal (as the list shows them).
var oldOrder = milestones.slice().sort(function (a, b) {
    var left = a.OldSortOrder == null ? Infinity : Number(a.OldSortOrder);
    var right = b.OldSortOrder == null ? Infinity : Number(b.OldSortOrder);
    return left === right ? Number(a.Ordinal) - Number(b.Ordinal) : (left < right ? -1 : 1);
});
var ordinals = function (rows) { return rows.map(function (row) { return row.Ordinal; }).join(", "); };
var logBody = {
    "MilestoneOrder": ordinals(milestones),
    "OldValue": JSON.stringify({ "MilestoneOrder": ordinals(oldOrder) })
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

// A grid row whose value is a JavaScript expression.
const js = (name, expression) => ({Name: {syntax: 'Literal', expressions: {Literal: name, JavaScript: ''}}, Value: {syntax: 'JavaScript', expressions: {Literal: '', JavaScript: expression}}});

// A grid property holds its rows twice: the designer's grid, and the
// JavaScript the engine runs (as Flowz writes it from the grid).
function setGrid(property, rows) {
  property.expressions.Grid = JSON.stringify(rows);
  property.expressions.JavaScript = 'JSON.stringify([' + rows.map(row =>
    '{"Name":' + JSON.stringify(row.Name.expressions.Literal) + ',"Value":String((' + row.Value.expressions.JavaScript + ') ?? "")}'
  ).join(',') + '])';
}

const BODY = 'activities.EndpointData.Output().Body.';
const USER = 'activities.EndpointData.Output().Headers.loggedinpartyid';
// The array as sent, as JSON text for OPENJSON.
const MILESTONES = 'JSON.stringify(' + BODY + 'Milestones ?? [])';

const data = JSON.parse(fs.readFileSync(source, 'utf8'));
const pathOf = entry => entry.activities.find(item => item.type === 'HttpEndpoint')
  ?.properties.find(prop => prop.name === 'Path')?.expressions.Literal;
const flow = data.flowz.find(entry => pathOf(entry) === SOURCE_ENDPOINT);
if (!flow) throw new Error('No flow with the endpoint ' + SOURCE_ENDPOINT + ' in ' + source);
if (flow.name === SOURCE_NAME) {
  throw new Error('This is the Set Lead Staff flow itself, not a copy: importing the result would overwrite it. Copy it in Flowz and export the copy.');
}
const hierarchy = data.hierarchies.find(entry => entry.definitionId === flow.definitionId);
if (!hierarchy) throw new Error('The export has no hierarchy entry for the flow.');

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
const connection = (from, outcome) => {
  const found = flow.connections.filter(link => link.sourceActivityId === from.activityId && link.outcome === outcome);
  if (found.length !== 1) throw new Error('Expected one ' + outcome + ' connection from ' + (from.name || from.displayName) + ' (found ' + found.length + ')');
  return found[0];
};

// Only the built flow goes in the file.
data.hierarchies = [hierarchy];
data.flowz = [flow];
data.schedules = [];

hierarchy.displayName = NAME;
hierarchy.endpointPath = ENDPOINT;
flow.name = NAME;
flow.displayName = NAME;
property(named('EndpointData'), 'Path').expressions.Literal = ENDPOINT;

// The same agreement and entity checks, and the milestones to write.
const check = named('SQL_Validation');
property(check, 'Script').expressions.Literal = VALIDATION_SQL;
setGrid(property(check, 'Parameters'), [
  js('@AgreementOrdinal', BODY + 'AgreementNum'),
  js('@AgreementID', BODY + 'AgreementID'),
  js('@Milestones', MILESTONES),
  js('@loggedInUser', USER)
]);

// iMIS: one bulk update of the notes, in place of the single agreement update.
const imis = named('iMIS_Update');
const failure = shown('HTTP Response - iMIS update failure');
const expression = (name, expressions = {}, syntax) => ({name, ...(syntax ? {syntax} : {}), expressions});
imis.type = 'BulkDataSourceOperation';
imis.displayName = 'Bulk Update iMIS - Zen_CloudFiles_Notes';
imis.properties = [
  expression('DataSource', {Literal: 'Standalone|Zen_CloudFiles_Notes|Multi'}),
  expression('DataSourceOperation', {Literal: 'Update'}),
  expression('CollectionToProcess', {JavaScript: COLLECTION_SCRIPT}, 'JavaScript'),
  expression('KeyField'),
  expression('SwitchOnStopwatch'),
  expression('MaxDegreeOfParallelism'),
  expression('DataSourceType')
];
// The bulk activity's outcomes are Successful, Failed and NoRecords, where
// the single update's were True and False.
connection(imis, 'True').outcome = 'Successful';
connection(imis, 'False').outcome = 'Failed';
flow.connections.push({sourceActivityId: imis.activityId, targetActivityId: failure.activityId, outcome: 'NoRecords'});
const failureContent = property(failure, 'Content');
failureContent.syntax = 'Literal';
delete failureContent.expressions.JavaScript;
failureContent.expressions.Literal = 'The milestone order could not be saved in iMIS.';

// CloudToolz: the same values from the same array.
const update = named('SQL_Insert');
update.displayName = 'SQL: CT Update - Zen_CloudFiles_Notes';
property(update, 'Script').expressions.Literal = UPDATE_SQL;
setGrid(property(update, 'Parameters'), [
  js('@AgreementOrdinal', BODY + 'AgreementNum'),
  js('@Milestones', MILESTONES)
]);
shown('HTTP Response - CT insert failure').displayName = 'HTTP Response - CT update failure';

property(named('CreateLogContext'), 'Script').expressions.Literal = LOG_SCRIPT;
property(shown('HTTP Response'), 'Content').expressions.JavaScript = crlf(`JSON.stringify({
  AgreementID: activities.EndpointData.Output().Body.AgreementID,
  Milestones: activities.SQL_Validation.ResultSet().filter(row => row.Ordinal != null).length
})`);

// Nothing of the lead may be left behind.
const built = JSON.stringify(data);
const leftovers = built.match(/[^"\\ ]*(?:StaffLeadID|LeadStaff|StaffID|ContactOrdinal|i4u_UT_CA_Contacts|set-lead-staff)[^"\\ ]*/g);
if (leftovers) throw new Error('The built flow still names the lead: ' + [...new Set(leftovers)].join(', '));

const target = givenTarget || path.join(ROOT, 'dist/Imports/Agreement-Reorder-Milestones-Flow.json');
fs.mkdirSync(path.dirname(target), {recursive: true});
fs.writeFileSync(target, built);
console.log('Built ' + path.relative(ROOT, target) + ': ' + NAME + ' (' + ENDPOINT + '), definition ' + flow.definitionId + '.');
