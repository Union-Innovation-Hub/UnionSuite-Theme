// Case access on page load: Restricted replaces the manage case page with the
// no-access page; Granted shows the case; a failed check or no answer stays
// on the page with the case hidden, under an error notice with Try again.
// The root's data-us-case-access tells US-CASE-ACCESS when to show it.
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const source = fs.readFileSync('Theme/UnionSuite/Scripts/ActionDefinitions.js', 'utf8');
const cloudToolz = 'https://cloudtoolz.test';

async function load({pathname = '/Cases_ManageCase', search = '?CaseID=C202&CaseNum=198', pageClass = false, access, memberId, status = 200, text = '', site = 'https://theme.test/UTNewTheme', contextAfter = 0, party = '100'}) {
  const calls = [], replaced = [], warnings = [], root = {}, defs = new Map();
  // The failed check's notice, as far as the script uses the page.
  const page = {notice: null, retry: null, placed: ''};
  const element = () => {
    const button = {disabled: false, addEventListener: (type, run) => { page.retry = () => run({currentTarget: button}); }, insertAdjacentHTML() {}};
    const node = {className: '', innerHTML: '', setAttribute() {}, querySelector: () => button, remove: () => { page.notice = null; }};
    return node;
  };
  const json = (body, ok = true, code = 200) => ({ok, status: code, json: async () => body, text: async () => text});
  // What CloudToolz answers; a test changes it before pressing Try again.
  const answer = {access, status};
  const fetch = async (url, init = {}) => {
    calls.push({url: String(url), init});
    if (String(url).startsWith('/api/query')) return json({Items: {$values: [{Description: cloudToolz + '/'}]}});
    // iMIS refuses a token with no party ID.
    if (String(url) === '/api/ZenTokens') return /"Name":"ID","Value":"\d+"/.test(init.body) ? json({}) : json({}, false, 400);
    return json(answer.access === undefined ? {} : {Access: answer.access, ...(memberId ? {MemberID: memberId} : {})}, answer.status < 400, answer.status);
  };
  const location = {origin: 'https://theme.test', pathname, search, replace: url => replaced.push(url)};
  // contextAfter: the page is still being read, and __ClientContext is not
  // in it until that many milliseconds have passed.
  const started = Date.now(), late = () => Date.now() - started < contextAfter;
  const document = {
    get readyState() { return late() ? 'loading' : 'complete'; },
    getElementById: id => ({
      __RequestVerificationToken: {value: 'token'},
      __ClientContext: late() ? null : {value: JSON.stringify(party ? {loggedInPartyId: party, selectedPartyId: party} : {})}
    })[id] || null,
    documentElement: {setAttribute: (name, value) => { root[name] = value; }},
    querySelector: selector => {
      if (selector === '.us-case-access-error') return page.notice;
      if (selector === 'body.us-case-page .main, .us-case-page:not(body)') return {before: node => { page.notice = node; page.placed = 'before the case'; }};
      return pageClass && selector === '.us-case-page' ? {} : null;
    },
    createElement: element,
    body: {append: node => { page.notice = node; page.placed = 'in the body'; }},
    querySelectorAll: () => [],
    addEventListener() {}
  };
  const window = {UnionSuiteActions: {define: (key, value) => defs.set(key, value)}, gWebsiteKey: 'site', gWebSiteRoot: site};
  const MutationObserver = class { observe() {} };
  const context = vm.createContext({window, document, fetch, location, URL, URLSearchParams, MutationObserver, setInterval, clearInterval, setTimeout, clearTimeout,
    console: {warn: (...args) => warnings.push(args.join(' ')), log() {}, error() {}}});
  vm.runInContext(source, context);
  await new Promise(resolve => setTimeout(resolve, 20 + contextAfter * 2));
  const settle = () => new Promise(resolve => setTimeout(resolve, 20));
  return {calls: calls.filter(call => call.url.startsWith(cloudToolz)), replaced, warnings, defs, state: root['data-us-case-access'],
    notice: page.notice, placed: page.placed, answer, page,
    retry: async () => { page.retry(); await settle(); return {state: root['data-us-case-access'], notice: page.notice}; }};
}

