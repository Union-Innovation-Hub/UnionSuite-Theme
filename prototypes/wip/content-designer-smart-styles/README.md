# Content designer: Smart Styles

A content designer enhancement. A **Smart Styles** button above the Content
Html editor opens a block builder; **Insert** writes the block's HTML into
the editor and its class into the item's CSS class box. Opening it on an
item that already holds a smart block loads that block for editing. The same
button appears in the email designer, with an email builder.

## Status

Initial copy only, kept on 2 December 2026 as the owner supplied it. Nothing
here has been reviewed, run or changed in this repository.

The script lives outside the theme, on the site at
`/App_Themes/UHUBTemplate/js/uhub-smart-styles.js`. The theme loader loads it
on every page when the site has it (`OPTIONAL_SITE_SCRIPTS` in
`Theme/UnionSuite/index.js`).

## Files

| File | What it is |
| --- | --- |
| `uhub-smart-styles.js` | The script as supplied. It acts only on the Content Html editor (`ContentItemEdit.aspx`) and the email designer. |

Not held here: the two builders the script opens,
`/App_Themes/UHUBTemplate/UHUB-Block-Builder.html` and
`/App_Themes/UHUBTemplate/UHUB-Email-Builder.html`.

## Preview

None. It needs the iMIS content editor (a Telerik RadEditor) and the
builders, so it runs only on a site.

## Open

- **Versions.** The theme loader asks for the script with a 20-minute
  `?t=` bucket, so it needs no version (owner, 2 December 2026); the `?v=4`
  in the script's own header is no longer how it is loaded. The two builder
  URLs inside the script still carry `?v=2`, bumped by hand.
- **A garbled character.** The toast `Switching to Advanced Contentâ€¦`
  holds a mis-decoded ellipsis (`…`). It is kept as supplied; whether the
  site's file has it too, or only the pasted copy, is not known.
- **Where it loads.** The loader requests it on every page, though it acts
  on two editors only. It could be limited to those pages.
- **Whether it joins the theme.** It carries its own colours, fonts and
  toast, not the theme's, and is UHUB-specific (`uh-` classes,
  `UHUBTemplate` paths).
- **The builders.** Whether copies of the two builder pages should be kept
  here as well.
