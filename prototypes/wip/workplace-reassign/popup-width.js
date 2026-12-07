/* Popup width: lets a page shown in an iMIS popup ask for a narrower popup.
 *
 * Put data-us-popup-width="600" on any element of the page (the script's own
 * tag will do). When the page loads in a popup, the popup narrows to that many
 * pixels and re-centres. It goes back to the size it opened at as the page is
 * left (so the next page draws at full width) and when the popup closes.
 *
 * The popup is never made wider than it opened, and a maximised popup is left
 * alone. Outside a popup the script does nothing.
 *
 * It also removes the spare scroll bars a form can give a popup page (see
 * FIT_CSS below), which a narrow popup makes worse.
 *
 * Standalone: needs no theme CSS or script. Safe to include more than once.
 */
(function () {
  'use strict';

  var MARKER = 'data-us-popup-width';
  var HOST = 'usPopupWidth';
  var STYLE_ID = 'us-popup-width-css';

  /* Runs in the page that owns the popup, not in the popup's page. It has to
     live there because it must still be running after the popup's page has
     gone, to put the size back. It is copied across as text, so it can use
     nothing from outside itself. */
  function host() {
    var states = [];

    function stateFor(frame) {
      for (var i = 0; i < states.length; i += 1) {
        if (states[i].frame === frame) return states[i];
      }
      return null;
    }

    /* setSize and getWindowBounds disagree by the popup's border, so a size
       read from one and written with the other drifts a little each time.
       Set it, see what came out, and correct once. */
    function resize(popup, width, height) {
      popup.setSize(width, height);

      var got = popup.getWindowBounds();
      if (got.width !== width || got.height !== height) {
        popup.setSize(2 * width - got.width, 2 * height - got.height);
      }
    }

    function restore(state, recentre) {
      states.splice(states.indexOf(state), 1);

      try {
        state.page.removeEventListener('pagehide', state.onLeave);
        state.popup.remove_close(state.onClose);
        resize(state.popup, state.open.width, state.open.height);
        if (recentre) state.popup.center();
      } catch (error) {
        /* The popup has gone; there is nothing to put back. */
      }
    }

    function track(frame, popup) {
      var state = {
        frame: frame,
        popup: popup,
        page: frame.contentWindow,
        open: popup.getWindowBounds()
      };

      /* Leaving the page puts the opening size back before the next page
         draws. A next page that asks again is narrowed again as it loads. */
      state.onLeave = function () {
        restore(state, true);
      };
      state.onClose = function () {
        restore(state, false);
      };

      state.page.addEventListener('pagehide', state.onLeave);
      popup.add_close(state.onClose);
      states.push(state);
      return state;
    }

    window.usPopupWidth = {
      request: function (frame, width) {
        var popup = frame && frame.radWindow;
        if (!popup || !popup.setSize || !popup.getWindowBounds) return;
        if (popup.isMaximized && popup.isMaximized()) return;

        var state = stateFor(frame) || track(frame, popup);
        var target = Math.min(width, state.open.width);
        if (popup.getWindowBounds().width === target) return;

        resize(popup, target, state.open.height);
        popup.center();
      }
    };
  }

  /* Three things give a form in a popup scroll bars that scroll nothing.
     1. A Select2 dropdown keeps its real <select> hidden but absolutely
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

  function apply() {
    var marker = document.querySelector('[' + MARKER + ']');
    var width = marker ? parseInt(marker.getAttribute(MARKER), 10) : 0;
    if (!width) return false;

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

      fitContent();
      owner[HOST].request(frame, width);
    } catch (error) {
      /* Not in a popup this script may reach. Leave the page as it is. */
    }
    return true;
  }

  /* The marker may come after this script on the page. */
  if (!apply() && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply);
  }
})();
