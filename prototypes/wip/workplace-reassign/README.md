# Reassign workplace (confirm a new parent)

Status: work in progress, started 28 October 2026, tracked. Not approved
and not in the theme. Confirm posts to the AllocateToParent Elsa flow and
Cancel closes the popup (`workplace-reassign.js`); tested in the preview
against stand-ins only, not yet in iMIS.

## Problem

Staff move a workplace from one employer (or none) to another. Before the
change is saved they need one screen that confirms:

- which record is being changed (the workplace),
- the employer it belongs to now, or that it has none,
- the employer it will belong to,

with name, type, ID and address for each employer. The screen must be one
Query Template result, so all of it comes from a single IQA row.

It must look right under the UnionSuite theme and also stand alone where the
theme's CSS is not loaded (plain Orion, or another site).

## Preview

Start the `static-node` configuration in `.claude/launch.json` (port 8778),
then open:

```text
http://localhost:8778/prototypes/wip/workplace-reassign/index.html
```

The bar switches the theme on and off (off reloads with `?theme=off`: no
theme CSS and no `zUnionSuite.js`, the embed on its own), light/dark
(theme only), the sample row (Move, No current employer, Same employer) and
the panel width (760, 540, 340). The preview script fills the template with
the sample row as iMIS would; blank fields are empty strings. It also stands
in for iMIS and CloudToolz, so Confirm runs: "Flow reply" picks success, an
`AsiError` reply, or HTTP 500, each after a short pause to show the busy
state.

## Sources

| File | Purpose |
|---|---|
| `templates/Workplace-Reassign-Query-Template.html` | The Query Template field: one result. |
| `workplace-reassign.candidate.css` | The component, `US-REASSIGN`. Target `zUnionSuite.css` if adopted; it needs no dark section, because it only uses tokens. |
| `workplace-reassign.js` | Confirm and Cancel. Confirm sends `data-workplace-id` (PartyId) and `data-to-id` (ParentPartyId) as a JSON body, `{ "PartyId": …, "ParentPartyId": … }`, to `api/UnionTemplate/AllocateToParent/Allocate` on CloudToolz, whose URL comes from `$/ZENTSO/Security/CloudToolzUrl` via `GET /api/query`. Shows the theme's button spinner while busy; on success removes the buttons, on an `AsiError` reply or HTTP error keeps them for another try. Cancel closes the RadWindow popup. |
| `Workplace-Reassign-Embed.html` | **Generated.** The CSS in a `<style>` block, the template, then the script: one file to paste into the iPart. Rebuild with `node prototypes/wip/workplace-reassign/build-embed.cjs`; do not edit by hand. |
| `build-embed.cjs` | Builds the embed file from the CSS, template and script above. |
| `index.html` | The iPart output around one result, with the live theme in production order. |
| `workplace-reassign.preview.css`, `.preview.js` | Preview bar and sample rows only. Not proposed for the theme. |

## How it works with and without the theme

- Every colour, face and radius is a theme token with the theme's light value
  as its fallback, collected once as `--rs-*` on `.us-reassign`. With the
  theme, branding and dark mode follow it; without it, the light values show.
- Icons are inline SVG, so Tabler.css is not needed.
- The buttons are native `TextButton` (+ `us-outline-button` for Cancel,
  + `PrimaryButton` for Confirm). Their fallback paint is wrapped in
  `:where()` (no specificity), so the theme and Orion button rules win when
  loaded and the fallback only paints them when they are not. 44px tall at
  `(max-width: 950px)`.
- The layout follows the component's own width (container queries): cards
  stack below 560px, fields stack below 360px.
- No accent edges. The workplace strip is a plain subtle panel and the new
  employer card is marked by its border, label and tag colour. In the theme
  an inline-start bar means a message, an alert or the selected item, and a
  top edge means the active tab; this screen is none of those.
- The script needs no theme file either: it has its own slide animation
  rather than the theme's `UnionSuiteRecordCards.fold`, and only reads the
  iMIS page fields `__RequestVerificationToken` and `__ClientContext`. Its
  spinner and replies use theme class names (`us-button-spinner`,
  `AsiSuccess`, `AsiError`), styled by the theme when present and by the
  embed's CSS when not.

## IQA fields

Select every field below, with exactly these aliases; select `''` with the
alias for any that is unused. The template's `{#query.Alias}` references all
of them.

