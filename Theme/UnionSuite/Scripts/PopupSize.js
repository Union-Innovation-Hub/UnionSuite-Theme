/* Popup size: lets a page shown in an iMIS popup ask for a smaller popup.
 *
 * Put these on any element of the page (the root html element will do):
 *
 *   data-us-popup-width="1020"   the popup's width, in pixels
 *   data-us-popup-height="fit"   as tall as the page's content needs,
 *                                or a number of pixels
 *
 * Either may be left out. When the page loads in a popup, the popup eases to
 * that size, keeping its top edge and its centre line where they were. With
 * "fit" it follows the content afterwards, so a form that grows (a
 * validation message, say) is not cut off. The popup goes back to the size
 * and place it opened at as the page is left (so the next page draws at full
 * size) and when the popup closes.
 *
 * A page that holds a form (a BeyondFormz form or a theme form) and gives no
 * height is fitted to its content without being asked: a form rarely needs
 * the 90% of the window a popup opens at. data-us-popup-height="off" leaves
 * such a page at the height it opened.
 *
 * The popup is never made larger than it opened, and a maximised popup is
 * left alone. Outside a popup the script does nothing.
 *
 * The theme loads this file in every iMIS popup (index.js). It is also
 * pasted into a page on its own, for a site without the theme or a width
 * the page wants: prototypes/wip/workplace-reassign/build-embed.cjs builds
 * that paste from this file.
 *
 * It also removes the spare scroll bars a form can give a popup page (see
 * FIT_CSS below), which a narrow popup makes worse.
 *
 * Standalone: needs no theme CSS or script. Safe to include more than once.
 *
 * Write no HTML tag in this file, comments included. It is pasted into the
 * iMIS HTML editor, which reads a tag anywhere in a script as markup and
 * throws the whole paste away. build-embed.cjs refuses to build one.
 */
