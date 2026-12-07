# Agreement page (Manage Agreement)

Status: WIP, started 2 October 2026. Not yet approved.

## Problem

The Manage Agreement test page in iMIS (`/Agreements_ManageAgreement`) was
built before the UnionSuite theme. It carries its own palette, card and
banner CSS, a custom right-hand accordion with tab panels and scroll spy,
and about 1,600 lines of JavaScript delivered through two IQA iParts
(`ciIQACSS`, `ciIQAJS`). The list content is rendered into hidden
`RawTemplate` iParts and cloned into place by script.

This folder rebuilds the page from the shared theme (the contact page v2/v3
playbook). The existing IQAs stay as they are; only the Query Template HTML,
iPart settings and page layout change (owner, 2 October 2026).

Sources: the original mock-up is `prototypes/Agreement Management/` (v1);
the live page HTML and JS were supplied by the owner on 2 October 2026.

## Preview

Start the `static-node` configuration in `.claude/launch.json` (port 8778),
then open:

```text
http://localhost:8778/prototypes/wip/agreement-page/index.html
```

The page needs the server: the sample rows are rendered by fetching the real
author templates in `templates/` and filling their `{#query.Field}` tokens.
A template that references a field the sample row lacks fails loudly, as a
reminder that the IQA must select every referenced field.

Toolbar (prototype only):

| Control | Effect |
| --- | --- |
| Saves: succeed / fail | Makes the offline CloudToolz endpoints answer 500, to show task, milestone and attachment save failures. |
| Mode: light / dark | The theme's own `UnionSuiteAppearance.toggle()`. |

