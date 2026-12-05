#!/usr/bin/env node
/* Builds US Cases: Case Access Check (POST /cases/case-access) so it checks
   the case it is asked about, as the quick add flows do.

   node build-case-access-flow.cjs <flowz-export.json> [--out=output.json]

   The export is the owner's (Deployment/Flowz - Cases-UnionSuiteCases.json).
   The flow's definitionId and versionId are kept, so importing the output
   overwrites it. What changes (owner, 5 December 2026):

   - The body carries CaseID as well as CaseOrdinal (the CaseNum).
   - ZenQL: Fetch Case finds the case by its CaseNum and says whether the
     CaseID sent is that case's. Both must be one case, as the quick add
     flows' "check if case exists" asks.
   - IF: Case Valid answers 400 when they are not, starting with the
     quick add flows' words and going on to say why (owner, 5 December
     2026: "it should be clear from the message why the case is
     invalid"): "Case not valid: " and then one of
       The address has no case ID or case number.
       There is no case numbered <CaseNum>.
       Case number <CaseNum> is not case <CaseID>.
     The page shows the reason. Before, a case that was not found fell
     through to Restricted.

   - Restricted answers MemberID (the case's PrimaryContctID) with Access,
     for the no-access page's Back to member.

   - IF: Entity Allowed is the quick add flows' "users entity matches case"
     check (UnionTemplate.EntityAccess for the case's OrgCode and the
     signed-in user). A user outside the case's entity is answered
     Restricted, before any role or staff rule and without MemberID: it
     is a no-access answer, not a case that is not valid (the quick add
     flows answer 400 for both).

   The role and staff rules after it are unchanged.

   Writes to --out, or dist/Imports/Case-Access-Check-Flow.json at the
   project root. New activity IDs are derived from their names, so a rebuild
   keeps them. Edit this script, never the export. */

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const source = args.find(arg => !arg.startsWith('--out='));
const target = (args.find(arg => arg.startsWith('--out=')) || '').slice(6) ||
  path.join(__dirname, '..', '..', '..', '..', 'dist', 'Imports', 'Case-Access-Check-Flow.json');

if (!source) {
  console.error('Usage: node build-case-access-flow.cjs <flowz-export.json> [--out=output.json]');
  process.exit(1);
}

const FLOW = 'US Cases: Case Access Check';
const exported = JSON.parse(fs.readFileSync(source, 'utf8'));
const flow = (exported.flowz || []).find(entry => entry.displayName === FLOW || entry.name === FLOW);
const hierarchy = (exported.hierarchies || []).find(entry => entry.displayName === FLOW);
if (!flow || !hierarchy) {
  console.error('"' + FLOW + '" is not in ' + source);
  process.exit(1);
}

