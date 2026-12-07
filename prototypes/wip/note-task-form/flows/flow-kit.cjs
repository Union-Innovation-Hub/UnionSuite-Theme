/* The pieces the note form's flow builders share: the activity shapes as
   CloudToolz exports them, the flow assembly, the scripts' common lines and
   the checks run on every built flow. Used by build-flows.cjs here (the
   case form's flows) and by the agreement form's
   (prototypes/wip/agreement-page/note-form/build-flows.cjs). */

'use strict';

const crypto = require('crypto');

/* ---------- Activity builders (property shapes as CloudToolz exports them) ---------- */

const none = () => ({});
const literal = value => ({Literal: value});
const javascript = value => ({JavaScript: value});

function property(name, expressions, syntax = null) {
  return {name, syntax, expressions};
}

const build = {
  endpoint: (pathValue, validateImis = true) => ['HttpEndpoint', [
    property('Path', literal(pathValue)),
    property('Methods', {Json: '["POST"]'}),
    property('ReadContent', literal('true')),
    property('TargetType', none()),
    property('Schema', literal(''), 'Literal'),
    property('ValidateCallerUrl', none()),
    property('ValidateImisRequest', validateImis ? literal('true') : none()),
    property('ImisRequestVerificationRole', none()),
    property('Authorize', none()),
    property('Policy', none()),
    property('AuthorizeWithCustomHeader', none()),
    property('CustomHeaderName', none()),
    property('CustomHeaderValue', none()),
    property('ValidateOutlookPluginToken', none()),
    property('RequiredOutlookPluginUsername', none()),
    property('OutlookPluginMailboxEmail', none())
  ]],

  sql: (script, parameters) => ['ExecuteSqlAgainstCloudToolz', [
    property('ExpectedResults', literal('Result Set')),
    property('ConnectionId', literal('default')),
    property('Script', literal(script.trim()), 'Literal'),
    property('Parameters', javascript(parameters.trim()), 'JavaScript'),
    property('Timeout', none()),
    property('StrictlySelectOnly', none())
  ]],

  iqa: (iqaPath, parameters, limit) => ['IntelligentQueryArchitectData', [
    property('IqaPath', literal(iqaPath)),
    property('Parameters', javascript(parameters.trim()), 'JavaScript'),
    property('Offset', none()),
    property('Limit', literal(String(limit))),
    property('CollectionName', none())
  ]],

  insert: (dataSource, mapping) => ['InsertIntoDataSource', [
    property('NameOfDataSource', literal(dataSource)),
    property('DataMapping', javascript(mapping.trim()), 'JavaScript')
  ]],

  // As Complete Task updates a note: a list of rows keyed by Ordinal.
  bulk: (dataSource, operation, collection) => ['BulkDataSourceOperation', [
    property('DataSource', literal(dataSource)),
    property('DataSourceOperation', literal(operation)),
    property('CollectionToProcess', javascript(collection.trim()), 'JavaScript'),
    property('KeyField', none()),
    property('SwitchOnStopwatch', none()),
    property('MaxDegreeOfParallelism', none()),
    property('DataSourceType', literal(''))
  ]],

  authorize: () => ['RequestAuthorization', [
    property('Role', none()),
    property('HttpRequest', javascript('activities.EndpointData.Output()'), 'JavaScript')
  ]],

  fault: () => ['Fault', [
    property('Message', none())
  ]],

  respondText: (content, status) => ['WriteHttpResponse', [
    property('Content', literal(content)),
    property('ContentType', literal('text/plain')),
    property('StatusCode', literal(status)),
    property('CharSet', literal('utf-8')),
    property('ResponseHeaders', none())
  ]],

  when: condition => ['If', [
    property('Condition', javascript(condition.trim()), 'JavaScript')
  ]],

  script: code => ['RunJavaScript', [
    property('Script', literal(code.trim()), 'Literal'),
    property('PossibleOutcomes', none())
  ]],

  forEach: items => ['ForEach', [
    property('Items', javascript(items.trim()), 'JavaScript')
  ]],

  runWorkflow: (definition, input, mode, outcomes) => ['RunWorkflow', [
    property('WorkflowDefinitionId', javascript(definition), 'JavaScript'),
    property('Input', javascript(input), 'JavaScript'),
    property('PossibleOutcomes', outcomes ? {Json: JSON.stringify(outcomes)} : none()),
    property('Mode', literal(mode)),
    property('TenantId', none()),
    property('CorrelationId', none()),
    property('ContextId', none()),
    property('CustomAttributes', none()),
    property('RetryFailedActivities', none())
  ]],

  respond: content => ['WriteHttpResponse', [
    property('Content', javascript(content.trim()), 'JavaScript'),
    property('ContentType', literal('application/json')),
    property('StatusCode', literal('OK')),
    property('CharSet', literal('utf-8')),
    property('ResponseHeaders', none())
  ]]
};

