// Phones and tablets: when to use the small layout, getting rid of the browser's bars, and keeping the screen on.
// The gestures themselves are in ui.js, the look is in css/phone.css.
(function (G) {
  const $ = id => document.getElementById(id), root = document.documentElement;
  const small = matchMedia('(max-width: 760px), (max-height: 520px)'); // the same words as in css/phone.css
  const alone = () => navigator.standalone === true || ['fullscreen', 'standalone'].some(m => matchMedia(`(display-mode: ${m})`).matches);
  const can = () => !!(document.fullscreenEnabled && root.requestFullscreen); // never on an iPhone: there the home screen is the only way
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // an iPad calls itself a Mac
  let offer = null, lock = null, want = false;
  const P = G.phone = {
    ios,
    get slim() { return small.matches; }, get whole() { return alone() && !document.fullscreenElement; }, get touch() { return matchMedia('(pointer: coarse)').matches; }, can,
    full() { // called from a tap, which browsers insist on
      if (document.fullscreenElement) { document.exitFullscreen(); return; }
      if (can()) { const p = root.requestFullscreen({ navigationUI: 'hide' }); if (p && p.catch) p.catch(steps); } else steps();
    },
    awake(on) { want = on && P.touch; if (want) hold(); else if (lock) { lock.release(); lock = null; } }, // phones dim after half a minute without a tap
    show,
  };
  async function hold() { if (!want || lock || document.hidden || !navigator.wakeLock) return; try { const l = await navigator.wakeLock.request('screen'); if (!want) { l.release(); return; } lock = l; l.addEventListener('release', () => { lock = null; }); } catch (e) { /* low battery */ } }
  document.addEventListener('visibilitychange', hold);
  function show() { $('getapp').hidden = !P.touch || alone(); $('btn-app').textContent = offer ? 'Install the game' : 'Play full screen'; }
  function steps() {
    const li = t => { const l = document.createElement('li'); l.textContent = t; return l; };
    $('app-why').textContent = ios ? 'An iPhone only hides the browser for things on the home screen. It takes a moment:' : 'This browser can\'t do it from here. Put the game on your home screen instead:';
    $('app-steps').replaceChildren(...(ios ? ['Press Share, the square with an arrow. It may be behind the three dots.', 'Choose Add to Home Screen, then Add. If it offers Open as Web App, leave that on.', 'Start the game from its new icon.'] : ['Open the browser\'s menu.', 'Choose Install app or Add to Home screen.', 'Start the game from its new icon.']).map(li));
    $('app-note').textContent = 'A battle saved in the browser may not carry over to the icon, so finish that one here.'; if (!$('app').open) $('app').showModal();
  }
  $('app-close').onclick = () => $('app').close();
  $('btn-app').onclick = async () => { if (!offer) { P.full(); return; } const o = offer; offer = null; try { await o.prompt(); } catch (e) { /* asked already */ } show(); };
  addEventListener('beforeinstallprompt', e => { if (!P.touch) return; e.preventDefault(); offer = e; show(); }); addEventListener('appinstalled', () => { offer = null; $('getapp').hidden = true; });
  document.addEventListener('fullscreenchange', show); for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault()); // an iPhone would magnify the page
  root.classList.toggle('touch', P.touch); root.classList.toggle('homed', navigator.standalone === true); show();
})(globalThis.G = globalThis.G || {});