(async () => {
  const restricted = await load({access: 'Restricted'});
  assert.equal(restricted.calls.length, 1);
  assert.equal(restricted.calls[0].url, cloudToolz + '/cases/case-access');
  assert.equal(restricted.calls[0].init.method, 'POST');
  // Both the CaseID and the CaseNum go, so the flow can check they are one case.
  assert.deepEqual(JSON.parse(restricted.calls[0].init.body), {CaseID: 'C202', CaseOrdinal: '198'});
  assert.equal(restricted.calls[0].init.headers['Content-Type'], 'application/json');
  assert.equal(restricted.calls[0].init.headers.RequestVerificationToken, 'token');
  assert.deepEqual(restricted.replaced, ['https://theme.test/UTNewTheme/Cases_NoAccess?CaseID=C202&CaseNum=198']);
  assert.equal(restricted.state, 'restricted');

  const granted = await load({access: 'Granted'});
  assert.equal(granted.calls.length, 1);
  assert.deepEqual(granted.replaced, []);
  assert.deepEqual(granted.warnings, []);
  assert.equal(granted.state, 'granted');
  assert.equal(granted.notice, null, 'a granted case shows no notice');

  const failed = await load({access: 'Restricted', status: 500});
  assert.deepEqual(failed.replaced, []);
  assert.match(failed.warnings[0], /cases\.case-access.*HTTP 500/);
  assert.equal(failed.state, 'failed');
  // Failed is not granted: the case stays hidden, under a notice that says
  // the case could not be loaded (not that the user has no access).
  assert.equal(failed.placed, 'before the case');
  assert.match(failed.notice.innerHTML, /Error fetching case details/);
  assert.doesNotMatch(failed.notice.innerHTML, /have access|restricted/i);
  assert.match(failed.notice.innerHTML, /Try again/);
  // Try again while it still fails: failed again, the notice still there.
  const again = await failed.retry();
  assert.equal(again.state, 'failed');
  assert.ok(again.notice, 'the notice stays after a second failure');
  // Try again once CloudToolz answers: the case shows and the notice goes.
  failed.answer.status = 200;
  failed.answer.access = 'Granted';
  const recovered = await failed.retry();
  assert.equal(recovered.state, 'granted');
  assert.equal(recovered.notice, null, 'the notice goes once access is granted');
  // Or it answers Restricted: on to the no-access page.
  const refused = await load({access: 'Restricted', status: 500});
  refused.answer.status = 200;
  assert.equal((await refused.retry()).state, 'restricted');
  assert.equal(refused.replaced.length, 1);

  const unanswered = await load({});
  assert.deepEqual(unanswered.replaced, []);
  assert.match(unanswered.warnings[0], /gave no answer/);
  assert.equal(unanswered.state, 'failed');
  assert.ok(unanswered.notice, 'no answer shows the notice too');

  const aspx = await load({pathname: '/_i4u_/Core/Cases/Cases_ManageCase.aspx', access: 'Restricted'});
  assert.equal(aspx.replaced.length, 1);

  // Popups and other pages that carry a CaseID do not check.
  const popup = await load({pathname: '/Cases_EditCase', access: 'Restricted'});
  assert.equal(popup.calls.length, 0);
  assert.deepEqual(popup.replaced, []);
  assert.equal(popup.state, undefined);

  // A page carrying us-case-page checks whatever its address.
  const classed = await load({pathname: '/Cases/Manage', pageClass: true, access: 'Granted'});
  assert.equal(classed.calls.length, 1);
  assert.equal(classed.state, 'granted');

  // The case's member goes on to the no-access page as ID.
  const withMember = await load({access: 'Restricted', memberId: '12345'});
  assert.deepEqual(withMember.replaced, ['https://theme.test/UTNewTheme/Cases_NoAccess?CaseID=C202&CaseNum=198&ID=12345']);

  // Back to member reads ID from the no-access page's address.
  const noAccess = await load({pathname: '/UTNewTheme/Cases_NoAccess', search: '?CaseID=C202&CaseNum=198&ID=12345'});
  const back = noAccess.defs.get('cases.back-to-member');
  assert.equal(back.className, 'us-action-cases-back-to-member');
  assert.equal(back.presentation.label, 'Back to member');
  assert.deepEqual({from: back.context.memberId.from, parameter: back.context.memberId.parameter}, {from: 'query', parameter: 'ID'});
  assert.equal(back.context.memberId.validate('12345'), true);
  assert.equal(typeof back.context.memberId.validate('12 345'), 'string');
  assert.equal(back.action.href({context: {memberId: '12345'}}), 'https://theme.test/UTNewTheme/Party.aspx?ID=12345');
  assert.equal(noAccess.calls.length, 0);

  // Back to home opens the current website's home, not the domain's default website.
  const home = noAccess.defs.get('cases.back-to-home');
  assert.equal(home.className, 'us-action-cases-back-to-home');
  assert.equal(home.action.href({context: {}}), 'https://theme.test/UTNewTheme/');

  // The no-access page and its links follow the current website (4 November 2026).
  const otherSite = await load({access: 'Restricted', memberId: '12345', site: 'https://theme.test/UTTemplate/'});
  assert.deepEqual(otherSite.replaced, ['https://theme.test/UTTemplate/Cases_NoAccess?CaseID=C202&CaseNum=198&ID=12345']);
  assert.equal(otherSite.defs.get('cases.back-to-member').action.href({context: {memberId: '12345'}}), 'https://theme.test/UTTemplate/Party.aspx?ID=12345');
  assert.equal(otherSite.defs.get('cases.back-to-home').action.href({context: {}}), 'https://theme.test/UTTemplate/');

  // Without a website root, the paths stay at the domain root.
  const noSite = await load({access: 'Restricted', site: ''});
  assert.deepEqual(noSite.replaced, ['https://theme.test/Cases_NoAccess?CaseID=C202&CaseNum=198']);

  // The check runs as the theme loads, which can be before the browser has
  // read the signed-in user's details: it waits for them, then asks (5
  // December 2026: it stored a token with no party ID, failed, and a
  // restricted case opened).
  const early = await load({access: 'Restricted', contextAfter: 80});
  assert.deepEqual(early.warnings, []);
  assert.equal(early.calls.length, 1);
  assert.equal(early.calls[0].init.headers.LoggedInPartyId, '100');
  assert.equal(early.state, 'restricted');
  assert.equal(early.replaced.length, 1);

  // No signed-in user in the page at all: no token is stored, and the check
  // says why.
  const nobody = await load({access: 'Restricted', party: ''});
  assert.equal(nobody.calls.length, 0);
  assert.match(nobody.warnings[0], /signed-in user is not known/);
  assert.equal(nobody.state, 'failed');

  // A CaseID and CaseNum that are not one case: the flow answers 400 "Case
  // not valid", and the case stays hidden under the notice.
  const mismatch = await load({search: '?CaseID=C230&CaseNum=229', access: 'Granted', status: 400,
    text: 'Case not valid: Case number 229 is not case <C230>.'});
  assert.deepEqual(JSON.parse(mismatch.calls[0].init.body), {CaseID: 'C230', CaseOrdinal: '229'});
  assert.match(mismatch.warnings[0], /not valid.*Case number 229 is not case/);
  assert.equal(mismatch.state, 'failed');
  assert.deepEqual(mismatch.replaced, []);
  // The notice says why, in the flow's words (escaped), not the general
  // error, and offers the way home instead of Try again.
  assert.match(mismatch.notice.innerHTML, /Case not found/);
  assert.match(mismatch.notice.innerHTML, /Case number 229 is not case &#60;C230&#62;\./);
  assert.doesNotMatch(mismatch.notice.innerHTML, /Error fetching case details|Try again|<C230>/);
  assert.match(mismatch.notice.innerHTML, /href="https:\/\/theme\.test\/UTNewTheme\/"/);
  // Any other 400 is the general error.
  const other = await load({access: 'Granted', status: 400, text: 'Bad request'});
  assert.match(other.warnings[0], /HTTP 400/);
  assert.match(other.notice.innerHTML, /Error fetching case details/);

  console.log('Case access check: 20 cases pass.');
})().catch(error => { console.error(error); process.exit(1); });
