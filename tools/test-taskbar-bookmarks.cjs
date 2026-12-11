// Bookmark hydration and editing use local responses only, never a tenant.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('../.tmp-iqa-integration/node_modules/playwright');
const script = fs.readFileSync('Theme/UnionSuite/Scripts/UnionSuiteTaskbar-Bookmarks.js', 'utf8');
const primary = 'community.groups';
const added = 'community.communities';
const star = id => '[data-star="' + id + '"]';

async function fixture(browser) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  page.errors = [];
  page.on('pageerror', error => page.errors.push(error.message));
  await page.route('**/*', route => route.abort());
  await page.setContent('<html lang="en"><body><input id="__ClientContext" type="hidden">' +
    '<input id="__RequestVerificationToken" value="fixture-token" type="hidden">' +
    '<header id="hd"><div id="masterTopBarAuxiliary"><div id="injected-taskbar">' +
    '<nav class="us-taskbar__quick-links"></nav></div></div></header></body></html>');
  await page.addStyleTag({ content: fs.readFileSync('Theme/UnionSuite/zUnionSuite.css', 'utf8').replace(/@import\s+[^;]+;/g, '') });
  await page.evaluate(() => {
    document.getElementById('__ClientContext').value = JSON.stringify({ loggedInPartyId: '123', websiteRoot: 'https://fixture.test/' });
    window.requests = [];
    window.reads = [];
    window.accessReads = [];
    window.fetch = (url, options) => {
      // The roles read behind Recents is held apart so bookmark reads keep their indexes.
      if (String(url).includes(encodeURIComponent('Admin/API - Logged In Users Roles'))) {
        return new Promise(resolve => accessReads.push({ url: String(url), resolve }));
      }
      requests.push({ url: String(url), method: options.method, body: options.body });
      if (options.method === 'GET') return new Promise(resolve => reads.push(resolve));
      return Promise.resolve(new Response(JSON.stringify({ Ordinal: 9 }), { status: 200 }));
    };
  });
  await page.addScriptTag({ content: script });
  await page.waitForFunction(() => reads.length === 1);
  await page.locator('[data-open="palette"]').click();
  return page;
}

async function settleRead(page, index, ids, ordinal = 8, status = 200) {
  await page.evaluate(({ index, ids, ordinal, status }) => {
    const rows = ids.length ? [{ Properties: { $values: [
      { Name: 'Ordinal', Value: { $type: 'System.Int32', $value: ordinal } },
      { Name: 'Value', Value: JSON.stringify(ids) }
    ] } }] : [];
    reads[index](new Response(JSON.stringify({ Items: { $values: rows } }), { status }));
  }, { index, ids, ordinal, status });
}

async function ready(page) {
  await page.waitForFunction(() => document.getElementById('us-tb-bookmarks-status').textContent === 'Star to bookmark');
}

async function writes(page, count) {
  await page.waitForFunction(count => requests.filter(request => request.method !== 'GET').length === count, count);
  return page.evaluate(() => requests.filter(request => request.method !== 'GET'));
}