Fixtures: CloudToolz, ZenTokens and the tag IQA are answered offline by
`agreement-page.js`. The native popup is replaced by a toast naming the page
it would open; its close callback runs, so the in-place refresh is exercised.
"Today" is pinned to 2 October 2026 for past and upcoming meetings.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page composition with native iMIS wrapper fixtures. Links the real theme CSS/JS, `ActionDefinitions.js` and client `Actions.js`, then the candidates. Each iPart's settings (type, CSS class, template) are in the comment above it. Coverage and Terms & Schedule match the live page (owner, 9 October 2026): Coverage is a section switcher (Summary: the Coverage Trackers counts and the rule groups; Members and Organisations: the covered records reports, sample columns), and Terms & Schedule is the terms then the scheduled increases as expandable groups with the totals strip (increases-compare.html option 4; the Add scheduled increase form and the summary Query Menu are gone). The fixture holds the live terms, increases, rules and counts. |
| `index-v2.html` | Layout v2 for comparison (3 October 2026): four tabs, each answering one question. Overview (Summary first, full width: the status alert and key details from the Agreement Summary IQA; then Tasks, Milestones, Meetings, Key dates, Contacts), Details (Agreement details and Resolution, which has no alert; Coverage), Activity (Notes, Attachments, Reports), Terms & Schedule (Terms, Scheduled increases with an Add increase heading button in place of the form; popup URL is a placeholder). Same templates, fixtures and candidates. Generated once from `index.html`, not kept in sync. The toolbar links the two layouts. |
| `templates/` | Author Query Template HTML, one per list, with the iPart settings and field list in its header comment. Field aliases are the ones in the current live templates. |
| `Tasks-IQA-Build.md` | Build notes for the Tasks IQA (7 December 2026): the case Tasks IQA's columns for an agreement, what the live IQA has today, and the quick add flow `/ca/quick-add/task` (built by `flows/build-flows.cjs`). Tasks are the first of the sections shared with the case page to work as the case's (owner, 7 December 2026: "the positioning doesn't need to match, but each shared section's functionality does"; one section at a time): Add task is a composer in the panel (`agreements.add-task` in ActionDefinitions.js), the banner's Add task is `agreements.add-task-form`, and the fixture answers `/ca/quick-add/task` and a read of the page, so the new row slides in. Meetings are the second (7 December 2026): Add meeting is a composer (`agreements.add-meeting`, `/ca/quick-add/meeting`, built by `flows/build-flows.cjs`; it needs a `Title` column on `i4u_UT_CA_Meetings`, which the form's flow does not write), the banner's is `agreements.add-meeting-form`, and the Meetings template shows `MeetingTitle` as the case's does. Still to do, in turn: notes, attachments, the timeline, the note and task form. |
| `Field-Groups-IQA-Build.md` | Build notes for the Agreement details, Key dates and Resolution IQAs (B2): sources, filter, aliases and expressions. |
| `build-embed.cjs` → `agreement-page-embed.html` | One HTML block (214 KB) with the candidate CSS and JS, for a Content HTML iPart at the top of the live page while the candidates are under test. Generated: rebuild with `node prototypes/wip/agreement-page/build-embed.cjs` after changing any candidate file (`--check` reports a stale copy). Its first script must run before the theme's task code; `UnionSuiteAgreementEmbed.status()` in the console reports it. |
| `agreement-actions.candidate.js` | Agreement actions (`us-action-agreements-*`) replacing the `CA_*` launchers, the shared CloudToolz call and the agreement task saver. Target: `Theme/UnionSuite/Scripts/ActionDefinitions.js`. |
| `theme-candidate-task-rows.js` | Candidate `US-TASK-ROWS` 1.1: pluggable task savers and an exported completion effect. Generated by `build-task-rows-candidate.cjs` from the theme block; do not edit by hand. |
| `theme-candidate.css` / `theme-candidate.js` | Proposed components: milestones, meetings, attachments, read-only fields and small template details. Each section names its target in the theme. |
| `agreement-page.css` / `agreement-page.js` | Prototype layout, offline fixtures, CCO tab simulation and toolbar. Never installed. |
| `terms-compare.html` | Terms layout comparison (decision 11, decided: option 7, now in the theme as `US-TERMS`): seven options on one sample, with panel width, sample size and dark mode controls. Options 3 to 6 use `terms-layouts.candidate.css` / `.js` and `templates/Agreement-Terms-Rows-Query-Template.html`; option 2 uses the superseded `Agreement-Terms-Cards-Query-Template.html`. Kept for reference until the owner retires it. |
| `term-delete-compare.html` | Deleting a term: what the row does on its way out (owner, 6 October 2026: "sucked into the bin, but have some fun with it"; decided the same day: option 5, the word vacuum, now in the theme as `US-TERM-DELETE` and played by `agreements.delete-term`). Five options on the current terms template, each with its own panel: 1 fold away (the theme's usual motion, the baseline), 2 black hole (spirals into a swirl behind the bin), 3 crumple and toss (a paper ball arcs into the bin), 4 shredder (strips fall into a rattling bin), 5 word vacuum (words fly into the bin, nearest first). Speed control (×3, ×6) and a reduced-motion override. Code: `term-delete-motion.candidate.js` / `.css` (`UnionSuiteTermDelete.play(section, bin, style)`). Once one is chosen, `agreements.delete-term` plays it after `/ca/quick-delete-term` succeeds and before the list refreshes; reduced motion removes the row at once. Serve the project root. |
| `increases-compare.html` | Scheduled increases layout comparison (decision 12, decided: option 4, now in the theme as `US-INCREASES`): v0.1 rebuilt, then four options on one sample (or a small one, or the live v0.1 test data), with panel width, measure cap, compounding and dark mode controls. Options 2 to 5 use `increases-layouts.candidate.css` / `.js`, `templates/Agreement-Increases-Rows-Query-Template.html` and, for option 2's summary, `templates/Agreement-Increases-Summary-Query-Template.html`. |
| `Increases-IQA-Build.md` | Build notes for the scheduled increases IQAs (decision 12): what v0.1's three IQAs and `i4u_UT_CA_Schedule` hold, and the proposed rows and summary IQAs. |
| `communications-compare.html` | Communications panel for the Activity tab (decision 13, decided 4 October 2026): the contact page's activity feed and card, one card per send, group sends with a summary bar and recipient list, member sends with the bar only, email and SMS; the contact's email IQAs as they are below for reference, which loads `US-ACTIVITY-EVENTS` from `../contact-page-v3/theme-candidate.js` / `.css` (read between its markers). Uses `communications.candidate.css` / `.js`. |
| `popup-forms.html` | Mock-ups for the shared Zidebar Add Note form (`/_i4u_/Core/Zidebar/Add-Note-New.aspx`, owner, 19 October 2026), one per `Type`: Add note, Add task, Add attachment (`?type=note|task|attachmentonly`), at 800px or phone width, light or dark. Field order and the attachment placement are recommendations with the reasons beside each form; the "To confirm" notes list open questions. Milestone waits on its field list. Superseded on 19 October 2026: Add note is built (`templates/Add-Note-Form-Content-HTML.html`), the other types are in `popup-types.html`. |
| `popup-types.html` | The four popup forms side by side, mocked up in the built form's own markup and styles (read from the embed at load), 19 October 2026: Add note (`Type=note`, the default tab: mirrors the built form for comparison), Add task (`Type=task`; carried forward as one form for personal, case and agreement tasks, adding and editing, in `../task-form/`: its own task-first form, owner 19 October 2026 "good UX over reusability": one-line task with the High priority flag beside it, optional details, Assign to | Due date (optional), task tags only when the task tag list has values, Save and add another; the owner chose it on 19 October 2026, and the note-layout version is gone), Add milestone (`Type=milestone`: proposed fields, as no list exists: name, description, status pills Not Complete / In Progress / Complete, position in the stage order, attachments) and Add attachment (`Type=attachmentonly`: files first and required, file tags, description, access; no note tags or subtags, owner 19 October 2026). `?type=` and light/dark; reasons and open questions beside each. Not yet reviewed. |
| `priority-compare.html` | How the Add note form marks High priority (owner, 19 October 2026): 1 quieter (filled flag, red words), 2 rail (a red rail down the follow-up group's left edge, a tinted border, the filled flag), 3 louder (the rail plus a red wash). Decided the same day: option 2, plus the task list's High Priority badge (`us-badge us-badge--danger`) at the end of the Note label row; both built into `templates/Add-Note-Form-Content-HTML.html`, showing while Follow up and High priority are both on. |
| `recipients-compare.html` | Who the email goes to: five options for the alert at the top of the send page (owner, 5 October 2026). Samples for the SBU filter, the whole agreement, one contact, no match, a failed load and after the send. Decided (owner, 5 October 2026): option 4, counts and table, with the table capped at 260px and scrolling under a fixed header, and "Will receive" as quiet text so only problems carry a red badge; built into the theme as `US-SEND-RECIPIENTS` (zUnionSuite.css / .js, usage guide 06h); the page holds only `<div class="us-send-recipients"></div>` (`templates/Send-Email-Recipients-Content-HTML.html`). |
| `coverage-compare.html` | Coverage rules comparison for the Details tab (decision 15, decided 4 October 2026: option 2, now in the theme; the page loads the theme alone and keeps option 1, the current grid, beside it; options 3 and 4 retired): the current grid, then rule groups, sentences and a grouped table on one template, `templates/Agreement-Coverage-Rules-Query-Template.html`, with `coverage.candidate.css` / `.js`; the covered records (the existing IQA) once at the end. |
| `changelog-compare.html` | Change history panel comparison for the Activity tab (decision 14, decided 4 October 2026: option 8): eight views from one sample. Options 2, 4, 5 and 8 use `changelog.candidate.css` / `.js` and `templates/Agreement-Changelog-Query-Template.html`. Options 6 (change-first timeline) and 7 (browse and inspect) use the comparison-only `changelog-explorations.css` / `.js`; these are research views, not installable components or author templates. |
| `milestones-compare.html` | Milestones (decision 16, decided 7 October 2026: option 6, now in the theme as `US-MILESTONES` 2.0 and `US-MILESTONE-ORDER`; option 7 planned). Shows option 6 from the theme alone, through `templates/Agreement-Milestones-Query-Template.html`, and option 7, tasks linked to each stage, from the theme plus `milestone-tasks.candidate.css` / `.js` through `templates/Agreement-Milestones-Tasks-Query-Template.html` (`us-milestones--tasks`). Options 1 to 5 were retired from the page; decision 16 records them, and their candidate files and templates are archived in `archive/agreement-page-milestones/`. Panel width, failing saves and dark mode controls. Serve the project root. |

Run `node prototypes/wip/agreement-page/build-task-rows-candidate.cjs --check`
to confirm the task-rows candidate still matches the theme block.

## Old page → theme

| Old element | Theme replacement |
| --- | --- |
| `#banner` (two iParts: Banner primary + Banner secondary), status pill, meta row, scroll-collapse JS | Theme banner in the v1 two-row layout (`us-banner__surface--rows`, candidate A6), iPart class `us-banner us-banner-collapsible`: `templates/Agreement-Banner-Query-Template.html`. The top row (ID, name, status, Actions) is the Query Template on the unchanged Banner primary IQA and stays when the banner condenses. The second row (description and facts) loads from a client-editable details IQA (`US-BANNER-FACTS`). The status sets the pill and left rail tone. |
| Actions dropdown (`toggleActions`, `CA_*PopupFn`) | `us-actions` menu; every item is a registered action. |
| Right sidebar accordion, `.tab-panel`, `accOpen`, scroll spy, `sessionStorage` | Native CCO, Tab display style **Vertical right**, iPart class `us-cco-sticky-tabs us-cco-rail` (the current theme rail, unchanged). Tabs switch in place (`US-CCO-SWITCH`). |
| Section anchor iParts (`ciCoverageAnchor`, `ciTermsAnchor`, `ciIncreaseAnchor`, `ciIncreaseReportsAnchor`, `ciReportsAnchor1`) and `.card` WebPartZones | Gone. Each iPart uses its own native title; panel title icons use `[[icon]]`. |
| "+ Add …" header buttons with `onclick` | Heading buttons placed by the add action's class in the iPart CSS class field. |
| Agreement Details, Key Dates, Resolution (`RawData` + `render*` JS) | Single-record Query Templates whose fields come from a client-editable IQA's column names (B2, `templates/Agreement-Field-Groups-Query-Template.html`), rendered as `us-fields` (A4). See open decision 2. |
| Tasks (`CA_reloadList`, `toggleTask`, confetti, progress bar, show completed) | Theme task rows (`us-task us-task--detail`) in the compact two-line layout of the original (T3), `us-query-search us-task-completed-filter us-task-progress us-list-scroll` (count in the heading, T4; search stays behind the theme's magnifier button, owner 2 October 2026), an eye button per row, and the theme's completion effect. Saves go to CloudToolz through the candidate task saver. Owner, 2 October 2026: the original layout reads better than the themed rows. |
| Milestones (node rail, Milestone Log, `CA_setMilestoneStatus`, confetti) | `us-milestones` (candidate A1): rail built from the rows, status select, theme completion effect, completed filter. |
| Contacts (`contact-card`, `filterContacts`, suggestions, `CA_syncContactCards`) | Theme `us-contact` cards with `us-query-search`; refresh after Add/Edit is the action's in-place refresh. |
| Attachments (`attachment-item`, view modal placeholder, inline edit, tag chips) | `us-attachments` (candidate A3): file rows, tag badges, View/Download/Edit row actions; the inline name and tag editor is kept and saves through CloudToolz. |
| Meetings (date box, show past) | `us-meetings` (candidate A2): date tile; past meetings worked out from `Date-ISO` and hidden by the completed filter, labelled "Show past meetings" with a history icon. With no upcoming meetings, a placeholder says so and offers a Show past meetings button (US-PAST-EMPTY; preview with `?meetings=past`). |
| Notes (`note-card`, `filterNotes`) | Ledger rows (`us-notes--ledger`, candidate N1, Display in cards off) with `us-query-search`: date and time column, author, badges, view icon, note capped at three lines with an animated More. Needs the new `CreatedTime` IQA column. |
| Terms (`term-item`, `filterTerms`, suggestions, inline term edit) | Theme list shell (`us-list`, Display in cards) with status badges. Edit opens the existing term popup; the old inline edit never saved. |
| Coverage, Scheduled Increases, Reports Query Menus | Scheduled Increases and Reports: unchanged native reports; the theme styles them. Coverage (decision 15): a Coverage rules panel (`us-agreement-coverage`, with the Update coverage heading button) above the existing covered records report; the covered counts are a Needs Attention tracker (`us-attention` with `data-us-iqa-filter="AgreementNum"`; folder `$/_i4u_/Core/CA/v2/Coverage Trackers`, IQAs `01 Covered Workplaces` and `02 Covered Members`) above the rules. |
| Add Scheduled Increase BeyondForm | Unchanged form; iPart class `us-query-template us-form` for the card shell and field styling. |
| Per-card search boxes and suggestion dropdowns | The theme's `us-query-search` filter on each list. Prefixed suggestions ("Assignee: …") are not carried over. |
| Toast, scroll-to-top, section flash | Dropped. The theme's action notices replace the toast. |
| Equal-height column CSS | `us-panel-fill` on each paired panel (candidate A7). |
| `#data-div`, `ciIQACSS`, `ciIQAJS`, `RawTemplate` iParts, `TestMode` | Removed from the page. |

Every `CA_*` function is now an action in `agreement-actions.candidate.js`
(same popup URLs). The list reloads (`CA_reloadList`, `CA_reloadMilestones`,
`CA_syncContactCards`, `CA_reloadContactCard`) are replaced by each action's
`refresh` setting, which re-renders the iPart in place. The CloudToolz
calls now resolve the base URL with `GET /api/query` instead of the
deprecated `/api/iqa`.

## Proposed theme changes

**Promoted into the theme, 3 October 2026 (owner).** Every change below now
lives in the shared theme files, and `index.html` and `index-v2.html` load
the theme alone:

- JS: `zUnionSuite.js` (US-TASK-ROWS 1.1, US-QUERY-STATES, US-PAST-EMPTY,
  US-TASK-PROGRESS, US-MILESTONES, US-ATTACHMENTS, US-NOTES-LEDGER,
  US-BANNER-FACTS, US-FIELD-GROUPS, US-AVATARS, US-CONTACT-GROUPS,
  US-CONTACT-FACETS, US-CONTACT-COPY; the seven `us-agreement-*` section
  presets) and `Scripts/ActionDefinitions.js` (the agreement actions).
- CSS: `zUnionSuite.css` (new blocks US-TASK-PROGRESS, US-MILESTONES,
  US-MEETINGS, US-ATTACHMENTS, US-FIELDS, US-PANEL-FILL, US-AVATARS,
  US-CONTACT-TILES; T3 and T6 merged into the existing task, note and
  contact rules; A5, A6, A8 and N1 added to their components) and
  `zzDarkMode.css` (list titles keep their colours; field group headings
  and contact group colours).
- Not promoted: the contacts roster (C3), which was not chosen, and the
  notes reading option (`notes-reading.candidate.*`).
- Milestones, 7 October 2026 (decision 16, option 6): US-MILESTONES 2.0
  and the new US-MILESTONE-ORDER in `zUnionSuite.js` / `.css`, the
  `us-agreement-milestones` preset (adds `us-milestones--bar` and
  `us-milestones--reorder`), and `agreements.edit-milestone` with the order
  saver in `Scripts/ActionDefinitions.js`. Option 7 (tasks linked to
  stages) is not promoted: `milestone-tasks.candidate.*` until tasks can be
  linked in iMIS.
- Edits are a pencil, 7 October 2026 (owner, 6 October 2026: "the eye and
  pen icon seem to be used interchangeably for edit"): a popup that can
  change the record is a pencil at the end of its row; the eye stays only
  for a real look (attachment View). Tasks: plain title, `agreements.edit-task`
  (the earlier template's eye, `agreements.preview-task`, is a pencil too).
  Meetings: plain title and `agreements.edit-meeting`. Notes:
  `agreements.preview-note` is now "Edit note" with a pencil (no template
  change; note titles keep their links). Milestones: decision 16.
  Templates: Tasks and Meetings (paste both in iMIS).
- Banner ID chip, 7 October 2026 (owner): the copy icon is hidden at rest
  and slides out on hover, the ID centred until then; the chip keeps its
  width. Shared by the agreement, case and member banners: the member
  banner's contact ID moves into the same chip (`Banner-Contact-Template.html`
  and contact page v3). Shows on keyboard focus, during the tick or error,
  and always on touch screens.

Checked against the pre-promotion version in headless Edge: every tab of
both layouts, light and dark, is pixel-identical, and the task tick,
milestone status, search, attachment editor, contact filters, past-meetings
placeholder and unresolved Summary behave the same. Still to do: the usage
guide (templates, field definitions and component sections).

| # | Change | Scope | Target |
| --- | --- | --- | --- |
| T1 | `US-TASK-ROWS` 1.1: `UnionSuiteTaskRows.defineSaver(key, fn)`, picked per row by `data-us-task-save`; rows without it keep the `i4u_UT_Interactions` write. `UnionSuiteTaskRows.celebrate(element)` exposes the Home task completion effect for other controls. Replaces canvas-confetti (owner, 2 October 2026). | Site-wide, no change for existing rows | Replace the `US-TASK-ROWS` block |
| T3 | Compact `us-task--detail` rows: the title, then the date and member on one line; an optional `us-task__aside` on the right for badges and a view button. Theme-wide (owner, 2 October 2026): the contact page detail rows change too. Narrow lists (under 480px) put the member under the date. Checked against the guide's Tasks-Detail template in `task-rows-check.html`. | Site-wide for `us-task--detail` | Replace the `us-task--detail` grid rules in `US-TASK-ROWS` CSS |
| T4 | `us-task-progress` ("x of y complete" in the heading; the card footer shows the results line, "4 of 4 results on this page", added by the theme outside the scrolling body, owner 5 October 2026; no progress bar, owner 2 October 2026) Counts cover the rows on the current page. Also on Milestones ("x of y complete", replacing the count under the rail) and Meetings ("x upcoming"), each with the Tasks footer (owner, 3 October 2026: counts go in the heading). The heading stays on one row: when the count would wrap it, the count is hidden (owner, 3 October 2026; measured, so it adapts to each panel's buttons). Promotion note: the theme writes "n outstanding" into the screen-reader footer; for meetings it should say "upcoming". | Opt-in per iPart | `US-QUERY-SEARCH` CSS and JS |
| T5 | Dark mode list titles: the panel link rules turn task, milestone, meeting and contact titles link blue in dark mode (an existing bug; also on the contact page). | Site-wide | Add `.us-task__title`, `.us-task__member-name`, `.us-milestone__title`, `.us-meeting__title` and `.us-contact__name` to the exclusions in `zzDarkMode.css` |
| T6 | Lighter list type (owner, 2 October 2026): list titles at 13px medium weight with a paler date line, matching T3. Applied to notes and contacts (theme components, so the contact page changes too) and carried in A1–A3 for milestones, meetings and attachments. Panel headings, field values, note bodies and contact details keep their weight and colour. | Site-wide for `us-note` and `us-contact` | The `us-note__author`, `us-note__date` and `us-contact__name` rules in `zUnionSuite.css` |
| T2 | `US-QUERY-STATES`: `data-us-task-completed` derived from existing fields (`data-us-task-state="done"`, milestone status, meeting date), so the completed filter works with the unchanged IQAs. Relabels the completed toggle for milestones and meetings, and gives meetings a history icon in place of the checkbox. | Opt-in by markup | New block after `US-TASK-ROWS` |
| A1 | `us-milestones`: progress rail, status select, save, completion effect. | Opt-in per iPart | CSS and `US-MILESTONES` JS |
| A2 | `us-meetings`: date tile and muted past rows. | Opt-in per iPart | CSS |
| A3 | `us-attachments`: file rows and the inline name/tag editor (`UnionSuiteAttachments.edit`). | Opt-in per iPart | CSS and `US-ATTACHMENTS` JS |
| A4 | `us-fields`: read-only field grid for single-record Query Templates, matching read-only panel fields. `us-fields--single` stacks the fields in one column (Key dates). | Opt-in by markup | CSS after the data display panel rules |
| A5 | Template details: term status tones, the Restricted note badge, contact type/group badges. | Opt-in by markup | Beside each component |
| A6 | `us-banner__surface--rows`: the v1 two-row record banner (ID chip and title, status, Actions; then description and facts), with the status pill and left rail toned from `data-us-record-status` (Active green, Pending amber, Expired red; others neutral). Owner, 2 October 2026. | Opt-in per banner | `US-BANNER-COMPONENT`, after the record status rail |
| A7 | `us-panel-fill` (owner, 3 October 2026): add to the iPart CSS class of each panel in a row of columns and the panels stretch to the row's height, so a short panel leaves no gap. Works through the iMIS wrappers (column, zone, web part, content item, class wrapper) and stays inside the nearest column. On every paired panel in `index.html` and `index-v2.html`; a Query Menu without a class gains the class wrapper. | Opt-in per iPart | New block in `zUnionSuite.css`, beside the panel layout rules |
| A8 | Banner record ID copy feedback: the copy flash now shows on the ID chip (the chip's own background outranked the flash; the glow is laid over it instead), and the "Copied" label beside the chip's copy button is hidden because it ran over the title (owner, 3 October 2026). The tick, flash and screen-reader announcement remain. | Every banner with the ID chip (agreement and case templates) | `US-COPY` CSS in `zUnionSuite.css` |
| A9 | Copy button inside the ID chip (owner, 5 October 2026; promoted the same day): ID, copy button, title read as three loose items, and moving the button after the title would separate it from what it copies. The icon now sits at the chip's end and the button is stretched over the whole chip, so clicking the ID copies it. Still one button with its own label; at 950px or narrower the target is 44px tall around the chip. Hover (a brighter chip fill and border), the focus ring and the error ring are drawn on the chip, not the button, so the taller target never shows (owner, 5 October 2026). CSS only, no template change. | Every banner with the ID chip (agreement and case templates) | `US-COPY` CSS in `zUnionSuite.css` |
| A10 | Contact copy icons say what they do (owner, 7 October 2026; in the theme the same day): pointing at (or focusing) a contact's email or phone icon turns it into a copy icon; clicking copies the value and the icon becomes a green tick that pops in, while the line flashes in the accent with the shared copy glow (`us-copy-glow`, as every other copy flash; it was green); after 1.6 seconds the email or phone icon returns. A missing value (—) keeps its quiet icon and does nothing. The stylesheet draws the copy and tick icons from `data-us-copied`, so the template's icon class stays; reduced motion drops the pop. No template change. | Every contact tile with `us-contact-tile__copy` | `US-CONTACT-COPY` in `zUnionSuite.js` / `.css` |
| B2 | `US-FIELD-GROUPS` (owner, 3 October 2026): fills `.us-field-groups[data-us-fields-query]` from a one-row IQA, one `us-fields` field per column in column order. `Group-Label` puts the field under a sub-heading (split at the first hyphen; a group's columns are gathered, groups in first-appearance order, ungrouped first); a number group (`1-Label`) starts a new line with no sub-heading; `Tone-Label` makes that field a badge; `Alert-Title`, `Alert-Message` and `Alert-Tone` show a status alert above the fields in the native message colours (the v1 Resolution banner, owner 3 October 2026); `Alert-Only` true shows the alert alone. The alert belongs to the Summary panel (layout v2; owner, 3 October 2026), not Resolution; preview an unresolved agreement with `?resolution=open`. Blank shows —; ISO dates, Yes/No, web and email links; links and values over 60 characters take the full row. `us-field-groups--single` for one column. `UnionSuiteFieldGroups.reload(root)` reloads one panel. | Opt-in by markup | New block after `US-BANNER-FACTS`; CSS beside A4 |
| B1 | `US-BANNER-FACTS`: fills `.us-banner__details[data-us-facts-query]` from a client-editable IQA: `Description`, then one fact per `Additional-*` column in column order, with optional `Tone-*` badges. Same convention as the activity feed details IQAs. | Opt-in by markup | New block after `US-BANNER-POSITIONS` |
| AC | Agreement actions, CloudToolz helper and task saver. | Core actions | `Scripts/ActionDefinitions.js` |
| CR | `US-COVERAGE-RULES` (decided and promoted 4 October 2026; decision 15): the coverage rules as rule groups, from one row per rule (`templates/Agreement-Coverage-Rules-Query-Template.html`). A box per rank, "Rank 2 · all must match" ("all active rules must match" when one is disabled), "and" between its rules and an "or" between ranks, as the CA: Update Covered Contacts flow applies them. Rule1's CloudToolz table shown as the record it means (Workplace, Member, Job, Member profile, Employer), the field labelled (ImisId → iMIS ID), Equals → is, Not Equals → is not. A disabled rule stays in its rank, lightly struck through (its "and" too), with a plain red Disabled sign; enabled rules a green Enabled; rows light up on hover. Preset `us-agreement-coverage` = `us-query-template us-coverage-rules us-action-agreements-edit-coverage`. | Opt-in (preset) | Block after `US-INCREASES` in `zUnionSuite.js` and `zUnionSuite.css` |
| AF | `US-ATTENTION` record filter (owner, 4 October 2026): `data-us-iqa-filter="AgreementNum"` on a Needs Attention section counts for the record in the page URL. Each IQA in the folder runs through `GET /api/query` by folder path and name, with that named filter set to the URL parameter of the same name; without it the status says so and nothing runs. Used for the coverage counts (6 workplaces, 5,431 members). Replaced `US-COVERAGE-TOTALS` (a totals line beside the covered records title, removed the same day). | Opt-in by markup | `US-ATTENTION` in `zUnionSuite.js`; guide: Needs Attention, "Counts for one record" |

## Building it in iMIS

1. Load the candidate CSS/JS in the theme (or test them on the page first).
2. Replace the two banner iParts with one Query Template Display on the
   Banner primary IQA using `templates/Agreement-Banner-Query-Template.html`,
   and create the banner details IQA (see open decision 1).
3. Add one CCO (Vertical right, CSS class `us-cco-sticky-tabs us-cco-rail`)
   with tabs Overview, Activity, Coverage, Terms & Schedule and Reports.
4. On each tab, add the iParts listed in `index.html` with the CSS class
   and template in the comment above each one. Set the native titles.
   Header/Footer blank unless the template header says otherwise.
5. Point each Query Template Display at its existing IQA, filtered by the
   `AgreementNum` URL parameter. The old hidden Tasks iPart listed tasks from
   other agreements, so check that filter on Tasks especially.
6. Remove the anchor Content iParts, `ciIQACSS`, `ciIQAJS`, the `RawData` and
   `RawTemplate` iParts and the `#data-div` zone.
7. Milestones (7 October 2026): paste the new
   `templates/Agreement-Milestones-Query-Template.html` (status icon, plain
   title, pencil; no date). The theme still handles the earlier template, so
   the theme can go live first. Save order (8 December 2026) posts to
   CloudToolz `/ca/quick-update/reorder-milestones`
   (`{AgreementID, AgreementNum, Milestones: [{Ordinal, SortOrder}]}`),
   built by `flows/build-reorder-milestones-flow.cjs` from the owner's copy
   of the Set Lead Staff flow: import
   `dist/Imports/Agreement-Reorder-Milestones-Flow.json`. The order is kept
   in each milestone note's `CaseOrdinal` for now (a placeholder until the
   notes table gains a field of its own), so sort the Milestones IQA on
   `CaseOrdinal`, then `Ordinal`, with a milestone that has none last.

## Open decisions

1. **Banner details IQA.** Built by the owner, 3 October 2026:
   `$/_i4u_/Core/CA/v2/API - Manage Agreement - Banner Details`.
   The second banner row reads it, filtered on `AgreementNum`
   (the agreement's `Ordinal`, prompted and required; owner, 3 October 2026:
   key on the ordinal where possible) from the page URL (owner, 2 October 2026: top static, bottom configurable).
   Proposed: make it from the Banner secondary IQA by re-aliasing its columns:
   `Description`, `Additional-Agreement type` (Type), `Additional-Priority`
   (PriorityDesc), `Tone-Priority` (High → danger, Medium → warning, Low →
   success), `Additional-Opened` (StartDate), `Additional-Lead` (LeadStaff),
   `Additional-Last updated` (LastUpdatedOn). Confirm the path and filter name
   (`GET /api/QueryParameterDefinition`).
2. **Agreement Details, Key Dates, Resolution.** Layout settled (owner,
   3 October 2026): each panel is laid out by its IQA's column names (B2):
   `Group-Label` for a sub-heading, `1-Label` for a new line without one,
   `Tone-Label` for a badge, and — for a blank value. Resolution keeps the v1
   status alert through the `Alert-*` columns. Build notes:
   [Field-Groups-IQA-Build.md](Field-Groups-IQA-Build.md). Still needed: the three
   IQAs (proposed `$/_i4u_/SandBox/CA/Agreement Details`, `Agreement Key
   Dates`, `Agreement Resolution` and `Agreement Summary`, filtered on
   `AgreementNum`, the agreement's `Ordinal`) with their
   columns re-aliased, and the filter name confirmed. Approved by / Signed by
   currently show IDs; alias a name column instead.
3. **Agreement statuses.** The pill and rail tone come from the status text
   (A6). Confirm the full list of agreement statuses so each gets the right
   tone; unlisted ones show neutral.
4. **Key dates timeline.** Decided (owner, 2 October 2026): no timeline. The
   old past/future dots stay dropped; the dates are plain read-only fields in
   a single column: the Key dates panel's `us-field-groups` carries
   `us-field-groups--single`.
5. **Attachment View.** The old view modal was a placeholder; View now
   downloads the file through CloudToolz until a view endpoint exists.
6. **Upload.** The Attachments heading button opens
   `/_i4u_/Core/Zidebar/Add-Note-New.aspx?Type=attachmentonly` (owner,
   14 October 2026; was `v2/Popups/Add-Attachment.aspx`, before that
   `/Agreements_AddAttachment`), at most 960px wide. Add note, Add task and
   Add milestone open the same form with `Type=note`, `task` and `milestone`;
   every one passes `ID` (signed-in user), `Module=agreement` and
   `ModuleID` (AgreementID)
   (the old `CA_AddAttachmentPopupFn`, previously unused; the banner used Add
   Note / Attachment). Keep both, or one?
7. **Toggle labels.** T2 relabels the completed toggle in script, and
   swaps the meetings icon for history (owner, 3 October 2026: a ticked
   checkbox reads as "done", and meetings are past, not done). A theme
   option for the label and icon would be cleaner if more lists need it.
8. **SandBox paths.** The CA IQAs move out of SandBox for production. The
   attachment tags IQA went first, to `$/_i4u_/Core/Shared/API - Zen Attachment Tags`
   (5 November 2026).
9. **Notes layout** — decided: option 4, ledger rows (owner, 3 October
   2026). The agreement page now uses it. Still to do in iMIS: add the
   `CreatedTime` column to the Notes IQA, and promote N1 (CSS),
   US-NOTES-LEDGER (JS) and the `agreements.preview-note` action. The
   history of the choice follows. Owner, 2 October 2026: neither the
   original nor the current notes is right. `notes-compare.html` shows the same nine notes as
   the v1 original, the current `us-notes` cards and the activity feed note
   card (`us-records`, from `prototypes/wip/activity-cards/`), with width,
   rail and dark mode controls. The card option uses
   `templates/Agreement-Notes-Card-Query-Template.html` on the unchanged IQA.
   A fourth option, ledger rows (`us-notes--ledger`, N1 in
   `theme-candidate.css`, `templates/Agreement-Notes-Ledger-Query-Template.html`),
   was added 2 October 2026 for long lists: no cards, a date column so dates
   line up, the author first, badges and a view icon at the right, the note
   beneath capped at three lines with More, and the theme search toggle. It
   needs one new Notes IQA column, `CreatedTime`, the created
   datetime formatted as a time.
   The note card was not chosen for agreement notes, so activity-cards
   decision 4 (the contact page) stays open.

   **Restricted notes** (5 October 2026, in the theme: `US-NOTES-RESTRICTED`
   in zUnionSuite.js and the restricted-note rules in `US-NOTES` CSS; shown
   in `notes-compare.html` option 4): for a restricted note the Notes IQA
   returns "Restricted" as the Note and `us-restricted-note` as a new
   NoteClass field, the class of the span around the note in the template
   (`<span class="{#query.NoteClass}">{#query.Note}</span>`), so its text
   never reaches the page and every field stays HTML-encoded. The theme
   shows a quiet notice with a lock and,
   once a loader is defined, adds Show note: the loader hook
   (`UnionSuiteRestrictedNotes.defineLoader(async ({ordinal, row}) => text)`)
   checks whether this user may read the note. Allowed, the notice stays
   (so the row still says the note was restricted), its padlock unlocks and
   turns green, and the note appears on its own line under it; denied (the loader throws with `denied: true`), the button
   shakes and turns red and the row says "You don't have permission to view
   this note." for a few seconds. Without a loader there is no button. The
   comparison registers a pretend loader (10 May allowed, 14 April denied).
   Open (TODO): the access-check endpoint, which must check the restriction
   and return the text, registered as the loader in ActionDefinitions.js.

   **Option 5 — reading list** (3 October 2026, under review):
   `notes-reading.candidate.css` and `notes-reading.candidate.js`, with
   `templates/Agreement-Notes-Reading-Query-Template.html`, add
   `us-notes--reading`. One quiet author/date/time/category line, persistent
   priority/access flags and the existing view action precede the note.
   Body text uses the theme's 14px base size and strong reading colour;
   light rules separate notes without individual cards. Three-line previews
   expand with Read more / Show less, preserving line breaks. Container
   resizing, font loading, inserted rows and a hidden list becoming visible
   recheck truncation. Without JS the whole note remains readable. Buttons
   expose expanded state and a unique controlled body ID.

   Preview: `notes-compare.html#nc-reading-title`, or
   `index.html?notes=reading#activity` for the same template inside the
   Agreement Activity tab. The opt-in page preview removes `us-list-scroll`
   from Notes so the page scrolls naturally; its six original samples supply
   a blank CreatedTime. The comparison includes nine samples and times.
   Search and native record actions remain shared-theme behaviours; the
   standalone comparison disables native popups, while the Agreement page
   uses its existing offline popup simulation. The template documents all
   required IQA selections, including CreatedTime (formatted time or an
   empty selected alias). The normal page and production theme are unchanged.
   These remain WIP candidates, not maintained guide features or approval
   to replace mixed activity-feed cards. The comparison's width selector
   also refreshes option 4's More buttons after a panel-width change.
10. **Contacts layout** (owner, 3 October 2026: the current rows do not
   work with 10 to 15 contacts; v1 looks better but is busy).
   **Settled: option 7** (owner, 3 October 2026). The agreement page
   (`index.html`) now uses it: the Contacts iPart class is the preset
   `us-agreement-contacts`, its template is
   `templates/Agreement-Contacts-Grouped-Tiles-Query-Template.html`, and
   the page loads `contacts-preset.candidate.js` (before the theme script),
   `contacts-options.candidate.*` and `contacts-directory.candidate.*`.
   The Contacts IQA needs the new columns listed under option 7 and the sort
   ContactGroupOrder, ContactIsLead (descending), ContactName. Options 1 to
   6 stay in `contacts-compare.html` as the record of how this was chosen.
   `contacts-compare.html` shows 15 sample contacts (or the page's 6) four
   ways, with width and dark mode controls:
   1. Current theme `us-contact` rows.
   2. The v1 contact cards, in their own styling.
   3. Grouped roster (`us-contacts-roster`,
      `templates/Agreement-Contacts-Roster-Query-Template.html`): one
      column-aligned row per contact under group headings with counts.
      Needs the Contacts IQA sorted by group, then name.
   4. Quiet tiles (`us-contacts-tiles`,
      `templates/Agreement-Contacts-Tiles-Query-Template.html`): v1 cards
      without badges; email, phone and edit as icon buttons. IQA unchanged.
   Options 3 and 4 share a type-tinted initials avatar. Their styles and
   scripts are in `contacts-options.candidate.css` and
   `contacts-options.candidate.js`, which the agreement page does not load.
   5. Filterable directory (`us-contacts-facets` over the option 3 rows,
      `templates/Agreement-Contacts-Directory-Query-Template.html`, added
      3 October 2026 after the critique found no option let staff filter
      by role or group): a strip above the list with one chip per group
      and per role, each with a count; a group and a role combine, the
      other facet's counts follow, roles past six sit behind "more", and
      the strip only appears with more than four contacts. Groups and
      roles come from the rows, so nothing is hard-coded. Styles and script
      in `contacts-directory.candidate.css` and
      `contacts-directory.candidate.js` (not loaded by the agreement page).
      The combined iPart class string is over 100 characters, so promotion
      needs a `us-agreement-contacts` preset in `sectionPresets`.
   6. Tiles with a group filter (`us-contacts-tiles us-contacts-facets
      us-contacts-group-filter us-contacts-group-tint`,
      `templates/Agreement-Contacts-Tiles-Directory-Query-Template.html`,
      owner, 3 October 2026): a short card per contact with nothing
      clipped (the owner saw "Industrial Officer · Bargaining Team …"
      hide attributes in option 4): name with the type under it (system
      data: Staff, Member, Delegate, External), then role · group left
      aligned under the avatar (the person's place on this agreement),
      wrapping, then email and phone as plain text in fixed positions with
      their icons (a missing method keeps its icon beside an empty space),
      not `mailto:`/`tel:` links, because email must go through iMIS to be
      tracked. Groups only, no
      role filter; the group chips sit behind the theme's funnel with the
      search; typing in the search lists matching names, roles, groups and
      types labelled by attribute, as the v1 page did (owner, 3 October
      2026), and picking one filters on that attribute exactly; the count
      sits beside the panel title and shows "4 of 15 · Employer · ROLE
      Consultant" with a clear while filters are on. A send icon button in
      the heading (`us-action-agreements-email-contacts`, owner 3 October
      2026) emails the contacts on screen through iMIS's Create
      communication page (owner, 5 October 2026), as a Query Menu report's
      Email button does: the Communication Recipient List IQA
      (`$/_i4u_/Core/CA/v2/API - Communication Recipient List - Contacts`, owner
      5 October 2026; an Ordinal prompt and a hidden AgreementOrdinal =
      @url:AgreementNum filter), with the shown rows'
      ordinals in its `Ordinal` prompt (`"177","183"`; blank when nothing
      is filtered, so the whole agreement) and `@url:AgreementNum`. It
      navigates there and comes back through `ReturnUrl`. It passes
      `AgreementID` too, for the dedicated send page's fixed subject tag
      (`us-agreement-comms`, usage guide 06h). The query from the address
      is a mail merge (owner, 5 October 2026): one copy of the email per
      row, and each row's columns are `{#recipient.<column>}` fields in the
      subject and body (Name, Email, Role, Group, Type, Ordinal…). So a
      column added to the Communication Recipient List IQA becomes a merge field
      (AgreementNum is the candidate, for template bodies), a template
      that uses a field the query lacks fails to send, and a contact on two
      rows gets two copies. The subject tag stays text from the URL, not a
      merge field (owner, 5 October 2026). The
      avatar tint follows the group (owner decision: tint by group, not
      type), taking the theme hues in IQA group order with a blank group
      neutral. The blank-value email and phone buttons in the option 4
      tile (a critique P1) are fixed in `contacts-options.candidate.css`.
      Options 3 to 5 keep the type tint for now so both schemes compare.
   7. Grouped tiles (`us-agreement-contacts`,
      `templates/Agreement-Contacts-Grouped-Tiles-Query-Template.html`,
      owner, 3 October 2026): option 6 with every recommendation from the
      review. Group headings with a colour dot and count over the tiles
      (hidden while a group filter is on, at four contacts or fewer, or
      when every group has one person); stable group colours from a new
      `ContactGroupTone` IQA column set on the group setup; the IQA sorts
      on a new `ContactGroupOrder`, then `ContactIsLead`, then name; the
      Lead's initials badge turns solid with a ring, a crown and a one-off
      sheen; the name links to `ContactUrl` (blank stays plain text); the
      send button passes `ContactIDs` for the contacts on screen when a
      filter is on (placeholder destination); suggestions offer names,
      roles and groups only, with the field reading "Search name, role or
      group"; no `us-list-scroll`. One preset class stands in for the nine
      feature classes (`contacts-preset.candidate.js`, loaded before the
      theme script; promotion target `sectionPresets`). Blank groups now
      read "No group" in every option, and the roster headings in options
      3 and 5 follow the same group order and small-list rule, because all
      options read the same Contacts IQA.
      New IQA columns: `ContactId`, `ContactUrl`, `ContactIsLead`,
      `ContactGroupOrder`, `ContactGroupTone`.
      Card hierarchy (owner, 3 October 2026, after the option 7 hierarchy
      critique, 28/40): one line under the name, beside the avatar, role
      first and stronger then the system type muted ("Lead · Staff"),
      running under the pencil so long roles fit. The group leaves the card
      while headings say it and returns on that line when there are none.
      On this panel headings need at least two groups with two or more
      people. The title count and its clear follow the text search too.
      A missing email or phone shows a muted dash. Avatar initials are
      pulled toward the strong text colour (6.0 to 9.2:1 light, 6.7 to
      7.4:1 dark). Cards went from 125px to 102px.
   Reopened (owner, 7 December 2026: not sure about option 7 as built).
   Two more options are in `contacts-compare.html`, both under review and
   neither loaded by the agreement page. Their styles and script are
   `contacts-views.candidate.css` and `contacts-views.candidate.js` (the
   script loads before the theme script). Both use option 7's IQA columns.
   8. List and preview (`us-agreement-contacts-preview`,
      `templates/Agreement-Contacts-Preview-Query-Template.html`): the case
      page's Parties section (`us-parties`, US-CASE-PARTIES) on the
      contacts. A selectable row per contact (avatar in the group colour,
      name, role · type, group badge) and the chosen contact's card beside
      it (crown for the Lead, Edit contact, View profile, email, phone).
      The card is filled from the list's own row, so there is no details
      IQA. To do on promotion: the theme's parties script hard-codes
      `cases.email-parties` and the word "parties"; the candidate script
      swaps in `agreements.email-contacts` and "contacts" and hides the
      Select toggle (that action does not read ticked rows). There are no
      group headings or group filter in this option.
   9. Cards or list (`us-contacts-view-switch` beside
      `us-agreement-contacts`): option 7 with a Cards / List switch in the
      panel heading, as the IQA designer's Relations heading has Tree /
      List. One template (option 7's); List view
      (`us-contacts-view-list`) lays the same tile out as a row with
      columns that line up, and stacks below 620px of panel. Headings,
      filter, search, count and send are unchanged. The choice is kept in
      localStorage (`usAgreementContactsView`). List view is option 5's
      layout, not its markup: there are no role chips.
      Select who to email (owner, 7 December 2026: likes the switch, and
      wants the case page's checklist): a Select toggle beside the switch
      puts a tick box on every contact in either view (a card's pencil
      steps aside for it; a row gets a leading column), and a line over
      the list reads "3 of 15 selected · Email sends to those ticked" with
      Select all (those the filters leave shown) and Clear. A press
      anywhere on a contact ticks it; turning Select off clears the ticks.
      To do on promotion: `agreements.email-contacts` (`contactOrdinals`
      in `Scripts/ActionDefinitions.js`) still sends the contacts on
      screen, so while Select is on it must send the ticked ordinals. The
      candidate only stops a send with nothing ticked.
      The Lead crown (owner, 7 December 2026: wants to set the lead staff
      quickly; a dedicated crown, not a clickable initials circle), as the
      Case team cards have. Option 9 now has its own template,
      `templates/Agreement-Contacts-Switch-Query-Template.html`: option 7's
      tile plus, in the actions, a solid amber crown for the Lead and a
      quiet Make lead crown button (`agreements.set-lead`) for every other
      Staff contact. Members and Externals have neither; the button keeps
      its space so the List columns line up, and it steps aside while
      Select is on. The avatar's crown badge is left off in this option.
      Pressing Make lead moves the crown and slides the card to the top of
      its group. To build before promotion: `agreements.set-lead` is a
      stand-in defined in `contacts-views.candidate.js` that only changes
      the page; it needs an endpoint, and a decision on what the save does
      to the role text (the sample data treats the role "Lead" as the
      Lead, so the old Lead still reads "Lead · Staff" after the move).
      Order (owner, 7 December 2026: a toggle to group or not, behind the
      funnel so the heading stays readable): a row under the group chips
      in the filter area, "By group" (the IQA order, with headings) or
      "A to Z" (one list by name, the Lead first, no headings; each card
      or row then shows its group in the role line, and the List view
      gives that column more room). It is there only when the group chips
      are. A to Z re-sorts the results on the page; the IQA order is kept
      and put back for By group. The choice is kept in localStorage
      (`usAgreementContactsOrder`). On promotion this belongs in the
      theme's contact facets script (US-CONTACT-FACETS), which builds the
      strip; the candidate adds its row from outside with its own chip
      class, because that script reads every `us-contact-chip` as a filter
      value.
      Type and By type (owner, 7 December 2026): a Type row of chips
      (Staff, Member, External, with counts) under the group chips, and a
      third Order choice, "By type", with a heading over each type. The
      theme's facets script already filters on `type` and names it beside
      the count; it only builds no row for it on this panel, so the
      candidate adds the row (the theme's own `us-contact-chip` in a
      `data-us-contact-facet="type"` row) and paints its counts and
      pressed state, reading the pressed type back from the heading. On
      promotion: `facetRow('type', 'Type')` and its paint call in that
      script. Known quirk: the group chips follow the order on screen, so
      they reorder under By type and A to Z.
      Filter area layout (owner, 7 December 2026): with room (760px of
      panel), the chip rows on the left and, on the right, the search
      level with the first row and its hint straight under it (the hint
      is about the search, so it moved, not Order).
      Cards with the crown (owner, 7 December 2026: the crown sat over the
      role line): the buttons take both rows beside the name and the role
      line wraps before them, where option 7 runs it under the pencil. A
      long role line now takes a second line (cards 102px or 118px).
      Select in List view (owner, 7 December 2026): the tick boxes slide
      in from the left while the row's content slides right to make room,
      as the case page's party cards do. The box sits over the row's
      start instead of in a grid column, so the columns line up throughout.
   `contacts-compare.html` no longer loads `agreement-actions.candidate.js`:
   the agreement actions are in the theme's `ActionDefinitions.js`, and
   loading both registered each twice and disabled every button.

      **Promoted, 7 December 2026** (owner: "promote option 9 to the
      theme"). Option 9 is the agreement page's Contacts: the
      `us-agreement-contacts` preset now includes `us-contacts-view-switch`
      and `us-contacts-type-filter`, so the iPart class is unchanged.
      `US-CONTACT-VIEWS` (zUnionSuite.js) is the Cards / List switch,
      Select, Order and the crown's move; the Type row is in
      `US-CONTACT-FACETS`; the rules are in zUnionSuite.css beside
      us-contacts-grouped. `agreements.email-contacts` sends the ticked
      ordinals while Select is on. `agreements.set-lead` posts
      `/ca/quick-update/set-lead-staff` (flow CA: Quick Update - Set Lead
      Staff, `flows/build-flows.cjs --flow=/cases/quick-update/set-lead-staff`,
      into `dist/Imports/Agreement-Set-Lead-Staff-Flow.json`), which sets
      the agreement's `StaffLeadID`. The template is
      `Agreement-Contacts-Grouped-Tiles-Query-Template.html`, with the
      crown in its actions (the separate Switch template is gone).
      Confirmed by the owner, 8 December 2026: the Lead is the
      agreement's `StaffLeadID`, as the banner's Lead staff is, so Make
      lead leaves each contact's role text alone and `ContactIsLead` must
      follow `StaffLeadID` in both Contacts IQAs. Still as they were:
      By type and A to Z sort only the page of results loaded, and the
      group chips follow the order on the page. contacts-compare.html
      now shows options 1 to 7 with the promoted controls too, since
      they share the preset; contacts-views.candidate.css and .js keep
      option 8 only. DEPLOY.md has the Pending row.

      **Remove from agreement, promoted 8 December 2026** (owner: "similar
      to the remove case staff with the warning and undo function",
      then "promote the remove staff function to theme"). A trash icon
      after the pencil: `agreements.remove-contact`, a third kind in the
      removal engine at the foot of Scripts/ActionDefinitions.js. It
      reads the Contacts Single API IQA first. Anyone but the Lead
      closes up with an Undo line for 4 seconds; the Lead asks on the
      tile first, with one amber warning, and then saves at once. The
      save is `/ca/quick-update/remove-contact` (flow CA: Quick Update -
      Remove Contact, built by `flows/build-flows.cjs` from the owner's
      copy of the cases Remove Staff flow into
      `dist/Imports/Agreement-Remove-Contact-Flow.json`), which blanks
      the agreement's `StaffLeadID` when the Lead is removed. A contact
      waiting out its Undo carries `data-us-contact-removed`, which the
      contact filters and views leave out. The mock files
      (contacts-remove.candidate.*) are gone. Known: removing the first
      contact of a group puts the Undo line above that group's heading.
11. **Terms layout** — decided: option 7, expandable rows (owner, 4 October
    2026), promoted to the theme as `US-TERMS` (zUnionSuite.css and .js;
    `us-agreement-terms` now adds `us-terms`) with the template in
    `templates/Agreement-Terms-Query-Template.html`. The previous cards
    template is `Agreement-Terms-Cards-Query-Template.html`, kept for the
    comparison's option 2; the comparison stays for now (owner). Still to
    do: the status save and single-term delete endpoints, and View
    (TODO.md). The history of the choice follows. Leaning first to option
    4, checklist (after picking rows with the status badge first: the
    rows' amount column did not line up, each row being its own grid, so
    the amount moved beside the status, "Included · 17.5%", and the
    category took the column; the status then drifted the same way, so
    status and amount share one line inside the term cell and only
    fixed-width columns sit beside it). Status quick filters
    (`US-TERM-FACETS` in `terms-layouts.candidate.js`: chips in the funnel
    disclosure, the count beside the title, a dot on the funnel, as the
    contacts panel's group chips; chips appear once the list has two
    statuses). The current cards spend about 140px a term, the pencil drifts
    with the badge widths, the amount has no column, and category and status
    look alike. `terms-compare.html` shows eleven terms (the three sample
    rows plus eight more; a toolbar switch shows only the three) six ways:
    1 the v1 original, 2 the current cards, and 3 to 6 on one new template,
    `templates/Agreement-Terms-Rows-Query-Template.html`, where the iPart CSS
    class picks the layout: 3 rows (`us-terms`: category, amount, status and
    pencil in fixed columns), 4 checklist (`us-terms--checklist`: status
    icon, status and category as one quiet line), 5 grouped by status
    (`us-terms--by-status`; needs a `StatusSort` IQA column) and 6 grouped by
    category (`us-terms--by-category`). Styles in
    `terms-layouts.candidate.css`, headings from `US-TERM-GROUPS` in
    `terms-layouts.candidate.js`. At 1100px the eleven terms take 704 to
    924px against 1517px for the cards. Below about 560px the facts move to
    a line under the term. Option 7 (owner, 4 October 2026), expandable
    rows on its own template, `Agreement-Terms-Expand-Query-Template.html`:
    option 4's look closed (the status icon in its column, the term with its status under it,
    the category in its column); a native `<details>` opens it, as the
    contact page's activity history cards do, to the description, the
    amount and View, Edit and Delete icon buttons at the bottom right; a
    click anywhere on an open row closes it (`US-TERM-EXPAND`). The status
    tones and icons are shared variables for options 4 and 7. The status
    icon (24px, centred on the closed row) is a button opening a status
    menu (`US-TERM-STATUS`); a change to Included plays the theme's
    completion confetti. Terms have no status endpoint yet: the save is a
    hook (`UnionSuiteTermStatus.defineSaver`), and without one a change
    reverts with "Not saved". The comparison registers a pretend save. The
    layout's View button is gone (owner, 5 October 2026): it opened the same
    popup as Edit, since terms have no read-only page. Delete
    (`agreements.delete-term`) has no action definition yet; it is a to-do (owner, 4 October 2026): it will confirm, then call an
    endpoint the owner will define that deletes one term by ordinal
    (TODO.md). The heading's Bulk remove (relabelled from Remove terms, now
    before Add term) keeps `Delete_Terms.aspx`, the checkbox form for
    several terms. The term column stops at 640px (owner, 4 October
    2026: full width put the facts far from their term), with the facts
    after it; the pencil keeps the right edge under Add term (owner, 4
    October 2026: rows ending halfway left Add far from Edit), so spare
    width sits inside the row; the panel stays full width. The toolbar adds
    a 1600px width and switches the cap off for comparison. The amount
    needs its unit from the IQA (weeks of leave, % loading, $ allowance);
    today it is a bare number.
12. **Scheduled increases layout** — decided: option 4, expandable groups
    (owner, 4 October 2026), promoted to the theme as `US-INCREASES`
    (zUnionSuite.css and .js; preset `us-agreement-increases`) with the
    template in `templates/Agreement-Increases-Query-Template.html`; layout
    v2's Scheduled increases panel uses it. The comparison stays: options 2,
    3 and 5 now run on the candidate root class `us-increases-c`, option 4 on
    the theme. Status rail (owner, 5 October 2026): an open group's
    increases sit on a rail under the group icon, as the activity feed's:
    the terms' tick for a dated increase that has applied (its date is
    today or earlier), a clock for one still to come, and a plain ring for
    a class step, which has months in class rather than a date. Still to do
    (TODO.md): the IQA, edit and delete, and the open
    questions below. Chosen with two changes: a filter
    like the other panels (`us-query-search`: the theme's search plus type
    chips, `US-INCREASE-FACETS`; groups hide when a filter leaves them
    nothing and open when it leaves them matches, "(1 of 4 shown)"), and the
    open increases in a bordered tray, each amount smaller and regular
    weight so the bold group total reads as their sum. The rendered rows
    behind the view are now out of sight but displayed, and inert: the
    theme's search skips rows that are not displayed. The owner needs
    the total taking effect for the agreement, the breakdown per class, and
    every increase. v0.1 (live) is three native IQAs on
    `i4u_UT_CA_Schedule` (`$/_i4u_/SandBox/CA/Increases/`: a summary of
    Class and summed IncreaseAmount, a General list, a Class list with a
    Class filter) and a form; layout v2 kept only the summary, with Add
    increase as a heading button. `increases-compare.html` shows nine
    sample increases (four general across 2026 to 2028: two negotiated, one
    CPI, one $40.00 per week; classes C1 2% at 6 and 3% at 12 months, C2 4%
    at 12, C3 $25.00 per week at 6 and 2.5% at 24; a toolbar switch gives a
    small sample or v0.1's test data) five ways:
    1 v0.1, rebuilt; 2 summary + breakdown, two iParts and two IQAs (the
    summary IQA sums, so its totals need no script); 3 one grouped list
    (`us-increases--grouped us-increases--totals`): a totals strip, then a
    heading per group with its total in the amount column; 4 expandable
    groups (`us-increases--expand`), the locked terms look with one closed
    row per group (icon, name, coloured count and span, total, chevron)
    opening to its increases; 5 class matrix (`us-increases--matrix`):
    general as a dated strip, classes by months in class. Options 3 to 5
    share one IQA and `templates/Agreement-Increases-Rows-Query-Template.html`;
    groups, totals and views come from `increases-layouts.candidate.js`
    (US-INCREASES, US-INCREASE-EXPAND) reading data attributes, because a
    Query Template cannot aggregate. Recommended: option 4.
    Field proposal (one row per increase): `Ordinal`, `Kind` (General |
    Class, from `Type`), `IncreaseType` (Negotiated | CPI | Fixed amount;
    Percentage | Fixed amount), `Class`, `ClassOrder`, `Percent`, `Amount`,
    `AmountPeriod`, `EffectiveDate` (ISO), `MonthsInClass` (`MonthsInRole`),
    `When` and `AmountText` (display text), `IncreaseNum`, `Comment`; the
    summary IQA adds `GroupName`, `TotalPercent`, `CPI`, `TotalAmount`,
    `StepCount`. Sources and expressions: [Increases-IQA-Build.md](Increases-IQA-Build.md).
    Open questions:
    - **Compounding.** Percentages are added (2% then 3% is 5%, the owner's
      example); compounded it is 5.06%. The toolbar shows both for options
      3 to 5 (`us-increases--compound`); option 2's IQA can only add.
    - **The $ basis.** Per week, per year or per hour is not recorded;
      totals add dollars per basis, and a blank basis shows none.
    - **CPI.** Shown as "+ CPI" in totals, "CPI" as the amount. Should a CPI
      increase carry an estimate, a floor or a cap?
    - **Units in the summary.** v0.1's summary puts General (97.00%) and
      Fixed ($4,788.00) in one column as if Fixed were a class; the options
      fold fixed amounts into General as "+ $…".
    - **The form.** v0.1's form has no $ or CPI input for a class
      increase, and the table has no column marking CPI that the June
      export shows, nor a basis or comment column.
    - **One IQA or two.** Options 3 to 5 need one IQA and a script;
      option 2 needs two IQAs and no script for its totals.
    - **Edit and delete.** v0.1 has neither for an increase; the pencils
      are placeholders for an `agreements.edit-increase` action.
13. **Communications on the Activity tab** — decided (owner,
    4 October 2026): the contact page's activity feed and record card,
    one card per send, shown by the kind of send. Two scenarios: a member
    send (every covered member, possibly thousands) and a group send (a
    contact group such as SBU or the working group, 10 to 15 people).
    `communications-compare.html` shows the direction on a sample of 10
    sends (email and SMS) and 4 received emails, with the contact's email
    IQAs as they are below it for reference (one row per recipient, so a
    member send becomes thousands of cards). Each kind of send is its own
    feed source filtered on the send's tag, so the card's type line names
    the group (or Members) and opening it shows how the send went
    (`US-ACTIVITY-RECIPIENTS` in `communications.candidate.js` / `.css`):
    - **Group send** (`data-recipients`): a summary bar and a count per
      state (Opened, Delivered, Pending, Failed), then every recipient
      with their status, failures first; past 15, Show all slides in the
      rest, scrolling inside the card. The group column shows only when
      a send spans groups.
    - **Member send** (`data-delivery`): the summary bar and counts from
      one row of totals; no recipient list.
    - **SMS** the same on the SMS card (no Opened). **Received** email
      comes from the Outlook integration.
    The owner chose the bar and list of the earlier options 3 and 4; the
    compact card and the tally-in-details option are dropped.
    Open questions:
    - **The send hook** (TODO.md). Nothing marks a send as belonging to an
      agreement, or as a member or group send: `CommunicationLog` has no
      such fields and the business object designer cannot use its tables
      (contact page v3 `Outbound-Emails-Build.md`). The tag (channel,
      direction, kind, group, agreement) goes in a link table keyed on
      `CommunicationLogKey`, written when the send is made.
    - **The IQAs.** One core IQA per channel and kind (Emails to Groups,
      Emails to Members, SMS to Groups, SMS to Members), returning
      `Category` (the group, or Members) and `Direction`; a recipients
      IQA (`Recipient`, `RecipientGroup`, `Status`, failures first) and
      a delivery IQA (one row: `Recipients`, `Opened`, `Delivered`,
      `Pending`, `Failed`, by `SUM(CASE …)`, to be checked in the IQA
      designer). Received email from the Outlook integration's data.
    - **SMS in the log.** Confirm SMS sends land in the communications
      log, and their status words.
    - **Folder and names.** `$/_i4u_/Core/CA/v2/Communications` and the
      IQA names are placeholders.
    The contact page's Recent activity gets the same treatment (TODO.md).
14. **Change history on the Activity tab** — superseded 25 October 2026
    by the theme's change history standard, for cases and agreements
    (owner: "this will become the standard design for agreements as
    well"): one record card per save from the change log
    (`i4u_UT_Logging`, written by each form's Flowz through the shared
    `LogChangesToIMIS` flow, the agreement's `AgreementID` as each row's
    ID), each card loading its fields when opened (`US-CHANGE-FIELDS`,
    the usage guide's `#change-history`). This answers the open
    questions on the log itself and how it is written. The option 8
    design below, its `changelog.candidate.*` files and
    `changelog-compare.html` are history: not to be promoted.
    Earlier: decided option 8, the
    rail led by what happened (owner, 4 October 2026; `us-changelog
    us-changelog--rail us-changelog--events` on
    `templates/Agreement-Changelog-Query-Template.html`). Still to do
    (TODO.md): the change log and how it is written, then the IQA and
    promotion. The comparison stays for now. The history of the choice
    follows (owner asked for the panel,
    4 October 2026). `changelog-compare.html` shows 33 field changes in
    25 saves (January to October 2026) eight ways: 1 the contact page v3
    Admin tab's Change history grid (native Query Menu: Date and time,
    Field or action, Old value, New value, Changed by); 2 the v1
    mock-up's History tab timeline rebuilt on theme tokens
    (`us-changelog us-changelog--timeline`: initials on a rail, a
    coloured action badge, old and new values side by side, type chips);
    3 activity feed record cards with a "change" type (one card per
    field); 4 a ledger by day and save (`us-changelog`: a day heading,
    one sentence per save with the area's icon and time, the fields
    under it; area chips and the search in the funnel); 5 option 4 on a
    rail (owner asked for it, 4 October 2026: `us-changelog
    us-changelog--rail`): no day headings, each save's date and time
    stacked on the right as on the record cards, a line joining one
    day's icons and broken between days, with a thin rule above a new
    day; 8 option 5 made more like option 6, led by what happened
    (owner, 4 October 2026: "what happened should be primary";
    `us-changelog us-changelog--rail
    us-changelog--events`): the event as the only strong text ("Task
    Added", "Milestone Updated", "Term Status Changed", "Agreement
    Details Updated" for the agreement's own fields, "Contact Deleted"
    for a removal), with who beside it ("Task Added · by Mary
    O'Conner"; owner, 4 October 2026) and the date and time on the
    right (secondary: small, base colour), then the record's name and
    its field lines (tertiary: muted, the new value unemphasised).
    Over the 25 saves: timeline about 2,550px, ledger 2,250px, rail
    1,770px, events 2,100px (two lines a save before its fields).
    Options 2, 4, 5 and 8 share
    `templates/Agreement-Changelog-Query-Template.html` and
    `US-CHANGELOG` (`changelog.candidate.js`), which groups the rows by
    day and by `ChangeSet` and moves the heads (and the rail's line) when
    a filter hides a row. The theme's Query Template list gap
    (`--list-gap`) is zeroed on `us-changelog`, so a save's field lines
    sit together. Recommended before option 5: 4. Chosen: 8.
    Two further explorations (owner, 4 October 2026, preference for the
    connected icons in option 5), kept in `changelog-explorations.css`
    and `.js`, share the same fixture:
    - **6, change first:** the record and first value change lead, with
      author/time below, a continuous icon rail and one date label per day.
      Further fields slide open; Expand details opens all visible saves.
      This tests a reading/catch-up flow with less repeated wording.
    - **7, browse and inspect:** a scrollable icon rail selects a save;
      its full before/after table sits beside it. Below 720px panel width,
      the same detail moves beneath the selected entry. Arrow Up/Down and
      Home/End select saves from a focused row. This tests investigation
      of individual saves while keeping long values readable.
    Both have search, area filtering, counts and a clear/empty state;
    search retains the complete save when any of its fields match, and
    option 6 opens matching extra fields. Sample and width controls apply
    to both. They inherit light/dark theme tokens and reuse
    `UnionSuiteRecordCards.fold` for reduced-motion-aware disclosure.
    Preview: start `static-node` as above, then open
    `http://localhost:8778/prototypes/wip/agreement-page/changelog-compare.html#lc-summary`
    (option 7: `#lc-inspector`). Neither exploration is installed, approved,
    added to the live embed, or represented as supported in the usage guide.
    Still to decide: reading timeline versus inspector; continuous rail
    versus day breaks; which fields should be visible before expansion.
    Open questions:
    - **The log itself.** Nothing records agreement changes today. It
      needs a table (proposed `i4u_UT_CA_ChangeLog`: agreement ordinal,
      date, user, area, action, item, field, old and new value, a save
      key), written on every save: by each form's Flowz or a database
      trigger. A trigger catches every path but sits outside iMIS; Flowz
      misses edits made elsewhere (the native panel editors, imports).
    - **Which changes.** Every field, or a chosen set (status, dates,
      amounts, people)? Notes and attachments already show their own
      creator and date.
    - **System changes.** Overdue flags and other scheduled updates as
      "System", or left out?
    - **Retention.** Keep everything, or trim after the agreement ends?
15. **Coverage rules on the Details tab** — decided: option 2, rule groups
    (owner, 4 October 2026), promoted to the theme the same day as
    `US-COVERAGE-RULES` (preset `us-agreement-coverage`); layout v2's
    Details tab uses it, under a Needs Attention tracker for the covered
    counts. Options 3 and 4 are
    retired from the comparison; their code stays in
    `coverage.candidate.css` / `.js`. Still to do (TODO.md): the two IQAs,
    and the open questions below. The history follows (owner asked for
    it, 4 October 2026). The rules decide which records the agreement covers.
    Owner, 4 October 2026: rules sharing a rank must all match (and); a
    record matching any rank's group is covered (or). Rules stay edited
    in the `v2/Popups/Coverage.aspx` page (`agreements.edit-coverage`,
    Update coverage; owner, 5 October 2026); the page shows them. The covered records stay the
    existing simple IQA, under the rules. `coverage-compare.html` shows
    the rules four ways on the live rules table (six rules, the owner's
    export) or a named sample with a rule off: 1 the current
    Existing coverage rules grid (count strip; Enabled, Rank, Entity,
    Rule 1, Match Condition, Rule 2); 2 rule groups (`us-coverage-rules`:
    a tinted box per rank, "Group 2 · all must match", "and" between its
    rules, an "or" pill between boxes); 3 sentences
    (`us-coverage-rules--sentences`: one line per group, the next
    starting "or"); 4 a grouped table (`us-coverage-rules--table`:
    today's columns with the group in the first column). Options 2 to 4
    share `templates/Agreement-Coverage-Rules-Query-Template.html` and
    `US-COVERAGE-RULES` (`coverage.candidate.js` / `.css`): groups by
    Rank, words the condition (Equals → is) and field (ImisId → iMIS
    ID), and marks rules that are off. Source: the iMIS
    copy of the rules table, `i4u_UT_CA_Coverage_SubRules`, synced from
    CloudToolz (owner, 4 October 2026). The tables Rule1 names
    (`ZenCrm.Organisations`) are CloudToolz tables: the flow builds and
    runs the rules there and syncs the covered contacts back to iMIS
    (`i4u_UT_CA_Coverage_Members`: AgreementOrdinal, ContactID). The
    table's columns (owner's export, 4 October 2026): Ordinal, CreatedOn,
    UpdatedOn, Rank, Enabled, MatchCondition, Rule1, Rule2, AgreementID,
    AgreementOrdinal. The IQA filters AgreementOrdinal on AgreementNum,
    sorts Rank then Ordinal, and returns Rank, Enabled, Rule1,
    MatchCondition and Rule2 as the table names them; the table has no
    name for a value and no totals (below).
    Checked against the CA: Update Covered Contacts flow (v78, owner's
    export, 4 October 2026): it reads the enabled rules, turns each into
    one SQL condition (Rule1's table becomes an alias, Equals = and Not
    Equals <>, Rule2 quoted unless a number), ANDs every condition in a
    rank, runs each rank on its own and adds the results together, so
    ranks are OR. Option 2 now follows it (owner, 4 October 2026):
    - the label is the real rank ("Rank 2 · all must match"; "all active
      rules must match" when one is disabled), so a gap in the ranks
      matches the popup;
    - Rule1 is shown in readers' words for every table the flow knows,
      in both of its spellings: ZenCrm.Organisations or Workplace →
      Workplace, ZenCrm.Individuals or Individuals → Member,
      UnionTemplate.Jobs → Job, UnionTemplate.Profile or Profile → Member
      profile, UnionTemplate.OrgDetails or Employer → Employer; the field
      gets a label (ImisId → iMIS ID); Equals → is, Not Equals → is not;
    - a disabled rule stays in its rank, lightly struck through; every
      rule ends with a plain green Enabled or red Disabled sign (no
      badge), and each row lights up on hover so its sign is easy to
      match to it.
    Open questions:
    - **Rank 3 in the live data** ANDs two workplace iMIS IDs (101 and
      23101; rows 113 and 114): the flow confirms AND, so rank 3 covers
      nothing. Two workplaces need two ranks.
    - **The counts** are a Needs Attention tracker above the rules
      (owner, 4 October 2026; it replaced a totals line beside the covered
      records title): `us-attention` with `data-us-iqa-filter="AgreementNum"`
      on folder `$/_i4u_/Core/CA/v2/Coverage Trackers`, two IQAs,
      `01 Covered Workplaces` and `02 Covered Members`. Each counts the
      agreement's rows in `i4u_UT_CA_Coverage_Members` of one contact
      type (the flow stores only ContactID) and returns one summary row:
      `Count`, `Header` (Workplaces, Members), `Label` (covered by this
      agreement), `Link` ''. Filter `AgreementOrdinal`, search label
      `AgreementNum`; available via REST. One row even at zero is to be
      checked in the IQA designer.
    - **Names for values.** An `.ImisId` rule's value is an iMIS ID, so
      `ValueLabel` can join the iMIS contact for its name. Other rules
      (Category RN) show their value only.
    - **Fields.** The full list of Rule1 fields, for their labels
      (the flow runs only Equals and Not Equals).
    - **Refresh.** Update coverage refreshes the rules panel on close;
      the covered records panel needs refreshing too.
16. **Milestone row** — decided (owner, 7 October 2026): option 6, in the
    theme the same day; option 7 (tasks linked to stages) is planned until
    tasks can be linked to milestones in iMIS (TODO.md). In the theme:
    `US-MILESTONES` 2.0 (zUnionSuite.js / .css): the status icon and menu
    (in the term status menu's look), the status as text in its tone with
    the In Progress glow, a plain title, the segmented bar
    (`us-milestones--bar`) with "Next: …" and rows and segments lighting
    each other, the completed row's exit, and `UnionSuiteMilestones.setStatus`
    for other controls; rows from the earlier template (dot, title link,
    select) and lists without the bar (the rail) still work.
    `US-MILESTONE-ORDER` (`us-milestones--reorder`): the Reorder toggle,
    drag and keyboard moves, Save order and Cancel; ActionDefinitions.js
    saves through `/ca/quick-update/reorder-milestones`
    (`UnionSuiteAgreements.saveMilestoneOrder`; the flow is built by
    `flows/build-reorder-milestones-flow.cjs`, 8 December 2026) and adds
    `agreements.edit-milestone`. The `us-agreement-milestones` preset adds
    both modifiers. Option 7's task fill on the bar and "n tasks still
    open" note stay in `milestone-tasks.candidate.js`, not the theme.
    History: edits across the
    page become a pencil at the end of the row, and task, milestone and
    meeting titles lose their links. For milestones the owner proposed
    moving the status select to the icon at the start of the row, as a
    term's status is. `milestones-compare.html` shows the current row
    and two proposals. Option 2: a 24px status icon (empty circle Not
    Complete, half-filled In Progress, tick Complete, in the rail's
    colours) opening a menu of the three TaskStatus values in the term
    status menu's look; the status in words as a badge beside the date,
    so it is not shown by shape and colour alone. Owner, 6 October 2026:
    the icons and the rail's circles now say the same thing twice.
    Option 3 (owner's suggestion): keep the small dot and make the rail's
    nodes the control; the menu names the milestone, pointing at a node
    lights its row and the reverse, completed milestones can be reopened
    from the rail, and only In Progress and Complete get a badge. The
    owner prefers option 2's control beside its details, so two other
    ways to show progress keep option 2's rows. Option 4
    (`us-milestones--bar`): a 6px bar, one segment per milestone coloured
    by status, with "Next: <milestone> · <date>" under it; pointing at a
    segment names that milestone and lights its row; "Show completed"
    stays in the heading. Owner, 6 October 2026, focusing on option 4:
    the status is plain text in its tone, then "·" and the date, as a
    term's is (no badge); the In Progress icon keeps the rail's glow (a
    3px accent ring); and a completed milestone leaves as a completed
    task does, sliding out and then closing its space, before the
    completed filter hides it (focus moves to the next row's icon; a
    failed save leaves the row). The theme's milestones had no exit, so
    the current select also drops a completed row at once. The bar is
    8px ("a bit thicker", same day).
    Option 6 (owner, 6 October 2026: milestones are broad lifecycle
    stages, set up without a date; tasks will be linked to them later):
    option 4 without dates, and a Reorder toggle (`ti-arrows-sort`)
    beside "Show completed". Reordering shows every stage, completed or
    not, swaps each pencil for a drag handle and opens a bar with Cancel
    and Save order; drag a handle (mouse or touch) or focus one and use
    the arrow keys (Home, End), each move announced; the progress bar
    follows the order. As the IQA reorder lists do (owner, same day), the
    held row is a touch see-through (80%) with a focus-coloured edge, and
    its place in the list is a dashed placeholder; completed stages lose
    their strike-through while reordering. Each row's tile reaches 4px
    past it, leaving a 4px gap between rows, and each bar segment belongs
    to its milestone, so it slides along the bar as the rows move. The toggle will not discard a changed order (it
    asks for Save or Cancel); statuses, edits, "Show completed" and Add
    milestone wait while reordering; a failed save keeps the new order
    and says so. Needed in iMIS: a sort order on each milestone note, the
    IQA sorted by it then Ordinal (none sorts last), and a CloudToolz
    endpoint for the order. Built 8 December 2026:
    `/ca/quick-update/reorder-milestones` (AgreementID, AgreementNum and
    each Ordinal with its SortOrder), which writes the note's
    `CaseOrdinal` in iMIS and CloudToolz as a placeholder until the notes
    table gains a field (owner, same day). Open: new
    milestones' sort order (proposed: last), and the line under the bar
    ("Next: …") now that stages have no date.
    Option 7 (owner, 6 October 2026: "explore linking tasks and
    milestones"): option 6, and each stage says how far its tasks have
    got ("In Progress · 2 of 5 tasks"); the in-progress bar segment
    fills that far (solid, then a paler accent; the fill animates).
    Clicking a stage (anywhere but its status icon and pencil; a
    chevron turns) opens its tasks under it, hanging from a thin line:
    a tick box, the task, its assignee and due date. Ticking saves
    through `/ca/complete-task` as the Tasks panel does, and the counts
    and bar follow. The foot of the list adds a task to the stage: type,
    Enter (Add shows once there is text; Escape clears); the task shows
    at once and saves, and a failed add takes it away and puts the text
    back. Reordering closes the stages. Needed in iMIS (proposed): a
    MilestoneOrdinal on each task note; TasksTotal and TasksDone in the
    Milestones IQA; a Milestone Tasks IQA with named filter
    MilestoneOrdinal returning Ordinal, Note, Done, AssignedTo and
    Deadline (default path `$/_i4u_/Core/CA/v2/Milestone Tasks`,
    overridable with `data-us-milestone-tasks-query`); and CloudToolz
    `/ca/quick-add-task` (AgreementID, MilestoneOrdinal, Note; answers
    the new Ordinal).
    Added to option 7 (owner, 6 October 2026):
    - When the last open task is ticked, the list offers "All tasks
      done. Complete stage"; it sets the stage Complete as the status
      menu does (`UnionSuiteMilestones.setStatus`, in the theme). Never automatic.
    - The status menu says "n tasks still open" under Complete for a
      stage with open tasks: a nudge, not a block.
    - No stage opens by itself (owner, same day: an auto-opened In
      Progress stage was tried and dropped, since the full Tasks panel
      sits beside Milestones on the page).
    - A task past its due date says "Overdue" in red after its date, and
      the stage adds "· 1 overdue" (Milestones IQA: `TasksOverdue`).
    - Each task has a pencil, shown on hover or focus (always on touch
      screens): `agreements.edit-stage-task`, the task in NoteDetails
      (`Task=true`); closing it reloads the stage's tasks. This is the
      `agreements.preview-task` eye becoming a pencil, as agreed for the
      Tasks panel.
    - Open tasks come first; done ones are grouped after them behind
      "n done" (Show / Hide; folded from three). A ticked task slides
      into the done group, or folds into it when the group is shut.
    - Opening a stage with no tasks puts the cursor in the quick add.
    Planned, not built (owner, 6 October 2026: wait until tasks are
    linked to milestones in iMIS):
    - Keep the Milestones and Tasks panels in step: a task ticked in one
      refreshes the other.
    - Show each task's stage on the Tasks panel, with a stage filter.
    - Give existing tasks a way into a stage: a Stage field on the task
      form (NoteDetails), and later a "Move to stage" action.
    Option 5 (`us-milestones--stepper`, iPart
    classes listed without the section preset so the completed filter
    is left out): the status icons joined by a line, green through
    completed steps; completed milestones fold into a "n completed"
    summary step at the top whose Show opens them in place; a milestone
    being completed stays until its save settles, then folds in.
    Options 2 to 5 have a plain title and `agreements.edit-milestone`
    (the `NoteDetails.aspx?Milestones=true` popup the title link opens
    today) as the pencil. Saving and the completion effect are
    unchanged. Promoting any of them would share one status menu between
    terms and milestones. Found while building it: a
    completed milestone was hidden under its own effect before the save
    settled; the completed filter now skips a milestone while it saves
    (`UnionSuiteQueryStates` in zUnionSuite.js), for the select as well.

## Later (after MVP)

- **Sub-section links in the rail** (owner, 2 October 2026). The old sidebar
  listed each card under its tab and scrolled to it. The theme rail shows
  tabs only. Worth keeping somehow; not part of the MVP.
- Prefixed search suggestions ("Assignee: …", "Tag: …") from the old search
  boxes, if the plain filter is not enough.
