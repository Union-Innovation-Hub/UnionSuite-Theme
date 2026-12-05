/* =====================================================================
   UHUB SMART STYLES - content editor button  (iMIS RiSE staff site)
   Adds a "Smart Styles" button to the Content Html editor. It opens the
   UHUB block builder (with Browse / Pick page buttons that use the iMIS
   Image Manager and Content Link Manager), and
   "Insert" writes the HTML into the
   editor and the block's class into the item's CSS class box. Opening it
   on an item that already holds a smart block loads that block for editing.

   Load once on staff pages (e.g. from the staff theme's script):
     (function(){var s=document.createElement('script');
      s.src='/App_Themes/UHUBTemplate/js/uhub-smart-styles.js?v=4';
      document.head.appendChild(s);})();
   The script only acts on the Content Html editor and the email designer
   (Communications > compose / templates); everywhere else it does nothing.
   ===================================================================== */
(function () {
    'use strict';

    /* ---------- settings ---------- */
    var BUILDER_URL = '/App_Themes/UHUBTemplate/UHUB-Block-Builder.html?v=2';   // content items - bump when you upload a new builder
    var EMAIL_BUILDER_URL = '/App_Themes/UHUBTemplate/UHUB-Email-Builder.html?v=2'; // email designer - bump when you upload a new one
    // The simple editor can drop some markup on save, so switch the item to
    // Advanced Content first (same as clicking the button by hand).
    var CONVERT_TO_ADVANCED = true;

    if (window.__uhSmartStyles) { return; }
    window.__uhSmartStyles = true;

    var SMART = ['cards', 'split', 'columns', 'icon-list', 'stats', 'quote', 'cta', 'accordion', 'people', 'gallery', 'article', 'text'];
    var OURS = new RegExp('^uh-(' + SMART.join('|') + ')(--[a-z]+)?$|^uh-space-(top|bottom)-(s|m|l|xl)$|^uh-divider-(top|bottom)$');
    var itemKey = (location.search.match(/[?&]ContentItemKey=([^&]+)/i) || [])[1] || location.search;
    var PENDING = 'uhSmartPending:' + itemKey;

    /* ---------- find the editor pieces ---------- */
    function editorEl() { return document.querySelector('div.RadEditor[id]'); }
    // which editor is this? content item (ContentItemEdit.aspx) or email designer (Communication composer)
    function pageMode() {
        var el = editorEl();
        if (!el) { return null; }
        if (/Communication/i.test(el.id)) { return 'email'; }
        if (/ContentItemEdit\.aspx/i.test(location.pathname)) { return 'content'; }
        return null;
    }
    // email designer extras, read from the editor's own toolbar settings
    function toolJson() { try { var ed = editor(); var t = ed._toolJSON; return typeof t === 'string' ? JSON.parse(t) : t; } catch (e) { return null; } }
    function findTool(re) {
        var found = null;
        (function walk(o) { if (!o || found) { return; } if (Array.isArray(o)) { o.forEach(walk); return; }
            if (typeof o === 'object') { if (o.name && re.test(o.name) && o.items) { found = o; return; } Object.keys(o).forEach(function (k) { walk(o[k]); }); } })(toolJson());
        return found;
    }
    function mergeFields() { var t = findTool(/_InsertField$/); return t ? t.items.map(function (i) { return i[0]; }) : []; }
    function emailLinkTool() { var t = findTool(/_InsertLink$/); return t ? t.name : null; }
    function editor() {
        var el = editorEl();
        return el && window.$find ? window.$find(el.id) : null;
    }
    function cssField() { return document.querySelector('input[id$="CssClassControl_TextField"], input[data-propertyname="CssClass"]'); }
    function convertBtn() { return document.querySelector('input[id$="ConvertButton"]'); }
    function isSimple() { var el = editorEl(); return !!(el && el.classList.contains('SimpleContentEditor') && convertBtn()); }

    /* ---------- write into the editor ---------- */
    function mergeClasses(existing, smart) {
        var keep = String(existing || '').split(/\s+/).filter(function (c) { return c && !OURS.test(c); });
        return keep.concat(String(smart || '').split(/\s+/).filter(Boolean)).join(' ');
    }
    function apply(html, cls) {
        var ed = editor(), f = cssField();
        if (!ed) { return false; }
        try { if (ed.set_mode) { ed.set_mode(1); } } catch (e) {}          // Design view (saving from HTML view stores nothing)
        ed.set_html(html);
        if (f) {
            f.value = mergeClasses(f.value, cls);
            f.dispatchEvent(new Event('input', { bubbles: true }));
            f.dispatchEvent(new Event('change', { bubbles: true }));
        }
        toast(pageMode() === 'email' ? 'Email added. Preview it, then Save.' : 'Smart block added. Click OK to save it.');
        return true;
    }
    function insert(html, cls) {
        if (pageMode() === 'content' && CONVERT_TO_ADVANCED && isSimple()) {
            try { sessionStorage.setItem(PENDING, JSON.stringify({ html: html, cls: cls, t: Date.now() })); } catch (e) {}
            toast('Switching to Advanced Contentâ€¦');
            convertBtn().click();                       // posts back; the block is applied when the page reloads
            return;
        }
        apply(html, cls);
    }
    function applyPending() {
        var raw = null;
        try { raw = sessionStorage.getItem(PENDING); } catch (e) {}
        if (!raw) { return; }
        var p = JSON.parse(raw);
        if (Date.now() - p.t > 5 * 60 * 1000) { sessionStorage.removeItem(PENDING); return; }
        if (apply(p.html, p.cls)) { sessionStorage.removeItem(PENDING); }
    }

    /* ---------- iMIS pickers (Image Manager, Content Link Manager) ----------
       Traced from the editor toolbar:
         Image Manager      -> ed.fire('ImageManager')      -> pastes <img src="/images/...">
         Content Link Mgr   -> ed.fire('InsertContentLink') -> ContentLinkDialog.aspx -> pastes <a href="[@]Folder/Page.aspx">
       The paste is caught (nothing is added to the item) and the editor is put
       back exactly as it was. */
    function openWindows() {
        return Array.prototype.filter.call(document.querySelectorAll('.RadWindow'), function (w) { return w.offsetParent !== null && w.style.visibility !== 'hidden'; });
    }
    function anyDialogOpen(re, baseline) {
        var frames = Array.prototype.some.call(document.querySelectorAll('iframe'), function (f) { return re.test(f.src || '') && f.offsetParent !== null; });
        var wins = openWindows().some(function (w) { return baseline.indexOf(w) < 0; });
        return frames || wins;
    }
    function pick(kind, linkType) {
        return new Promise(function (resolve) {
            var ed = editor();
            if (!ed) { resolve(null); return; }
            var before = ed.get_html(true), done = false, seen = false, started = Date.now();
            var dialogRe = kind === 'image' ? /DialogName=ImageManager/i : /ContentLinkDialog|CommunicationLinkEdit|LinkDialog|InsertLink/i;
            var hadOwn = Object.prototype.hasOwnProperty.call(ed, 'pasteHtml'), ownPaste = ed.pasteHtml;
            var baseline = openWindows();
            var timer = null;
            function finish(val) {
                if (done) { return; }
                done = true;
                clearInterval(timer);
                if (hadOwn) { ed.pasteHtml = ownPaste; } else { delete ed.pasteHtml; }
                try { if (ed.get_html(true) !== before) { ed.set_html(before); } } catch (e) {}
                resolve(val);
            }
            ed.pasteHtml = function (h) {
                var d = new DOMParser().parseFromString('<body>' + h + '</body>', 'text/html');
                if (kind === 'image') {
                    var im = d.querySelector('img');
                    finish(im ? { src: im.getAttribute('src') || '', alt: im.getAttribute('alt') || '' } : null);
                } else {
                    var a = d.querySelector('a[href]');
                    finish(a ? { href: a.getAttribute('href') || '', title: a.getAttribute('title') || '', text: (a.textContent || '').trim() } : null);
                }
            };
            if (kind === 'link' || kind === 'emaillink') {
                // the link command wraps the current selection, so give it a temporary one
                try {
                    ed.set_html(before + '<p><span id="uhPickMarker">link text</span></p>');
                    var doc = ed.get_document(), m = doc.getElementById('uhPickMarker'), r = doc.createRange();
                    r.selectNodeContents(m);
                    var sel = (ed.get_contentWindow ? ed.get_contentWindow() : doc.defaultView).getSelection();
                    sel.removeAllRanges(); sel.addRange(r);
                } catch (e) {}
            }
            try {
                if (kind === 'image') { ed.fire('ImageManager'); }
                else if (kind === 'emaillink') {
                    var tool = emailLinkTool(), cmd = tool && window.Telerik && Telerik.Web.UI.Editor.CommandList[tool];
                    if (!cmd) { finish(null); return; }
                    cmd(tool, ed, { get_value: function () { return linkType || 'ContentOrURL'; }, get_commandName: function () { return tool; } });
                }
                else { ed.fire('InsertContentLink'); }
            } catch (e) { finish(null); return; }
            // finished without a choice = the dialog closed (or never opened)
            timer = setInterval(function () {
                var open = anyDialogOpen(dialogRe, baseline);
                if (open) { seen = true; }
                else if (seen) { setTimeout(function () { finish(null); }, 500); }
                else if (Date.now() - started > 10000) { finish(null); }
            }, 300);
        });
    }

    /* ---------- builder overlay (opened in the top window so it gets the full screen) ---------- */
    var host = (function () { try { return window.top.document ? window.top : window; } catch (e) { return window; } })();
    var overlay = null;
    function open() {
        if (overlay) { return; }
        var ed = editor(), f = cssField();
        var html = ed ? ed.get_html(true) : '', cls = f ? f.value : '';
        var d = host.document;
        overlay = d.createElement('div');
        overlay.setAttribute('style', 'position:fixed;inset:0;z-index:2147483000;background:rgba(0,20,40,.55);display:flex;align-items:stretch;justify-content:center;padding:2vh 2vw');
        var frame = d.createElement('iframe');
        var mode = pageMode(), url = mode === 'email' ? EMAIL_BUILDER_URL : BUILDER_URL;
        frame.src = url + (url.indexOf('?') > -1 ? '&' : '?') + 'mode=editor';
        frame.title = 'Smart Styles builder';
        frame.setAttribute('allow', 'clipboard-write');
        frame.setAttribute('style', 'width:100%;max-width:1600px;height:100%;border:0;border-radius:14px;background:#e4e8ee;box-shadow:0 30px 80px -20px rgba(0,0,0,.6)');
        overlay.appendChild(frame);
        d.body.appendChild(overlay);

        function onMsg(e) {
            if (e.source !== frame.contentWindow || e.origin !== location.origin || !e.data) { return; }
            var m = e.data;
            if (m.uhSmart === 'ready') {
                var load = { uhSmart: 'load', html: html, cls: cls };
                if (mode === 'email') { load.fields = mergeFields(); load.site = location.origin; }
                frame.contentWindow.postMessage(load, location.origin);
            }
            else if (m.uhSmart === 'insert') { close(); insert(m.html, m.cls); }
            else if (m.uhSmart === 'cancel') { close(); }
            else if (m.uhSmart === 'pick') {
                overlay.style.display = 'none';                  // let the iMIS dialog show
                pick(m.kind, m.linkType).then(function (v) {
                    if (overlay) { overlay.style.display = 'flex'; }
                    frame.contentWindow.postMessage({ uhSmart: 'picked', id: m.id, value: v }, location.origin);
                });
            }
        }
        function onKey(e) { if (e.key === 'Escape') { close(); } }
        function close() {
            host.removeEventListener('message', onMsg);
            d.removeEventListener('keydown', onKey);
            if (overlay) { overlay.remove(); overlay = null; }
        }
        host.addEventListener('message', onMsg);
        d.addEventListener('keydown', onKey);
    }

    /* ---------- toast ---------- */
    function toast(t) {
        var d = document, n = d.createElement('div');
        n.textContent = t;
        n.setAttribute('style', 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;background:#003b74;color:#fff;padding:10px 18px;border-radius:100px;font:600 14px/1.3 "Segoe UI",Arial,sans-serif;box-shadow:0 10px 30px -10px rgba(0,0,0,.5)');
        d.body.appendChild(n);
        setTimeout(function () { n.remove(); }, 4000);
    }

    /* ---------- the button ---------- */
    function addButton() {
        var el = editorEl();
        if (!el || document.getElementById('uhSmartStylesBar')) { return; }
        var bar = document.createElement('div');
        bar.id = 'uhSmartStylesBar';
        bar.setAttribute('style', 'display:flex;align-items:center;gap:10px;margin:0 0 10px');
        bar.innerHTML =
            '<button type="button" id="uhSmartStylesBtn" style="cursor:pointer;display:inline-flex;align-items:center;gap:8px;border:0;border-radius:100px;padding:8px 18px;' +
            'background:linear-gradient(90deg,#ef4136,#f36e21 50%,#faa61a);color:#fff;font:700 14px/1.2 \'Segoe UI\',Arial,sans-serif;box-shadow:0 6px 16px -8px rgba(243,110,33,.8)">' +
            '<span aria-hidden="true" style="font-size:16px">&#10022;</span>Smart Styles</button>' +
            '<span style="font:13px/1.3 \'Segoe UI\',Arial,sans-serif;color:#5d6675">' + (pageMode() === 'email' ? 'Design this email with the email builder, or edit one built there.' : 'Build a designed block, or edit the one in this item.') + '</span>';
        el.parentNode.insertBefore(bar, el);
        bar.querySelector('button').addEventListener('click', function (e) { e.preventDefault(); open(); });
    }

    /* ---------- start once Telerik has created the editor ---------- */
    var tries = 0;
    (function wait() {
        if (editor() && pageMode()) { addButton(); applyPending(); return; }
        if (++tries < 100) { setTimeout(wait, 150); }
    })();
})();
