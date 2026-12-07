/* Standard Union Suite actions. Load once AFTER zUnionSuite.js and business
   dependencies, BEFORE UnionSuite-Client/Actions.js. Do not embed in iParts. */

/* The current website on a domain-root link (owner, 16 November 2026).
   Shortcuts belong to a website, and a domain-root address such as
   /Cases_ResolveCase resolves on the domain's default website (UTTemplate
   on the dev tenant, UTStaff at clients), not the one being viewed.
   ?WebsiteKey=<gWebsiteKey>, as iMIS's own /Party.aspx links carry, makes
   iMIS resolve it on the current website. A WebsiteKey already on the
   address is kept. UnionSuiteWebsite.stamp(url) sets it on a URL object
   and returns the URL. */
(function () {
  'use strict';
  function stamp(url) {
    const key = window.gWebsiteKey;
    if (key && !url.searchParams.has('WebsiteKey')) url.searchParams.set('WebsiteKey', String(key));
    return url;
  }
  window.UnionSuiteWebsite = Object.freeze({stamp});
})();

/* The task form's pages (Forms/TaskForm.js; owner, 20 October 2026): one
   iMIS page per module, each holding only <div data-us-form="task"
   data-module="…">. Blank until the page exists; a blank page keeps that
   module's task actions on the form they open today. Set each to the
   page's path, e.g. '/_i4u_/Core/Tasks/Task-Case.aspx'.
   UnionSuiteTaskForms.href(module, values) builds a popup address: Type=task,
   the signed-in user's ID, and the values given (ModuleID, ModuleOrdinal,
   and Ordinal when editing), or null while the page is blank. */
(function () {
  'use strict';
  const PAGES = {personal: '', case: '', agreement: ''};
  function href(module, values = {}) {
    if (!PAGES[module]) return null;
    let client = {};
    try { client = JSON.parse(document.getElementById('__ClientContext')?.value || '{}'); } catch (_) {}
    const url = new URL(PAGES[module], location.origin);
    url.searchParams.set('Type', 'task');
    if (client.loggedInPartyId) url.searchParams.set('ID', String(client.loggedInPartyId));
    Object.entries(values).forEach(([name, value]) => {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(name, String(value));
    });
    return window.UnionSuiteWebsite.stamp(url).href;
  }
  window.UnionSuiteTaskForms = Object.freeze({pages: Object.freeze({...PAGES}), href});
})();

(function () {
  'use strict';
  const actions = window.UnionSuiteActions;
  if (!actions?.define) throw new Error('Load the current zUnionSuite.js before ActionDefinitions.js.');
  const party = {from:'query', parameter:'ID', required:true};
  const recordId = value => /^[A-Za-z0-9_-]+$/.test(String(value)) || 'Invalid record ID.';
  const row = {
    partyId:{from:'trigger',attribute:'data-id',required:true,validate:recordId},
    ordinal:{from:'trigger',attribute:'data-seqn',required:true,validate:value => /^\d+$/.test(String(value)) || 'Invalid job ordinal.'}
  };
  function define(key, options) {
    return actions.define(key, {className:'us-action-'+key.replace(/\./g,'-'),owner:'UnionSuite',source:'ActionDefinitions.js:'+key,...options});
  }
  function editor(path, values) {
    const url = new URL(path,location.origin);
    Object.entries(values).forEach(([name,value]) => url.searchParams.set(name,String(value)));
    url.searchParams.set('AllowEdit','True');
    return window.UnionSuiteWebsite.stamp(url).href;
  }
  // Client context published in the DOM. loggedInPartyId is who is signed in,
  // which is not the same as the contact being viewed.
  function clientContext() {
    try { return JSON.parse(document.getElementById('__ClientContext')?.value || '{}'); }
    catch (_) { return {}; }
  }
  // A path under the current website (/UTNewTheme). Several websites can
  // share a domain, and a bare shortcut opens the default one (owner,
  // 4 November 2026).
  function websitePath(path) {
    const site = window.gWebSiteRoot || clientContext().websiteRoot || '';
    const root = site ? new URL(String(site), location.origin).pathname.replace(/\/+$/, '') : '';
    return new URL(root + path, location.origin);
  }
  async function refreshReport(env, selector) {
    if (env.origin.report || env.origin.ambiguous) return env.refresh.originReport();
    return env.refresh.iqa(selector,{scope:'page',match:'one'});
  }
  // These six integrations retain their existing site-owned implementations.
  // Their popup/save/refresh behaviour remains in those helpers until ported.
  const legacy = [
    ['member.email','Email member','ti-mail','EmailMemberPopupFn'],
    ['member.sms','SMS member','ti-message','SMSMemberPopupFn'],
    ['member.add-note','Add note','plus','AddNotePopupFn'],
    ['member.create-quick-case','Quick case','plus','CreateQuickCasePopupFn'],
    ['member.resolve-duplicate','Resolve duplicate','ti-users','ResolveDuplicatePopupFn'],
    ['member.assign-workbench','Assign workbench','ti-user-plus','AssignWorkbenchToStaffFn']
  ];
  legacy.forEach(([key,label,icon,helper]) => define(key,{
    presentation:{label,icon,default:'button',menu:'menu-item'},
    context:{partyId:party},
    action:{type:'function',requires:[helper],recordKey:['partyId'],run:() => window[helper]()}
  }));
  // The staff Create Case page for the selected member, in the same window,
  // as the retired CreateCasePopupFn did. The contact page's Cases report
  // carries it in its heading (owner, 27 October 2026). The page's shortcut,
  // /Cases_CreateCase (owner, 29 October 2026; was
  // /_i4u_/Core/Cases/Create-Case-Staff.aspx), under the current website
  // (4 November 2026).
  define('member.create-case',{
    presentation:{label:'Create case',icon:'plus',default:'button',menu:'menu-item'},
    context:{partyId:{...party,validate:recordId}},
    action:{type:'navigate',
      href:({context}) => {
        const url = websitePath('/Cases_CreateCase');
        url.searchParams.set('ID',context.partyId);
        return url.href;
      }
    }
  });
  // The old contact page's Quick Actions call CreateCasePopupFn() by name.
  // Its original (cdn.uhub.org.au/EMS/js/i4u_JsFunctions.js) opens the
  // retired /_i4u_/Core/Cases/Create-Case-Staff.aspx in the domain's default
  // website; this opens the same page as member.create-case (owner,
  // 4 November 2026). That script and the theme load in either order, so it
  // is set again once the page has loaded. Never lock it with
  // Object.defineProperty: the script's later function declaration would
  // then throw and stop the rest of that script.
  function createCasePopup() {
    const url = websitePath('/Cases_CreateCase');
    const query = new URLSearchParams(location.search);
    url.searchParams.set('ID',query.get('ID') || query.get('id') || '');
    location.href = url.href;
  }
  function replaceCreateCasePopup() {
    window.CreateCasePopupFn = createCasePopup;
  }
  replaceCreateCasePopup();
  globalThis.document?.addEventListener?.('DOMContentLoaded',replaceCreateCasePopup);
  window.addEventListener?.('load',replaceCreateCasePopup);
  define('member.add-job',{
    presentation:{label:'Add job',icon:'plus',default:'button',menu:'menu-item'},
    context:{partyId:{...party,validate:recordId}},
    action:{type:'popup',recordKey:['partyId'],
      href:({context}) => editor('/_i4u_/Core/Staff-Site-Layouts/Contact-Layouts/Individual/Popups/Jobs/Select-Workplace.aspx',{Ordinal:'',ID:context.partyId}),
      popup:{title:'Add new job',width:'90%',height:'90%'},
      refresh:{when:'close',run:env => refreshReport(env,'.JobsIQA')}
    }
  });
  define('member.add-address',{
    presentation:{label:'Add new address',icon:'plus',default:'button',menu:'menu-item'},
    context:{partyId:{...party,validate:recordId}},
    action:{type:'popup',recordKey:['partyId'],
      href:({context}) => editor('/iParts/Contact%20Management/ContactAddressEditor/ContactAddressEdit.aspx',{
        ContentItemKey:'5eaa38bb-f275-4f1d-98ed-94cc6ff1060a',SingleTextAddress:'False',CloseWindowOnCommit:'true',ID:context.partyId
      }),
      popup:{title:'Add address',width:'70%',height:'70%'},
      refresh:{when:'close',run:env => refreshReport(env,'.AddressIQA')}
    }
  });
  define('member.add-contact-method',{
    presentation:{label:'Add contact method',icon:'plus',default:'button',menu:'menu-item'},
    context:{partyId:{...party,validate:recordId}},
    action:{type:'popup',recordKey:['partyId'],
      href:({context}) => editor('/_i4u_/Core/Staff-Site-Layouts/Contact-Layouts/Individual/Popups/Add-Contact-Method.aspx',{ID:context.partyId}),
      popup:{title:'Add contact method',width:'70%',height:'70%'},
      refresh:{when:'close',run:env => refreshReport(env,'.ContactDetailsIQA')}
    }
  });
  define('home.manage-bulletin',{
    presentation:{label:'Manage bulletin',default:'button',menu:'menu-item'},context:{},
    action:{type:'navigate',target:'_blank',
      href:() => window.UnionSuiteWebsite.stamp(new URL('/_i4u_/Core/Staff-Site-Layouts/Home-Dashboard/Staff-Bulletin.aspx',location.origin)).href}
  });
  define('home.add-task',{
    presentation:{label:'Add task',icon:'plus',default:'button',menu:'menu-item'},
    context:{
      // The signed-in staff member, not the selected contact. Anonymous
      // sessions resolve to null so the required check reports it rather
      // than opening the editor without an owner.
      partyId:{
        resolve:() => { const c = clientContext(); return c.isAnonymous === true ? null : c.loggedInPartyId ?? null; },
        required:true, validate:recordId
      }
    },
    action:{type:'popup',recordKey:['partyId'],
      // The personal task form once its page is set (UnionSuiteTaskForms).
      href:({context}) => {
        const form = window.UnionSuiteTaskForms?.href('personal');
        if (form) return form;
        const url = new URL('/_i4u_/Core/Staff-Site-Layouts/US-Home-Dashboard/Popups/Add-Task.aspx',location.origin);
        url.searchParams.set('ID',context.partyId);
        return window.UnionSuiteWebsite.stamp(url).href;
      },
      popup:{title:'Add task',width:'70%',height:'70%',maxWidth:800},
      // Refresh the iPart the button belongs to, whichever report that is.
      refresh:{when:'close',targets:[{type:'origin-report'}]}
    }
  });
  define('home.open-task', {
    presentation: {label: 'Open task', useAuthoredLabel: true, default: 'link'},
    context: {
      taskUrl: {from: 'trigger', attribute: 'data-us-task-url', required: true}
    },
    action: {
      type: 'popup',
      recordKey: ['taskUrl'],
      href: ({context}) => context.taskUrl,
      popup: {title: 'Open task', width: '70%', height: '70%', maxWidth: 800},
      refresh: {when: 'close', targets: [{type: 'origin-report'}]}
    }
  });
  // The pencil on a compact or full task row (US-TASK-ROWS 1.2, owner,
  // 19 October 2026): the title is plain text there, and the pencil opens
  // the same task popup the detail row's title link opens.
  define('home.edit-task', {
    presentation: {label: 'Edit task', icon: 'pencil', default: 'button', row: 'icon', menu: 'menu-item'},
    context: {
      taskUrl: {from: 'trigger', attribute: 'data-us-task-url', required: true}
    },
    action: {
      type: 'popup',
      recordKey: ['taskUrl'],
      href: ({context}) => context.taskUrl,
      popup: {title: 'Edit task', width: '70%', height: '70%', maxWidth: 800},
      refresh: {when: 'close', targets: [{type: 'origin-report'}]}
    }
  });
  define('jobs.edit',{
    presentation:{label:'Edit job',icon:'pencil',default:'button',row:'icon',menu:'menu-item'},
    context:{...row,workplaceId:{from:'trigger',attribute:'data-workplace',required:true,validate:recordId}},
    action:{type:'popup',recordKey:['partyId','ordinal'],
      href:({context}) => editor('/_i4u_/Core/Staff-Site-Layouts/Contact-Layouts/Staff/EditJob.aspx',{ID:context.partyId,Ordinal:context.ordinal,Worksite:context.workplaceId}),
      popup:{title:'Edit job',width:'70%',height:'70%'},
      refresh:{when:'close',targets:[{type:'origin-report'}]}
    }
  });
  define('jobs.delete',{
    presentation:{label:'Delete job',icon:'trash',tone:'danger',default:'button',row:'icon',menu:'menu-item'},context:row,
    action:{type:'function',recordKey:['partyId','ordinal'],confirm:{message:'Are you sure you wish to delete this job?'},
      async run({context}) {
        const token = document.getElementById('__RequestVerificationToken')?.value;
        if (!token) throw new Error('The request verification token is unavailable.');
        const response = await fetch('/api/i4u_UT_Jobs/~'+encodeURIComponent(context.partyId)+'|'+encodeURIComponent(context.ordinal),{
          method:'DELETE',credentials:'same-origin',redirect:'error',headers:{RequestVerificationToken:token,Accept:'application/json'}
        });
        if (!response.ok) throw new Error('Job deletion failed (HTTP '+response.status+').');
        return {deleted:true};
      },
      refresh:{when:'success',targets:[{type:'origin-report'}]},successMessage:'Job deleted.'
    }
  });
})();

/* Agreement page actions (3 October 2026).

   Replaces the CA_* popup launchers that the old page delivered through an
   IQA iPart. One definition, several placements (the class does the placing):
   - Panel headings: the class in the panel iPart's CSS class field.
   - Banner Actions menu: <button class="us-actions__item us-action-…">.
   - Rows: a link or button with the class and the row's data-* attributes.

   Refresh replaces the old reload helpers (CA_reloadList, CA_syncContactCards,
   CA_reloadContactCard, CA_reloadMilestones): the theme re-renders the iPart
   the action started from, or the named list when it started in the banner.

   Also registers the agreement task saver (US-TASK-ROWS defineSaver) and
   the shared CloudToolz call used by tasks, milestones and attachments. */