| Alias | Required | Description | Blank |
|---|---|---|---|
| `CurrentRecord_ID` | Yes | The workplace being reassigned (the page's record, from `?ID=`). | — |
| `CurrentRecord` | Yes | Workplace name. | — |
| `CurrentRecord_Address` | No | Workplace one-line address. | Item hidden. |
| `CurrentEmployer_ID` | No | Current parent employer's ID. Also `data-from-id`. | **Switches the Current card to "No current employer"** and the summary to "will be assigned to". |
| `CurrentEmployer` | No | Current employer name. | Hidden with the card's details. |
| `CurrentEmployer_Type` | No | Current employer type. | Shows "—". |
| `CurrentEmployer_Address` | No | Current employer one-line address. | Shows "—". |
| `NewEmployer_ID` | Yes | Chosen employer's ID (from the picker's parameter). | — |
| `NewEmployer` | Yes | Chosen employer name. | — |
| `NewEmployer_EmployerType` | No | Chosen employer type. | Shows "—". |
| `NewEmployer_Address` | No | Chosen employer one-line address. | Shows "—". |
| `SameEmployer` | Yes | `'1'` when the current and new employer IDs match, else `''`. A SQL expression: `CASE WHEN <current employer ID> = <new employer ID> THEN '1' ELSE '' END`; a NULL current employer gives `''`. | Normal confirm. `1` shows the warning and removes Confirm. |

The IQA joins the workplace to its current parent (left join, so a workplace
with no employer still returns a row) and to the chosen employer (by a
prompted filter).

### iPart

- Query Template Display, one result. Title: Reassign workplace.
- Query Template field: the whole of `Workplace-Reassign-Embed.html` (style
  block included). With the theme installed, the template alone is enough
  once the CSS is in `zUnionSuite.css`; until then, use the embed file.
- No results: `<p>The workplace or the chosen employer could not be found.</p>`
  (the row is missing only if either ID is wrong).

## Selected company screen (first page of the popup)

`templates/Workplace-Selected-Query-Template.html`, built into
`Workplace-Selected-Embed.html`. It shows the selected company and its
current parent, in the same component (`us-reassign us-reassign--selected`),
with **Remove current parent**: the theme's danger outline button
(`TextButton us-outline-button DangerButton`). The button asks first
(Keep parent / Remove parent), then posts `{ "PartyId": … }` to
`api/UnionTemplate/AllocateToParent/Remove`
(`Flowz - Allocate To Parent - Remove.json`). On success the card switches to
"No current parent". Preview: add `?view=selected` to the preview URL.

IQA `Selected Company`, one row. Aliases must match exactly:

| Alias | IQA property | Required | Blank |
|---|---|---|---|
| `Id` | Id | Yes | — |
| `Name` | Name | Yes | — |
| `Address` | Address | No | Item hidden. |
| `RecordType` | Member Type Description | No | Item hidden. |
| `Category` | Category Description | No | Item hidden. |
| `LegacyId` | Legacy Id | No | Item hidden. |
| `ParentID` | Parent ID | No | **Switches the card to "No current parent"** and hides Remove. |
| `ParentName` | The parent's name (join the company to its parent by Parent ID). **Not** Company, which is the company's own name. | No | Hidden with the card's details. |

The instructions are the embed's first row, as a native information message
(`AsiInformation AsiInformationIcon`), so no separate Content Html iPart is
needed and they line up with the cards. The embed also levels the iPart's
spacing under its one result (the result's bottom margin and the panel's
bottom padding), scoped to this screen with `:has()`.

**No `<section>` in a template.** The Query Template Display iPart wraps
each result in a `<section>` and its pager counts every `section` inside
the list, nested ones included. A template with a `<section>` of its own
made one result count as two, and a 1 2 pager showed at one result per
page. The cards are `div role="group"` with an `aria-label`.

It spans the popup's width as one row (company, then current parent with
Remove beside it) because the employer picker below it is full width; the
two stack when neither would get 272px (below about 556px). Remove drops under the
parent's name when both do not fit on one line, and fills the card below
480px.

## Add job header (above the job form)

`templates/Job-Selected-Query-Template.html`, built into
`Job-Selected-Embed.html`. The same component as the selected company
screen (`us-reassign us-reassign--selected`), for the second step of the
Add New Job popup, after a workplace is chosen: the instructions, the member
the job is for, and the selected workplace. It replaces the plain "Adding
new job entry for … Currently selected Workplace …" box above the form. Its
embed carries the CSS and template only, no script.
Preview: add `?view=job` to the preview URL.

- **The popup narrows for this step**, but not from this embed: the page
  carries `Popup-Width-Embed.html` separately. See *Popup width* below.

