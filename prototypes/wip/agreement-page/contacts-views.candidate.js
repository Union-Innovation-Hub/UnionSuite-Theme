/* Agreement contacts — option 8 under review (contacts-compare.html).
   Not installed and not loaded by the agreement page. Loads BEFORE
   zUnionSuite.js, as contacts-preset.candidate.js does, so the theme sees
   the expanded preset classes when it sets up search and actions.

   Option 9 (Cards / List, Select, Type, Order and the Lead crown) was
   promoted to the theme on 7 December 2026: US-CONTACT-VIEWS and
   US-CONTACT-FACETS in zUnionSuite.js, agreements.set-lead and
   agreements.email-contacts in Scripts/ActionDefinitions.js.

   C10. us-agreement-contacts-preview (option 8): the case page's Parties
   list and preview (US-CASE-PARTIES) on the agreement's contacts. This file
   expands the preset, and stands in for what the theme's parties script
   would need to take from the section on promotion:
   - the toolbar's send button is agreements.email-contacts, not
     cases.email-parties;
   - the scope line says "contacts", not "parties";
   - the preview takes the chosen row's group tone, for the avatar colour. */
(function () {
  'use strict';

  const PREVIEW = 'us-agreement-contacts-preview';
  const PREVIEW_CLASSES = [
    'us-query-template', 'us-parties', 'us-query-search',
    'us-contacts-lead-first', 'us-contacts-group-tone',
    'us-action-agreements-add-contact'
  ];

  // Option 8: the case wording and action, swapped for the agreement's.
  function agreementWording(text) {
    return text
      .replace(/\bparties\b/g, 'contacts')
      .replace(/\bparty\b/g, 'contact');
  }

  function dressPreview(wrapper) {
    PREVIEW_CLASSES.forEach(name => wrapper.classList.add(name));

    const send = wrapper.querySelector('.us-parties__send.us-action-cases-email-parties');
    if (send) {
      const fresh = document.createElement('button');
      fresh.type = 'button';
      fresh.className = 'us-parties__send us-action-agreements-email-contacts';
      send.replaceWith(fresh);
    }

    const note = wrapper.querySelector('.us-parties__scope > span');
    if (note) {
      const text = agreementWording(note.textContent);
      if (note.textContent !== text) note.textContent = text;
    }

    const pane = wrapper.querySelector('.us-parties__preview');
    const chosen = wrapper.querySelector('.us-party:has(> .us-party__select[aria-pressed="true"])');
    if (pane && chosen) {
      const tone = chosen.getAttribute('data-us-contact-group-tone') || '';
      if (pane.getAttribute('data-us-contact-group-tone') !== tone) {
        pane.setAttribute('data-us-contact-group-tone', tone);
      }
    }
  }

  function dress() {
    document.querySelectorAll('.' + PREVIEW).forEach(dressPreview);
  }

  dress();
  new MutationObserver(dress).observe(document.documentElement, {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ['aria-pressed']
  });
})();