(function () {
  'use strict';

  const actions = window.UnionSuiteActions;
  if (!actions?.define) throw new Error('Load the current zUnionSuite.js before ActionDefinitions.js.');

  const agreementId = {from: 'query', parameter: 'AgreementID', required: true, validate: value => /^[A-Za-z0-9_-]+$/.test(String(value)) || 'Invalid agreement ID.'};
  const agreementNum = {from: 'query', parameter: 'AgreementNum', required: true, validate: value => /^\d+$/.test(String(value)) || 'Invalid agreement number.'};
  const rowOrdinal = {from: 'trigger', attribute: 'data-ordinal', required: true, validate: value => /^\d+$/.test(String(value)) || 'Invalid record ordinal.'};
  // The signed-in staff member (not the contact being viewed). Anonymous
  // sessions resolve to null, so the required check stops the popup.
  const userId = {
    resolve: () => {
      let context = {};
      try { context = JSON.parse(document.getElementById('__ClientContext')?.value || '{}'); } catch (_) {}
      return context.isAnonymous === true ? null : context.loggedInPartyId ?? null;
    },
    required: true,
    validate: value => /^\d+$/.test(String(value).trim()) || 'Invalid signed-in user ID.'
  };

  function define(key, options) {
    return actions.define(key, {
      className: 'us-action-' + key.replace(/\./g, '-'),
      owner: 'UnionSuite',
      source: 'ActionDefinitions.js:' + key,
      ...options
    });
  }

  function page(path, values) {
    const url = new URL(path, location.origin);
    Object.entries(values).forEach(([name, value]) => url.searchParams.set(name, String(value)));
    return window.UnionSuiteWebsite.stamp(url).href;
  }

  // The iPart that owns a list carries its add action's class, so the class
  // also finds the list when the action starts somewhere else (the banner).
  function refreshList(listClass) {
    return {
      when: 'close',
      run: env => (env.origin.template || env.origin.report)
        ? env.refresh.originReport()
        : env.refresh.queryTemplate('.us-query-template.' + listClass)
    };
  }

  // sizing: optional popup size options (maxWidth, maxHeight) over the 90%.
  function popup(key, label, icon, href, title, refresh, sizing) {
    define(key, {
      presentation: {label, ...(icon ? {icon} : {}), default: 'button', menu: 'menu-item'},
      context: {agreementId, agreementNum, userId},
      action: {type: 'popup', recordKey: ['agreementId'], href, popup: {title, width: '90%', height: '90%', ...sizing}, ...(refresh ? {refresh} : {})}
    });
  }

  // ── Add entry ───────────────────────────────────────────────
  // Single-record forms (notes, tasks, milestones, meetings, terms, contacts)
  // stop at 800px:
  // 90% of a large screen stretched their narrow fields (owner, 5 October
  // 2026). A smaller window keeps the 90%.
  const formWidth = {maxWidth: 800};
  // Milestones and attachments share the Zidebar Add Note form: Type picks
  // the form, ID is the signed-in user, Module, ModuleID and ModuleOrdinal
  // the agreement (owner, 14 and 19 October 2026). Notes and tasks left it
  // for the note and task form below.
  const addNoteForm = type => ({context}) => page('/_i4u_/Core/Zidebar/Add-Note-New.aspx', {
    Type: type, ID: context.userId, Module: 'agreement', ModuleID: context.agreementId, ModuleOrdinal: context.agreementNum
  });
  // A note or a task is added and edited in the agreement note and task
  // form: the case form (UnionSuite Cases: Note) for an agreement (owner,
  // 8 December 2026), on the Agreements_CreateNote shortcut. Type=task opens
  // it on Task; Ordinal opens a saved note or task, which knows which it is.
  const agreementNoteForm = (values = {}) => ({context}) => page('/Agreements_CreateNote', {
    AgreementID: context.agreementId, AgreementNum: context.agreementNum,
    ...(values.type ? {Type: values.type} : {}),
    ...(values.saved ? {Ordinal: context.ordinal} : {})
  });
  // Add note is a composer once the page has them: defined below, after
  // the composer helper.
  const addNotePopup = () => popup('agreements.add-note', 'Add note', 'plus',
    agreementNoteForm(),
    'Add note', refreshList('us-action-agreements-add-note'), formWidth);
  popup('agreements.upload-attachment', 'Upload', 'ti-upload',
    addNoteForm('attachmentonly'),
    'Add attachment', refreshList('us-action-agreements-upload-attachment'), {maxWidth: 960});
  popup('agreements.add-contact', 'Add contact', 'plus',
    ({context}) => page('/Agreements_ManageContacts', {AgreementID: context.agreementId}),
    'Manage contacts', refreshList('us-action-agreements-add-contact'));
  // Composers (US-INLINE-COMPOSER), as the case page's adds (owner,
  // 7 December 2026: the agreement's shared sections work as the case's).
  // The add button opens a composer in its own section and KEY-form is the
  // full form: the composer's More options, and the banner's Actions item.
  // A page without US-INLINE-COMPOSER answers false, and the add stays the
  // popup it was.
  function composer(key, spec) {
    const composers = window.UnionSuiteComposers;
    if (!composers?.define) return false;
    composers.define(key, {context: {agreementId, agreementNum, userId}, recordKey: ['agreementId'], owner: 'UnionSuite', source: 'ActionDefinitions.js:' + key, ...spec});
    return true;
  }

  // A quick add's answer: the new record's {Ordinal}.
  async function quickAdd(path, body) {
    const response = await cloudToolz(path, {method: 'POST', body: JSON.stringify(body)});
    return response.json().catch(() => ({}));
  }

  // Notes: the case page's Add note (owner, 8 December 2026). The note, and
  // a follow-up with its date, which makes the note a task too. An
  // agreement's notes have one category, Agreement, as the full form
  // saves, so the case composer's Category list is left out. More options
  // is the agreement note and task form, opened on Note. The save is
  // CloudToolz /ca/quick-add/note, the cases flow /cases/quick-add/note for
  // an agreement: it answers {Ordinal}.
  composer('agreements.add-note', {
    label: 'Add note',
    form: {href: agreementNoteForm(), title: 'Add note'},
    lists: values => values.FollowUp ? ['us-action-agreements-add-note', 'us-action-agreements-add-task'] : ['us-action-agreements-add-note'],
    arrive: 'top',
    composer: {
      kind: 'note', label: 'New note', save: 'Save note',
      main: {type: 'textarea', name: 'Note', label: 'Note', placeholder: 'Write a note…', required: 'Write the note first.'},
      fields: [
        {type: 'checkbox', name: 'FollowUp', label: 'Follow up'},
        {type: 'date', name: 'FollowUpDate', label: 'Follow-up date', shownBy: 'FollowUp', required: 'Choose a follow-up date.'}
      ],
      submit: (values, context) => quickAdd('/ca/quick-add/note', {AgreementID: context.agreementId, AgreementNum: context.agreementNum, Note: values.Note, Category: 'Agreement',
        FollowUp: Boolean(values.FollowUp), FollowUpDate: values.FollowUp ? values.FollowUpDate : ''}),
      saved: values => values.FollowUp ? 'Note saved, with a follow-up task.' : 'Note saved.',
      failed: 'The note could not be saved. Try again.'
    }
  }) || addNotePopup();

  // Tasks: the case page's Add task. One line and an optional due date; it
  // stays open for the next one, and the new task lands at the end of the
  // outstanding ones. More options is the agreement note and task form,
  // opened on Task (owner, 8 December 2026, as the case's is). The save is
  // CloudToolz /ca/quick-add/task, the cases flow /cases/quick-add/task for
  // an agreement: it answers {Ordinal}.
  const addTaskForm = agreementNoteForm({type: 'task'});
  composer('agreements.add-task', {
    label: 'Add task',
    form: {href: addTaskForm, title: 'Add task'},
    // A task is a note with follow-up, so the Notes list gains it too.
    lists: () => ['us-action-agreements-add-task', 'us-action-agreements-add-note'],
    arrive: 'bottom',
    // In a timeline a task shows as its note.
    feed: ['note'],
    composer: {
      kind: 'task', label: 'New task', save: 'Save task', keepOpen: true,
      main: {type: 'text', name: 'Task', label: 'Task', placeholder: 'What needs doing…', required: 'Write the task first.'},
      fields: [{type: 'date', name: 'DueDate', label: 'Due Date', showLabel: true}],
      submit: (values, context) => quickAdd('/ca/quick-add/task', {AgreementID: context.agreementId, AgreementNum: context.agreementNum, Task: values.Task, DueDate: values.DueDate}),
      saved: 'Task added.', failed: 'The task could not be added. Try again.'
    }
  }) || popup('agreements.add-task', 'Add task', 'plus', addTaskForm,
    'Add task', refreshList('us-action-agreements-add-task'), formWidth);

  // Meetings: the case page's Add meeting. A title, the date, and an
  // optional start time and location; the type, matter and attendees are
  // More options (the Schedule meeting form). The new meeting takes its
  // place by date. The save is CloudToolz /ca/quick-add/meeting, the cases
  // flow /cases/quick-add/meeting for an agreement: it answers {Ordinal}.
  const addMeetingForm = ({context}) => page('/Agreements_CreateMeeting', {AgreementID: context.agreementId, AgreementOrdinal: context.agreementNum});
  const localToday = () => {
    const now = new Date();
    return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  };
  composer('agreements.add-meeting', {
    label: 'Add meeting',
    form: {href: addMeetingForm, title: 'Schedule meeting'},
    lists: () => ['us-action-agreements-add-meeting'],
    arrive: {field: 'Date', attribute: 'data-us-meeting-date', order: 'ascending'},
    composer: {
      kind: 'meeting', label: 'New meeting', save: 'Save meeting',
      main: {type: 'text', name: 'Title', label: 'Meeting title', placeholder: 'Meeting title…', required: 'Give the meeting a title.'},
      fields: [
        {type: 'date', name: 'Date', label: 'Meeting date', required: 'Choose the meeting date.'},
        {type: 'time', name: 'Time', label: 'Start time'},
        {type: 'text', name: 'Location', label: 'Location', placeholder: 'Location', width: 'grow'}
      ],
      // A past date is usually a slip, but past meetings are recorded too.
      confirm: values => values.Date && values.Date < localToday()
        ? 'That date has passed. Save the meeting anyway?' : null,
      // DateTime is the two together for the meeting's datetime column:
      // local time with no offset, and midnight when no start time is given.
      submit: (values, context) => quickAdd('/ca/quick-add/meeting', {AgreementID: context.agreementId, AgreementNum: context.agreementNum, Title: values.Title, Date: values.Date,
        Time: values.Time, DateTime: values.Date + 'T' + (values.Time || '00:00').slice(0, 5) + ':00', Location: values.Location}),
      saved: 'Meeting saved.', failed: 'The meeting could not be saved. Try again.'
    }
  }) || popup('agreements.add-meeting', 'Add meeting', 'plus', addMeetingForm,
    'Schedule meeting', refreshList('us-action-agreements-add-meeting'), formWidth);
  popup('agreements.add-milestone', 'Add milestone', 'plus',
    addNoteForm('milestone'),
    'Add milestone', refreshList('us-action-agreements-add-milestone'), formWidth);

  // ── Agreement details ───────────────────────────────────────
  // One editor with a Section parameter; a heading button cannot carry data
  // attributes, so each section is its own action. The panels it edits read
  // their IQAs through /api/query (US-FIELD-GROUPS, and US-BANNER-FACTS for
  // the banner's second row), so closing the editor runs those calls again
  // instead of reloading the page. Every field panel shown on the page is
  // refetched, because one edit can change several. Panels on other CCO tabs
  // are skipped: they are not on the page (or are hidden), and a tab loads
  // its panels fresh when it opens.
  // The agreement editor's sections stop at 1060px wide (owner, 5 October
  // 2026); a smaller window keeps the 90%.
  const editorWidth = {maxWidth: 1060};
  const reload = {when: 'close', run: () => {
    document.querySelectorAll('.us-field-groups[data-us-fields-query]').forEach(root => {
      if (root.getClientRects().length) window.UnionSuiteFieldGroups?.reload(root);
    });
    window.UnionSuiteBannerFacts?.reload?.();
  }};
  popup('agreements.edit', 'Update details', 'pencil',
    ({context}) => page('/Agreements_EditAgreement', {AgreementID: context.agreementId, Section: 'Details'}),
    'Edit agreement details', reload, editorWidth);
  popup('agreements.edit-key-dates', 'Update key dates', 'pencil',
    ({context}) => page('/Agreements_EditAgreement', {AgreementID: context.agreementId, Section: 'KeyDates'}),
    'Edit key dates', reload, editorWidth);
  popup('agreements.record-resolution', 'Record resolution', 'pencil',
    ({context}) => page('/Agreements_EditAgreement', {AgreementID: context.agreementId, Section: 'Resolution'}),
    'Record resolution', reload);
  define('agreements.clone', {
    presentation: {label: 'Clone agreement', icon: 'ti-copy', default: 'button', menu: 'menu-item'},
    context: {agreementId},
    action: {type: 'navigate', href: ({context}) => page('/_i4u_/Core/Collective_Agreements/Navigation/Create-Agreement.aspx', {AgreementID: context.agreementId})}
  });

  // ── Communication ───────────────────────────────────────────
  popup('agreements.email-team', 'Email negotiating team', 'ti-mail',
    ({context}) => page('/Agreements_EmailContacts', {AgreementID: context.agreementId}), 'Email negotiating team');
  // The send button in the Contacts heading (owner, 5 October 2026). It hands
  // the contacts on screen to a copy of iMIS's Create communication page (the
  // Communication Creator iPart), as the Email button under a Query Menu
  // report does with the original, so the send is tracked:
  //   <website>/<send page>?query=<IQA path>
  //     &queryparams=[{"Item1":"<filter>","Item2":"<value>"}, …]
  //     &ReturnUrl=<this page>
  // The IQA is API - Communication Recipient List - Contacts (owner, 6 October
  // 2026; before it, API - Communication Recipient List):
  // one prompt, Ordinal (the agreement contact rows to email), and a hidden
  // AgreementOrdinal = @url:AgreementNum filter. Several ordinals go in one
  // value, each in double quotes: "177","183","214" (iMIS's form for a list
  // in an Equals prompt). With a group, role or search filter on, Ordinal
  // carries the rows still shown; with nothing filtered it is blank, so the
  // whole agreement is emailed, including rows past the first page. The
  // agreement goes in queryparams under the IQA's prompt name,
  // AgreementOrdinal: the Communication Creator runs the query on the
  // server, not from this page's address, and ignored "@url:AgreementNum"
  // (24 October 2026).
  // AgreementID goes too: the send page (us-agreement-comms on its
  // Communication Creator iPart) puts "Agreement A107 –" at the start
  // of the subject, where staff cannot remove it (US-SUBJECT-TAG). So do
  // AgreementNum, Audience=Staff and CommunicationType=Email: after the send
  // the page links the log row to the agreement with them (US-COMMS-LOG).
  // It navigates rather than opening a popup, although the page sits in the
  // Popups folder: the Communication Creator returns to ReturnUrl when it
  // finishes, which would load this page inside a popup.
  // Icon only in the heading, a labelled item in menus.
  const emailContacts = {
    // The send page, under the current website (owner, 5 October 2026).
    page: '/_i4u_/Core/Collective_Agreements/v2/Popups/Send-Email-Contacts.aspx',
    query: '$/_i4u_/Core/CA/v2/API - Communication Recipient List - Contacts',
    ordinalFilter: 'Ordinal',
    // The IQA's own prompt name. "@url:AgreementNum" passed /api/query but
    // the send ignored it and counted every agreement's contacts (151
    // against 1; iMIS's confirmation, dev tenant, 24 October 2026).
    agreementFilter: 'AgreementOrdinal'
  };
  // The tiles' ordinals, all of them and those the filters leave shown.
  // A tile without its ordinal (a template from before data-us-contact-
  // ordinal) cannot be sent, so a list missing any ordinal stops the send.
  function contactOrdinals(wrapper) {
    const rows = wrapper ? [...wrapper.querySelectorAll('.QueryTemplateSet > section')]
      .map(section => ({section, ordinal: section.querySelector('[data-us-contact-ordinal]')?.getAttribute('data-us-contact-ordinal')?.trim()})) : [];
    if (rows.some(row => !row.ordinal)) {
      throw new Error('The contacts list does not mark each contact\'s ordinal (data-us-contact-ordinal in its Query Template), so the email cannot be limited to the contacts shown.');
    }
    const shown = rows.filter(row => !row.section.hidden && !row.section.hasAttribute('data-us-query-search-hidden'));
    return {total: rows.length, shown: shown.map(row => row.ordinal)};
  }
  // The current website's path (/UTNewTheme), as the native Email button
  // uses. gWebRoot is the virtual directory (usually blank), not the website.
  function websitePath(path) {
    const site = window.gWebSiteRoot || clientContext().websiteRoot || '';
    const root = site ? new URL(String(site), location.origin).pathname.replace(/\/+$/, '') : '';
    return new URL(root + path, location.origin);
  }
  // The send page's address: the record (AgreementID for the subject tag,
  // AgreementNum for the log row), audience and channel (US-COMMS-LOG), the
  // recipients query and its filters, and where to come back to.
  function sendPage(target, context, audience, filters) {
    const url = websitePath(target.page);
    url.searchParams.set('AgreementID', context.agreementId);
    url.searchParams.set('AgreementNum', context.agreementNum);
    url.searchParams.set('Audience', audience);
    url.searchParams.set('CommunicationType', 'Email');
    url.searchParams.set('query', target.query);
    url.searchParams.set('queryparams', JSON.stringify(filters));
    url.searchParams.set('ReturnUrl', location.pathname + location.search);
    return url.href;
  }
  define('agreements.email-contacts', {
    presentation: {label: 'Email contacts', icon: 'ti-send', default: 'button', header: 'icon', menu: 'menu-item'},
    context: {agreementId, agreementNum},
    action: {type: 'function', recordKey: ['agreementId'],
      // Read the rows when the button is pressed, not when it is drawn: the
      // filters change without the action being checked again.
      run: ({context, wrapper, trigger}) => {
        const {total, shown} = contactOrdinals(wrapper);
        if (!total) throw new Error('This agreement has no contacts to email.');
        // The section's checklist (US-CONTACT-VIEWS; owner, 7 December
        // 2026): while Select is on the email goes to the ticked contacts,
        // shown or not, and never to the whole agreement.
        const views = window.UnionSuiteContactViews;
        const ticked = views?.selection(trigger) ?? views?.selection(wrapper) ?? null;
        if (ticked && !ticked.length) {
          views.nudge(trigger);
          views.nudge(wrapper);
          throw new Error('Tick who to email, or turn Select off to email the contacts shown.');
        }
        // Every row filtered out: nothing on screen to email, and a blank
        // Ordinal would mean the whole agreement.
        if (!ticked && !shown.length) throw new Error('No contacts are shown to email. Clear the filter and try again.');
        const ordinals = ticked || (shown.length < total ? shown : []);
        // The send leaves the page: the button's paper plane takes off
        // until the browser goes, as the case's Email parties does
        // (data-us-sending; US-SENDING in zUnionSuite.css; owner,
        // 8 December 2026). The cases section clears it on pageshow, so
        // Back does not return to a flying plane.
        const plane = trigger?.querySelector?.('.ti')?.parentElement;
        if (plane) plane.dataset.usSending = '';
        location.assign(sendPage(emailContacts, context, 'Staff', [
          {Item1: emailContacts.ordinalFilter, Item2: ordinals.map(ordinal => '"' + ordinal + '"').join(',')},
          {Item1: emailContacts.agreementFilter, Item2: String(context.agreementNum)}
        ]));
      }}
  });

  // The crown on a Staff contact that is not the Lead (owner, 7 December
  // 2026), as the case team's cards have (cases.set-lead-staff): makes that
  // person the agreement's lead staff member. CloudToolz
  // POST /ca/quick-update/set-lead-staff sets the agreement's StaffLeadID
  // (flow CA: Quick Update - Set Lead Staff, built by
  // prototypes/wip/agreement-page/flows/build-flows.cjs). The body carries
  // the person's iMIS ID (StaffID, from the tile's data-us-contact-id) and
  // the contact row's ordinal. The crown then moves on the page and the
  // tile slides to the top of its group (US-CONTACT-VIEWS), and the
  // banner's Lead staff fact reloads.
  define('agreements.set-lead', {
    presentation: {label: 'Make lead', icon: 'ti-crown', default: 'button', row: 'icon', menu: 'menu-item'},
    context: {agreementId, agreementNum, ordinal: rowOrdinal,
      staffId: {from: 'closest', selector: '[data-us-contact-id]', attribute: 'data-us-contact-id', required: true,
        validate: value => /^[A-Za-z0-9_-]+$/.test(String(value)) || 'Invalid staff ID.'}},
    action: {type: 'function', recordKey: ['agreementId', 'ordinal'],
      run: ({context}) => quickAdd('/ca/quick-update/set-lead-staff', {
        AgreementID: context.agreementId, AgreementNum: context.agreementNum,
        StaffID: context.staffId, ContactOrdinal: context.ordinal
      }),
      refresh: {when: 'success', run: env => {
        window.UnionSuiteBannerFacts?.reload?.();
        const tile = env.trigger?.closest('.us-contact-tile');
        if (!window.UnionSuiteContactViews?.leadChanged(tile)) return env.refresh.originReport();
      }},
      successMessage: 'Lead staff updated.'}
  });

  // Email members (owner, 6 October 2026): every member the agreement
  // covers, through the member send page, as Email contacts does for the
  // contacts. The page's Communication Creator iPart carries
  // us-agreement-comms us-agreement-comms--members (the subject tag, and the
  // log row's Audience=Members), and a Content HTML iPart above it shows the
  // count only (us-send-recipients--summary) with a link back to the
  // agreement's Coverage tab. The IQA, API - Communication Recipient List -
  // Members, takes the agreement's ordinal directly in its AgreementOrdinal
  // filter: queryparams=[{"Item1":"AgreementOrdinal","Item2":"123"}]. A
  // value passed through @url:AgreementNum did not filter reliably (owner,
  // 6 October 2026).
  // A labelled button, send icon and "Email Members", in the Covered Members
  // report's heading, and a labelled item in the banner's Actions menu
  // (owner, 6 October 2026). It emails every covered member, whatever the
  // report's own filters show, so it is drawn in the danger tone (red) to
  // say it matters and needs care.
  const emailMembers = {
    page: '/_i4u_/Core/Collective_Agreements/v2/Popups/SendEmail-Members.aspx',
    query: '$/_i4u_/Core/CA/v2/API - Communication Recipient List - Members',
    agreementFilter: 'AgreementOrdinal'
  };
  define('agreements.email-members', {
    presentation: {label: 'Email Members', icon: 'ti-send', default: 'button', header: 'button', menu: 'menu-item', tone: 'danger'},
    context: {agreementId, agreementNum},
    action: {type: 'function', recordKey: ['agreementId'],
      run: ({context}) => location.assign(sendPage(emailMembers, context, 'Members', [
        {Item1: emailMembers.agreementFilter, Item2: String(context.agreementNum)}
      ]))}
  });

  // ── Terms and coverage ──────────────────────────────────────
  popup('agreements.add-term', 'Add term', 'plus',
    ({context}) => page('/_i4u_/Core/Collective_Agreements/Layouts/Popups/Add-or-Update-Term.aspx', {AgreementOrdinal: context.agreementNum}),
    'Add term', refreshList('us-action-agreements-add-term'), formWidth);
  // The page removes several terms at once (owner, 4 October 2026: "Bulk remove").
  popup('agreements.remove-terms', 'Bulk remove', 'trash',
    ({context}) => page('/_i4u_/Core/Collective_Agreements/v2/Popups/Delete_Terms.aspx', {AgreementID: context.agreementId, AgreementNum: context.agreementNum}),
    'Remove terms', refreshList('us-action-agreements-add-term'));
  popup('agreements.edit-coverage', 'Update coverage', 'pencil',
    ({context}) => page('/_i4u_/Core/Collective_Agreements/v2/Popups/Coverage.aspx', {AgreementID: context.agreementId, AgreementNum: context.agreementNum}),
    'Edit coverage rules', {when: 'close', targets: [{type: 'origin-report'}]});
  // Layout v2 (index-v2.html): the Add scheduled increase BeyondForm, on its
  // own popup page (owner, 5 October 2026).
  popup('agreements.add-increase', 'Add increase', 'plus',
    ({context}) => page('/_i4u_/Core/Collective_Agreements/v2/Popups/Add-Scheduled-Increase.aspx', {AgreementID: context.agreementId, AgreementNum: context.agreementNum}),
    'Add scheduled increase', {when: 'close', targets: [{type: 'origin-report'}]}, formWidth);

  // ── Row actions (read the record from the row's data-ordinal) ─
  // Open actions sit on the row's own title, which keeps its text as a link
  // (as home.open-task does). Edit actions are icon buttons.
  const openLink = {useAuthoredLabel: true, default: 'link'};
  const editIcon = {icon: 'pencil', default: 'button', row: 'icon', menu: 'menu-item'};
  // Closing a row's popup refreshes only that row (owner, 3 October 2026, as
  // the old page did for contact cards). A row whose template names its own
  // API IQA (data-us-row-query, as the contact tiles do) is patched from one
  // /api/query call; any other row is swapped from a fetch of the list.
  function refreshRow(env) {
    const row = env.trigger?.closest('[data-us-row-query]');
    if (row && window.UnionSuiteRowPatch) return window.UnionSuiteRowPatch.refresh(row);
    return env.refresh.originReport({row: '[data-ordinal="' + env.context.ordinal + '"]'});
  }
  // sizing: optional popup size options (maxWidth, maxHeight) over the 90%.
  function rowPopup(key, label, presentation, href, title, sizing) {
    define(key, {
      presentation: {label, ...presentation},
      context: {agreementId, agreementNum, ordinal: rowOrdinal},
      action: {type: 'popup', recordKey: ['agreementId', 'ordinal'], href, popup: {title, width: '90%', height: '90%', ...sizing},
        refresh: {when: 'close', run: refreshRow}}
    });
  }
  const noteDetails = mode => ({context}) => page('/_i4u_/Core/Zidebar/NoteDetails.aspx', {
    NoteOrdinal: context.ordinal, AgreementID: context.agreementId, ...(mode ? {[mode]: 'true'} : {})
  });
  // A row's edit is a pencil at its end everywhere on the page, and task,
  // milestone and meeting titles are plain text (owner, 6 and 7 October
  // 2026): these popups open forms that change the record. The open-link
  // actions remain for the earlier templates' title links.
  // A note or a task opens in the agreement note and task form with its
  // Ordinal (owner, 8 December 2026), as the case's do: they were the note
  // details page.
  const savedNoteForm = agreementNoteForm({saved: true});
  rowPopup('agreements.view-note', 'Open note', openLink, savedNoteForm, 'Edit note', formWidth);
  // The button on a ledger or reading note row (us-notes--ledger,
  // us-notes--reading); it was an eye. Its key stays, so the templates need
  // no change.
  rowPopup('agreements.preview-note', 'Edit note', editIcon, savedNoteForm, 'Edit note', formWidth);
  const taskForm = savedNoteForm;
  const taskTitle = 'Edit task';
  rowPopup('agreements.view-task', 'Open task', openLink, taskForm, taskTitle, formWidth);
  rowPopup('agreements.edit-task', 'Edit task', editIcon, taskForm, taskTitle, formWidth);
  // The earlier task template's eye button, a pencil now too.
  rowPopup('agreements.preview-task', 'Edit task', editIcon, taskForm, taskTitle, formWidth);
  rowPopup('agreements.view-milestone', 'Open milestone', openLink, noteDetails('Milestones'), 'Milestone', formWidth);
  rowPopup('agreements.edit-milestone', 'Edit milestone', editIcon, noteDetails('Milestones'), 'Milestone', formWidth);
  const meetingForm = ({context}) => page('/Agreements_EditMeeting', {AgreementID: context.agreementId, AgreementOrdinal: context.agreementNum, MeetingOrdinal: context.ordinal});
  rowPopup('agreements.view-meeting', 'Open meeting', openLink, meetingForm, 'Edit meeting', formWidth);
  rowPopup('agreements.edit-meeting', 'Edit meeting', editIcon, meetingForm, 'Edit meeting', formWidth);
  rowPopup('agreements.edit-contact', 'Edit contact', editIcon,
    ({context}) => page('/_i4u_/Core/Collective_Agreements/Contact/Edit-Contact-Information.aspx', {ID: context.ordinal}),
    'Edit contact', formWidth);
  rowPopup('agreements.edit-term', 'Edit term', editIcon,
    ({context}) => page('/_i4u_/Core/Collective_Agreements/Layouts/Popups/Add-or-Update-Term.aspx', {AgreementOrdinal: context.agreementNum, TermOrdinal: context.ordinal}),
    'Update term', formWidth);
  // The increase row's pencil (owner, 5 October 2026). An edit can change
  // the group totals, so closing it refreshes the whole list, as Add
  // increase does, rather than the one row.
  define('agreements.edit-increase', {
    presentation: {label: 'Edit increase', ...editIcon},
    context: {agreementId, agreementNum, ordinal: rowOrdinal},
    action: {type: 'popup', recordKey: ['agreementId', 'ordinal'],
      href: ({context}) => page('/_i4u_/Core/Collective_Agreements/v2/Popups/Edit-Scheduled-Increase.aspx', {AgreementNum: context.agreementNum, IncreaseOrdinal: context.ordinal}),
      popup: {title: 'Edit scheduled increase', width: '90%', height: '90%', ...formWidth},
      refresh: {when: 'close', targets: [{type: 'origin-report'}]}}
  });

  // ── CloudToolz ──────────────────────────────────────────────
  // Every CloudToolz call stores a short-lived ZenToken in iMIS first; CloudToolz
  // reads it back to verify the request. The base URL is read once per page.
  let cloudToolzUrl = null;

  function token() {
    const value = document.getElementById('__RequestVerificationToken')?.value;
    if (!value) throw new Error('The request verification token is unavailable.');
    return value;
  }

  function clientContext() {
    try { return JSON.parse(document.getElementById('__ClientContext')?.value || '{}'); }
    catch (_) { return {}; }
  }

  // /api/query rows are flat alias-keyed objects; older endpoints return
  // Name/Value property lists. Read either, ignoring case.
  function propertyValue(item, name) {
    const unwrap = value => value && typeof value === 'object' && '$value' in value ? value.$value : value;
    const properties = unwrap(item?.Properties)?.$values;
    if (Array.isArray(properties)) {
      const match = properties.find(entry => String(entry.Name).toLowerCase() === name.toLowerCase());
      return match ? unwrap(match.Value) : undefined;
    }
    const key = Object.keys(item || {}).find(entry => entry.toLowerCase() === name.toLowerCase());
    return key ? unwrap(item[key]) : undefined;
  }

  async function baseUrl() {
    if (cloudToolzUrl) return cloudToolzUrl;
    const params = new URLSearchParams({QueryName: '$/ZENTSO/Security/CloudToolzUrl'});
    const response = await fetch('/api/query?' + params, {credentials: 'same-origin', headers: {RequestVerificationToken: token()}});
    if (!response.ok) throw new Error('The CloudToolz URL query failed (HTTP ' + response.status + ').');
    const data = await response.json();
    const url = propertyValue(data?.Items?.$values?.[0], 'Description');
    if (!url) throw new Error('The CloudToolz URL is not configured in iMIS.');
    cloudToolzUrl = String(url).replace(/\/$/, '');
    return cloudToolzUrl;
  }

  async function storeZenToken(context) {
    const property = (name, value) => ({$type: 'Asi.Soa.Core.DataContracts.GenericPropertyData, Asi.Contracts', Name: name, Value: value});
    const response = await fetch('/api/ZenTokens', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {'Content-Type': 'application/json', RequestVerificationToken: token()},
      body: JSON.stringify({
        $type: 'Asi.Soa.Core.DataContracts.GenericEntityData, Asi.Contracts',
        EntityTypeName: 'ZenTokens',
        Properties: {$type: 'Asi.Soa.Core.DataContracts.GenericPropertyDataCollection, Asi.Contracts', $values: [
          property('PartyId', context.loggedInPartyId),
          property('ID', context.loggedInPartyId),
          property('SelectedPartyId', context.selectedPartyId),
          property('RequestVerificationToken', token()),
          property('UtcUnixTimeStamp', Date.now())
        ]}
      })
    });
    if (!response.ok) throw new Error('The ZenToken could not be stored (HTTP ' + response.status + ').');
    tokenStoredAt = Date.now();
  }

  // A stored ZenToken lasts 60 seconds (owner, 17 November 2026). A
  // prepared call older than this, less a margin, gets a new one first.
  // The signed-in user's details (__ClientContext) are in the page's body,
  // and a call made as the theme loads can run before the browser has read
  // that far (owner, 5 December 2026: the case access check stored a
  // ZenToken with no party ID, iMIS refused it with HTTP 400, the check
  // failed and a restricted case opened). So a call waits for them: until
  // the element is in, or the whole page has been read.
  const CONTEXT_POLL_MS = 20;

  function contextRead() {
    const there = () => document.readyState !== 'loading' || Boolean(document.getElementById('__ClientContext'));
    if (there()) return Promise.resolve();
    return new Promise(resolve => {
      const timer = setInterval(() => {
        if (!there()) return;
        clearInterval(timer);
        resolve();
      }, CONTEXT_POLL_MS);
    });
  }

  async function signedInContext() {
    await contextRead();
    const context = clientContext();
    if (!context.loggedInPartyId) throw new Error('The signed-in user is not known (__ClientContext has no loggedInPartyId).');
    return context;
  }

  const ZEN_TOKEN_MS = 60000;
  const ZEN_TOKEN_MARGIN_MS = 10000;
  let tokenStoredAt = 0;

  function send(url, path, init, context) {
    return fetch(url + path, {
      ...init,
      headers: {
        ...(init.body ? {'Content-Type': 'application/json'} : {}),
        RequestVerificationToken: token(),
        SelectedPartyId: context.selectedPartyId,
        LoggedInPartyId: context.loggedInPartyId,
        WebsiteKey: window.gWebsiteKey || ''
      }
    });
  }

  async function cloudToolz(path, init = {}) {
    const context = await signedInContext();
    const url = await baseUrl();
    await storeZenToken(context);
    const response = await send(url, path, init, context);
    if (!response.ok) {
      // The response goes with the error, for a caller that reads the
      // endpoint's own message (the case access check's 400).
      const error = new Error('CloudToolz ' + path.split('?')[0] + ' failed (HTTP ' + response.status + ').');
      error.response = response;
      throw error;
    }
    return response;
  }

  // For a call that may have to go as the page closes. cloudToolz() first
  // waits for the base URL and a new ZenToken, and a page that is unloading
  // cancels those requests, so the call itself is never sent.
  // prepareCloudToolz() does both early (when the user confirms);
  // sendPreparedCloudToolz() then starts the call at once on that token.
  async function prepareCloudToolz() {
    const context = await signedInContext();
    await baseUrl();
    await storeZenToken(context);
  }

  // Null when nothing is prepared, or when the token is too old for a call
  // that can still wait for a new one. A keepalive call (the page is
  // closing) goes on whatever token there is: nothing can follow it.
  function sendPreparedCloudToolz(path, init = {}) {
    if (!cloudToolzUrl || !tokenStoredAt) return null;
    if (!init.keepalive && Date.now() - tokenStoredAt > ZEN_TOKEN_MS - ZEN_TOKEN_MARGIN_MS) return null;
    return send(cloudToolzUrl, path, init, clientContext());
  }

  // Status for a task or milestone note. action: Complete | In Progress | Not Complete.
  function saveItemStatus(ordinal, action, noteType) {
    return cloudToolz('/ca/complete-task', {method: 'POST', body: JSON.stringify({TaskID: ordinal, Action: action, NoteType: noteType})});
  }

  // Whether the signed-in user may read a restricted note (owner, 6 October
  // 2026). CloudToolz knows the user from the call, as for complete-task,
  // checks the note's access (Open, Individual, Team) and answers
  // {Access: 'Granted' | 'Restricted', Note}; the text comes only when granted.
  // A case's note asks the cases flow (owner, 18 November 2026), which checks
  // the note's own case as well as the note; it reads the case from the
  // note, and the page's CaseID and CaseNum only go with it.
  async function noteAccess(ordinal) {
    const page = new URLSearchParams(location.search);
    const caseId = page.get('CaseID') || '';
    const response = caseId
      ? await cloudToolz('/cases/quick/note-access', {method: 'POST',
        body: JSON.stringify({NoteOrdinal: ordinal, CaseID: caseId, CaseNum: page.get('CaseNum') || ''})})
      : await cloudToolz('/ca/note-access', {method: 'POST', body: JSON.stringify({NoteOrdinal: ordinal})});
    return response.json();
  }

  // A term's status from the row's quick edit (us-term__status-button;
  // owner, 6 October 2026), as complete-task saves a task's. Action is the
  // status as shown: Negotiating | Included | Not Included.
  function saveTermStatus(ordinal, action) {
    return cloudToolz('/ca/quick-edit-term', {method: 'POST', body: JSON.stringify({TermID: ordinal, Action: action})});
  }

  // One term deleted from its row's bin (owner, 6 October 2026), as the
  // status quick edit saves. The heading's Bulk remove keeps the
  // Delete_Terms.aspx popup for several terms.
  function deleteTerm(ordinal) {
    return cloudToolz('/ca/quick-delete-term', {method: 'POST', body: JSON.stringify({TermID: ordinal})});
  }

  // The agreement's milestones in their new order (US-MILESTONE-ORDER;
  // owner, 7 October 2026), each with its SortOrder, 1 for the first. The
  // flow (CA: Quick Update - Reorder Milestones; owner, 8 December 2026)
  // checks the agreement as the other quick updates do and writes each
  // milestone's SortOrder in iMIS and CloudToolz. Until the notes table
  // gains a field for it, that is the note's CaseOrdinal, which an
  // agreement's notes do not use; the Milestones IQA sorts on it.
  function saveMilestoneOrder(ordinals) {
    const page = new URLSearchParams(location.search);
    return cloudToolz('/ca/quick-update/reorder-milestones', {
      method: 'POST',
      body: JSON.stringify({
        AgreementID: page.get('AgreementID') || '',
        AgreementNum: page.get('AgreementNum') || '',
        Milestones: ordinals.map((ordinal, index) => ({Ordinal: Number(ordinal), SortOrder: index + 1}))
      })
    });
  }

  window.UnionSuiteAgreements = Object.freeze({cloudToolz, prepareCloudToolz, sendPreparedCloudToolz, saveItemStatus, saveTermStatus, deleteTerm, saveMilestoneOrder, noteAccess, version: '1.0'});

  // The bin in an open term row: asks first, deletes, then refreshes the
  // terms list it sits in. A failed delete leaves the row and says so.
  // Once deleted, the row's words fly into the bin (US-TERM-DELETE, the word
  // vacuum; owner, 6 October 2026) before the list refreshes.
  define('agreements.delete-term', {
    presentation: {label: 'Delete term', icon: 'trash', tone: 'danger', default: 'button', row: 'icon', menu: 'menu-item'},
    context: {agreementId, agreementNum, ordinal: rowOrdinal},
    action: {type: 'function', recordKey: ['agreementId', 'ordinal'],
      confirm: {message: 'Delete this term? This cannot be undone.'},
      run: async ({context, trigger}) => {
        await deleteTerm(context.ordinal);
        // The term is gone by now, so a failed animation only logs.
        const section = trigger?.closest('.QueryTemplateSet > section');
        try {
          if (section) await window.UnionSuiteTermDelete?.play(section, trigger);
        } catch (error) {
          console.warn('[agreements.delete-term] The delete animation failed:', error);
        }
        return {deleted: true};
      },
      refresh: {when: 'success', targets: [{type: 'origin-report'}]},
      successMessage: 'Term deleted.'}
  });

  // US-TERMS in zUnionSuite.js: a status change shows at once and reverts
  // with "Not saved" if this throws (an HTTP error from CloudToolz does).
  window.UnionSuiteTermStatus?.defineSaver?.(({ordinal, label}) => saveTermStatus(ordinal, label));

  // US-MILESTONE-ORDER in zUnionSuite.js: Save order keeps the new order
  // and says "Order not saved" if this throws.
  window.UnionSuiteMilestoneOrder?.defineSaver?.(({ordinals}) => saveMilestoneOrder(ordinals));

  // Show note on a restricted note (US-NOTES-RESTRICTED in zUnionSuite.js).
  // Granted shows the text; Restricted reads as denied ("You don't have
  // permission…"); any other answer reads as a failed check.
  window.UnionSuiteRestrictedNotes?.defineLoader?.(async ({ordinal}) => {
    const data = await noteAccess(ordinal);
    const access = String(propertyValue(data, 'Access') ?? '').trim().toLowerCase();
    if (access === 'granted') return String(propertyValue(data, 'Note') ?? '');
    if (access === 'restricted') {
      const denied = new Error('Access to this note is restricted.');
      denied.denied = true;
      throw denied;
    }
    throw new Error('The note access check gave no answer (Access was "' + access + '").');
  });

  // Agreement task rows carry data-us-task-save="agreements.item-status".
  window.UnionSuiteTaskRows?.defineSaver?.('agreements.item-status', async ({root, done}) => {
    const ordinal = (root.getAttribute('data-us-task-ordinal') || '').trim();
    if (!/^\d+$/.test(ordinal)) throw new Error('The agreement task has no ordinal.');
    await saveItemStatus(ordinal, done ? 'Complete' : 'Not Complete', root.getAttribute('data-us-task-note-type') || 'Task');
  });

  // ── Attachments ─────────────────────────────────────────────
  // The file is read from the nearest element that names one: an attachment
  // row (us-attachment), or an activity timeline card whose IQA returns the
  // Data-us-file-* columns (a logged email or an attachment added; owner,
  // 21 October 2026).
  const fileHolder = '[data-us-file-id]';
  const attachmentRow = {
    ordinal: rowOrdinal,
    uniqueId: {from: 'closest', selector: fileHolder, attribute: 'data-us-file-id', required: true},
    branch: {from: 'closest', selector: fileHolder, attribute: 'data-us-file-branch', required: true},
    fileName: {from: 'closest', selector: fileHolder, attribute: 'data-us-file-name'}
  };

  async function downloadFile(context) {
    const query = new URLSearchParams({uniqueid: context.uniqueId, branch: context.branch, delordinal: context.ordinal});
    const response = await cloudToolz('/flowz/sharepoint/download?' + query, {method: 'GET'});
    const data = await response.json();
    if (!data?.Base64string) throw new Error('The download returned no file.');
    // A data: URL, not a blob: URL — Firefox ignores download on blob: URLs.
    const link = document.createElement('a');
    link.href = 'data:application/octet-stream;base64,' + data.Base64string;
    link.download = data.FileName || context.fileName || 'file';
    document.body.append(link);
    link.click();
    link.remove();
    return {downloaded: link.download};
  }

  define('agreements.download-attachment', {
    presentation: {label: 'Download', icon: 'ti-download', default: 'button', row: 'icon', menu: 'menu-item'},
    context: attachmentRow,
    action: {type: 'function', recordKey: ['ordinal'], run: ({context}) => downloadFile(context), successMessage: 'Download started.'}
  });

  // Viewing opens the file through the same download until a CloudToolz view
  // endpoint exists (the old page's view modal was a placeholder).
  define('agreements.view-attachment', {
    presentation: {label: 'View', icon: 'ti-eye', default: 'button', row: 'icon', menu: 'menu-item'},
    context: attachmentRow,
    action: {type: 'function', recordKey: ['ordinal'], run: ({context}) => downloadFile(context)}
  });

  // Inline name/tag editing is US-ATTACHMENTS in zUnionSuite.js;
  // this action opens the editor on the row and saves through CloudToolz.
  define('agreements.edit-attachment', {
    presentation: {label: 'Edit name and tags', icon: 'pencil', default: 'button', row: 'icon', menu: 'menu-item'},
    context: {ordinal: rowOrdinal},
    action: {type: 'function', recordKey: ['ordinal'], run: ({trigger}) => window.UnionSuiteAttachments.edit(trigger.closest('.us-attachment'))}
  });
})();

