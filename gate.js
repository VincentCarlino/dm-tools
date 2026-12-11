/* PIN gate for the static site.
   The screen stays blank. Typing digits shows a pip per digit; the right PIN unlocks every page
   (remembered in localStorage, shared by the workspace and its tool panels). A wrong PIN shakes and clears.
   This only keeps casual visitors (players) out. It is not security. */
(function () {
  /* ======================================================================
     Oh, so you opened the source to find the PIN. Bold move, adventurer.
     Your DM trusted you, and here you are, rummaging through gate.js like a
     goblin in a bag of holding. Roll a Wisdom saving throw against your own
     shame. (You failed.) Close this file and go back to the table.
     ====================================================================== */
  var PIN = '4170';

  var K = 'dmtools.auth', local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:';
  if (local) return;                              // local testing: no gate
  try { if (localStorage.getItem(K) === PIN) return; } catch (e) {}

  var root = document.documentElement;
  root.classList.add('dm-locked');
  var st = document.createElement('style');
  st.textContent =
    'html.dm-locked body>*:not(#dm-gate){display:none!important}' +
    'html.dm-locked,html.dm-locked body{background:#000!important}' +
    '#dm-gate{position:fixed;inset:0;display:grid;place-items:center;background:#000;z-index:2147483647;cursor:default}' +
    '#dm-gate .pips{display:flex;gap:18px;min-height:16px}' +
    '#dm-gate .pip{width:14px;height:14px;border-radius:50%;background:#d8d8d8}' +
    '#dm-gate .pips.no{animation:dmshake .35s}' +
    '@keyframes dmshake{0%,100%{transform:translateX(0)}25%{transform:translateX(-10px)}75%{transform:translateX(10px)}}' +
    '#dm-gate input{position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;border:0;padding:0;font-size:16px}';
  document.head.appendChild(st);

  function show() {
    var d = document.createElement('div');
    d.id = 'dm-gate';
    d.innerHTML = '<div class="pips" aria-hidden="true"></div>' +
      '<input type="password" inputmode="numeric" autocomplete="off" aria-label="PIN">';
    document.body.appendChild(d);
    var pips = d.querySelector('.pips'), inp = d.querySelector('input'), val = '';
    function draw() { pips.innerHTML = new Array(val.length + 1).join('<span class="pip"></span>'); }
    function focus() { try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); } }
    function check() {
      if (val.length < PIN.length) return;
      if (val === PIN) {
        try { localStorage.setItem(K, PIN); } catch (x) {}
        location.reload();                        // reload so tool panels load unlocked too
        return;
      }
      pips.classList.remove('no'); void pips.offsetWidth; pips.classList.add('no');
      setTimeout(function () { val = ''; draw(); }, 350);
    }
    inp.addEventListener('input', function () {
      var digits = inp.value.replace(/\D/g, '');
      inp.value = '';
      for (var i = 0; i < digits.length && val.length < PIN.length; i++) val += digits[i];
      draw(); check();
    });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Backspace') { val = val.slice(0, -1); draw(); e.preventDefault(); }
      else if (e.key === 'Escape') { val = ''; draw(); }
    });
    d.addEventListener('pointerdown', function (e) { e.preventDefault(); focus(); });
    focus();
  }
  if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
})();