function savedIds(request) {
  const value = JSON.parse(request.body).Properties.$values.find(property => property.Name === 'Value').Value;
  return JSON.parse(value);
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await fixture(browser);
    try {
      assert.equal(await page.locator(star(added)).isDisabled(), true);
      assert.equal(await page.locator('#us-tb-bookmarks-retry').isVisible(), false);
      // dispatchEvent bypasses native disabled-button suppression: the handler
      // also has to refuse edits while the saved row's identity is unknown.
      await page.locator(star(added)).dispatchEvent('click');
      assert.deepEqual(await page.evaluate(() => UnionSuiteTaskbarBookmarks.getBookmarks()), []);
      assert.equal(await page.evaluate(() => requests.length), 1, 'no write before the read resolves');
      await page.locator('#us-tb-palette-query').fill('Community');
      assert(await page.locator('.us-destination').count() > 0, 'search and navigation remain available');
      assert.match(await page.locator('.us-destination').first().getAttribute('href'), /^https:\/\/fixture\.test\//);
      await page.locator('#us-tb-palette-query').fill('');
      await settleRead(page, 0, [primary]);
      await ready(page);
      assert.equal(await page.locator(star(primary)).getAttribute('aria-pressed'), 'true', 'open palette reflects loaded bookmarks');
      await page.locator(star(added)).click();
      let sent = await writes(page, 1);
      assert.equal(sent[0].method, 'PUT');
      assert(sent[0].url.endsWith('/123/8'));
      assert.deepEqual(savedIds(sent[0]), [primary, added]);
      await page.locator('[data-palette-handle="' + added + '"]').press('Alt+ArrowUp');
      sent = await writes(page, 2);
      assert.deepEqual(savedIds(sent[1]), [added, primary], 'reordering is available after loading');
      await page.evaluate(() => {
        const bar = document.getElementById('injected-taskbar');
        bar.replaceWith(bar.cloneNode(true));
      });
      await page.waitForFunction(() => document.querySelectorAll('#us-tb-bookmarks .us-pin').length === 2);
      assert.deepEqual(await page.evaluate(() => UnionSuiteTaskbarBookmarks.getBookmarks()), [added, primary]);
      assert.equal(await page.evaluate(() => reads.length), 1, 'partial remount preserves loaded state');
      assert.deepEqual(page.errors, []);
      console.log('PASS: delayed existing settings block early writes, update the open palette, retain existing pins and save/reorder using PUT.');
    } finally { await page.close(); }

    const retryPage = await fixture(browser);
    try {
      await settleRead(retryPage, 0, [], 8, 500);
      await retryPage.locator('#us-tb-bookmarks-retry').waitFor({ state: 'visible' });
      assert.equal(await retryPage.locator(star(added)).isDisabled(), true);
      await retryPage.locator(star(added)).dispatchEvent('click');
      assert.equal(await retryPage.evaluate(() => requests.length), 1, 'failed reads cannot be treated as an empty account');
      await retryPage.setViewportSize({ width: 390, height: 844 });
      await retryPage.screenshot({ path: '.preview/bookmarks-load-retry.png' });
      const fits = await retryPage.locator('#us-tb-palette').evaluate(node => node.scrollWidth <= node.clientWidth + 1);
      assert(fits, 'failure and Retry fit the narrow palette');
      await retryPage.locator('#us-tb-bookmarks-retry').click();
      await retryPage.waitForFunction(() => reads.length === 2);
      await retryPage.locator('#us-tb-bookmarks-retry').dispatchEvent('click');
      assert.equal(await retryPage.evaluate(() => reads.length), 2, 'retry cannot launch duplicate reads');
      await settleRead(retryPage, 1, []);
      await ready(retryPage);
      // With no bookmarks only the bar offers Add bookmarks; the header strip
      // leaves it to Go to…, which opens the same palette.
      const prompts = await retryPage.evaluate(() => ({
        strip: document.querySelectorAll('#us-tb-bookmarks button').length,
        bar: [...document.querySelectorAll('#us-tb-bookmarks-bar button')].filter(button => button.textContent.trim() === 'Add bookmarks').length
      }));
      assert.deepEqual(prompts, { strip: 0, bar: 1 }, 'an empty header strip has no Add bookmarks; the bar keeps one');
      await retryPage.locator(star(primary)).click();
      await writes(retryPage, 1);
      await retryPage.locator(star(added)).click();
      const sent = await writes(retryPage, 2);
      assert.deepEqual(sent.map(request => request.method), ['POST', 'PUT']);
      assert(sent[1].url.endsWith('/123/9'));
      assert.deepEqual(savedIds(sent[1]), [primary, added]);
      assert.equal(await retryPage.locator('#us-tb-bookmarks-retry').isVisible(), false);
      assert.deepEqual(retryPage.errors, []);
      console.log('PASS: failed reads hold edits, Retry recovers, and a confirmed empty account creates once then updates.');
    } finally { await retryPage.close(); }

    const replacementPage = await fixture(browser);
    try {
      await replacementPage.evaluate(() => {
        UnionSuiteTaskbarBookmarks.destroy();
        UnionSuiteTaskbarBookmarks.initialise();
      });
      await replacementPage.waitForFunction(() => reads.length === 2);
      await replacementPage.locator('[data-open="palette"]').click();
      await settleRead(replacementPage, 1, [primary], 12);
      await ready(replacementPage);
      await settleRead(replacementPage, 0, [added], 8);
      await replacementPage.locator(star(added)).click();
      const sent = await writes(replacementPage, 1);
      assert(sent[0].url.endsWith('/123/12'), 'stale read cannot replace the current row identity');
      assert.deepEqual(savedIds(sent[0]), [primary, added], 'stale read cannot replace the current pins');
      assert.deepEqual(replacementPage.errors, []);
      console.log('PASS: a read from a destroyed instance cannot overwrite a later instance.');
    } finally { await replacementPage.close(); }

    // Recents is offered only once the roles IQA lists SysAdmin.
    const recentsButtons = page => page.locator('#us-tb-bookmarks-bar [data-open="recents"]').count();
    const settleAccess = (page, index, rows, status = 200) => page.evaluate(({ index, rows, status }) => {
      accessReads[index].resolve(new Response(JSON.stringify({ Items: { $values: rows } }), { status }));
    }, { index, rows, status });
    const openRecents = page => page.evaluate(() => {
      document.querySelector('#us-tb-palette').close();
      document.querySelector('#us-tb-bookmarks-toggle').click();
    });

    const grantedPage = await fixture(browser);
    try {
      await openRecents(grantedPage);
      assert.equal(await grantedPage.evaluate(() => accessReads.length), 1, 'one roles read per load');
      assert.match(await grantedPage.evaluate(() => accessReads[0].url), /\/api\/query\?queryname=.*API%20-%20Logged%20In%20Users%20Roles&limit=500$/);
      assert.equal(await recentsButtons(grantedPage), 0, 'no Recents while access is unknown');
      await settleAccess(grantedPage, 0, [{ Role: 'Call Team', 'User ID': '123' }, { Role: 'SysAdmin', 'User ID': '123' }]);
      await grantedPage.waitForFunction(() => document.querySelector('#us-tb-bookmarks-bar [data-open="recents"]'));
      await grantedPage.evaluate(() => {
        const bar = document.getElementById('injected-taskbar');
        bar.replaceWith(bar.cloneNode(true));
      });
      await grantedPage.waitForFunction(() => document.querySelector('#us-tb-bookmarks-bar [data-open="recents"]'));
      assert.equal(await grantedPage.evaluate(() => accessReads.length), 1, 'partial remount keeps the answer');
      assert.deepEqual(grantedPage.errors, []);
      console.log('PASS: Recents waits for the roles IQA and shows once it lists SysAdmin.');
    } finally { await grantedPage.close(); }

    for (const [label, rows, status] of [['no roles', [], 200], ['other roles only', [{ Role: 'Agreement Team' }, { Role: 'Call Team' }], 200], ['a refused read', [], 403]]) {
      const deniedPage = await fixture(browser);
      try {
        await openRecents(deniedPage);
        await settleAccess(deniedPage, 0, rows, status);
        await deniedPage.evaluate(() => new Promise(resolve => setTimeout(resolve, 50)));
        assert.equal(await recentsButtons(deniedPage), 0, 'no Recents after ' + label);
        assert.equal(await deniedPage.locator('#us-tb-bookmarks-bar').isVisible(), true, 'the bookmarks bar still shows');
        assert.deepEqual(deniedPage.errors, []);
      } finally { await deniedPage.close(); }
    }
    console.log('PASS: no roles, other roles and a refused read all leave Recents out, and the bar stays.');

    // Purge System Cache runs the About iMIS postback without leaving the page.
    const actionPage = await fixture(browser);
    try {
      await actionPage.evaluate(() => {
        window.aboutRequests = [];
        const bookmarksFetch = window.fetch;
        const aboutPage = keys => '<html><body><form method="post" action="/iMIS/Setup/AboutImis.aspx?">' +
          '<input type="hidden" name="__EVENTTARGET" value=""><input type="hidden" name="__VIEWSTATE" value="state">' +
          '<input type="hidden" name="__RequestVerificationToken" value="page-token">' +
          '<span id="ctl01_TemplateBody_CacheCountValue">' + keys + '</span>' +
          '<input type="button" name="ctl01$TemplateBody$PurgeAllCacheButton" value="Purge System Cache">' +
          '</form></body></html>';
        window.fetch = (url, options = {}) => {
          if (!String(url).includes('AboutImis.aspx')) return bookmarksFetch(url, options);
          aboutRequests.push({ url: String(url), method: options.method || 'GET', body: options.body ? String(options.body) : '' });
          return Promise.resolve(new Response(aboutPage(options.method === 'POST' ? 16 : 480), { status: 200 }));
        };
      });
      await settleRead(actionPage, 0, []);
      await ready(actionPage);
      await actionPage.locator('#us-tb-palette-query').fill('panel sources');
      assert.match(await actionPage.locator('.us-destination').first().getAttribute('href'), /\/iParts\/common\/PanelEditor\/PanelSources\.aspx$/);
      await actionPage.locator('#us-tb-palette-query').fill('purge cache');
      const purge = actionPage.locator('[data-palette-route="settings.purge-system-cache"] .us-destination');
      assert.match(await purge.textContent(), /Settings · runs here/);
      await purge.click();
      await actionPage.waitForFunction(() => document.getElementById('us-tb-toast').textContent.includes('purged'));
      assert.equal(await actionPage.locator('#us-tb-toast').textContent(), '480 Cached keys purged');
      assert.equal(await actionPage.locator('#us-tb-palette').evaluate(node => node.open), false, 'the palette closes');
      const fromPalette = await actionPage.evaluate(() => {
        const toastBox = document.getElementById('us-tb-toast').getBoundingClientRect();
        const goTo = document.querySelector('[data-open="palette"]').getBoundingClientRect();
        const node = document.getElementById('us-tb-toast');
        return { anchored: node.classList.contains('is-anchored'), state: node.dataset.state, tick: !!node.querySelector('.ti-circle-check'), below: toastBox.top >= goTo.bottom };
      });
      assert.deepEqual(fromPalette, { anchored: true, state: 'done', tick: true, below: true }, 'run from the palette, the toast sits under Go to… with a tick');
      const sent = await actionPage.evaluate(() => aboutRequests);
      assert.deepEqual(sent.map(request => request.method), ['GET', 'POST']);
      assert.equal(sent[0].url, 'https://fixture.test/iMIS/Setup/AboutImis.aspx');
      const fields = new URLSearchParams(sent[1].body);
      assert.equal(fields.get('__EVENTTARGET'), 'ctl01$TemplateBody$PurgeAllCacheButton');
      assert.equal(fields.get('__VIEWSTATE'), 'state');
      assert.equal(fields.get('__RequestVerificationToken'), 'page-token');
      assert.equal(fields.has('ctl01$TemplateBody$PurgeAllCacheButton'), false, 'the button itself is not posted');
      assert.equal(actionPage.url(), 'about:blank', 'the page stays where it is');

      // The same entry as a bookmark: its pin spins while it runs, then settles.
      await actionPage.locator('[data-open="palette"]').click();
      await actionPage.locator('#us-tb-palette-query').fill('purge cache');
      await actionPage.locator(star('settings.purge-system-cache')).click();
      await actionPage.keyboard.press('Escape');
      await actionPage.evaluate(() => { document.getElementById('us-tb-toast').textContent = ''; });
      await actionPage.locator('#us-tb-bookmarks .us-pin').first().click();
      await actionPage.waitForFunction(() => document.getElementById('us-tb-toast').textContent === '480 Cached keys purged');
      assert.equal(await actionPage.locator('.us-pin.is-busy').count(), 0, 'the pin is no longer busy');
      assert.equal(await actionPage.locator('#us-tb-bookmarks .us-pin .us-pin-tick').count(), 1, 'the pin shows a tick');
      const underPin = await actionPage.evaluate(() => {
        const toastBox = document.getElementById('us-tb-toast').getBoundingClientRect();
        const pin = document.querySelector('#us-tb-bookmarks .us-pin').getBoundingClientRect();
        return toastBox.top >= pin.bottom && toastBox.left <= pin.right && toastBox.right >= pin.left;
      });
      assert(underPin, 'the toast sits under the pin clicked');
      await actionPage.waitForFunction(() => !document.querySelector('.us-pin-tick'), null, { timeout: 4000 });
      // The fixture loads no icon font, so check the icon is shown rather than its size.
      assert.notEqual(await actionPage.locator('#us-tb-bookmarks .us-pin .ti-database-x').evaluate(node => getComputedStyle(node).display), 'none', 'then its icon comes back');
      assert.equal(await actionPage.evaluate(() => aboutRequests.length), 4);
      assert.equal(actionPage.url(), 'about:blank');
      assert.deepEqual(actionPage.errors, []);
      console.log('PASS: Panel Sources is listed, and Purge System Cache posts the About iMIS button back and toasts the keys purged.');
    } finally { await actionPage.close(); }

    // The site's own navigation, read from a stand-in for the Telerik tree iMIS
    // registers for Alt+S. It is registered empty and fills in later, as on a site.
    const navPage = await fixture(browser);
    try {
      await navPage.evaluate(() => {
        const collection = nodes => ({ get_count: () => nodes.length, getNode: index => nodes[index] });
        const node = (text, url, children = [], extra = {}) => ({
          get_enabled: () => extra.enabled !== false,
          get_visible: () => extra.visible !== false,
          get_textElement: () => ({ innerText: text }),
          get_nodes: () => collection(children),
          get_navigateUrl: () => url,
          get_target: () => extra.target || ''
        });
        const top = [];
        window.Asi = { NavSearch: { Controls: [{ get_nodes: () => collection(top) }] } };
        window.fillSiteNav = () => top.push(
          node('Home', 'https://fixture.test/Home.aspx?hkey=AAAA0000-0000-0000-0000-000000000001'),
          node('Case Management', 'javascript:;', [
            node('Find Cases', 'https://fixture.test/Cases/Find.aspx?hkey=aaaa0000-0000-0000-0000-000000000002'),
            node('Case search', 'https://fixture.test/cases/find.aspx?hkey=aaaa0000-0000-0000-0000-000000000003'),
            node('Hidden page', 'https://fixture.test/Hidden.aspx?hkey=aaaa0000-0000-0000-0000-000000000004', [], { visible: false })
          ]),
          node('Organising', 'javascript:;', [
            node('Union groups', 'https://fixture.test/iCore/Groups/Find_Groups.aspx?hkey=aaaa0000-0000-0000-0000-000000000005')
          ]),
          node('Help', 'javascript:;', [
            node('ASI Support', 'https://support.example.test/', [], { target: '_blank' }),
            node('Learning Hub', 'https://learning.example.test/', [], { target: '_blank' })
          ])
        );
      });
      await settleRead(navPage, 0, []);
      await ready(navPage);
      await navPage.evaluate(() => fillSiteNav());
      await navPage.waitForFunction(() => UnionSuiteTaskbarBookmarks.getSiteNavigation().length > 0);

      const site = await navPage.evaluate(() => UnionSuiteTaskbarBookmarks.getSiteNavigation()
        .map(route => [route.id, route.name, route.category, route.newTab]));
      assert.deepEqual(site, [
        ['sitenav.aaaa0000-0000-0000-0000-000000000001', 'Home', 'Site navigation', false],
        ['sitenav.aaaa0000-0000-0000-0000-000000000002', 'Find Cases', 'Case Management', false],
        ['sitenav.support.example.test/', 'ASI Support', 'Help', true],
        ['sitenav.learning.example.test/', 'Learning Hub', 'Help', true]
      ], 'hidden items and pages the catalogue lists are left out; the same page twice is one entry; two outside sites stay two');

      // The palette (open since the fixture) groups them, and the catalogue
      // keeps a page they share.
      await navPage.waitForFunction(() => [...document.querySelectorAll('.us-palette-group')].some(node => node.textContent === 'Site navigation'));
      const headings = await navPage.locator('.us-palette-group').allTextContents();
      assert.deepEqual(headings, ['Quick links', 'Site navigation'], 'Quick links first, then the site\'s own pages');
      await navPage.locator('#us-tb-palette-query').fill('union groups');
      const groups = await navPage.locator('.us-destination').allTextContents();
      assert.deepEqual(groups.filter(text => /Groups/.test(text)).length, 1, 'one row for the shared page');
      assert.equal(await navPage.locator('[data-palette-route="community.groups"]').count(), 1,
        'the site\'s own name for a catalogue page finds the catalogue entry');
      await navPage.locator('#us-tb-palette-query').fill('case search');
      assert.equal(await navPage.locator('[data-palette-route="sitenav.aaaa0000-0000-0000-0000-000000000002"]').count(), 1,
        'the second menu item for a page finds the first');
      await navPage.locator('#us-tb-palette-query').fill('learning hub');
      assert.equal(await navPage.locator('.us-destination').first().getAttribute('target'), '_blank');

      // A site page can be bookmarked like any destination.
      await navPage.locator('#us-tb-palette-query').fill('find cases');
      await navPage.locator(star('sitenav.aaaa0000-0000-0000-0000-000000000002')).click();
      const sent = await writes(navPage, 1);
      assert.deepEqual(savedIds(sent[0]), ['sitenav.aaaa0000-0000-0000-0000-000000000002']);
      assert.deepEqual(await navPage.locator('#us-tb-bookmarks .us-pin').allTextContents(), ['Find Cases']);
      assert.deepEqual(navPage.errors, []);
      console.log('PASS: site navigation is listed once it loads, grouped, merged with the catalogue and bookmarkable.');
    } finally { await navPage.close(); }

    // Up to fifteen bookmarks in the header strip where it has room; the first
    // five always, a separator before the sixth, the rest hidden when short.
    const stripPage = await fixture(browser);
    try {
      const ids = await stripPage.evaluate(() => UnionSuiteTaskbarBookmarks.destinations.slice(0, 17).map(route => route.id));
      await settleRead(stripPage, 0, ids);
      await ready(stripPage);
      await stripPage.keyboard.press('Escape');
      const strip = async width => {
        await stripPage.setViewportSize({ width, height: 800 });
        await stripPage.waitForTimeout(150);
        return stripPage.evaluate(() => {
          const pins = [...document.querySelectorAll('#us-tb-bookmarks .us-pin')];
          const shown = pins.filter(pin => getComputedStyle(pin).visibility !== 'hidden');
          const top = pins[0].getBoundingClientRect().top;
          return {
            pins: pins.length,
            shown: shown.length,
            oneLine: shown.every(pin => pin.getBoundingClientRect().top === top),
            hiddenAreHidden: pins.filter(pin => pin.classList.contains('is-overflow')).every(pin => getComputedStyle(pin).visibility === 'hidden'),
            separator: pins.findIndex(pin => pin.classList.contains('us-pin--after-group')),
            bar: document.querySelectorAll('#us-tb-bookmarks-bar .us-pin').length
          };
        });
      };
      const wide = await strip(1800);
      assert.deepEqual(wide, { pins: 15, shown: 15, oneLine: true, hiddenAreHidden: true, separator: 5, bar: 17 }, 'fifteen at most, all shown when there is room');
      const narrow = await strip(700);
      assert(narrow.shown >= 5 && narrow.shown < 15, 'a short row shows the first five and what else fits: ' + narrow.shown);
      assert.equal(narrow.oneLine && narrow.hiddenAreHidden, true, 'the rest are hidden, not wrapped into view');
      assert.equal(narrow.bar, 17, 'the bookmarks bar still holds every bookmark');
      assert.deepEqual(stripPage.errors, []);
      console.log('PASS: the header strip holds up to fifteen bookmarks, five always, and hides what does not fit (' + narrow.shown + ' at 700px).');
    } finally { await stripPage.close(); }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