/* Case page actions (20 October 2026; promoted from the case page
   prototype's case-actions.candidate.js).

   The case page is /Cases_ManageCase?CaseID=C202&CaseNum=198 (the case
   reference and the i4u_UT_Cases Ordinal), as the contact page's case links
   build it. Every action reads both from the page URL.

   POPUP PAGES AND ENDPOINTS ARE PROPOSED. The Cases_* shortcuts follow the
   agreement pattern and have not been checked against the live site, and
   the /cases/* CloudToolz endpoints are not built yet (case page README,
   open decisions 1 and 3). A missing page opens as an error in its popup; a
   missing endpoint fails the save, which says so. Every composer posts to
   the owner's /cases/quick-add/* (20 October 2026): note, task, meeting,
   attachment, staff and contact (the add party composer). Each body starts
   with CaseID and CaseNum, both from the page URL.

   Reused from the agreement actions above:
   - The CloudToolz call (UnionSuiteAgreements). The case task tick posts
     through it to the cases flow /cases/complete-task (cases.item-status
     below), not the agreements /ca/complete-task.
   - The restricted note loader, defined once for the page; on a case page
     it asks /cases/quick/note-access (owner, 18 November 2026).
   - Attachment View, Download and Edit: they read only the row, so the case
     template keeps the agreements.*-attachment classes. */
