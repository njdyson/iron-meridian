// Getting the picture back. A browser can take the graphics chip away from a page at any time: the driver starts again, the computer wakes up, or a frame took too long.
// Then the battlefield is a blank sheet, and it stayed that way until now (Nick, in a long battle on a very wide screen). A battle against computers waits meanwhile.
// First the browser gets a moment to give the chip back, then a new canvas is tried a few times. If none of it works there is a button that reloads the page and goes on
// with the saved battle: browsers refuse a page that has lost the chip too often, until the person reloads it. Only the picture is touched, never the Sim.
(function (G) {
  const $ = id => document.getElementById(id), GIVE = 1500, TRIES = 6; // ms between tries, and how many
  let P = null, on = false, tries = 0, timer = 0, last = -1e9, often = 0;
  const say = (t, button) => { const d = $('lost'); d.querySelector('p').textContent = t; d.querySelector('button').hidden = !button; d.hidden = false; };

  function down() {
    if (on) return; on = true; tries = 0; const now = performance.now(); often = now - last < 60000 ? often + 1 : 0; P.save();
    console.warn(`The graphics chip was taken away${P.view.sim ? ` with ${P.view.sim.units.length} units in the battle` : ''}, detail level ${P.view.lv || 0}`);
    if (often > 2) { stuck(); return; } say('The picture was lost. Getting it back.' + (P.net ? ' The battle goes on meanwhile.' : '')); clearTimeout(timer); timer = setTimeout(next, GIVE);
  }
  function next() { // the browser hasn't given it back by itself
    if (!on) return; if (document.hidden) { timer = setTimeout(next, GIVE); return; } // no page gets a chip while nobody looks at it
    if (!P.view.lost || P.view.renew()) { up(); return; } if (++tries < TRIES) timer = setTimeout(next, GIVE); else stuck();
  }
  function up() { clearTimeout(timer); P.view.rebuild(); if (P.view.lost) { timer = setTimeout(next, GIVE); return; } on = false; last = performance.now(); P.back(); $('lost').hidden = true; }
  function stuck() { say('The browser has stopped drawing the game. ' + (P.kept() ? 'Your battle is saved, and carries on from here after a reload.' : 'Reloading the page should bring it back.') + ' If the picture is still missing then, close the whole browser and open it again.', true); }

  G.rescue = {
    get on() { return on; },
    view(canvas) { // the first picture of all
      try { return new G.View(canvas); } catch (e) { say('The browser can\'t draw the game just now. Close the whole browser, open it again and come back. Saved battles are still there.', true); $('lost').querySelector('button').onclick = () => location.reload(); throw e; }
    },
    init(page) {
      P = page; P.view.onchip = gone => { if (gone) down(); else if (on) up(); }; if (P.view.lost) down();
      $('lost').querySelector('button').onclick = () => { P.save(); try { if (P.kept()) sessionStorage.setItem('im.again', '1'); } catch (e) { /* private mode: the menu offers the battle */ } location.reload(); };
    },
    arrive() { let a = null; try { a = sessionStorage.getItem('im.again'); sessionStorage.removeItem('im.again'); } catch (e) { /* private mode */ } if (a) P.again(); },
  };
})(globalThis.G = globalThis.G || {});