(function () {
  'use strict';

  var WIDTH = 'data-us-popup-width';
  var HEIGHT = 'data-us-popup-height';
  var HOST = 'usPopupSize';
  /* A form on the page: BeyondFormz's placeholder and its drawn form, and
     the theme's own forms. */
  var FORM = '[id^="formrender_"], [data-beyondformid], .rendered-form, [data-us-form]';
  var STYLE_ID = 'us-popup-size-css';
  var SETTLE_MS = 250;

  /* Runs in the page that owns the popup, not in the popup's page. It has to
     live there because it must still be running after the popup's page has
     gone, to put the size back. It is copied across as text, so it can use
     nothing from outside itself. */
  function host() {
    var EASE_MS = 200;
    var states = [];

    function stateFor(frame) {
      for (var i = 0; i < states.length; i += 1) {
        if (states[i].frame === frame) return states[i];
      }
      return null;
    }

    function reducedMotion() {
      return !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function closed(popup) {
      return !!popup.isClosed && popup.isClosed();
    }

    function maximized(popup) {
      return !!popup.isMaximized && popup.isMaximized();
    }

    /* setSize and getWindowBounds disagree by the popup's border, so a size
       read from one and written with the other drifts a little each time.
       The first resize measures the difference; every one allows for it.

       A closed popup is resized but never moved: moveTo puts a closed popup
       back on screen, where it stays, and iMIS places it again when it next
       opens anyway. A popup the user has since maximised is left as it is. */
    function place(state, box) {
      var popup = state.popup;
      if (maximized(popup)) return;

      if (!state.border) {
        popup.setSize(box.width, box.height);
        var got = popup.getWindowBounds();
        state.border = { width: box.width - got.width, height: box.height - got.height };
      }

      popup.setSize(box.width + state.border.width, box.height + state.border.height);
      if (!closed(popup)) popup.moveTo(box.x, box.y);
    }

    function stop(state) {
      if (state.step) window.cancelAnimationFrame(state.step);
      state.step = 0;
    }

    function ease(state, target) {
      var from = state.popup.getWindowBounds();
      var began = null;

      function between(name, progress) {
        return Math.round(from[name] + (target[name] - from[name]) * progress);
      }

      function step(now) {
        state.step = 0;
        if (closed(state.popup) || maximized(state.popup)) return;
        if (began === null) began = now;

        var time = Math.min((now - began) / EASE_MS, 1);
        var progress = 1 - Math.pow(1 - time, 3);

        place(state, {
          x: between('x', progress),
          y: between('y', progress),
          width: between('width', progress),
          height: between('height', progress)
        });
        state.step = time < 1 ? window.requestAnimationFrame(step) : 0;
      }

      stop(state);
      if (reducedMotion()) place(state, target);
      else state.step = window.requestAnimationFrame(step);
    }

    function restore(state) {
      states.splice(states.indexOf(state), 1);
      stop(state);

      try {
        state.page.removeEventListener('pagehide', state.onLeave);
        state.popup.remove_close(state.onLeave);
        place(state, state.open);
      } catch (error) {
        /* The popup has gone; there is nothing to put back. */
      }
    }

    function track(frame, popup) {
      var state = {
        frame: frame,
        popup: popup,
        page: frame.contentWindow,
        open: popup.getWindowBounds(),
        width: 0,
        height: 0,
        border: null,
        step: 0
      };

      /* Leaving the page puts the opening size back at once, not eased, so
         the next page draws at full size. A next page that asks again is
         made smaller again as it loads. */
      state.onLeave = function () {
        restore(state);
      };

      state.page.addEventListener('pagehide', state.onLeave);
      popup.add_close(state.onLeave);
      states.push(state);
      return state;
    }

    window.usPopupSize = {
      /* ask.width is the popup's width. ask.height is the popup's height;
         ask.pageHeight is the height its page needs, to which the popup's
         title bar and edges are added here. */
      request: function (frame, ask) {
        var popup = frame && frame.radWindow;
        if (!popup || !popup.setSize || !popup.moveTo || !popup.getWindowBounds) return;
        if (maximized(popup) || closed(popup)) return;

        var state = stateFor(frame) || track(frame, popup);
        var open = state.open;
        var now = popup.getWindowBounds();

        if (ask.width) state.width = Math.min(ask.width, open.width);
        if (ask.height) state.height = Math.min(ask.height, open.height);
        if (ask.pageHeight) {
          state.height = Math.min(ask.pageHeight + now.height - frame.clientHeight, open.height);
        }

        var width = state.width || open.width;
        var height = state.height || open.height;

        /* From where the popup is now, not where it opened, so a popup the
           user has dragged stays where they put it. */
        var target = {
          x: Math.round(now.x + (now.width - width) / 2),
          y: now.y,
          width: width,
          height: height
        };

        var settled = !state.step && now.width === width && now.height === height;
        if (!settled) ease(state, target);
      }
    };
  }

  /* Three things give a form in a popup scroll bars that scroll nothing.
     1. A Select2 dropdown keeps its real select element hidden but absolutely
        positioned. The popup's content panel scrolls but is not positioned,
        so those selects sit outside it and make the page itself scroll: a
        second vertical bar. Positioning the panel puts them back inside.
     2. The form's rows reach 20px past each side of the form, but the panel
        around it is padded by only 15px: a horizontal bar for 5px. A 30px
        gutter is the widest that fits.
     3. A Select2 dropdown measures its width once, in pixels, when it is
        drawn. In a popup that then narrows it would stay the old width. */
  var FIT_CSS = [
    '.EmptyMasterContentPanel { position: relative; }',
    '.panel-body .rendered-form .row { --bs-gutter-x: 30px; }',
    '.rendered-form .select2-container { width: 100% !important; }'
  ].join(' ');

  function fitContent() {
    if (document.getElementById(STYLE_ID)) return;

    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = FIT_CSS;
    document.head.appendChild(style);
  }

  function attribute(name) {
    var marker = document.querySelector('[' + name + ']');
    return marker ? marker.getAttribute(name) : '';
  }

  /* The height the popup's page needs to show all of its content: the
     content panel's children, its padding, and whatever the page keeps
     around the panel. */
  function pageHeight(panel, around) {
    var top = Infinity;
    var bottom = -Infinity;

    for (var i = 0; i < panel.children.length; i += 1) {
      var box = panel.children[i].getBoundingClientRect();
      if (!box.height) continue;

      top = Math.min(top, box.top);
      bottom = Math.max(bottom, box.bottom);
    }
    if (bottom < top) return 0;

    var style = window.getComputedStyle(panel);
    var padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    return Math.ceil(bottom - top + padding + around) + 2;
  }

  /* Fits the popup to the content once the page has loaded and its content
     has stopped changing size for a moment, then again whenever it changes.
     A form that draws itself after the page loads is why it waits. */
  function followContent(ask) {
    var panel = document.querySelector('.EmptyMasterContentPanel');
    if (!panel || panel.hasAttribute('data-us-popup-fit')) return;
    panel.setAttribute('data-us-popup-fit', '');

    var around = null;
    var timer = 0;

    function fit() {
      /* iMIS sizes the panel to the page less a fixed amount. Read that
         amount once, while nothing is moving. */
      if (around === null) around = Math.max(window.innerHeight - panel.offsetHeight, 0);

      var height = pageHeight(panel, around);
      if (height) ask({ pageHeight: height });
    }

    function soon() {
      window.clearTimeout(timer);
      timer = window.setTimeout(fit, SETTLE_MS);
    }

    function watch() {
      soon();
      if (!window.ResizeObserver) return;

      var observer = new window.ResizeObserver(soon);
      for (var i = 0; i < panel.children.length; i += 1) observer.observe(panel.children[i]);
    }

    if (document.readyState === 'complete') watch();
    else window.addEventListener('load', watch);
  }

  function apply() {
    var width = parseInt(attribute(WIDTH), 10) || 0;
    var height = attribute(HEIGHT);
    if (!height && document.querySelector(FORM)) height = 'fit';
    if (height === 'off') height = '';
    if (!width && !height) return false;

    try {
      var frame = window.frameElement;
      var owner = window.parent;
      if (!frame || !frame.radWindow) return true;

      if (!owner[HOST]) {
        var script = owner.document.createElement('script');
        script.textContent = '(' + host + ')();';
        owner.document.head.appendChild(script);
      }
      if (!owner[HOST]) return true;

      var ask = function (size) {
        owner[HOST].request(frame, size);
      };

      fitContent();
      if (width || parseInt(height, 10)) ask({ width: width, height: parseInt(height, 10) || 0 });
      if (height === 'fit') {
        if (document.querySelector('.EmptyMasterContentPanel')) followContent(ask);
        else document.addEventListener('DOMContentLoaded', function () { followContent(ask); });
      }
    } catch (error) {
      /* Not in a popup this script may reach. Leave the page as it is. */
    }
    return true;
  }

  /* The marker, or the form, may come after this script on the page. */
  if (!apply() && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply);
  }
})();