(function () {
  'use strict';

  const actions = window.UnionSuiteActions;
  if (!actions?.define) throw new Error('Load the current zUnionSuite.js before ActionDefinitions.js.');

  const caseId = {from: 'query', parameter: 'CaseID', required: true, validate: value => /^[A-Za-z0-9_-]+$/.test(String(value)) || 'Invalid case ID.'};
  const caseNum = {from: 'query', parameter: 'CaseNum', required: true, validate: value => /^\d+$/.test(String(value)) || 'Invalid case number.'};
  const rowOrdinal = {from: 'trigger', attribute: 'data-ordinal', required: true, validate: value => /^\d+$/.test(String(value)) || 'Invalid record ordinal.'};

  function define(key, options) {
    return actions.define(key, {
      className: 'us-action-' + key.replace(/\./g, '-'),
      owner: 'UnionSuite',
      source: 'ActionDefinitions.js:' + key,
      ...options
    });
  }

  function page(path, values) {
    const url = new URL(path, location.origin);
    Object.entries(values).forEach(([name, value]) => url.searchParams.set(name, String(value)));
    return window.UnionSuiteWebsite.stamp(url).href;
  }

  // The iPart that owns a list carries its add action's class, so the class
  // also finds the list when the action starts in the banner.
  function refreshList(listClass) {
    return {
      when: 'close',
      run: env => (env.origin.template || env.origin.report)
        ? env.refresh.originReport()
        : env.refresh.queryTemplate('.us-query-template.' + listClass)
    };
  }

  function popup(key, label, icon, href, title, refresh, sizing) {
    define(key, {
      presentation: {label, ...(icon ? {icon} : {}), default: 'button', menu: 'menu-item'},
      context: {caseId, caseNum},
      action: {type: 'popup', recordKey: ['caseId'], href, popup: {title, width: '90%', height: '90%', ...sizing}, ...(refresh ? {refresh} : {})}
    });
  }

  const formWidth = {maxWidth: 800};

  // ── Add entry: composers (C40) ──────────────────────────────
  // Every add on the page opens a composer in the section it was pressed
  // in (US-INLINE-COMPOSER; owner, 10 October 2026: "apply the same format
  // to all add functions within the cases page"), and each composer's More
  // options is the full form (KEY-form), which the banner's Actions menu
  // opens directly. The saves are proposed CloudToolz endpoints.
  // A page without US-INLINE-COMPOSER (an older zUnionSuite.js, or a build
  // that loads this file on its own) skips the adds, whose buttons then show
  // as not configured, rather than losing every other case action.
  const composers = window.UnionSuiteComposers;

  // A call through the agreement actions' CloudToolz call, defined above.
  function callCloudToolz(path, init) {
    const cloudToolz = window.UnionSuiteAgreements?.cloudToolz;
    if (!cloudToolz) throw new Error('The CloudToolz call (UnionSuiteAgreements) is unavailable.');
    return cloudToolz(path, init);
  }

  const post = (path, body) => callCloudToolz(path, {method: 'POST', body: JSON.stringify(body)});

  // The endpoint's answer: the new record's {Ordinal} (or {Ordinals}).
  async function send(path, body) {
    const response = await post(path, body);
    return response.json().catch(() => ({}));
  }

  // An IQA's rows through GET /api/query.
  async function query(name, values) {
    const params = new URLSearchParams({QueryName: name, offset: '0', ...values});
    const token = document.querySelector('input[name="__RequestVerificationToken"], input#__RequestVerificationToken')?.value;
    const response = await fetch('/api/query?' + params, {credentials: 'same-origin', headers: {Accept: 'application/json', ...(token ? {RequestVerificationToken: token} : {})}});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return (await response.json())?.Items?.$values || [];
  }

  // A proposed search IQA (at most 8 rows unless the caller says otherwise;
  // extra parameters go with Search).
  const lookup = (name, term, extra = {}) => query(name, {Search: term, limit: '8', ...extra});

  // A value read once for the page and shared by every composer; a failed
  // read is tried again next time.
  function once(load) {
    let pending = null;
    return () => pending ||= load().catch(error => {
      pending = null;
      throw error;
    });
  }

  // A row's column by name, whatever its case, spaces or underscores
  // ("value" or "Value"; "Full Name", "FullName" or "FULL_NAME").
  const columnKey = name => String(name).replace(/[\s_]/g, '').toLowerCase();
  const column = (row, name) => row?.[Object.keys(row || {}).find(key => columnKey(key) === columnKey(name))];

  // People already in the section show in the list but cannot be picked.
  const onCase = wrapper => new Set([...(wrapper?.querySelectorAll('[data-us-contact-id]') || [])].map(node => node.getAttribute('data-us-contact-id')));

  function base64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  // Today as YYYY-MM-DD: the date previews pin (UnionSuiteQueryStatesConfig,
  // which also decides which meetings are past), otherwise the local date.
  function today() {
    const pinned = window.UnionSuiteQueryStatesConfig?.today;
    if (pinned) return String(pinned).slice(0, 10);
    const now = new Date();
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  }

  function composer(key, spec) {
    if (!composers?.define) return;
    composers.define(key,{context: {caseId, caseNum}, recordKey: ['caseId'], owner: 'UnionSuite', source: 'ActionDefinitions.js:' + key, ...spec});
  }

  // A placeholder list until the Note category value list is read from iMIS.
  const CATEGORIES = ['Case', 'Employer', 'Membership', 'Intake', 'Meeting'];

  // Notes (C34): a follow-up note is also a task (owner, 9 October 2026).
  // More options is the case note and task form (UnionSuite Cases: Note,
  // owner 18 November 2026), opened on Note.
  composer('cases.add-note', {
    label: 'Add note',
    form: {href: ({context}) => page('/Cases_CreateNote', {CaseID: context.caseId, CaseNum: context.caseNum}), title: 'Add note'},
    lists: values => values.FollowUp ? ['us-action-cases-add-note', 'us-action-cases-add-task'] : ['us-action-cases-add-note'],
    arrive: 'top',
    composer: {
      kind: 'note', label: 'New note', save: 'Save note',
      main: {type: 'textarea', name: 'Note', label: 'Note', placeholder: 'Write a note…', required: 'Write the note first.'},
      fields: [
        {type: 'select', name: 'Category', label: 'Category', options: CATEGORIES},
        {type: 'checkbox', name: 'FollowUp', label: 'Follow up'},
        {type: 'date', name: 'FollowUpDate', label: 'Follow-up date', shownBy: 'FollowUp', required: 'Choose a follow-up date.'}
      ],
      submit: (values, context) => send('/cases/quick-add/note', {CaseID: context.caseId, CaseNum: context.caseNum, Note: values.Note, Category: values.Category,
        FollowUp: values.FollowUp, FollowUpDate: values.FollowUp ? values.FollowUpDate : ''}),
      saved: values => values.FollowUp ? 'Note saved, with a follow-up task.' : 'Note saved.',
      failed: 'The note could not be saved. Try again.'
    }
  });

  // Tasks (C40): stays open for the next one; the server assigns the lead
  // staff member. More options is the same note and task form as Add note,
  // opened on Task (owner, 18 November 2026: a task is a note with
  // follow-up).
  composer('cases.add-task', {
    label: 'Add task',
    form: {href: ({context}) => page('/Cases_CreateNote', {CaseID: context.caseId, CaseNum: context.caseNum, Type: 'task'}), title: 'Add task'},
    lists: () => ['us-action-cases-add-task', 'us-action-cases-add-note'],
    // Oldest outstanding first: a new task is the last of them.
    arrive: 'bottom',
    // In the timeline a task shows as its note.
    feed: ['note'],
    composer: {
      kind: 'task', label: 'New task', save: 'Save task', keepOpen: true,
      main: {type: 'text', name: 'Task', label: 'Task', placeholder: 'What needs doing…', required: 'Write the task first.'},
      fields: [{type: 'date', name: 'DueDate', label: 'Due Date', showLabel: true}],
      submit: (values, context) => send('/cases/quick-add/task', {CaseID: context.caseId, CaseNum: context.caseNum, Task: values.Task, DueDate: values.DueDate}),
      saved: 'Task added.', failed: 'The task could not be added. Try again.'
    }
  });

  // Meetings (C39): attendees and the agenda are More options.
  composer('cases.add-meeting', {
    label: 'Add meeting',
    form: {href: ({context}) => page('/Cases_CreateMeeting', {CaseID: context.caseId, CaseOrdinal: context.caseNum}), title: 'Schedule meeting'},
    lists: () => ['us-action-cases-add-meeting'],
    arrive: {field: 'Date', attribute: 'data-us-meeting-date', order: 'ascending'},
    composer: {
      kind: 'meeting', label: 'New meeting', save: 'Save meeting',
      main: {type: 'text', name: 'Title', label: 'Meeting title', placeholder: 'Meeting title…', required: 'Give the meeting a title.'},
      fields: [
        {type: 'date', name: 'Date', label: 'Meeting date', required: 'Choose the meeting date.'},
        {type: 'time', name: 'Time', label: 'Start time'},
        {type: 'text', name: 'Location', label: 'Location', placeholder: 'Location', width: 'grow'}
      ],
      // A date before today is usually a slip (owner, 10 October 2026: "an
      // are you sure"), but past meetings are recorded too, so it asks.
      confirm: values => values.Date && values.Date < today()
        ? 'That date has passed. Save the meeting anyway?' : null,
      // DateTime is the two together for the meeting's datetime column
      // (owner, 21 October 2026): local time with no offset, as iMIS stores
      // it, and midnight when no start time is given.
      submit: (values, context) => send('/cases/quick-add/meeting', {CaseID: context.caseId, CaseNum: context.caseNum, Title: values.Title, Date: values.Date,
        Time: values.Time, DateTime: values.Date + 'T' + (values.Time || '00:00').slice(0, 5) + ':00', Location: values.Location}),
      saved: 'Meeting saved.', failed: 'The meeting could not be saved. Try again.'
    }
  });

  // Attachments (C39): files dropped or chosen and their tags (owner, 21
  // October 2026: tags in place of the Sensitive flag). The files go as
  // Base64, as CloudToolz downloads return them (its helper sends JSON).
  // The tags come from CloudToolz GET /cases/quick-add/AttachmentTagList
  // (owner, 18 November 2026; was the Zidebar tag editor's tagsprefill,
  // whose answer is a Tabulator table's settings), read once for the page.
  // It answers [{Ordinal, TagName}] from ZideBar.Zen_Tags; a list under
  // Items (.$values) is read too. Each tag is read from the first of
  // TAG_VALUE and TAG_LABEL it has.
  const TAG_VALUE = ['TagOrdinal', 'Ordinal', 'TagID', 'ID', 'Value', 'Code'];
  const TAG_LABEL = ['TagName', 'Name', 'Label', 'Description', 'Tag'];
  const firstColumn = (row, names) => names.map(name => column(row, name)).find(value => value != null && value !== '');

  const attachmentTags = once(async () => {
    const response = await callCloudToolz('/cases/quick-add/AttachmentTagList', {method: 'GET'});
    const data = await response.json();
    const rows = Array.isArray(data) ? data : data?.Items?.$values || data?.Items || [];
    return rows.map(row => typeof row === 'object'
      ? {value: String(firstColumn(row, TAG_VALUE) ?? firstColumn(row, TAG_LABEL) ?? ''), label: String(firstColumn(row, TAG_LABEL) ?? firstColumn(row, TAG_VALUE) ?? '')}
      : {value: String(row), label: String(row)})
      .filter(tag => tag.value && tag.label);
  });

  // More options is the Zidebar Add Note form's attachment type (owner, 26
  // October 2026): ID the case's member, from the member card
  // (Case-Member-Query-Template.html), ModuleID the case.
  composer('cases.add-attachment', {
    label: 'Upload', icon: 'ti-upload',
    form: {label: 'Upload attachment', href: ({context}) => page('/_i4u_/Core/Zidebar/Add-Note-New.aspx', {
      Type: 'attachmentonly', ID: document.querySelector('[data-us-case-member]')?.getAttribute('data-us-member-id') || '',
      Module: 'case', ModuleID: context.caseId
    }), title: 'Add attachment', maxWidth: 960},
    lists: () => ['us-action-cases-add-attachment'],
    arrive: 'top',
    composer: {
      kind: 'attachment', label: 'New attachment', save: 'Upload', eachFile: true,
      main: {type: 'files', name: 'Files', label: 'Files', required: 'Choose a file first.'},
      fields: [{type: 'multiselect', name: 'Tags', label: 'Tags', placeholder: 'Add tags…', options: attachmentTags,
        empty: term => term ? 'No tags match “' + term + '”.' : 'No more tags.'}],
      // The tags as ordinals and names, comma-separated, as the attachment
      // editor's /cases/quick-update/attachment takes them.
      submit: async (values, context) => {
        const tags = (await attachmentTags()).filter(tag => values.Tags.includes(tag.value));
        return send('/cases/quick-add/attachment', {CaseID: context.caseId, CaseNum: context.caseNum,
          TagOrdinals: tags.map(tag => tag.value).join(','), TagNames: tags.map(tag => tag.label).join(','),
          Files: await Promise.all(values.Files.map(async file => ({FileName: file.name, Base64string: await base64(file)})))});
      },
      saved: values => values.Files.length > 1 ? 'Attachments uploaded.' : 'Attachment uploaded.',
      failed: 'The upload failed. Try again.'
    }
  });

  // Staff (C38, C40): a person from the staff and delegates list, never
  // free text, and their role on the case; their type is the person's.
  // The people come from CloudToolz (owner, 21 October 2026): GET
  // /cases/quick-add/StaffList?CaseNum= answers [{StaffID, StaffName}], read
  // once for the page from when Add staff is pressed, and searched here by
  // part of a name. The list opens when the field is clicked or typed in.
  // The Role list is the case contact types value list (owner, 16 November
  // 2026; was Get Case Staff Member Types): its value
  // column is the code saved, its label column what shows.
  const staffList = once(async () => {
    const caseNum = new URLSearchParams(location.search).get('CaseNum') || '';
    const response = await callCloudToolz('/cases/quick-add/StaffList?' + new URLSearchParams({CaseNum: caseNum}), {method: 'GET'});
    const data = await response.json();
    return Array.isArray(data) ? data : data?.Items?.$values || data?.Items || [];
  });
  const staffTypes = once(async () => (await query('$/_i4u_/Core/Cases/Value Lists/Case - Form Data/Case Value List - Case Contact Types', {limit: '100'}))
    .map(row => ({value: column(row, 'value') ?? '', label: column(row, 'label') ?? ''})));

  function staffMatching(people, term) {
    const words = term.toLowerCase().split(/\s+/).filter(Boolean);
    return people.filter(person => words.every(word => String(person.StaffName || '').toLowerCase().includes(word)));
  }

  composer('cases.add-staff', {
    label: 'Add staff',
    form: {href: ({context}) => page('/Cases_ManageStaff', {CaseID: context.caseId}), title: 'Add staff'},
    lists: () => ['us-action-cases-add-staff'],
    // The end of the team (owner, 10 October 2026: groups do not matter).
    arrive: 'bottom',
    composer: {
      kind: 'staff', label: 'New staff member', save: 'Add', keepOpen: true,
      // 15 at a time (owner, 18 November 2026; was 8), the list saying how
      // many matched; typing narrows it.
      main: {type: 'combobox', name: 'StaffID', label: 'Staff member', placeholder: 'Search staff…', avatars: true, limit: 15,
        required: 'Choose someone from the list.',
        search: async ({term, wrapper}) => {
          const taken = onCase(wrapper);
          return staffMatching(await staffList(), term).map(person => {
            const disabled = taken.has(String(person.StaffID));
            return {value: person.StaffID, name: person.StaffName, meta: disabled ? 'On the case' : '', disabled};
          });
        },
        preload: () => staffList(),
        empty: term => term ? 'No staff match “' + term + '”.' : 'No staff to show.'},
      fields: [{type: 'select', name: 'Role', label: 'Role on the case', options: staffTypes}],
      submit: (values, context) => send('/cases/quick-add/staff', {CaseID: context.caseId, CaseNum: context.caseNum, StaffID: values.StaffID, Role: values.Role}),
      saved: 'Staff member added.', failed: 'The staff member could not be added. Try again.'
    }
  });

  // Parties (C40): usually one member, sometimes several, sometimes an
  // employer (owner, 8 October 2026). The quick add lists the members at
  // the case's workplace, the usual co-complainants; More options is the
  // full form, which searches every contact (owner, 10 October 2026).
  // The list IQA (owner, 28 October 2026) returns the active members
  // currently working at i4u_UT_Cases.PrimaryWorkplaceID: CaseNum
  // (required) and Search (optional, the taskbar quick search's string of
  // name, email and phone) in; ID, Full Name, Member Type and Member
  // Category out, at most 20. Its aliases are read by column(), so
  // "Full Name", "FullName" and "FULL_NAME" all match.
  const WORKPLACE_MEMBERS = '$/_i4u_/Core/Cases/UnionSuite/Manage Case/API - Manage Case - Contact List - Primary Workplace';

  // A case that isn't about a workplace has no members to list (owner,
  // 26 November 2026: its box still read "Members at the case's
  // workplace"). The Case Check IQA says which: one row for the case,
  // CaseNum (required) in, NoWorkplace out ('true' when
  // i4u_UT_Cases.PrimaryWorkplaceID is blank, else 'false'; built by the
  // owner, 26 November 2026). It is read as the pointer or focus
  // reaches Add party or its section (the section carries the action's
  // class too), so the box opens with the right words; a read that
  // fails, finds no row or has no NoWorkplace column leaves it not known,
  // and the box reads as it always has.
  const CASE_CHECK = '$/_i4u_/Core/Cases/UnionSuite/Manage Case/API - Manage Case - Case Check';
  const memberPlaceholder = known => known === 'no' ? 'No workplace on this case: use More options…' : 'Members at the case’s workplace…';
  // 'yes', 'no' or '' (not known), for the case in the address.
  let caseWorkplace = '';
  const readCaseWorkplace = once(async () => {
    const caseNum = new URLSearchParams(location.search).get('CaseNum') || '';
    if (!/^\d+$/.test(caseNum)) return '';
    const row = (await query(CASE_CHECK, {CaseNum: caseNum, limit: '1'}))[0];
    const none = String(column(row, 'NoWorkplace') ?? '').trim().toLowerCase();
    caseWorkplace = none === 'true' ? 'no' : none === 'false' ? 'yes' : '';
    return caseWorkplace;
  });
  const warmCaseWorkplace = event => {
    if (event.target?.closest?.('.us-action-cases-add-party')) void readCaseWorkplace().catch(() => {});
  };
  // (The guide's builder reads this file with no page to listen on.)
  if (typeof document !== 'undefined') {
    document.addEventListener('pointerover', warmCaseWorkplace, {passive: true});
    document.addEventListener('focusin', warmCaseWorkplace);
  }

  composer('cases.add-party', {
    label: 'Add party',
    form: {href: ({context}) => page('/Cases_ManageContacts', {CaseID: context.caseId}), title: 'Add party'},
    lists: () => ['us-action-cases-add-party', 'us-action-cases-view-member'],
    arrive: 'bottom',
    composer: {
      kind: 'party', label: 'New party', save: 'Add', keepOpen: true,
      main: {type: 'combobox', name: 'ContactID', label: 'Member at the workplace', placeholder: () => memberPlaceholder(caseWorkplace), avatars: true,
        required: 'Choose a member from the list, or use More options to search everyone.',
        search: async ({term, wrapper}) => {
          const taken = onCase(wrapper);
          const caseNum = new URLSearchParams(location.search).get('CaseNum') || '';
          // The answer may arrive after the box was built (Add party
          // pressed at once): the box takes its words then.
          const known = await readCaseWorkplace().catch(() => '');
          const input = wrapper?.querySelector('.us-composer [data-name="ContactID"]');
          if (input && input.placeholder !== memberPlaceholder(known)) input.placeholder = memberPlaceholder(known);
          // No workplace: nothing to search, so the box only says so. It
          // opens no list (owner, 26 November 2026: the list's message
          // covered More options, the button it pointed to).
          if (input) input.readOnly = known === 'no';
          if (known === 'no') return [];
          return (await lookup(WORKPLACE_MEMBERS, term, {CaseNum: caseNum, limit: '20'})).map(row => {
            const id = String(column(row, 'ID') ?? '');
            const disabled = taken.has(id);
            return {value: id, name: column(row, 'Full Name') ?? '',
              meta: [column(row, 'Member Type'), column(row, 'Member Category'), disabled ? 'On the case' : ''].filter(Boolean).join(' · '), disabled};
          });
        },
        empty: term => caseWorkplace === 'no' ? ''
          : (term ? 'No members at this workplace match “' + term + '”.' : 'No other members at this workplace.') + ' More options searches everyone.'},
      fields: [],
      submit: (values, context) => send('/cases/quick-add/contact', {CaseID: context.caseId, CaseNum: context.caseNum, ContactID: values.ContactID}),
      saved: 'Party added.', failed: 'The party could not be added. Try again.'
    }
  });

  // Several parties are handled by designating one the primary
  // party (owner, 8 October 2026). The Parties tab's preview
  // carries this button for any member who is not already primary (the
  // template's CSS hides it for the primary and for employers). After the
  // save nothing reloads on the tab (owner, 9 October 2026): the button
  // turns into the crown (promoteButton, below), the new primary's row
  // slides to the top of the list as a new lead staff card does
  // (slideToTop), the banner's member line names them (above), and the
  // Overview's member card refreshes out of sight on its own tab.
  // Proposed CloudToolz endpoint, not built yet.
  // The banner's member line (C9) names the primary party. The banner
  // cannot be re-rendered in place (its iPart sits in a zone without a
  // stable ID), so the line is rewritten from the chosen party's row,
  // which holds the same values, and fades in. A reload shows the IQA's.
  function chosenParty(trigger) {
    const wrapper = trigger?.closest('.us-parties');
    const row = wrapper?.querySelector('.us-party__select[aria-pressed="true"]')?.closest('.us-party');
    const card = trigger?.closest('.us-case-member');
    // The name is plain text; View profile carries the link (owner, 9 October 2026).
    const name = card?.querySelector('.us-case-member__name-text');
    const link = card?.querySelector('.us-case-member__profile');
    if (!row || !name) return null;
    const badge = row.querySelector('.us-party__standing');
    return {
      name: name.textContent.trim(),
      href: link?.getAttribute('href') || '',
      line: card.querySelector('.us-case-member__meta')?.textContent.trim() || '',
      standing: badge?.textContent.trim() || '',
      tone: [...(badge?.classList || [])].find(name => /^us-badge--(danger|warning|success|info)$/.test(name))?.slice('us-badge--'.length) || ''
    };
  }

  function showBannerMember(member) {
    const line = document.querySelector('.us-banner .us-banner__member');
    if (!member || !line) return;
    const name = line.querySelector('.us-banner__member-name');
    const number = line.querySelector('.us-banner__member-line');
    const badge = line.querySelector('.us-banner__badge');
    if (name) {
      name.textContent = member.name;
      name.setAttribute('href', member.href);
    }
    if (number) number.textContent = member.line;
    if (badge) {
      badge.textContent = member.standing;
      badge.className = 'us-banner__badge' + (member.tone ? ' us-banner__badge--' + member.tone : '');
    }
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      line.animate([{opacity: 0}, {opacity: 1}], {duration: 180, easing: 'cubic-bezier(.2, 0, 0, 1)'});
    }
  }

  // The body carries the party's iMIS ID (ContactID) with the case party
  // row's ordinal (owner, 21 October 2026). The Parties preview shows the
  // chosen row's details apart from the row, so the ID comes from the row
  // with the button's ordinal (data-us-contact-ordinal).
  const partyId = {
    resolve: ({trigger}) => {
      const ordinal = trigger.getAttribute('data-ordinal') || '';
      const row = trigger.closest('[data-us-contact-id]') ||
        document.querySelector(`.us-party[data-us-contact-ordinal="${CSS.escape(ordinal)}"]`);
      return row?.getAttribute('data-us-contact-id') ?? null;
    },
    required: true,
    validate: value => /^[A-Za-z0-9_-]+$/.test(String(value)) || 'Invalid party ID.'
  };

  define('cases.set-primary-party', {
    presentation: {label: 'Make primary party', icon: 'ti-crown', default: 'icon', row: 'icon', menu: 'menu-item'},
    context: {caseId, caseNum, ordinal: rowOrdinal, contactId: partyId},
    action: {type: 'function', recordKey: ['caseId', 'ordinal'],
      run: ({context}) => post('/cases/quick-update/set-primary-party', {CaseID: context.caseId, CaseNum: context.caseNum, ContactID: context.contactId, PartyOrdinal: context.ordinal}),
      refresh: {when: 'success', run: async env => {
        const member = chosenParty(env.trigger);
        if (!await promoteParty(env.trigger)) await env.refresh.originReport();
        showBannerMember(member);
        if (document.querySelector('[data-us-case-member]')) await env.refresh.queryTemplate('[data-us-case-member]');
      }},
      successMessage: 'Primary party updated.'}
  });

  // The new primary party, in place (owner, 9 October 2026). The quiet
  // crown beside the name becomes the primary's amber crown where it sits,
  // popping in as a new lead staff member's does (C8), while the person's
  // row slides to the top of the list (slideToTop) and the old primary's
  // row gives up its lead. Reduced motion swaps at once. Returns false when
  // the preview or row is missing, so the caller refreshes.
  async function promoteParty(trigger) {
    const pane = trigger?.closest('.us-parties__preview');
    const wrapper = trigger?.closest('.us-parties');
    const row = wrapper?.querySelector('.us-party__select[aria-pressed="true"]')?.closest('.us-party');
    const section = row?.closest('.QueryTemplateSet > section');
    if (!pane || !row || !section) return false;
    const button = pane.querySelector('.us-party__make-primary');
    // Pressed from the keyboard: focus moves on to View profile.
    const keyboard = button?.matches(':focus-visible');
    slideToTop(section);
    takeLead(pane, row, section);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pane.setAttribute('data-us-lead-arrived', '');
      setTimeout(() => pane.removeAttribute('data-us-lead-arrived'), 440);
    }
    if (keyboard) pane.querySelector('.us-case-member__profile')?.focus({preventScroll: true});
    else if (document.activeElement === button) button.blur();
    return true;
  }

  // The lead marks: the row's (its avatar and screen reader role) and the
  // preview's (crown, not the button).
  function takeLead(pane, row, section) {
    section.parentElement.querySelectorAll('.us-party[data-us-contact-lead]').forEach(other => {
      const lead = other === row;
      const role = other.querySelector('.us-party__select .sr-only');
      if (role) role.textContent = lead ? ', Primary party' : ', Party';
    });
    pane.setAttribute('data-us-contact-lead', 'true');
  }

  // ── Case details ────────────────────────────────────────────
  // The field panels and the banner's second row read their IQAs through
  // /api/query, so closing the editor reruns those calls instead of
  // reloading the page (as the agreement editor does).
  const editorWidth = {maxWidth: 1060};
  const reload = {when: 'close', run: () => {
    document.querySelectorAll('.us-field-groups[data-us-fields-query]').forEach(root => {
      if (root.getClientRects().length) window.UnionSuiteFieldGroups?.reload(root);
    });
    window.UnionSuiteBannerFacts?.reload?.();
  }};
  // View profile in the Member panel's heading (owner, 9 October 2026), with
  // the other panels' actions: the member card is one person, so opening
  // their profile is the panel's action. The URL is the card's, so it
  // follows the primary party when that changes.
  define('cases.view-member', {
    presentation: {label: 'View profile', icon: 'ti-id', default: 'button', header: 'button'},
    context: {memberUrl: {required: true, resolve: ({owner}) =>
      owner?.querySelector('[data-us-case-member]')?.getAttribute('data-us-member-url') || null}},
    action: {type: 'navigate', href: ({context}) => context.memberUrl}
  });

  // A page under the current website (/UTNewTheme), with its values on the
  // address. A bare shortcut opens the domain's default website.
  function websitePage(path, values) {
    const url = websitePath(path);
    Object.entries(values).forEach(([name, value]) => url.searchParams.set(name, String(value)));
    return url.href;
  }

  // Back to member and Back to home on the case no-access page (owner,
  // 27 October 2026), both in the current website (4 November 2026). The
  // access check sends the case's member there as ID on the address.
  define('cases.back-to-member', {
    // A person, as Back to home has a house: each icon says where it goes
    // (owner, 5 December 2026; it was a back arrow). With no ID on the
    // address the button is not shown (US-CASE-ACCESS in zUnionSuite.css).
    presentation: {label: 'Back to member', icon: 'ti-user', default: 'button'},
    context: {memberId: {from: 'query', parameter: 'ID', required: true,
      validate: value => /^[A-Za-z0-9_-]+$/.test(String(value)) || 'Invalid member ID.'}},
    action: {type: 'navigate', href: ({context}) => websitePage('/Party.aspx', {ID: context.memberId})}
  });
  define('cases.back-to-home', {
    presentation: {label: 'Back to home', icon: 'ti-home', default: 'button'},
    context: {},
    action: {type: 'navigate', href: () => websitePage('/', {})}
  });

  popup('cases.edit', 'Update case details', 'pencil',
    ({context}) => page('/Cases_EditCase', {CaseID: context.caseId, Section: 'Details'}),
    'Edit case details', reload, editorWidth);
  // ── Resolving and closing (C16) ─────────────────────────────
  // Recording the resolution and closing the case are one step (owner,
  // 8 October 2026: "essentially the same thing"):
  //   Open case    Resolve case: a check for open tasks, then one form
  //                (outcome type, outcome, amount, closed date) whose save
  //                records the resolution and closes the case.
  //   Closed case  Edit resolution (the same form, the case stays closed)
  //                and Reopen case (back to Open; the resolution stays in
  //                the case history).
  // Each action shows only in the state it belongs to, wherever it sits
  // (banner Actions, the Resolution panel's heading). The status is the
  // banner's (data-us-record-status). The theme hides an action only for
  // access, so the state check is an access check with denied: 'hide'.
  // Resolving and reopening change the status, the banner, the Overview
  // and which actions show, so the page reloads after either.
  // Open or closed is the case Status value list's Closed Status (owner,
  // 28 October 2026), read once for the page. Until it arrives, or if it
  // cannot be read, the status's name decides ("Complete" is what Resolve
  // case saves).
  const CASE_STATUSES = '$/_i4u_/Core/Cases/UnionSuite/Manage Case/API - Value List - Case Status';
  const CLOSED = /^(closed|resolved|complete|completed)$/i;
  let caseStatuses = null;
  const flag = value => /^(true|1|yes|y)$/i.test(String(value ?? '').trim());
  const loadCaseStatuses = once(async () => {
    caseStatuses = (await query(CASE_STATUSES, {limit: '100'}))
      .map(row => ({code: String(column(row, 'Code') ?? '').trim(), label: String(column(row, 'Description') ?? '').trim(), closed: flag(column(row, 'Closed Status')), colour: String(column(row, 'Colour') ?? '').trim()}))
      .filter(status => status.code)
      .map(status => ({...status, label: status.label || status.code}));
    return caseStatuses;
  });
  // A status by its code or its description, whatever the case.
  const statusEntry = value => {
    const key = String(value ?? '').trim().toLowerCase();
    return key ? caseStatuses?.find(status => status.code.toLowerCase() === key || status.label.toLowerCase() === key) : undefined;
  };
  const caseStatus = () => document.querySelector('.us-banner__surface[data-us-record-status]')?.getAttribute('data-us-record-status') || '';
  const isClosed = () => statusEntry(caseStatus())?.closed ?? CLOSED.test(caseStatus());
  const whenOpen = {check: () => !isClosed() || 'This case is already closed.', denied: 'hide'};
  const whenClosed = {check: () => isClosed() || 'This case is open.', denied: 'hide'};
  // A form that closes with {cancel: true} changed nothing: no reload.
  const cancelled = env => {
    try {
      return env?.result?.closeEvent?.get_argument?.()?.cancel === true || env?.result?.closeEvent?.reason?.cancel === true;
    } catch (error) {
      return false;
    }
  };
  const reloadPage = {when: 'close', run: env => {
    if (!cancelled(env)) location.reload();
  }};

  // Outstanding tasks on the page (the Overview's Tasks list). A tab that
  // is not loaded cannot be counted, so the check is skipped there.
  function openTasks() {
    const list = document.querySelector('.us-case-tasks');
    if (!list) return 0;
    return [...list.querySelectorAll('.us-task')].filter(task => task.getAttribute('data-us-task-completed') !== 'true').length;
  }

  // The open tasks go to the form as OpenTasks, which warns inside it
  // instead of a browser confirm before it opens (owner, 16 November 2026:
  // prototypes/wip/resolve-case-form).
  define('cases.resolve', {
    presentation: {label: 'Resolve case', icon: 'ti-circle-check', default: 'button', menu: 'menu-item'},
    context: {caseId, caseNum},
    action: {type: 'popup', recordKey: ['caseId'], access: whenOpen,
      href: ({context}) => {
        const count = openTasks();
        return page('/Cases_ResolveCase', {CaseID: context.caseId, CaseNum: context.caseNum, ...(count ? {OpenTasks: count} : {})});
      },
      popup: {title: 'Resolve case', width: '90%', height: '90%', ...formWidth},
      refresh: reloadPage}
  });

  define('cases.edit-resolution', {
    presentation: {label: 'Edit resolution', icon: 'pencil', default: 'button', menu: 'menu-item'},
    context: {caseId, caseNum},
    action: {type: 'popup', recordKey: ['caseId'], access: whenClosed,
      href: ({context}) => page('/Cases_ResolveCase', {CaseID: context.caseId, CaseNum: context.caseNum, Edit: 'true'}),
      popup: {title: 'Edit resolution', width: '90%', height: '90%', ...formWidth},
      refresh: reload}
  });

  // Reopen case (owner, 17 November 2026: "Cases: Quick Update - Reopen").
  // The flow checks the case as the other quick updates do, from CaseID and
  // CaseNum, and sets the status the case had before it was resolved (from
  // the change log), or In Progress. The resolution stays on the case. An
  // already open case (another tab) answers 200 without a change.
  define('cases.reopen', {
    presentation: {label: 'Reopen case', icon: 'ti-lock-open', default: 'button', menu: 'menu-item'},
    context: {caseId, caseNum},
    action: {type: 'function', recordKey: ['caseId'], access: whenClosed,
      confirm: {message: 'Reopen this case? It goes back to the status it had before it was resolved. Its resolution is kept.'},
      run: ({context}) => post('/cases/quick-update/reopen', {CaseID: context.caseId, CaseNum: context.caseNum}),
      refresh: {when: 'success', run: () => location.reload()}}
  });

  // ── Quick status change (C23) ───────────────────────────────
  // The banner's status pill opens a menu of the open statuses (owner,
  // 9 October 2026: "click the status in the banner to quick update").
  // They are the case Status value list's open rows, in its order (owner,
  // 28 October 2026), each showing its Description and saving its Code, which
  // the case stores; the pill shows the description too. The template's own
  // items stay until the list arrives, and if it cannot be read. Choosing
  // one shows it at once (the pill's text, and the banner's tone and rail,
  // which follow data-us-record-status), saves it through
  // /cases/quick-update/set-status, and puts the old status back if the save
  // fails, when the action notice says so. Closing is not a status here: the
  // menu's Resolve case records the resolution and closes (C16), and a
  // closed case offers Edit resolution and Reopen case instead.
  const statusSurface = () => document.querySelector('.us-banner__surface[data-us-record-status]');

  // The banner's colour is the status's Colour from the value list (owner,
  // 17 November 2026: the i4u_UT_CASE_STATUSCOLOUR lookup table), which
  // US-BANNER-STATUS-COLOUR in zUnionSuite.js turns into the pill and rail.
  // Once the list has any colour it owns the attribute: a status without
  // one goes back to the theme's tone by name. A list with no colours
  // leaves the template's own attribute, if it has one.
  function showStatusColour() {
    const surface = statusSurface();
    if (!surface || !caseStatuses?.some(status => status.colour)) return;
    const colour = statusEntry(surface.getAttribute('data-us-record-status'))?.colour;
    if (colour) surface.setAttribute('data-us-status-colour', colour);
    else surface.removeAttribute('data-us-status-colour');
  }

  function showStatus(code) {
    const surface = statusSurface();
    if (!surface) return;
    surface.setAttribute('data-us-record-status', code);
    const pill = surface.querySelector('.us-case-status > .us-actions__toggle');
    if (pill) pill.textContent = statusEntry(code)?.label || code;
    showStatusColour();
    markCurrentStatus();
  }

  // The current status is ticked in the menu, by code or description.
  function markCurrentStatus() {
    const stored = statusSurface()?.getAttribute('data-us-record-status') || '';
    const current = (statusEntry(stored)?.code || stored).toLowerCase();
    document.querySelectorAll('.us-case-status [data-us-case-status]').forEach(item => {
      const on = (statusEntry(item.getAttribute('data-us-case-status'))?.code || item.getAttribute('data-us-case-status')).toLowerCase() === current;
      if (on) item.setAttribute('aria-current', 'true');
      else item.removeAttribute('aria-current');
    });
  }

  // The value list's open statuses in place of the template's, once per
  // menu, and the pill's description. Nothing changes without the list.
  function fillStatusMenus() {
    const open = caseStatuses?.filter(status => !status.closed) || [];
    if (!open.length) return markCurrentStatus();
    let added = false;
    document.querySelectorAll('.us-case-status > .us-actions__list:not([data-us-case-statuses])').forEach(list => {
      const authored = [...list.querySelectorAll('[data-us-case-status]')].map(item => item.closest('li') || item);
      const items = open.map(status => {
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'us-actions__item us-action-cases-set-status';
        button.setAttribute('data-us-case-status', status.code);
        button.textContent = status.label;
        item.append(button);
        return item;
      });
      const heading = list.querySelector('.us-actions__heading')?.closest('li');
      if (authored.length) authored[0].before(...items);
      else if (heading) heading.after(...items);
      else list.prepend(...items);
      authored.forEach(node => node.remove());
      list.setAttribute('data-us-case-statuses', '');
      added = true;
    });
    const surface = statusSurface();
    const pill = surface?.querySelector('.us-case-status > .us-actions__toggle');
    const entry = statusEntry(surface?.getAttribute('data-us-record-status'));
    if (pill && entry) pill.textContent = entry.label;
    showStatusColour();
    markCurrentStatus();
    // The new items are actions, and closed or open may have changed.
    if (added || entry) window.UnionSuiteActions?.refresh();
  }

  define('cases.set-status', {
    presentation: {label: 'Set status', useAuthoredLabel: true, default: 'menu-item', menu: 'menu-item'},
    context: {caseId, caseNum, status: {from: 'trigger', attribute: 'data-us-case-status', required: true}},
    action: {type: 'function', recordKey: ['caseId', 'status'], access: whenOpen,
      run: async ({context}) => {
        const previous = statusSurface()?.getAttribute('data-us-record-status') || '';
        const code = statusEntry(context.status)?.code || context.status;
        if ((statusEntry(previous)?.code || previous).toLowerCase() === code.toLowerCase()) return {unchanged: true};
        showStatus(code);
        try {
          await post('/cases/quick-update/set-status', {CaseID: context.caseId, CaseNum: context.caseNum, Status: code});
        } catch (error) {
          showStatus(previous);
          throw error;
        }
        return {status: code};
      },
      successMessage: 'Status updated.'}
  });

  // The banner arrives with the page, or later in the offline prototype.
  // This file loads on every page, so only a case page (CaseID in its
  // address) reads the statuses and watches for it. (globalThis: builds
  // load this file without a page.)
  if (/[?&]CaseID=/i.test(globalThis.location?.search || '')) {
    markCurrentStatus();
    loadCaseStatuses().then(fillStatusMenus, error => console.warn('[cases.set-status] The case statuses could not be read; the menu keeps its own.', error));
    new MutationObserver(records => {
      if (records.some(record => [...record.addedNodes].some(node => node.nodeType === 1 && (node.matches('.us-case-status, .us-banner__surface') || node.querySelector?.('.us-case-status'))))) fillStatusMenus();
    }).observe(document.documentElement, {subtree: true, childList: true});
  }

  // ── Emailing parties (C17) ─────────────────────────────
  // Email all of a case's parties, or a subset (owner, 8 October 2026),
  // as the agreement's Email contacts does: narrow the Parties list
  // with its search, or tick them with the list's Select toggle, then the
  // list toolbar's send button emails the parties shown (or ticked); with nothing narrowed (or from the banner's Actions
  // menu, or with the list not on the page), every party. It opens a
  // copy of iMIS's Create communication page (the Communication Creator
  // iPart) with the recipients query, so the send is tracked:
  //   <website>/<send page>?query=<IQA path>
  //     &queryparams=[{"Item1":"Ordinal","Item2":"\"611\",\"612\""},
  //                   {"Item1":"CaseOrdinal","Item2":"214"}]
  //     &CaseID=C217&CaseNum=214&Audience=Parties&CommunicationType=Email
  //     &ReturnUrl=<this page>&CommunicationId=<the default template>
  // The send page's Communication Creator iPart carries us-case-comms: the
  // subject starts "Case C217 – " (US-SUBJECT-TAG) and the send is linked to
  // the case afterwards (US-COMMS-LOG; both in the theme, 21 October 2026,
  // into i4u_UT_Cases_Communications). The send page and the recipients IQA
  // are set up (owner, 24 October 2026). The page opens with the default
  // case template, "Generic Case Email" in
  // $/Common/Communications/Templates/i4u/Cases (its DocumentVersionId as
  // CommunicationId; TODO.md: make it configurable). Open lists that
  // folder (US-COMMS-TEMPLATES).
  const emailParties = {
    page: '/_i4u_/Core/Cases/UnionSuite/Manage-Case/Popups/Send-Email-Parties.aspx',
    communicationId: '9ae4a05c-4f8a-4103-bd23-db28a3faf8fc',
    query: '$/_i4u_/Core/Cases/UnionSuite/Manage Case/API - Communication Recipient List - Parties',
    ordinalFilter: 'Ordinal',
    // The IQA's own prompt name. "@url:CaseNum" passed /api/query but the
    // send ignored it and counted every case's parties (224 against 7;
    // iMIS's confirmation, owner's dev tenant, 24 October 2026).
    caseFilter: 'CaseOrdinal'
  };

  function clientRoot() {
    try { return JSON.parse(document.getElementById('__ClientContext')?.value || '{}').websiteRoot || ''; }
    catch (_) { return ''; }
  }

  // The current website's path, as the native Email button uses.
  function websitePath(path) {
    const site = window.gWebSiteRoot || clientRoot();
    const root = site ? new URL(String(site), location.origin).pathname.replace(/\/+$/, '') : '';
    return new URL(root + path, location.origin);
  }

  // The parties list's ordinals, all of them and those still shown.
  function partyOrdinals() {
    const rows = [...document.querySelectorAll('.us-parties .QueryTemplateSet > section')].map(section => ({
      section,
      ordinal: section.querySelector('[data-us-contact-ordinal]')?.getAttribute('data-us-contact-ordinal')?.trim()
    }));
    if (rows.some(row => !row.ordinal)) {
      throw new Error('The parties list does not mark each party\'s ordinal (data-us-contact-ordinal in its Query Template), so the email cannot be limited to those shown.');
    }
    // Selecting (the list's Select toggle): exactly the ticked parties.
    if (document.querySelector('.us-parties .us-parties--selecting')) {
      const ticked = rows.filter(row => row.section.querySelector('.us-party__check')?.checked);
      if (!ticked.length) throw new Error('Tick the parties to email, or turn off Select to email those shown.');
      return {total: rows.length, shown: ticked.map(row => row.ordinal), selected: true};
    }
    const shown = rows.filter(row => !row.section.hidden && !row.section.hasAttribute('data-us-query-search-hidden'));
    return {total: rows.length, shown: shown.map(row => row.ordinal)};
  }

  // A send control whose action leaves the page: the theme loops its paper
  // plane taking off (data-us-sending; US-SENDING in zUnionSuite.css) until
  // the browser leaves.
  function markSending(control) {
    const icon = control?.matches?.('.ti') ? control : control?.querySelector?.('.ti');
    const button = icon?.parentElement;
    if (!button) return;
    button.dataset.usSending = '';
    // The offline case page never leaves.
    if (window.UnionSuiteCasePreview) setTimeout(clearSending, 3000);
  }

  function clearSending() {
    document.querySelectorAll('[data-us-sending]').forEach(button => button.removeAttribute('data-us-sending'));
  }

  // Back restores the page as it was left, animation included. (The guide
  // build reads this file with a window that has no events.)
  window.addEventListener?.('pageshow', clearSending);

  define('cases.email-parties', {
    // An icon beside the search in the list's toolbar (owner, 8 October
    // 2026); a labelled item in the banner's Actions menu.
    presentation: {label: 'Email parties', icon: 'ti-send', default: 'icon', header: 'icon', menu: 'menu-item'},
    context: {caseId, caseNum},
    action: {type: 'function', recordKey: ['caseId'],
      // Read the rows when pressed: the search changes without the action
      // being checked again.
      run: ({context, wrapper, trigger}) => {
        const fromList = !!wrapper?.closest('.us-parties') || !!wrapper?.matches?.('.us-parties');
        const {total, shown, selected} = fromList ? partyOrdinals() : {total: 0, shown: []};
        if (fromList && !total) throw new Error('This case has no parties to email.');
        if (fromList && !shown.length) throw new Error('No parties are shown to email. Clear the search and try again.');
        // Ticked parties are always named, even when all are ticked.
        const ordinals = fromList && (selected || shown.length < total) ? shown : [];
        const url = websitePath(emailParties.page);
        url.searchParams.set('CaseID', context.caseId);
        url.searchParams.set('CaseNum', context.caseNum);
        url.searchParams.set('Audience', 'Parties');
        url.searchParams.set('CommunicationType', 'Email');
        url.searchParams.set('query', emailParties.query);
        url.searchParams.set('queryparams', JSON.stringify([
          {Item1: emailParties.ordinalFilter, Item2: ordinals.map(ordinal => '"' + ordinal + '"').join(',')},
          {Item1: emailParties.caseFilter, Item2: String(context.caseNum)}
        ]));
        url.searchParams.set('ReturnUrl', location.pathname + location.search);
        url.searchParams.set('CommunicationId', emailParties.communicationId);
        // The case page prototype runs offline and answers the navigation
        // itself (UnionSuiteCasePreview); a live page navigates.
        (window.UnionSuiteCasePreview?.navigate || (href => location.assign(href)))(url.href);
        // The send page is a full page load: the plane takes off, on a
        // loop, until the browser leaves (owner, 18 November 2026).
        markSending(trigger);
      }}
  });

  // ── Row actions (read the record from the row's data-ordinal) ─
  const editIcon = {icon: 'pencil', default: 'button', row: 'icon', menu: 'menu-item'};
  function refreshRow(env) {
    const row = env.trigger?.closest('[data-us-row-query]');
    if (row && window.UnionSuiteRowPatch) return window.UnionSuiteRowPatch.refresh(row);
    return env.refresh.originReport({row: '[data-ordinal="' + env.context.ordinal + '"]'});
  }
  function rowPopup(key, label, href, title) {
    define(key, {
      presentation: {label, ...editIcon},
      context: {caseId, caseNum, ordinal: rowOrdinal},
      action: {type: 'popup', recordKey: ['caseId', 'ordinal'], href, popup: {title, width: '90%', height: '90%', ...formWidth},
        refresh: {when: 'close', run: refreshRow}}
    });
  }
  // A note or a task opens in the case note and task form with its Ordinal
  // (owner, 18 November 2026), as Add note and Add task do: one row in
  // Zen_CloudFiles_Notes, so the form knows which it is.
  const noteForm = ({context}) => page('/Cases_CreateNote', {
    CaseID: context.caseId, CaseNum: context.caseNum, Ordinal: context.ordinal
  });
  rowPopup('cases.edit-note', 'Edit note', noteForm, 'Edit note');
  rowPopup('cases.edit-task', 'Edit task', noteForm, 'Edit task');
  rowPopup('cases.edit-meeting', 'Edit meeting',
    ({context}) => page('/Cases_EditMeeting', {CaseID: context.caseId, CaseOrdinal: context.caseNum, MeetingOrdinal: context.ordinal}),
    'Edit meeting');
  rowPopup('cases.edit-staff', 'Edit staff',
    ({context}) => page('/Cases_EditStaff', {CaseID: context.caseId, ID: context.ordinal}),
    'Edit staff');

  // After the save, the new lead's card slides to the top of the list and
  // the others move down to make room (owner, 8 October 2026), rather than
  // the list re-rendering in its new order. The cards are moved in place,
  // in the order the IQA would now return (lead first), and each one
  // animates from where it was (FLIP). Reduced motion moves them at once.
  // Returns false when the card is not in a list, so the caller refreshes.
  // Used for lead staff and for the primary party's row.
  const SLIDE = {duration: 240, easing: 'cubic-bezier(.2, 0, 0, 1)'};
  function slideLeadToTop(trigger) {
    return slideToTop(trigger?.closest('.QueryTemplateSet > section'));
  }

  function slideToTop(section) {
    const set = section?.parentElement;
    if (!set?.matches('.QueryTemplateSet')) return false;
    const items = [...set.children];
    const before = new Map(items.map(item => [item, item.getBoundingClientRect().top]));
    set.prepend(section);
    // Moving a card drops its style, so a colour change made before the
    // move would snap. Read the moved card's avatar style first, then swap
    // the leads, so both initials circles transition (C8 CSS).
    const tile = section.querySelector('[data-us-contact-lead]');
    const avatar = tile?.querySelector('.us-avatar');
    if (avatar) getComputedStyle(avatar).backgroundColor;
    set.querySelectorAll('[data-us-contact-lead]').forEach(other => other.setAttribute('data-us-contact-lead', 'false'));
    tile?.setAttribute('data-us-contact-lead', 'true');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    // The crown's arrival (C8 CSS) plays while this attribute is on.
    tile?.setAttribute('data-us-lead-arrived', '');
    setTimeout(() => tile?.removeAttribute('data-us-lead-arrived'), SLIDE.duration + 200);
    items.forEach(item => {
      const shift = before.get(item) - item.getBoundingClientRect().top;
      if (!shift) return;
      const rising = item === section;
      // The rising card passes over the others.
      if (rising) {
        item.style.position = 'relative';
        item.style.zIndex = '1';
      }
      item.animate([{transform: `translateY(${shift}px)`}, {transform: 'none'}], SLIDE).finished.finally(() => {
        if (!rising) return;
        item.style.removeProperty('position');
        item.style.removeProperty('z-index');
      });
    });
    return true;
  }

  // The crown on a staff card that is not the lead (C8; owner, 8 October
  // 2026): makes that person the case's lead staff member. Their card then
  // slides to the top (above) and the banner's Lead staff fact reloads.
  // Proposed CloudToolz endpoint, not built yet. The body carries the
  // person's iMIS ID (StaffID, from the card's data-us-contact-id) with
  // the case staff row's ordinal (owner, 21 October 2026).
  define('cases.set-lead-staff', {
    presentation: {label: 'Make lead staff', icon: 'ti-crown', default: 'button', row: 'icon', menu: 'menu-item'},
    context: {caseId, caseNum, ordinal: rowOrdinal,
      staffId: {from: 'closest', selector: '[data-us-contact-id]', attribute: 'data-us-contact-id', required: true,
        validate: value => /^[A-Za-z0-9_-]+$/.test(String(value)) || 'Invalid staff ID.'}},
    action: {type: 'function', recordKey: ['caseId', 'ordinal'],
      run: ({context}) => post('/cases/quick-update/set-lead-staff', {CaseID: context.caseId, CaseNum: context.caseNum, StaffID: context.staffId, StaffOrdinal: context.ordinal}),
      refresh: {when: 'success', run: env => {
        window.UnionSuiteBannerFacts?.reload?.();
        if (!slideLeadToTop(env.trigger)) return env.refresh.originReport();
      }},
      successMessage: 'Lead staff updated.'}
  });

  // Case task rows carry data-us-task-save="cases.item-status". The tick
  // saves through the cases flow /cases/complete-task (owner, 4 November
  // 2026; it was the agreements /ca/complete-task). The flow finds the case
  // from the task, checks the user's entity access to it and logs the change.
  window.UnionSuiteTaskRows?.defineSaver?.('cases.item-status', async ({root, done}) => {
    const ordinal = (root.getAttribute('data-us-task-ordinal') || '').trim();
    if (!/^\d+$/.test(ordinal)) throw new Error('The case task has no ordinal.');
    await post('/cases/complete-task', {
      TaskID: ordinal,
      Action: done ? 'Complete' : 'Not Complete',
      NoteType: root.getAttribute('data-us-task-note-type') || 'Task'
    });
  });

  // Unlock on a restricted case attachment (US-RESTRICTED-ATTACHMENTS in
  // zUnionSuite.js; C33, owner, 9 October 2026). Granted opens it;
  // Restricted reads as denied; any other answer reads as a failed check.
  // Case pages only, so another record's check is not replaced. Proposed
  // CloudToolz endpoint, not built yet.
  if (/[?&]CaseID=/i.test(globalThis.location?.search || '')) {
    window.UnionSuiteRestrictedAttachments?.defineCheck?.(async ({ordinal}) => {
      const data = await send('/cases/attachment-access', {AttachmentOrdinal: ordinal});
      const access = String(data?.Access ?? '').trim().toLowerCase();
      if (access === 'granted') return;
      if (access === 'restricted') {
        const denied = new Error('Access to this attachment is restricted.');
        denied.denied = true;
        throw denied;
      }
      throw new Error('The attachment access check gave no answer (Access was "' + access + '").');
    });
  }

  // Case access on page load (owner, 27 October 2026). CloudToolz
  // POST /cases/case-access takes {CaseID, CaseOrdinal} (the CaseNum), checks the
  // signed-in user as /ca/note-access does and answers
  // {Access: 'Granted' | 'Restricted', MemberID}. Restricted replaces the page with
  // the no-access page, so Back does not return to the case. A failed check
  // or any other answer stays on the page, keeps the case hidden and says it
  // could not be loaded (below): only an explicit Restricted redirects, and
  // only Granted shows the case. The manage case page only (its path, or the
  // us-case-page page class), not its popups. The no-access page is the
  // current website's /Cases_NoAccess (was always UTNewTheme's, owner,
  // 27 October 2026; per website since 4 November 2026).
  // US-CASE-ACCESS in zUnionSuite.css keeps the page hidden until the root
  // carries data-us-case-access="granted": checking, failed and restricted
  // keep it hidden.
  const noAccessPage = '/Cases_NoAccess';

  function markCaseAccess(state) {
    document.documentElement.setAttribute('data-us-case-access', state);
  }

  async function checkCaseAccess() {
    const query = new URLSearchParams(location.search);
    const values = {CaseID: query.get('CaseID') || '', CaseNum: query.get('CaseNum') || ''};
    // Both go: the flow checks they are one case, as the quick add flows
    // do, and answers 400 "Case not valid: <why>" when they are not (owner,
    // 5 December 2026). That is a failed check with its own notice, which
    // gives the flow's reason.
    let response;
    try {
      response = await post('/cases/case-access', {CaseID: values.CaseID, CaseOrdinal: values.CaseNum});
    } catch (error) {
      const answer = error.response?.status === 400 ? String(await error.response.text().catch(() => '')).trim() : '';
      const notValid = /^Case not valid\b:?\s*(.*)$/i.exec(answer);
      if (!notValid) throw error;
      const invalid = new Error('The case is not valid. ' + notValid[1]);
      invalid.caseNotValid = true;
      invalid.reason = notValid[1].slice(0, 200);
      throw invalid;
    }
    const data = await response.json().catch(() => ({}));
    const access = String(data?.Access ?? '').trim().toLowerCase();
    if (access === 'granted') {
      markCaseAccess('granted');
      return;
    }
    if (access === 'restricted') {
      // The case's member (MemberID, the case's PrimaryContactID) goes on
      // as ID for the no-access page's Back to member.
      const memberId = String(data?.MemberID ?? '').trim();
      markCaseAccess('restricted');
      location.replace(websitePage(noAccessPage, memberId ? {...values, ID: memberId} : values));
      return;
    }
    throw new Error('The case access check gave no answer (Access was "' + access + '").');
  }

  // A check that fails (no answer, an error, or nothing within the time
  // limit) keeps the case hidden and says the case could not be loaded, with
  // Try again (owner, 5 December 2026: a failed check used to show the page,
  // so a restricted case opened whenever the check broke). It is not the
  // no-access message: nobody has said this user may not see the case.
  const CASE_ACCESS_TIMEOUT_MS = 20000;
  const casePageSelector = 'body.us-case-page .main, .us-case-page:not(body)';

  function caseAccessError() {
    return document.querySelector('.us-case-access-error');
  }

  const escapeText = value => String(value).replace(/[&<>"']/g, character => '&#' + character.charCodeAt(0) + ';');

  // A case that is not valid (the flow's 400): the notice says so and gives
  // the flow's reason, with a way out. Trying again would answer the same.
  function showCaseNotValid(reason) {
    const notice = document.createElement('div');
    notice.className = 'us-case-access-error';
    notice.setAttribute('role', 'alert');
    notice.innerHTML = '<div class="us-placeholder">' +
      '<span class="us-placeholder__icon" aria-hidden="true"><i class="ti ti-file-off"></i></span>' +
      '<h3>Case not found</h3>' +
      '<p>' + escapeText(reason || 'This address doesn’t lead to a case.') + ' Check the address, or open the case from its member.</p>' +
      '<p><a class="TextButton" href="' + escapeText(websitePage('/', {})) + '"><i class="ti ti-home" aria-hidden="true"></i><span>Back to home</span></a></p>' +
      '</div>';
    const page = document.querySelector(casePageSelector);
    if (page) page.before(notice);
    else document.body.append(notice);
  }

  function showCaseAccessError() {
    if (caseAccessError()) return;
    const notice = document.createElement('div');
    notice.className = 'us-case-access-error';
    notice.setAttribute('role', 'alert');
    notice.innerHTML = '<div class="us-placeholder">' +
      '<span class="us-placeholder__icon" aria-hidden="true"><i class="ti ti-cloud-off"></i></span>' +
      '<h3>Error fetching case details</h3>' +
      '<p>The case couldn’t be loaded. Try again; if it keeps happening, contact an administrator.</p>' +
      '<p><button type="button" class="TextButton PrimaryButton us-case-access-error__retry">Try again</button></p>' +
      '</div>';
    notice.querySelector('.us-case-access-error__retry').addEventListener('click', event => {
      const button = event.currentTarget;
      if (button.disabled) return;
      button.disabled = true;
      button.insertAdjacentHTML('afterbegin', '<span class="us-button-spinner" aria-hidden="true"></span>');
      runCaseAccessCheck();
    });
    const page = document.querySelector(casePageSelector);
    if (page) page.before(notice);
    else document.body.append(notice);
  }

  async function runCaseAccessCheck() {
    // A check under way: the stylesheet's own "no answer" message stays away.
    markCaseAccess('checking');
    let timer;
    const tooLong = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('The case access check took too long.')), CASE_ACCESS_TIMEOUT_MS);
    });
    try {
      await Promise.race([checkCaseAccess(), tooLong]);
      caseAccessError()?.remove();
    } catch (error) {
      markCaseAccess('failed');
      console.warn('[cases.case-access]', error);
      // A second failure: the notice is there, and its button can be pressed again.
      caseAccessError()?.remove();
      if (error.caseNotValid) showCaseNotValid(error.reason);
      else showCaseAccessError();
    } finally {
      clearTimeout(timer);
    }
  }

  const manageCasePath = /\/Cases_ManageCase(\.aspx)?$/i.test(globalThis.location?.pathname || '');
  if (manageCasePath || globalThis.document?.querySelector?.('.us-case-page')) {
    runCaseAccessCheck();
  }
})();

