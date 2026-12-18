/* VB host bridge: implements window.chrome.send / cr.webUIResponse on top of
 * the local host HTTP API. Loaded before the UI bundle in the server and
 * worker pages. No external network requests are made here. */
(function () {
  'use strict';

  var cfg = window.__VB__ || {};
  var params = new URLSearchParams(window.location.search || '');
  var token = cfg.token || params.get('vb_token') || '';
  var env = cfg.env || params.get('vb_env') || '';
  var pendingToken = token;

  window.cr = window.cr || {};
  window.cr.__callbacks = window.cr.__callbacks || {};
  window.cr.webUIResponse =
    window.cr.webUIResponse ||
    function (cb, status, data) {
      var fn = window.cr.__callbacks && window.cr.__callbacks[cb];
      if (fn) {
        delete window.cr.__callbacks[cb];
        fn(data);
      }
    };

  function respond(cb, ok, data) {
    try {
      if (window.cr && typeof window.cr.webUIResponse === 'function') {
        window.cr.webUIResponse(cb, ok ? 0 : 1, data);
      }
    } catch (e) {
      /* ignore */
    }
  }

  function send(name, args) {
    args = Array.isArray(args) ? args : [];
    var cb = args[0];
    var rest = args.slice(1);
    var cookies = '';
    try {
      cookies = document.cookie || '';
    } catch (e) {
      cookies = '';
    }
    fetch('/api/chrome-send', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-vb-token': pendingToken || token
      },
      body: JSON.stringify({
        name: name,
        params: rest,
        env: env,
        page: window.location.pathname,
        cookies: cookies.indexOf('vb_ui_token=') >= 0
      })
    })
      .then(function (r) {
        return r.json();
      })
      .then(function (res) {
        if (res && res.ok) respond(cb, true, res.data);
        else respond(cb, false, res && res.data !== undefined ? res.data : { error: (res && res.error) || 'host error' });
      })
      .catch(function (err) {
        respond(cb, false, { error: String(err) });
      });
  }

  window.chrome = window.chrome || {};
  window.chrome.send = send;

  // Host → page push notifications (running state changes, migration status).
  try {
    var es = new EventSource('/api/events?token=' + encodeURIComponent(token) + '&env=' + encodeURIComponent(env));
    es.onmessage = function (ev) {
      try {
        var msg = JSON.parse(ev.data);
        if (msg.type === 'state' && typeof window.updateLaunchState === 'function') {
          window.updateLaunchState();
        } else if (msg.type === 'launch-error' && typeof window.updateLaunchError === 'function') {
          window.updateLaunchError(msg.envId, msg.error);
        }
      } catch (e) {
        /* ignore */
      }
    };
  } catch (e) {
    /* ignore */
  }

  window.__VB_HOST__ = { env: env, bridge: true };
})();
