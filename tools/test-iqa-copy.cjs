// Report Copy control (US-IQA-COPY): the heading icon, its menu and note,
// what Table and CSV put on the clipboard, the copied tick, flash and
// message, the per-report classes and the site option in Config.js.
// The page is the whole theme script and stylesheet around native report
// markup, with the extra div an iPart CSS class adds.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('../.tmp-iqa-integration/node_modules/playwright');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

function report(id, classes, rows, options = {}) {
  // A native pager with an item count, or one with page links and no count.
  const pager = options.total
    ? '<tr class="rgPager"><td colspan="7"><div class="rgWrap rgInfoPart"><strong>' + options.total + '</strong> items in <strong>5</strong> pages</div></td></tr>'
    : options.pages
      ? '<tr class="rgPager"><td colspan="7"><div class="rgWrap rgNumPart"><a class="rgCurrentPage" href="javascript:void(0)"><span>1</span></a><a href="javascript:void(0)"><span>2</span></a></div></td></tr>'
      : '';
  return '<div class="ContentItemContainer"><div class="' + classes + '"><div class="panel">' +
    '<div class="panel-heading"><h2 class="panel-title">' + id + '</h2></div>' +
    '<div class="panel-body"><div id="' + id + '_ContentPanel"><div id="' + id + '_ListerPanel">' +
    '<div id="' + id + '_Grid" data-gridid="' + id + '_Grid"><div id="' + id + '_Grid_GridPanel1">' +
    '<div class="RadGrid" id="' + id + '_Rad"><table class="rgMasterTable" id="' + id + '_Table">' +
    '<colgroup><col><col><col><col><col><col style="display:none"><col></colgroup>' +
    '<thead>' + pager + '<tr>' +
      '<th class="rgHeader rgExpandCol">Expand</th>' +
      '<th class="rgHeader"><a href="javascript:void(0)">ID</a></th>' +
      '<th class="rgHeader"><a href="javascript:void(0)">Full Name</a></th>' +
      '<th class="rgHeader">Mobile</th>' +
      '<th class="rgHeader">Note</th>' +
      '<th class="rgHeader" style="display:none">Hidden</th>' +
      '<th class="rgHeader">Actions</th>' +
    '</tr></thead><tbody>' + rows.map((row, index) =>
      '<tr class="' + (index % 2 ? 'rgAltRow' : 'rgRow') + '">' +
        '<td class="rgExpandCol"><input type="button" class="rgExpand" value=" "></td>' +
        '<td><a href="https://example.test/Party.aspx?ID=' + row[0] + '">' + row[0] + '</a></td>' +
        '<td>' + row[1] + '</td><td>' + row[2] + '</td><td>' + row[3] + '</td>' +
        '<td style="display:none">secret</td>' +
        // Row actions: a button on one row, an icon link on the next.
        '<td>' + (index % 2 ? '<a href="https://example.test/edit"><i class="ti ti-pencil"></i></a>' : '<button type="button">Edit</button>') + '</td>' +
      '</tr>').join('') +
    '</tbody></table></div></div></div></div></div></div></div></div></div>';
}

const people = [
  ['103846', 'Test One', '0400123456', '=1+1'],
  ['103848', 'Test, Two', '&nbsp;', 'Said "hello"'],
  ['103849', 'Test Three', '+61 400 111 222', '-25.00'],
  ['103850', 'Test Four', '', '+SUM(A1:A2)']
];