/* Remove from case: staff (C43) and parties; and Remove from agreement:
   contacts.

   One engine, three kinds. Styles: the Remove from case rules in
   US-CONTACT-TILES and US-CASE-PARTIES (zUnionSuite.css), which both kinds
   share (us-staff-remove, us-staff-undo).

   cases.remove-staff (C43; owner, 16 November 2026: "a remove button on the
   card", with warnings when removing the lead staff member or the last
   staff member on an Individual-access case, both allowed; removal with
   Undo when there is nothing to warn about): the theme's trash icon on a
   staff card, grey until hover or focus like the card's crown and pencil
   (no danger tone).

   cases.remove-party (owner, 24 November 2026: "is there a remove party
   from case option? if not, lets create one"): the same trash icon in the
   Parties tab's preview header, before View profile. The primary party
   can't be removed: the case's member card, banner and resolution emails
   all follow them. Their preview has no icon (as it has no Make primary
   party), and the flow refuses them too. Anyone else, member or employer,
   goes with Undo; the row closes up in the list and the preview moves to
   the next party.

   1. The check. Pressed, the icon shows the theme's busy spinner while it
      reads the case as it is now, not as the list was drawn (owner: the
      case may have changed through a quick action on the page, or in
      another tab). Through GET /api/query, filtered on CaseNum:
        STAFF_CHECK, one row per staff member on the case:
          Ordinal      the case staff row's ordinal (the card's data-ordinal)
          IsLead       'true' for the case's lead staff member
          CaseAccess   the case's Access: Open, Team or Individual (the same
                       on every row)
          CanOpen      optional: 'false' for a row that does not let that
                       person open an Individual case (if delegates don't
                       count); left out or blank, every row counts
        PARTY_CHECK, one row per party on the case:
          Ordinal      the case contact row's ordinal
          IsPrimary    'true' for the case's primary party
      Nothing can be removed until the check answers, whether it succeeds
      or fails.

   2a. Nothing to warn about: the card closes up at once and a line opens
      in its place in the list (owner, 17 November 2026, as the task added
      message): "<name> / Removed from the case" with Undo, and a bar that
      runs down. The save waits until it runs out (UNDO_MS; the countdown
      and bar pause while the pointer is on the line or the user moves
      focus into it; the theme focusing Undo as the line opens doesn't
      count), so Undo only cancels the wait: nothing was saved and nothing
      is logged (owner: change-log entries cannot be deleted). The ZenToken
      is stored as the card closes, so the save itself goes at once when it
      is due. Leaving or hiding the page saves anything still waiting at
      once (keepalive), on that token: waiting for a new one then, the save
      was never sent. A failed save brings the card back, with a line under
      it saying so.

   2b. Something to warn about, or the check failed: the card asks on
      itself (no dialog), "Remove <name> from this case?" ("Remove
      yourself…" for your own staff card), Cancel focused. For staff:
        - first, in red: removing yourself from an Individual case, "You'll
          lose access to this case." (it allows for managers and system
          administrators, who keep access);
        - then one amber list: the lead staff member (the case will have no
          lead), and no staff left who can open an Individual case;
        - a failed check says the access couldn't be checked.
      For a party, only a failed check asks. The card's other controls are
      inert, and the buttons are kept in view. Remove saves straight away
      (it was confirmed); Escape or Cancel puts focus back on the icon.

   2c. The person is no longer on the case (removed in another tab), or a
      party has since been made the primary party: the card says so with
      OK, and the list reloads.

   The saves are CloudToolz endpoints:
     POST /cases/quick-update/remove-staff {CaseID, CaseNum, StaffID,
       StaffOrdinal}: removes the case staff row, clears the case's lead
       when it was this person, and logs "Staff removed". Then the list
       re-renders and the banner's Lead staff fact reloads.
     POST /cases/quick-update/remove-party {CaseID, CaseNum, ContactID,
       PartyOrdinal}: refuses the primary party, removes the case contact
       row and logs "Party removed". Then the list re-renders, and so does
       the Overview's member card ("Also on this case").

   agreements.remove-contact (owner, 8 December 2026: the Case team's
   remove, "with the warning and undo function", on the agreement's
   contacts): the trash icon after a contact tile's pencil
   (us-agreement-contacts). The wording says "agreement" (a kind's noun).
   - The check is the tile's own refresh IQA, API - Manage Agreement -
     Contacts Single (AgreementNum, Ordinal): no row, the contact is no
     longer on the agreement (2c); ContactIsLead true, the card asks first
     with one amber warning, that the agreement will have no lead (2b).
     Anyone else goes with Undo (2a). A failed check asks, and warns about
     the lead from the tile as it was drawn.
   - The contact waiting out its Undo is hidden and marked
     data-us-contact-removed, so the contact filters (US-CONTACT-FACETS)
     leave it hidden and out of their counts.
   - The save is POST /ca/quick-update/remove-contact {AgreementID,
     AgreementNum, ContactID, ContactOrdinal} (flow CA: Quick Update -
     Remove Contact): removes the contact row, blanks the agreement's
     StaffLeadID when it was this person, and logs both. Then the list
     re-renders and the banner's Lead staff fact reloads. */
