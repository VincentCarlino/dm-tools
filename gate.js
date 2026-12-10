/* Password gate for the static site.
   auth.js (written at deploy time from the SITE_PASSWORD secret, never committed) sets window.DM_AUTH,
   a SHA-256 hash of "dm-tools:" + password. This page compares against it in the browser and remembers
   a correct entry in localStorage, which every page and tool panel on the site shares.
   This hides the site from casual visitors; it is not real security on a public repo. */
(function () {
  var H = window.DM_AUTH, K = 'dmtools.auth', local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:';
  if (!H && local) return;                      // local testing without auth.js: no gate
  try { if (H && localStorage.getItem(K) === H) return; } catch (e) {}
  var root = document.documentElement;
  root.classList.add('dm-locked');
  var st = document.createElement('style');
  st.textContent =
    'html.dm-locked body>*:not(#dm-gate){display:none!important}' +
    'html.dm-locked,html.dm-locked body{background:#140b11!important}' +
    '#dm-gate{position:fixed;inset:0;display:grid;place-items:center;padding:16px;background:#140b11;color:#f4e8ec;font:16px/1.5 "Alegreya Sans",system-ui,sans-serif;z-index:2147483647}' +
    '#dm-gate form{width:min(360px,100%);display:grid;gap:12px;padding:26px;border:1px solid #43283a;border-radius:20px;background:#26151f}' +
    '#dm-gate h1{margin:0;font:700 30px/1.1 "Alegreya SC",Georgia,serif}' +
    '#dm-gate p{margin:0;color:#bfa3b1;font-size:15px}' +
    '#dm-gate input{min-height:46px;font:inherit;font-size:16px;color:inherit;padding:0 14px;border-radius:12px;border:1px solid #43283a;background:#1b0f16}' +
    '#dm-gate button{min-height:46px;font:inherit;font-weight:700;border:0;border-radius:999px;background:#5fd3b6;color:#10261f;cursor:pointer}' +
    '#dm-gate input:focus-visible,#dm-gate button:focus-visible{outline:2px solid #5fd3b6;outline-offset:2px}' +
    '#dm-gate .err{color:#ff8a7a}';
  document.head.appendChild(st);

  function sha(s) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    });
  }
  function show() {
    var d = document.createElement('div');
    d.id = 'dm-gate';
    d.innerHTML = H
      ? '<form><h1>DM tools</h1><p>Enter the password to continue.</p>' +
        '<input type="password" name="pw" aria-label="Password" autocomplete="current-password" required>' +
        '<button type="submit">Enter</button><p class="err" role="alert" hidden>That\'s not it.</p></form>'
      : '<form><h1>DM tools</h1><p>This site is locked because its password isn\'t set up yet.</p></form>';
    document.body.appendChild(d);
    if (!H) return;
    var f = d.querySelector('form'), inp = f.pw, err = f.querySelector('.err');
    inp.focus();
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      sha('dm-tools:' + inp.value).then(function (h) {
        if (h === H) {
          try { localStorage.setItem(K, H); } catch (x) {}
          location.reload();                      // reload so tool panels load unlocked too
        } else { err.hidden = false; inp.select(); }
      });
    });
  }
  if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
})();