- **Change** in the workplace card's top corner is a plain link back to the
  popup's first step: `Select-Workplace.aspx?ID=<ContactID>&TemplateType=E&IsPopup=true`,
  relative, so the two pages must stay in one folder. It opens the picker
  afresh (its filters are not kept), and anything typed in the job form is
  lost, as nothing is saved until Submit.
- Both cards are white here (`us-reassign--job`): the member and the
  workplace are two records, not a record and its parent.
- Labelled items read "Label: value" with the value in the text colour
  (`us-reassign__value`), on all three screens; an address takes its own
  line (`us-reassign__line`).

IQA: *Add Job - Currently Selected Workplace*, one row: the selected
workplace (`SelectedWorkplace`) and the member (`SelectedContact`). The
aliases are the IQA's display columns as the owner built them
(7 December 2026) and must match exactly. All eleven must stay selected: the
template names every one.

| Alias | Value | Required | Blank |
|---|---|---|---|
| `ContactID` | Member's ID | Yes | — |
| `ContactName` | Member's full name | Yes | — |
| `ContactType` | Member's member type | No | Item hidden. |
| `ContactCategory` | Member's category | No | Item hidden. |
| `ContactStatus` | Member's status | No | Item hidden. |
| `WorkplaceID` | Selected workplace's ID | Yes | — |
| `WorkplaceName` | Selected workplace's name | Yes | — |
| `WorkplaceType` | Workplace's member type description | No | Item hidden. |
| `WorkplaceStatus` | Workplace's status description | No | Item hidden. |
| `WorkplaceAddress` | Workplace's one-line address | No | Item hidden. |
| `Employer` | The workplace's root (its employer) | No | Item hidden. |

## Popup width (`popup-width.js`)

A standalone script that lets a page shown in an iMIS popup ask for a
narrower popup. It needs no theme CSS or script, belongs to no Query Template
(owner, 7 December 2026: "I want it to be standalone"), and is safe to
include more than once.

- **Paste-in file:** `Popup-Width-Embed.html`, built by `build-embed.cjs`:
  the script in a `<script>` tag whose first line sets the width (600). Paste
  the whole file into the page's HTML (a Content Html iPart on the AddJob
  page). For a place that takes script only, such as the BeyondFormz form's
  JavaScript, paste what is between the `<script>` tags. To change the
  width, change `POPUP_WIDTH` in `build-embed.cjs` and rebuild.
- **Ask for a width:** the script reads `data-us-popup-width` from any
  element of the page; the paste-in file sets it on `<html>` itself. The
  number is the popup's whole width in pixels, title bar edges included.
- **What happens:** as the page loads, the popup narrows to that width and
  re-centres, keeping its height. As the page is left, the popup goes back to
  the size it opened at, so the next page (the workplace picker, after
  **Change**) draws at full width. Closing the popup puts the size back too.
- **Limits:** the popup is never made wider than it opened, and a maximised
  popup is left alone. Outside a popup the script does nothing. The popup
  still opens the page wide and narrows when the page arrives; it cannot be
  sized before then.
- **Spare scroll bars:** the script also adds three rules to the page, which
  apply to any form in the popup, not only a narrowed one:
  - the popup's content panel is positioned, so a Select2 dropdown's hidden
    `<select>` stays inside it. Unpositioned, those selects made the page
    itself scroll: a second vertical bar that scrolled nothing;
  - the form's row gutter is 30px, not 40px. The rows reached 20px past the
    form each side inside a panel padded by 15px: a horizontal bar for 5px;
  - a Select2 dropdown is 100% wide, not the pixel width it measured when it
    was drawn, which a narrowed popup left running off the side.

It works by adding a small helper to the page that owns the popup
(`window.usPopupWidth`), because the popup's own page is gone by the time the
size has to be put back. Checked on dev, 7 December 2026, by running the
script in the live Add New Job popup: 600px wide, one scroll bar, with and
without the theme's stylesheets; full size again after **Change** and after
closing.

## Open decisions

1. **Refresh after success.** The page behind the popup still shows the old
   employer until it reloads. Reload it (or the employer panel) when the
   popup closes?
2. **Where it opens.** A popup from the workplace page's employer field, or a
   step after an employer picker. The picker is not designed here.
3. **Effective date or note.** Not asked for; add if the change needs to be
   dated or explained in the change history.
4. **Standalone dark mode.** Without the theme there are no dark tokens, so
   it shows light. Add a `prefers-color-scheme` fallback only if a themeless
   host needs it.