(function () {
  'use strict';
  const actions = window.UnionSuiteActions;
  if (!actions?.define) return;

  const STAFF_CHECK = '$/_i4u_/Core/Cases/UnionSuite/Manage Case/API - Manage Case - Staff Removal Check';
  const PARTY_CHECK = '$/_i4u_/Core/Cases/UnionSuite/Manage Case/API - Manage Case - Party Removal Check';
  const UNDO_MS = 4000;

  const caseId = {from: 'query', parameter: 'CaseID', required: true, validate: value => /^[A-Za-z0-9_-]+$/.test(String(value)) || 'Invalid case ID.'};
  const caseNum = {from: 'query', parameter: 'CaseNum', required: true, validate: value => /^\d+$/.test(String(value)) || 'Invalid case number.'};
  const rowOrdinal = {from: 'trigger', attribute: 'data-ordinal', required: true, validate: value => /^\d+$/.test(String(value)) || 'Invalid record ordinal.'};
  const staffId = {from: 'closest', selector: '[data-us-contact-id]', attribute: 'data-us-contact-id', required: true,
    validate: value => /^[A-Za-z0-9_-]+$/.test(String(value)) || 'Invalid staff ID.'};

  const CARD = '[data-us-contact-ordinal]';
  const EASE = 'cubic-bezier(.2, 0, 0, 1)';
  const reducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const isTrue = value => /^(true|1|yes)$/i.test(String(value ?? '').trim());
  const isFalse = value => /^(false|0|no)$/i.test(String(value ?? '').trim());
  // A row's column by name, whatever its case, spaces or underscores.
  const columnKey = name => String(name).replace(/[\s_]/g, '').toLowerCase();
  const column = (row, name) => row?.[Object.keys(row || {}).find(key => columnKey(key) === columnKey(name))];
  const text = value => String(value ?? '').trim();

  function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content) node.textContent = content;
    return node;
  }

  function icon(name) {
    const node = element('i', 'ti ' + name);
    node.setAttribute('aria-hidden', 'true');
    return node;
  }

  // A list item's result section, or the item itself.
  const sectionOf = node => node ? node.closest('.QueryTemplateSet > section') || node : null;

  // ── The check ───────────────────────────────────────────────

  // An IQA's rows for this record, as it is now.
  async function queryRows(query, filters) {
    const params = new URLSearchParams({QueryName: query, ...filters, offset: '0', limit: '200'});
    const token = document.querySelector('input[name="__RequestVerificationToken"], input#__RequestVerificationToken')?.value;
    const response = await fetch('/api/query?' + params, {credentials: 'same-origin',
      headers: {Accept: 'application/json', ...(token ? {RequestVerificationToken: token} : {})}});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return (await response.json())?.Items?.$values || [];
  }

  const caseRows = (query, caseNumber) => queryRows(query, {CaseNum: String(caseNumber)});

  // The case's staff as they are now (STAFF_CHECK).
  async function staffNow(caseNumber) {
    const rows = await caseRows(STAFF_CHECK, caseNumber);
    return {
      access: text(column(rows[0], 'CaseAccess')).toLowerCase(),
      staff: rows.map(row => ({
        ordinal: text(column(row, 'Ordinal')),
        lead: isTrue(column(row, 'IsLead')),
        canOpen: !isFalse(column(row, 'CanOpen'))
      }))
    };
  }

  // The signed-in staff member's iMIS ID, from the page's client context.
  function signedInId() {
    try { return String(JSON.parse(document.getElementById('__ClientContext')?.value || '{}').loggedInPartyId || ''); }
    catch (_) { return ''; }
  }

  const LEAD = (name, self) => (self ? "You're" : name + ' is') + ' the lead staff member. The case will have no lead until ' +
    (self ? 'someone else is made lead.' : 'you make someone else lead.');
  const LAST = 'No staff will be left on this case. Its access is Individual, ' +
    'so only managers and system administrators will be able to open it.';
  const UNCHECKED = "The case's access couldn't be checked just now. If it is Individual and " +
    'no other staff are on the case, only managers and system administrators will be able to open it.';
  // Removing yourself from an Individual case (owner, 16 November 2026: "a
  // loud alert saying you will lose access to this case"). Managers and
  // system administrators keep access, so the wording allows for them
  // rather than the theme guessing the viewer's roles.
  const SELF = {
    title: "You'll lose access to this case.",
    text: "You're removing yourself, and its access is Individual. You won't be able to open it again " +
      "unless you're a manager or system administrator."
  };
  const SELF_UNCHECKED = {
    title: 'You may lose access to this case.',
    text: "You're removing yourself. If its access is Individual, you won't be able to open it again " +
      "unless you're a manager or system administrator."
  };
  const PARTY_UNCHECKED = "The case's parties couldn't be checked just now. If someone has made them " +
    'the primary party, the removal will be refused.';

  // What a staff removal needs said, from the case as it is now.
  function staffFindings(name, ordinal, self, now) {
    const me = now.staff.find(row => row.ordinal === ordinal);
    const othersWhoCanOpen = now.staff.filter(row => row.ordinal !== ordinal && row.canOpen).length;
    const individual = now.access === 'individual';
    const warnings = [];
    if (me?.lead) warnings.push(LEAD(name, self));
    if (individual && !othersWhoCanOpen) warnings.push(LAST);
    return {alert: self && individual ? SELF : null, warnings};
  }

  // ── The question (2b) and the notices (2c) ──────────────────

  // The loud alert: its own heading, in danger red, first.
  function alertBlock({title, text: body}) {
    const block = element('div', 'us-staff-remove__alert');
    const content = element('div');
    content.append(element('strong', '', title), element('span', '', body));
    block.append(icon('ti-alert-octagon'), content);
    return block;
  }

  // The warnings, as one block with one icon and a list (impeccable
  // critique, 16 November 2026: two stacked boxes were heavy in a narrow
  // column).
  function warningBlock(lines) {
    const block = element('div', 'us-staff-remove__warning');
    const list = element('ul');
    lines.forEach(line => list.append(element('li', '', line)));
    block.append(icon('ti-alert-triangle'), list);
    return block;
  }

  // A box on the card, with its buttons. Resolves with the pressed
  // button's value; Escape is the first (safe) one. While it shows, the
  // card's other controls are inert (and, on a staff card, its border takes
  // a hint of danger).
  function askOnCard(kind, card, trigger, label, lines, choices) {
    const box = element('div', 'us-staff-remove');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', label);
    const row = element('div', 'us-staff-remove__buttons');
    const buttons = choices.map(({text: caption, value, danger}) => {
      const button = element('button', 'TextButton ' + (danger ? 'DangerButton' : 'us-outline-button'), caption);
      button.type = 'button';
      button.dataset.value = String(value);
      row.append(button);
      return button;
    });
    box.append(...lines, row);
    const locked = [...card.querySelectorAll(kind.controls)].filter(node => node !== trigger && !node.inert);
    locked.forEach(node => { node.inert = true; });
    card.setAttribute('data-us-staff-removing', '');
    kind.place(card, box);
    buttons[0].focus({preventScroll: true});
    box.scrollIntoView?.({block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth'});
    return new Promise(resolve => {
      const finish = value => {
        box.remove();
        locked.forEach(node => { node.inert = false; });
        card.removeAttribute('data-us-staff-removing');
        resolve(value);
      };
      buttons.forEach((button, index) => button.addEventListener('click', () => finish(choices[index].value)));
      box.addEventListener('keydown', event => {
        if (event.key === 'Escape') { event.preventDefault(); finish(choices[0].value); }
      });
    });
  }

  function question(parts, name) {
    const line = element('p', 'us-staff-remove__question');
    line.append(...parts(element('strong', '', name)));
    return line;
  }

  // A kind's record, in words: "case" unless it says otherwise.
  const nounOf = kind => kind.noun || 'case';

  const notOnCase = (who, noun = 'case') => question(strong => [strong, ' no longer on this ' + noun + '. It was changed somewhere else.'], who);

  // ── Removal with Undo (2a) ──────────────────────────────────

  // Removals waiting out their Undo, by kind and ordinal.
  const waiting = new Map();
  const waitKey = (kind, ordinal) => kind.key + ':' + ordinal;

  // What a screen reader hears. The line below is new to the page, and a
  // live region added along with its text is often not read.
  let live = null;
  function say(message) {
    if (!live?.isConnected) {
      live = element('p', 'sr-only');
      live.setAttribute('role', 'status');
      live.setAttribute('aria-live', 'polite');
      document.body.append(live);
    }
    live.textContent = '';
    requestAnimationFrame(() => { live.textContent = message; });
  }

  // The line that takes the card's place in the list, as a saved entry's
  // holding row takes its place in a list (owner, 17 November 2026:
  // "similar to the task added message"): the name, what happened, one
  // button and, while the removal waits, a bar that runs down.
  function undoLine(name, status, {label, run}, tone) {
    const line = element('div', 'us-staff-undo' + (tone ? ' us-staff-undo--' + tone : ''));
    const content = element('span', 'us-staff-undo__text');
    content.append(element('strong', 'us-staff-undo__name', name), element('span', 'us-staff-undo__status', status));
    const button = element('button', 'us-staff-undo__button', label);
    button.type = 'button';
    button.addEventListener('click', run);
    line.append(icon(tone === 'error' ? 'ti-alert-circle' : 'ti-user-minus'), content, button);
    if (!tone) {
      const timer = element('span', 'us-staff-undo__timer');
      timer.setAttribute('aria-hidden', 'true');
      line.style.setProperty('--us-staff-undo-ms', UNDO_MS + 'ms');
      line.append(timer);
    }
    return line;
  }

  // The line opens where the card was, or closes up and goes.
  function openLine(line) {
    if (reducedMotion() || !line.animate) return;
    const height = line.getBoundingClientRect().height;
    line.animate([{height: '0px', opacity: 0, paddingTop: '0px', paddingBottom: '0px'}, {height: height + 'px', opacity: 1}],
      {duration: 200, easing: EASE});
  }

  function closeLine(line) {
    if (!line?.isConnected) return;
    if (reducedMotion() || !line.animate) { line.remove(); return; }
    const height = line.getBoundingClientRect().height;
    line.style.overflow = 'hidden';
    line.animate([{height: height + 'px', opacity: 1}, {height: '0px', opacity: 0, paddingTop: '0px', paddingBottom: '0px'}],
      {duration: 180, easing: EASE}).finished.then(() => line.remove(), () => line.remove());
  }

  // The bar starts again from full each time the countdown does.
  function restartTimer(line) {
    const timer = line.querySelector('.us-staff-undo__timer');
    if (!timer) return;
    timer.style.animation = 'none';
    void timer.offsetWidth;
    timer.style.removeProperty('animation');
  }

  // The card's result section closes up, then stays hidden.
  async function hideItem(kind, item) {
    if (!reducedMotion() && item.animate) {
      const height = item.getBoundingClientRect().height;
      item.style.overflow = 'hidden';
      await item.animate([
        {height: height + 'px', opacity: 1},
        {height: '0px', opacity: 0, marginTop: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px'}
      ], {duration: 220, easing: EASE}).finished.catch(() => {});
      item.style.removeProperty('overflow');
    }
    item.hidden = true;
    kind.hidden?.(item);
  }

  // Back in the list; returns what should take focus.
  function showItem(kind, item) {
    item.hidden = false;
    if (!reducedMotion() && item.animate) item.animate([{opacity: 0}, {opacity: 1}], {duration: 180, easing: EASE});
    return kind.shown(item);
  }

  // Sent on the ZenToken stored when the removal was confirmed
  // (removeWithUndo), so it starts at once: as the page closes, a call that
  // first waited for a new token was never sent. Without a usable prepared
  // token it goes the usual way, storing a new one first.
  function save(kind, context, {keepalive = false} = {}) {
    const api = window.UnionSuiteAgreements;
    if (!api?.cloudToolz) return Promise.reject(new Error('The CloudToolz call (UnionSuiteAgreements) is unavailable.'));
    const init = {method: 'POST', keepalive, body: JSON.stringify(kind.body(context))};
    return api.sendPreparedCloudToolz?.(kind.endpoint, init) || api.cloudToolz(kind.endpoint, init);
  }

  async function removeWithUndo(kind, env, name) {
    const ordinal = String(env.context.ordinal);
    const key = waitKey(kind, ordinal);
    const item = kind.item(ordinal);
    if (!item) return;
    const entry = {kind, env, item, name, ordinal, line: null, timer: 0, state: 'waiting'};
    waiting.set(key, entry);
    // Confirmed: store the ZenToken now, so the save can go at once later,
    // even as the page closes (save). If this fails, save stores a new one.
    window.UnionSuiteAgreements?.prepareCloudToolz?.()
      .catch(error => console.warn('[' + kind.key + '] The ZenToken could not be stored in advance:', error.message));

    const undo = () => {
      if (entry.state !== 'waiting') return;
      entry.state = 'undone';
      clearTimeout(entry.timer);
      waiting.delete(key);
      entry.line.remove();
      showItem(kind, kind.item(ordinal) || entry.item)?.focus({preventScroll: true});
      say(name + ' is back on the ' + nounOf(kind) + '.');
    };
    const line = entry.line = undoLine(name, 'Removed from the ' + nounOf(kind), {label: 'Undo', run: undo});

    // The countdown pauses while the pointer is on the line or someone
    // moves focus into it, and starts again in full once neither holds it.
    const holds = new Set();
    const run = () => {
      clearTimeout(entry.timer);
      line.removeAttribute('data-held');
      restartTimer(line);
      entry.timer = setTimeout(() => commit(key), UNDO_MS);
    };
    const hold = reason => { holds.add(reason); clearTimeout(entry.timer); line.setAttribute('data-held', ''); };
    const release = reason => { if (holds.delete(reason) && !holds.size && entry.state === 'waiting') run(); };
    let placingFocus = false;
    line.addEventListener('pointerenter', () => hold('pointer'));
    line.addEventListener('pointerleave', () => release('pointer'));
    line.addEventListener('focusin', () => { if (!placingFocus) hold('focus'); });
    line.addEventListener('focusout', event => {
      if (!line.contains(event.relatedTarget)) release('focus');
    });

    // The card closes up and the line opens in its place.
    await hideItem(kind, item);
    if (entry.state !== 'waiting') return;
    (kind.item(ordinal) || item).after(line);
    openLine(line);
    say(name + ' removed from the ' + nounOf(kind) + '. Undo is available for a few seconds.');
    run();
    // Focus would otherwise fall to the page: Undo is the next thing to do.
    // Placing it there is the theme's move, not the user's, so it doesn't
    // pause the countdown (it did, and the save waited until focus left).
    placingFocus = true;
    line.querySelector('button')?.focus({preventScroll: true});
    placingFocus = false;
  }

  async function commit(key, {keepalive = false} = {}) {
    const entry = waiting.get(key);
    if (!entry || entry.state !== 'waiting') return;
    const {kind, ordinal, line} = entry;
    entry.state = 'saving';
    clearTimeout(entry.timer);
    // Saving: the line stays, without its Undo, until the list reloads.
    line.setAttribute('data-saving', '');
    line.querySelector('.us-staff-undo__button').disabled = true;
    try {
      const response = await save(kind, entry.env.context, {keepalive});
      if (response && response.ok === false) throw new Error('HTTP ' + response.status);
      waiting.delete(key);
      // A save sent as the page was hidden (keepalive) finishes the same
      // way: the user may only have switched tabs, and comes back to this
      // page. Stopping here left the line in the list for good (owner,
      // 8 December 2026).
      await kind.afterSave(entry.env);
      closeLine(line);
    } catch (error) {
      waiting.delete(key);
      console.error('[' + kind.key + '] The removal could not be saved:', error);
      // The card comes back, with the line under it saying why.
      const current = kind.item(ordinal) || entry.item;
      showItem(kind, current);
      const failed = undoLine(entry.name, "Couldn't be removed. Check your connection and try again.",
        {label: 'Dismiss', run: () => closeLine(failed)}, 'error');
      line.remove();
      current.after(failed);
      say(entry.name + " couldn't be removed from the " + nounOf(kind) + '. Try again.');
    }
  }

  // Leaving or hiding the page saves what is still waiting, at once.
  function flushAll() {
    [...waiting.keys()].forEach(key => commit(key, {keepalive: true}));
  }
  // Guarded: build tools and tests load this file without a page.
  globalThis.document?.addEventListener?.('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });
  window.addEventListener?.('pagehide', flushAll);

  // A list refreshed by another action brings back a card still waiting
  // out its Undo, and drops the line that stood in for it: hide the card
  // again and put the line back in its place.
  globalThis.document?.addEventListener?.('us:query-template-refreshed', () => {
    waiting.forEach(entry => {
      if (entry.state !== 'waiting') return;
      const item = entry.kind.item(entry.ordinal);
      if (!item) return;
      item.hidden = true;
      entry.kind.hidden?.(item);
      entry.item = item;
      if (entry.line && item.nextElementSibling !== entry.line) item.after(entry.line);
    });
  });

  // ── The press ───────────────────────────────────────────────

  // The action's confirm step: true saves now (a confirmed question);
  // false ends the action (cancelled, already gone, or removing with Undo,
  // which saves later by itself). One press per card at a time.
  const busy = new WeakMap();
  function press(kind, env) {
    const trigger = env.trigger;
    const card = kind.card(trigger);
    if (!card) return Promise.resolve(window.confirm(kind.confirmText));
    if (busy.has(card)) return busy.get(card);
    const ordinal = String(env.context.ordinal);
    const name = kind.name(card, ordinal);

    const pending = (async () => {
      const found = await kind.assess({env, card, name, ordinal});
      if (found.notice) {
        await askOnCard(kind, card, trigger, 'Remove ' + name, [found.notice], [{text: 'OK', value: false}]);
        env.refresh.originReport();
        return false;
      }
      if (!found.alert && !found.warnings.length) {
        removeWithUndo(kind, env, name);
        return false;
      }
      const lines = [
        question(strong => ['Remove ', strong, ' from this ' + nounOf(kind) + '?'], found.who || name),
        ...(found.alert ? [alertBlock(found.alert)] : []),
        ...(found.warnings.length ? [warningBlock(found.warnings)] : [])
      ];
      const answer = await askOnCard(kind, card, trigger, 'Remove ' + name, lines,
        [{text: 'Cancel', value: false}, {text: 'Remove', value: true, danger: true}]);
      if (!answer && card.isConnected) trigger.focus({preventScroll: true});
      return answer;
    })().finally(() => busy.delete(card));
    busy.set(card, pending);
    return pending;
  }

  function define(kind) {
    actions.define(kind.key, {
      className: 'us-action-' + kind.key.replace(/\./g, '-'),
      owner: 'UnionSuite',
      source: 'ActionDefinitions.js:' + kind.key,
      presentation: kind.presentation,
      context: kind.context,
      action: {type: 'function', recordKey: kind.recordKey || ['caseId', 'ordinal'],
        confirm: env => press(kind, env),
        // A confirmed question saves now; its warnings were the second look.
        run: async ({context}) => {
          const response = await save(kind, context);
          if (response && response.ok === false) throw new Error('HTTP ' + response.status);
          // The card closes up and fades; the list's re-render then drops it.
          const item = kind.item(String(context.ordinal));
          if (item) await hideItem(kind, item);
        },
        refresh: {when: 'success', run: env => kind.afterSave(env)},
        successMessage: 'Removed from the ' + nounOf(kind) + '.'}
    });
  }

  // ── Staff (C43) ─────────────────────────────────────────────

  define({
    key: 'cases.remove-staff',
    endpoint: '/cases/quick-update/remove-staff',
    presentation: {label: 'Remove from case', icon: 'trash', default: 'button', row: 'icon', menu: 'menu-item'},
    context: {caseId, caseNum, ordinal: rowOrdinal, staffId},
    body: context => ({CaseID: context.caseId, CaseNum: context.caseNum, StaffID: context.staffId, StaffOrdinal: context.ordinal}),
    confirmText: 'Remove this staff member from the case?',
    // The card asked on is the staff card; the question goes at its foot.
    card: trigger => trigger?.closest(CARD),
    controls: '.us-contact-tile__actions > :is(button, a)',
    place: (card, box) => card.append(box),
    name: card => card.getAttribute('data-us-contact-name') || 'this person',
    // The card for an ordinal in the list now (the list may have re-rendered).
    item: ordinal => sectionOf(document.querySelector('.us-case-staff ' + CARD + '[data-us-contact-ordinal="' + CSS.escape(ordinal) + '"]')),
    shown: item => item.querySelector('.us-action-cases-remove-staff'),
    // After a save: the list as it is now, and the banner's Lead staff fact.
    afterSave: env => {
      window.UnionSuiteBannerFacts?.reload?.();
      return env.refresh.originReport();
    },
    assess: async ({env, card, name, ordinal}) => {
      const me = signedInId();
      const self = !!me && me === String(card.getAttribute('data-us-contact-id') || '');
      const who = self ? 'yourself' : name;
      try {
        const now = await staffNow(env.context.caseNum);
        if (!now.staff.some(row => row.ordinal === ordinal)) return {notice: notOnCase(self ? 'You are' : name + ' is')};
        return {who, ...staffFindings(name, ordinal, self, now)};
      } catch (error) {
        console.warn('[cases.remove-staff] The staff check failed:', error.message);
        const lead = isTrue(card.getAttribute('data-us-contact-lead'));
        return {who, alert: self ? SELF_UNCHECKED : null, warnings: [...(lead ? [LEAD(name, self)] : []), UNCHECKED]};
      }
    }
  });

  // ── Agreement contacts ──────────────────────────────────────

  const CONTACT_CHECK = '$/_i4u_/Core/CA/v2/API - Manage Agreement - Contacts Single';
  const REMOVED = 'data-us-contact-removed';
  const contactTile = ordinal => document.querySelector('.us-agreement-contacts .us-contact-tile[data-us-contact-ordinal="' + CSS.escape(ordinal) + '"]');
  const NO_LEAD = (name, self) => (self ? "You're" : name + ' is') + ' the lead staff member. The agreement will have no lead until ' +
    (self ? 'someone else is made lead.' : 'you make someone else lead.');
  const CONTACT_UNCHECKED = "The agreement's contacts couldn't be checked just now. If this is the lead staff member, " +
    'the agreement will have no lead until you make someone else lead.';

  define({
    key: 'agreements.remove-contact',
    endpoint: '/ca/quick-update/remove-contact',
    noun: 'agreement',
    recordKey: ['agreementId', 'ordinal'],
    presentation: {label: 'Remove from agreement', icon: 'trash', default: 'button', row: 'icon', menu: 'menu-item'},
    context: {
      agreementId: {from: 'query', parameter: 'AgreementID', required: true, validate: value => /^[A-Za-z0-9_-]+$/.test(String(value)) || 'Invalid agreement ID.'},
      agreementNum: {from: 'query', parameter: 'AgreementNum', required: true, validate: value => /^\d+$/.test(String(value)) || 'Invalid agreement number.'},
      ordinal: rowOrdinal,
      contactId: {from: 'closest', selector: '[data-us-contact-id]', attribute: 'data-us-contact-id', required: true,
        validate: value => /^[A-Za-z0-9_-]+$/.test(String(value)) || 'Invalid contact ID.'}},
    body: context => ({AgreementID: context.agreementId, AgreementNum: context.agreementNum, ContactID: context.contactId, ContactOrdinal: context.ordinal}),
    confirmText: 'Remove this contact from the agreement?',
    // The card asked on is the contact's tile; the question goes at its foot.
    card: trigger => trigger?.closest('.us-contact-tile'),
    controls: '.us-contact-tile__actions > :is(button, a)',
    place: (card, box) => card.append(box),
    name: card => card.getAttribute('data-us-contact-name') || 'this person',
    item: ordinal => sectionOf(contactTile(ordinal)),
    // Waiting out its Undo: the contact filters leave it hidden and uncounted.
    hidden: item => {
      item.setAttribute(REMOVED, '');
      window.UnionSuiteContactFacets?.refresh?.();
    },
    shown: item => {
      item.removeAttribute(REMOVED);
      window.UnionSuiteContactFacets?.refresh?.();
      return item.querySelector('.us-action-agreements-remove-contact');
    },
    afterSave: env => {
      window.UnionSuiteBannerFacts?.reload?.();
      return env.refresh.originReport();
    },
    assess: async ({env, card, name, ordinal}) => {
      const me = signedInId();
      const self = !!me && me === String(card.getAttribute('data-us-contact-id') || '');
      const who = self ? 'yourself' : name;
      try {
        const rows = await queryRows(CONTACT_CHECK, {AgreementNum: String(env.context.agreementNum), Ordinal: ordinal});
        const row = rows.find(entry => text(column(entry, 'Ordinal')) === ordinal) || (rows.length === 1 ? rows[0] : null);
        if (!row) return {notice: notOnCase(self ? 'You are' : name + ' is', 'agreement')};
        return {who, alert: null, warnings: isTrue(column(row, 'ContactIsLead')) ? [NO_LEAD(name, self)] : []};
      } catch (error) {
        console.warn('[agreements.remove-contact] The contact check failed:', error.message);
        const lead = isTrue(card.getAttribute('data-us-contact-lead'));
        return {who, alert: null, warnings: [lead ? NO_LEAD(name, self) : CONTACT_UNCHECKED]};
      }
    }
  });

  // ── Parties ─────────────────────────────────────────────────

  // The party's row in the list. Its preview (where the icon is) has been
  // moved out of the row into the panel's preview pane (US-CASE-PARTIES).
  const partyRow = ordinal => document.querySelector('.us-parties .us-party[data-us-contact-ordinal="' + CSS.escape(ordinal) + '"]');

  define({
    key: 'cases.remove-party',
    endpoint: '/cases/quick-update/remove-party',
    presentation: {label: 'Remove from case', icon: 'trash', default: 'icon', row: 'icon', menu: 'menu-item'},
    context: {caseId, caseNum, ordinal: rowOrdinal,
      contactId: {
        // The icon's own row while its preview is still inside it, as it is
        // when a tab's content first arrives; the list's row once the
        // preview has moved to the pane. Not partyRow alone: the list has
        // no us-parties class until its section preset expands, the engine
        // reads this before then, and it doesn't read a resolver again
        // (26 November 2026: the icon stayed disabled after a tab switch).
        resolve: ({trigger}) => (trigger.closest('.us-party') ||
          document.querySelector('.us-party[data-us-contact-ordinal="' + CSS.escape(trigger.getAttribute('data-ordinal') || '') + '"]'))
          ?.getAttribute('data-us-contact-id') ?? null,
        required: true,
        validate: value => /^[A-Za-z0-9_-]+$/.test(String(value)) || 'Invalid party ID.'
      }},
    body: context => ({CaseID: context.caseId, CaseNum: context.caseNum, ContactID: context.contactId, PartyOrdinal: context.ordinal}),
    confirmText: 'Remove this party from the case?',
    // The card asked on is the preview's; the question goes under its head.
    card: trigger => trigger?.closest('.us-case-member'),
    controls: ':is(.us-case-member__actions > :is(button, a), .us-party__make-primary)',
    place: (card, box) => {
      const head = card.querySelector(':scope > .us-case-member__head');
      if (head) head.after(box);
      else card.append(box);
    },
    name: (card, ordinal) => text(partyRow(ordinal)?.querySelector('.us-party__name')?.textContent) ||
      text(card.querySelector('.us-case-member__name-text')?.textContent) || 'this party',
    item: ordinal => sectionOf(partyRow(ordinal)),
    // The preview moves on to the next party while this one is hidden, and
    // back to this one when it returns.
    hidden: () => window.UnionSuiteCaseParties?.refresh?.(),
    shown: item => {
      const row = item.matches('.us-party') ? item : item.querySelector('.us-party');
      if (row) window.UnionSuiteCaseParties?.show?.(row);
      return row?.querySelector('.us-party__select');
    },
    // After a save: the list as it is now, and the Overview's member card,
    // which names the other parties.
    afterSave: async env => {
      await env.refresh.originReport();
      if (document.querySelector('[data-us-case-member]')) await env.refresh.queryTemplate('[data-us-case-member]');
    },
    assess: async ({env, card, name, ordinal}) => {
      try {
        const rows = await caseRows(PARTY_CHECK, env.context.caseNum);
        const now = rows.find(row => text(column(row, 'Ordinal')) === ordinal);
        if (!now) return {notice: notOnCase(name + ' is')};
        if (isTrue(column(now, 'IsPrimary'))) {
          return {notice: question(strong => [strong, ' the primary party now, and the primary party can’t be removed. ' +
            'Make someone else the primary party first.'], name + ' is')};
        }
        return {alert: null, warnings: []};
      } catch (error) {
        console.warn('[cases.remove-party] The party check failed:', error.message);
        const pane = card.closest('.us-parties__preview');
        if (isTrue(pane?.getAttribute('data-us-contact-lead'))) {
          return {notice: question(strong => [strong, ' the primary party, who can’t be removed. Make someone else the primary party first.'], name + ' is')};
        }
        return {alert: null, warnings: [PARTY_UNCHECKED]};
      }
    }
  });
})();