/* ---------- Flow assembly ---------- */

// A GUID that stays the same for the same flow and activity name.
function stableId(flowKey, name) {
  const hex = crypto.createHash('sha1').update(flowKey + ':' + name).digest('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), '4' + hex.slice(13, 16), '8' + hex.slice(17, 20), hex.slice(20, 32)].join('-');
}

// steps: [name, displayName, [type, properties], column, row]
// links: [from, outcome, to]
function assemble(flowKey, steps, links) {
  const ids = new Map();
  const activities = steps.map(([name, displayName, [type, properties], column, row]) => {
    if (ids.has(name)) {
      throw new Error(flowKey + ': two activities named ' + name);
    }
    const activityId = stableId(flowKey, name);
    ids.set(name, activityId);
    return {
      activityId,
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
      propertyStorageProviders: {}
    };
  });
  const connections = links.map(([from, outcome, to]) => {
    if (!ids.has(from) || !ids.has(to)) {
      throw new Error(flowKey + ': unknown activity in link ' + from + ' → ' + to);
    }
    return {sourceActivityId: ids.get(from), targetActivityId: ids.get(to), outcome};
  });
  return {activities, connections};
}

/* ---------- Shared pieces ---------- */

// BeyondFormz writes class-html-Message into the form's message line; the
// form's script reads the rest.
const MESSAGE = (tone, html) => `'<div class="${tone === 'error' ? 'AsiError AsiErrorIcon' : 'AsiSuccess AsiSuccessIcon'}">' + ${html} + '</div>'`;

// Small helpers every script below starts with.
const HELPERS = `
var text = function (value) { return String(value ?? '').trim(); };
var on = function (value) { return /^(1|true|yes|on)$/i.test(text(value)); };
var list = function (value) {
  return text(value) === '' ? [] : text(value).split(',').map(function (item) { return item.trim(); }).filter(Boolean);
};
`;

// The form's values, prepared by JS_Prepare (kept as JSON text: a list kept
// in a variable comes back as a .NET list; Create case, 29 October 2026).
const ENTRY = `var entry = JSON.parse(getVariable('EntryJson'));`;
const ROW = `var row = JSON.parse(getVariable('RowJson'));`;

/* ---------- Checks: links, reachability, and every script parses ---------- */

function check(name, built, entry) {
  const ids = new Set(built.activities.map(activity => activity.activityId));
  built.connections.forEach(connection => {
    if (!ids.has(connection.sourceActivityId) || !ids.has(connection.targetActivityId)) {
      throw new Error(name + ': a link to an activity that is not there');
    }
  });
  const start = built.activities.find(activity => activity.name === entry).activityId;
  const reached = new Set([start]);
  let grew = true;
  while (grew) {
    grew = false;
    built.connections.forEach(connection => {
      if (reached.has(connection.sourceActivityId) && !reached.has(connection.targetActivityId)) {
        reached.add(connection.targetActivityId);
        grew = true;
      }
    });
  }
  const unreached = built.activities.filter(activity => !reached.has(activity.activityId)).map(activity => activity.name);
  if (unreached.length) {
    throw new Error(name + ': not reached: ' + unreached.join(', '));
  }
  built.activities.forEach(activity => activity.properties.forEach(prop => {
    const code = prop.expressions.JavaScript || (activity.type === 'RunJavaScript' && prop.name === 'Script' ? prop.expressions.Literal : '');
    if (!code) {
      return;
    }
    // An expression is a value; a Script or a Content body is statements.
    const asBody = activity.type === 'RunJavaScript' || (activity.type === 'WriteHttpResponse' && prop.name === 'Content');
    try {
      new Function('activities', 'getVariable', 'setVariable', 'workflowDefinitionId', asBody ? code : 'return (' + code + ');');
    } catch (error) {
      throw new Error(name + ' ' + activity.name + '.' + prop.name + ': ' + error.message);
    }
  }));
}

module.exports = {build, assemble, check, MESSAGE, HELPERS, ENTRY, ROW};
