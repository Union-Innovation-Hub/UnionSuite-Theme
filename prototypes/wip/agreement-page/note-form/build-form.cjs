#!/usr/bin/env node
/* Builds the agreement note and task form into a BeyondFormz export.

   node build-form.cjs <export.json> [output.json]

   The case note and task form, for an agreement (owner, 8 December 2026:
   "keep the same format and form details, but change the workflows to be
   the agreement workflows"). It is the case form's builder with the
   agreement's profile: the same fields and the same script
   (prototypes/wip/note-task-form/beyondformz), so a change to the case
   form reaches this one on the next build.

   Reads the owner's BeyondFormz export of their copy of the case form
   ("UnionSuite Cases: Note - Copy", 7 December 2026), keeps its form record
   (ids and folder) and names it UnionSuite Agreements: Note. Writes to
   output.json, or dist/Imports/Agreement-Note-Form.json at the project
   root. Import the output in BeyondFormz: it overwrites the copy.

   What differs from the case form:
   - the link: /Agreements_CreateNote?AgreementID=A107&AgreementNum=123
     [&Type=task][&Ordinal=9874];
   - the flows: ca/US/note and ca/US/note/Prefill (build-flows.cjs here);
   - Assign to: the agreement's staff contacts, read by the form's script
     from STAFF_QUERY (owner, 8 December 2026), not the cases flow;
   - Tags and Subtags: the agreement's own note tag lists (owner,
     8 December 2026);
   - Attachments: left out until the agreement's upload is wired
     (ATTACHMENTS below). */

'use strict';

const {buildForm, FORM_DATA} = require('../../note-task-form/beyondformz/build-form.cjs');

// The agreement forms' value lists. To create: see ../note-form/README.md.
const CA_FORM_DATA = '$/_i4u_/Core/CA/v2/Form Data/';
const TAGS_QUERY = CA_FORM_DATA + 'API - Value List - Note Tags';
const SUBTAGS_QUERY = CA_FORM_DATA + 'API - Value List - Note Subtags';
const STAFF_QUERY = CA_FORM_DATA + 'API - Value List - Agreement Staff';

// The save flow files each attachment through Zidebar: Fileupload, whose
// input for an agreement isn't known yet (owner to send the flow's export,
// 8 December 2026). Until then the form has no Attachments field.
const ATTACHMENTS = false;

const AGREEMENT = {
  formName: 'UnionSuite Cases: Note - Copy',
  name: 'UnionSuite Agreements: Note',
  description: 'Add or edit a note or task on an agreement (UnionSuite; prototypes/wip/agreement-page/note-form).',
  saveFlow: 'ca/US/note',
  prefillFlow: 'ca/US/note/Prefill',
  idParam: 'AgreementID',
  numParam: 'AgreementNum',
  // Filled by the form's script from STAFF_QUERY, so it starts empty.
  staff: {values: []},
  tagsIqa: TAGS_QUERY,
  // Open, Team and Individual, as a case note's: the one list.
  accessIqa: FORM_DATA + 'API - Value List - Case Access Level',
  module: {
    word: 'agreement',
    label: 'Agreement',
    icon: 'ti-file-certificate',
    idParam: 'AgreementID',
    numParam: 'AgreementNum',
    subtagsQuery: SUBTAGS_QUERY,
    staffQuery: STAFF_QUERY,
    // As the agreement page's Show note decides it (/ca/note-access).
    accessHints: {
      Open: 'Standard. Anyone who can see this agreement can read it.',
      Team: 'Only the agreements team, managers and system administrators can read it.',
      Individual: 'Only the staff assigned to this agreement, managers and system administrators can read it.'
    },
    attachments: ATTACHMENTS
  },
  output: 'Agreement-Note-Form.json'
};

const [source, target] = process.argv.slice(2);
if (!source) {
  console.error('Usage: node build-form.cjs <export.json> [output.json]');
  process.exit(1);
}
try {
  buildForm(AGREEMENT, source, target);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
