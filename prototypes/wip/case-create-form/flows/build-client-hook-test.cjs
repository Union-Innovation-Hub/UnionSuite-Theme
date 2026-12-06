#!/usr/bin/env node
/* Builds a TEST client hook for Create case: a flow named
   Client_Cases_Create, which the create flow runs after it has saved a
   case (see build-flows.cjs, "The client hook"). For the dev tenant only:
   it writes nothing, and answers by the case's title:

   - title contains HOOK FAIL:  answers {Saved: false, Message}
   - title contains HOOK FAULT: faults
   - any other title:           answers {Saved: true, Message}

   Each Message lists what the hook was given, to check the input arrived;
   it shows in the test flow's run (variable hookReply) and, for a fail, in
   the form's answer as Detail.

   node build-client-hook-test.cjs [output.json]

   Writes dist/Imports/Client-Cases-Create-TEST.json at the project root.
   Its IDs are fixed, so importing it again replaces the same flow. Delete
   the flow on the site to test the create flow's Not Found path, and when
   testing is done: while it exists, every case created runs it. */

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const target = process.argv[2] || path.join(__dirname, '..', '..', '..', '..', 'dist', 'Imports', 'Client-Cases-Create-TEST.json');

// The name the create flow looks the hook up by.
const NAME = 'Client_Cases_Create';
const DISPLAY_NAME = 'Client hook TEST: Client_Cases_Create';
// The dev tenant's folder that holds the Create case flows.
const FOLDER = 1888;

const hex = text => crypto.createHash('sha1').update('client-hook-test:' + text).digest('hex');
const definitionId = hex('definition').slice(0, 32);
const versionId = hex('version').slice(0, 32);

function guid(name) {
  const value = hex(name);
  return [value.slice(0, 8), value.slice(8, 12), '4' + value.slice(13, 16), '8' + value.slice(17, 20), value.slice(20, 32)].join('-');
}

function activity(name, displayName, type, properties, row, column = 0, propertyStorageProviders = {}) {
  return {
    activityId: guid(name),
    type,
    name,
    displayName,
    description: null,
    x: 40 + column * 470,
    y: 40 + row * 250,
    persistWorkflow: false,
    loadWorkflowContext: false,
    saveWorkflowContext: false,
    properties,
    propertyStorageProviders
  };
}

const DECIDE = `
var hook = getVariable('hookInput') || {};
var body = hook.Body || {};
var title = String(body.CaseName ?? '').toUpperCase();
var mode = title.indexOf('HOOK FAULT') !== -1 ? 'fault'
    : title.indexOf('HOOK FAIL') !== -1 ? 'fail'
    : 'save';

var fields = '?';
try {
  fields = String(Object.keys(body).length);
} catch (error) {
  // Not a plain object.
}

var received = 'Event ' + hook.Event + ', CaseID ' + hook.CaseID + ', CaseNum ' + hook.CaseNum
    + ', MemberID ' + hook.MemberID + ', UserID ' + hook.UserID
    + ', title "' + String(body.CaseName ?? '') + '", ' + fields + ' body fields';

setVariable('hookMode', mode);
setVariable('hookReply', mode === 'fail'
    ? {"Saved": false, "Message": "TEST hook: asked to fail. Received: " + received}
    : {"Saved": true, "Message": "TEST hook: saved. Received: " + received});
`.trim();

const activities = [
  // As LogChangesToIMIS begins: what the calling flow passed is this
  // first activity's input.
  activity('HookInput', 'Hook Input', 'SetVariable', [
    {name: 'VariableName', syntax: null, expressions: {Literal: 'hookInput'}},
    {name: 'Value', syntax: 'JavaScript', expressions: {JavaScript: 'input'}}
  ], 0),

  activity('JS_Decide', 'JS: Decide The Answer By Title', 'RunJavaScript', [
    {name: 'Script', syntax: 'Literal', expressions: {Literal: DECIDE}},
    {name: 'PossibleOutcomes', syntax: null, expressions: {}}
  ], 1),

  activity('IF_Fault', 'IF: Asked To Fault', 'If', [
    {name: 'Condition', syntax: 'JavaScript', expressions: {JavaScript: "getVariable('hookMode') === 'fault'"}}
  ], 2),

  activity('Fault_Test', 'Fault', 'Fault', [
    {name: 'Message', syntax: null, expressions: {Literal: 'TEST hook: asked to fault'}}
  ], 3, 1),

  // The answer the create flow reads. Stored on the workflow instance, or
  // the calling flow cannot read it.
  activity('Finish_Answer', 'Finish: Answer', 'Finish', [
    {name: 'ActivityOutput', syntax: 'JavaScript', expressions: {JavaScript: "getVariable('hookReply')"}},
    {name: 'OutcomeNames', syntax: null, expressions: {}}
  ], 3, 0, {Output: 'WorkflowInstance'})
];

const link = (from, outcome, to) => ({sourceActivityId: guid(from), targetActivityId: guid(to), outcome});

const connections = [
  link('HookInput', 'Done', 'JS_Decide'),
  link('JS_Decide', 'Done', 'IF_Fault'),
  link('IF_Fault', 'True', 'Fault_Test'),
  link('IF_Fault', 'False', 'Finish_Answer')
];

const createdAt = '2026-11-27T00:00:00.0000000+00:00';

const output = {
  hierarchies: [{
    id: null,
    coreOrgId: null,
    parentId: FOLDER,
    isFolder: false,
    excludeFromWorkflowInstancesDisplay: false,
    definitionId,
    displayName: DISPLAY_NAME,
    version: 1,
    isPublished: true,
    createdAt,
    lastExecutedAt: null,
    avgRuntime: null,
    latestInstanceStatus: null,
    protected: false,
    cronSetting: null,
    endpointPath: null,
    inMaintenanceWindow: false,
    securedEndpoint: 'green',
    createdBy: null,
    updatedBy: null,
    hasChildRecords: false
  }],
  flowz: [{
    definitionId,
    versionId,
    tenantId: null,
    name: NAME,
    displayName: DISPLAY_NAME,
    description: 'TEST ONLY. Answers Create case\'s client hook by the case title: HOOK FAIL, HOOK FAULT, or saved. Delete after testing.',
    channel: null,
    version: 1,
    variables: {data: {}},
    customAttributes: {data: {}},
    contextOptions: null,
    isSingleton: false,
    persistenceBehavior: 'WorkflowBurst',
    deleteCompletedInstances: false,
    isPublished: true,
    isLatest: true,
    tag: null,
    activities,
    connections
  }],
  schedules: []
};

fs.mkdirSync(path.dirname(target), {recursive: true});
fs.writeFileSync(target, JSON.stringify(output, null, 2));
console.log('Wrote ' + target);
console.log('  ' + NAME + ': ' + activities.length + ' activities, definition ' + definitionId);