const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><style>' +
  (read('Theme/UnionSuite-Guides/usage/vendor/10-UltraWaveResponsive.css') + '\n' + read('Theme/UnionSuite/99-Orion.css'))
    .replace(/@import\s+[^;]+;/g, '').replace(/@font-face\s*\{[^}]*\}/g, '') + '\n' +
  read('Theme/UnionSuite/zUnionSuite.css') + '</style></head><body><form>' +
  report('Paged', 'us-report', people, { total: 92 }) +
  report('Whole', 'us-report', people.slice(0, 1)) +
  report('Off', 'us-report us-report-no-copy', people) +
  report('CsvOnly', 'us-report us-report-copy-csv', people) +
  report('Empty', 'us-report', []) +
  report('Uncounted', 'us-report', people, { pages: true }) +
  '</form><script>window.copied = [];' +
  // Records what each copy put on the clipboard (the fallback's copy event).
  'window.addEventListener("copy", event => window.copied.push({ text: event.clipboardData.getData("text/plain"), html: event.clipboardData.getData("text/html") }));' +
  '</script><script>' + read('Theme/UnionSuite/zUnionSuite.js') + '</script></body></html>';

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.abort());
    await page.setContent(html);

    const control = id => page.locator('#' + id + '_Table').locator('xpath=ancestor::div[contains(@class,"us-report")][1]').locator('.us-iqa-copy');
    const paged = control('Paged');
    await paged.waitFor();

    // Where it appears: on by default, off by class, off with no rows.
    assert.equal(await control('Whole').count(), 1);
    assert.equal(await control('Off').count(), 0, 'us-report-no-copy removes the control');
    assert.equal(await control('Empty').count(), 0, 'A report with no rows has no control');
    assert.deepEqual(await control('CsvOnly').locator('[data-us-iqa-copy]').evaluateAll(items => items.map(item => item.getAttribute('data-us-iqa-copy'))), ['csv']);
    assert.deepEqual(await paged.locator('[data-us-iqa-copy]').evaluateAll(items => items.map(item => item.getAttribute('data-us-iqa-copy'))), ['table', 'csv']);

    // The tick is laid over the copy icon at the button's centre.
    const centres = await paged.locator('.us-iqa-copy__toggle').evaluate(button => [button, ...button.querySelectorAll('svg')].map(node => {
      const box = node.getBoundingClientRect();
      return [Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)];
    }));
    assert.deepEqual(centres[1], centres[0]);
    assert.deepEqual(centres[2], centres[0]);

    // The menu: closed until asked for, with the note worked out as it opens.
    const toggle = paged.locator('.us-iqa-copy__toggle'), menu = paged.locator('.us-iqa-copy__menu');
    assert.equal(await menu.isVisible(), false);
    await toggle.click();
    await menu.waitFor({ state: 'visible' });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(await paged.locator('.us-iqa-copy__note').textContent(), 'Copy 4 of 92 records');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-us-iqa-copy')), 'table');
    await page.waitForTimeout(250);
    await page.screenshot({ path: '.tmp-iqa-integration/iqa-copy-menu.png', clip: { x: 0, y: 0, width: 1200, height: 330 } });
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-us-iqa-copy')), 'csv');
    await page.keyboard.press('Escape');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('us-iqa-copy__toggle')), true);

    // CSV: headers, data columns only, quoting, and formulas kept as text while
    // phone numbers and negative amounts are left as they are.
    await toggle.click();
    await paged.locator('[data-us-iqa-copy="csv"]').click();
    await page.waitForFunction(() => window.copied.length === 1);
    assert.equal(await page.evaluate(() => window.copied[0].text), [
      'ID,Full Name,Mobile,Note',
      "103846,Test One,0400123456,'=1+1",
      '103848,"Test, Two",,"Said ""hello"""',
      '103849,Test Three,+61 400 111 222,-25.00',
      "103850,Test Four,,'+SUM(A1:A2)"
    ].join('\r\n'));
    assert.equal(await page.evaluate(() => window.copied[0].html), '');

    // The copied feedback: tick, message, and a flash on the copied cells only.
    assert.equal(await toggle.getAttribute('data-us-copied'), '');
    assert.equal(await paged.locator('.us-iqa-copy__status').textContent(), 'Copied 4 records');
    await page.waitForTimeout(300);
    await page.screenshot({ path: '.tmp-iqa-integration/iqa-copy-copied.png', clip: { x: 0, y: 0, width: 1200, height: 330 } });
    const table = page.locator('#Paged_Table');
    assert.equal(await table.locator('th.us-iqa-copy-flash').count(), 4);
    assert.equal(await table.locator('td.us-iqa-copy-flash').count(), 16);
    assert.equal(await table.locator('.rgExpandCol.us-iqa-copy-flash, .rgPager .us-iqa-copy-flash').count(), 0);
    assert.equal(await page.locator('#Whole_Table .us-iqa-copy-flash').count(), 0);

    // A second copy while the tick shows draws it again and restarts the flash,
    // and the first copy's timer does not end the second flash early.
    await page.waitForTimeout(900);
    await toggle.click();
    await paged.locator('[data-us-iqa-copy="table"]').click();
    await page.waitForFunction(() => window.copied.length === 2);
    const redrawn = await paged.locator('.us-iqa-copy__tick path').evaluate(stroke => parseFloat(getComputedStyle(stroke).strokeDashoffset));
    assert(redrawn > .5, 'The tick starts drawing again (offset ' + redrawn + ')');
    await page.waitForTimeout(1000);
    assert.equal(await table.locator('td.us-iqa-copy-flash').count(), 16, 'The second flash outlives the first copy\'s timer');
    assert.equal(await toggle.getAttribute('data-us-copied'), '');

    // Table: an HTML table with links, text-formatted numbers and a tab-separated fallback.
    const second = await page.evaluate(() => window.copied[1]);
    assert.equal(second.text.split('\r\n')[0], 'ID\tFull Name\tMobile\tNote');
    assert.match(second.html, /^<table /);
    assert.match(second.html, /<a href="https:\/\/example\.test\/Party\.aspx\?ID=103846">103846<\/a>/);
    assert.match(second.html, /<td style="mso-number-format:'\\@'">0400123456<\/td>/);
    assert.match(second.html, /<td>Said &quot;hello&quot;<\/td>/);
    assert.doesNotMatch(second.html, /secret|Edit|Expand/);

    // Everything clears 1600ms after the last copy.
    await page.waitForTimeout(900);
    assert.equal(await page.locator('.us-iqa-copy-flash').count(), 0);
    assert.equal(await toggle.getAttribute('data-us-copied'), null);
    assert.equal(await paged.locator('.us-iqa-copy__status').textContent(), '');

    // One clicked row is not a selection; several are.
    await table.locator('tbody tr').first().evaluate(row => row.classList.add('rgSelectedRow'));
    assert.equal(await page.evaluate(() => UnionSuiteIqaCopy.read(document.querySelector('#Paged_Table').closest('.us-report')).rows), 4);
    await table.locator('tbody tr').nth(2).evaluate(row => row.classList.add('rgSelectedRow'));
    await toggle.click();
    assert.equal(await paged.locator('.us-iqa-copy__note').textContent(), 'Copy 2 selected records');
    await page.keyboard.press('Escape');

    // A report showing every record says so.
    await control('Whole').locator('.us-iqa-copy__toggle').click();
    assert.equal(await control('Whole').locator('.us-iqa-copy__note').textContent(), 'Copy 1 record');
    await page.keyboard.press('Escape');

    // A pager with more pages but no item count still says the copy is partial.
    await control('Uncounted').locator('.us-iqa-copy__toggle').click();
    assert.equal(await control('Uncounted').locator('.us-iqa-copy__note').textContent(), 'Copy 4 records on this page');
    await page.keyboard.press('Escape');

    // Site option: off by default leaves only the reports that ask for Copy.
    await page.evaluate(() => { window.UnionSuiteIqaCopyConfig = { enabled: false }; UnionSuiteIqaFilters.refresh(); });
    await paged.waitFor({ state: 'detached' });
    assert.equal(await control('Whole').count(), 0);
    assert.equal(await control('CsvOnly').count(), 1, 'A format class still turns Copy on');
    await page.evaluate(() => { document.querySelector('#Whole_Table').closest('.us-report').classList.add('us-report-copy'); UnionSuiteIqaFilters.refresh(); });
    await control('Whole').waitFor();

    // Site option: a format switched off leaves the menu.
    await page.evaluate(() => { window.UnionSuiteIqaCopyConfig = { enabled: true, csv: false }; UnionSuiteIqaFilters.refresh(); });
    await paged.waitFor();
    assert.deepEqual(await paged.locator('[data-us-iqa-copy]').evaluateAll(items => items.map(item => item.getAttribute('data-us-iqa-copy'))), ['table']);
    assert.equal(await control('Off').count(), 0);

    // Touch-sized menu rows on a narrow window.
    await page.setViewportSize({ width: 600, height: 900 });
    await paged.locator('.us-iqa-copy__toggle').click();
    assert((await paged.locator('[data-us-iqa-copy="table"]').boundingBox()).height >= 44);

    assert.deepEqual(errors, []);
    console.log('Passed: placement and classes, centred icons, menu note and keys, CSV and Table contents, tick redraw, flash on copied cells, timing, selection, site option and touch size.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