// A dashed GUID from a name, the same on every build.
function activityId(name) {
  const hex = crypto.createHash('sha1').update(FLOW + '|' + name).digest('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), '4' + hex.slice(13, 16), 'a' + hex.slice(17, 20), hex.slice(20, 32)].join('-');
}

function find(displayName) {
  const activity = flow.activities.find(entry => entry.displayName === displayName);
  if (!activity) throw new Error('Activity "' + displayName + '" is not in the flow.');
  return activity;
}

function property(activity, name) {
  const found = activity.properties.find(entry => entry.name === name);
  if (!found) throw new Error('"' + activity.displayName + '" has no ' + name + '.');
  return found;
}

function connection(from, outcome) {
  const found = flow.connections.filter(entry => entry.sourceActivityId === from.activityId && entry.outcome === outcome);
  if (found.length !== 1) throw new Error('"' + from.displayName + '" should have one ' + outcome + ' connection.');
  return found[0];
}

const frame = {persistWorkflow: false, loadWorkflowContext: false, saveWorkflowContext: false, propertyStorageProviders: {}};
const body = 'activities.EndpointData.Output().Body.';

/* ---------- The case, by CaseID and CaseOrdinal together ---------- */

const fetchCase = find('ZenQL: Fetch Case');
property(fetchCase, 'Script').expressions.Literal = [
  '-- The case the page is showing, by its Ordinal (CaseNum). CaseIDMatches',
  '-- says whether the CaseID sent is this case\'s: both must be one case, as',
  '-- the quick add flows check it. No row: no case has that number.',
  'SELECT TOP 1',
  '     C.CaseID,',
  '     C.Ordinal,',
  '     C.Access,',
  '     -- The case\'s member (the column is spelt PrimaryContctID).',
  '     LTRIM(RTRIM(CAST(C.PrimaryContctID AS varchar(50)))) AS MemberID,',
  '     -- The signed-in user has the case\'s entity, as the quick add flows',
  '     -- check it ("users entity matches case").',
  '     CASE WHEN EXISTS (',
  '          SELECT 1',
  '          FROM UnionTemplate.EntityAccess A',
  '          WHERE A.EntityCode = C.OrgCode',
  '               AND A.StaffimisID = @loggedInUser',
  '     ) THEN 1 ELSE 0 END AS EntityAllowed,',
  '     CASE WHEN C.CaseID = @caseId THEN 1 ELSE 0 END AS CaseIDMatches',
  'FROM Cases.i4u_UT_Cases C',
  'WHERE C.Ordinal = @ordinal'
].join('\n');

const parameters = [
  ['@ordinal', body + 'CaseOrdinal'],
  ['@caseId', body + 'CaseID'],
  ['@loggedInUser', 'activities.EndpointData.Output().Headers.loggedinpartyid']
];
const text = value => 'String((' + value + ') ?? "")';
property(fetchCase, 'Parameters').expressions = {
  JavaScript: 'JSON.stringify([' + parameters.map(([name, value]) => '{"Name":"' + name + '","Value":' + text(value) + '}').join(',') + '])',
  Grid: JSON.stringify(parameters.map(([name, value]) => ({
    Name: {syntax: 'Literal', expressions: {Literal: name, JavaScript: ''}},
    Value: {syntax: 'JavaScript', expressions: {Literal: '', JavaScript: value}}
  })))
};

/* ---------- Whether it was found ---------- */

const setVariables = find('JS - Set variables');
property(setVariables, 'Script').expressions.Literal = [
  'var rows = activities.ZenQL_CaseDetails.ResultSet();',
  '// A .NET list has Count, a JavaScript array has length.',
  'var count = rows ? (rows.length !== undefined ? rows.length : rows.Count) : 0;',
  '',
  'setVariable(\'Results\', rows);',
  '// Valid: a case has that CaseOrdinal, and the CaseID sent is its own.',
  '// Otherwise caseMessage says why, for the 400 answer.',
  'var sent = activities.EndpointData.Output().Body || {};',
  'var caseId = String(sent.CaseID == null ? \'\' : sent.CaseID).trim().slice(0, 50);',
  'var caseNum = String(sent.CaseOrdinal == null ? \'\' : sent.CaseOrdinal).trim().slice(0, 50);',
  'var caseValid = count > 0 && caseId !== \'\' && String(rows[0].CaseIDMatches) === \'1\';',
  'var reason = \'\';',
  'if (!caseValid) {',
  '  if (caseId === \'\' || caseNum === \'\') reason = \'The address has no case ID or case number.\';',
  '  else if (count === 0) reason = \'There is no case numbered \' + caseNum + \'.\';',
  '  else reason = \'Case number \' + caseNum + \' is not case \' + caseId + \'.\';',
  '}',
  'setVariable(\'caseValid\', caseValid);',
  'setVariable(\'caseMessage\', \'Case not valid: \' + reason);',
  'setVariable(\'AccessLevel\', caseValid ? String(rows[0].Access || \'\') : \'\');',
  '// The signed-in user has the case\'s entity.',
  'var entityAllowed = caseValid && String(rows[0].EntityAllowed) === \'1\';',
  'setVariable(\'entityAllowed\', entityAllowed);',
  '// The case\'s member, for the no-access page\'s Back to member. Not',
  '// given to a user outside the case\'s entity.',
  'setVariable(\'MemberID\', entityAllowed ? String(rows[0].MemberID || \'\') : \'\');'
].join('\r\n');

// Restricted answers with the case's member, which the page puts on the
// no-access page's address as ID (the export answered Access alone, so
// Back to member had nothing to open).
property(find('HTTP Response: Restricted'), 'Content').expressions.JavaScript = [
  'JSON.stringify({',
  '  Access: \'Restricted\',',
  '  MemberID: String(getVariable(\'MemberID\') || \'\')',
  '})'
].join('\r\n');

const caseValid = {
  activityId: activityId('IF: Case Valid'),
  type: 'If',
  displayName: 'IF: Case Valid',
  x: 40,
  y: 940,
  ...frame,
  properties: [{name: 'Condition', syntax: 'JavaScript', expressions: {JavaScript: 'caseValid'}}]
};

// The quick add flows' answer for a case that is not valid, with the reason.
const notValid = {
  activityId: activityId('HTTP Response - Case Not Valid'),
  type: 'WriteHttpResponse',
  displayName: 'HTTP Response - Case Not Valid',
  x: 510,
  y: 940,
  ...frame,
  properties: [
    {name: 'Content', syntax: 'JavaScript', expressions: {Literal: 'Case not valid', JavaScript: "String(getVariable('caseMessage') || 'Case not valid')"}},
    {name: 'ContentType', expressions: {Literal: 'text/plain'}},
    {name: 'StatusCode', expressions: {Literal: 'BadRequest'}},
    {name: 'CharSet', expressions: {Literal: 'utf-8'}},
    {name: 'ResponseHeaders', expressions: {}}
  ]
};

// A user outside the case's entity: Restricted, whatever their role.
const entityAllowed = {
  activityId: activityId('IF: Entity Allowed'),
  type: 'If',
  displayName: 'IF: Entity Allowed',
  x: 275,
  y: 1060,
  ...frame,
  properties: [{name: 'Condition', syntax: 'JavaScript', expressions: {JavaScript: 'entityAllowed'}}]
};

// Set variables went straight on to the staff check; the valid check and
// the entity check now sit between them.
const onward = connection(setVariables, 'Done');
const staffCheck = onward.targetActivityId;
onward.targetActivityId = caseValid.activityId;
flow.activities.push(caseValid, notValid, entityAllowed);
flow.connections.push(
  {sourceActivityId: caseValid.activityId, targetActivityId: entityAllowed.activityId, outcome: 'True'},
  {sourceActivityId: caseValid.activityId, targetActivityId: notValid.activityId, outcome: 'False'},
  {sourceActivityId: entityAllowed.activityId, targetActivityId: staffCheck, outcome: 'True'},
  {sourceActivityId: entityAllowed.activityId, targetActivityId: find('HTTP Response: Restricted').activityId, outcome: 'False'}
);

const output = {
  ...exported,
  hierarchies: [{...hierarchy, isPublished: true, lastExecutedAt: null, latestInstanceStatus: null}],
  flowz: [flow]
};

fs.mkdirSync(path.dirname(target), {recursive: true});
fs.writeFileSync(target, JSON.stringify(output, null, 2));
console.log('Built ' + target);
console.log('  ' + flow.displayName + ': ' + flow.activities.length + ' activities, ' + hierarchy.endpointPath);
