// On refresh, come back to the same spot: remember the scroll position (and
// which tab was open) for this page, and restore it once the page has laid out.
// Any #section hash from an in-page link is dropped so it doesn't win instead.
var restore = (function () {
  var key = 'scroll:' + location.pathname;
  var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  var isReload = !!nav && nav.type === 'reload';
  var saved = null;

  try { saved = JSON.parse(sessionStorage.getItem(key)); } catch (e) {}

  window.addEventListener('pagehide', function () {
    var tabs = {};
    document.querySelectorAll('[data-tabs] [role="tab"][aria-selected="true"]').forEach(function (t, i) {
      tabs[i] = t.id;
    });
    try { sessionStorage.setItem(key, JSON.stringify({ y: window.scrollY, tabs: tabs })); } catch (e) {}
  });

  if (!isReload || !saved) return { tab: function () { return null; } };

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);

  function go() { window.scrollTo({ top: saved.y, left: 0, behavior: 'instant' }); }
  document.addEventListener('DOMContentLoaded', go);
  window.addEventListener('load', go);

  return { tab: function (i) { return saved.tabs && saved.tabs[i]; } };
})();

// Fade sections in as they enter the viewport.
(function () {
  var items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    items.forEach(function (el) { el.classList.add('in'); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('in');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.05 });
  items.forEach(function (el) { io.observe(el); });
})();

// Lightbox: click any content image (not ones inside links) to view it
// centred over a dimmed overlay. Esc, the close button or the overlay closes it.
// Screens rebuilt in code ([data-screen]) open the same way, as a live copy.
(function () {
  var images = Array.prototype.filter.call(
    document.querySelectorAll('main img, main [data-screen]'),
    function (img) { return !img.closest('a, [data-flip], [data-nozoom]') && !(img.tagName === 'IMG' && img.closest('[data-screen]')); }
  );
  if (!images.length) return;

  var box = document.createElement('div');
  box.className = 'lightbox';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Image viewer');
  box.hidden = true;
  box.innerHTML =
    '<button class="lightbox__close" type="button" aria-label="Close image"><svg class="icon" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"/></svg></button>' +
    '<img class="lightbox__img" alt="">' +
    '<div class="lightbox__img lightbox__screen" role="img" hidden></div>';
  document.body.appendChild(box);

  var bigImg = box.querySelector('img.lightbox__img');
  var bigScreen = box.querySelector('.lightbox__screen');
  var big = bigImg;
  var closeBtn = box.querySelector('.lightbox__close');
  var opener = null;
  var fitMax = '';

  // Scale a live screen copy to the width it is shown at
  function fitScreen() {
    var screen = bigScreen.firstElementChild;
    if (screen && bigScreen.clientWidth) {
      bigScreen.style.setProperty('--s', bigScreen.clientWidth / screen.offsetWidth);
    }
  }
  window.addEventListener('resize', fitScreen);

  // Fitted phone screens: click to zoom in (scroll to read), click again to fit
  function toggleZoom() {
    if (!box.classList.contains('lightbox--fit-height')) return;
    var zoomed = box.classList.toggle('lightbox--zoomed');
    big.style.maxHeight = zoomed ? '' : fitMax;
    box.scrollTop = 0;
    fitScreen();
  }
  bigImg.addEventListener('click', toggleZoom);
  bigScreen.addEventListener('click', toggleZoom);

  function openScreen(frame) {
    opener = frame;
    big = bigScreen;
    bigImg.hidden = true;
    bigScreen.hidden = false;
    // A fresh copy, so its animation starts from the top
    bigScreen.innerHTML = frame.innerHTML;
    bigScreen.setAttribute('aria-label', frame.getAttribute('aria-label') || '');
    box.classList.add('lightbox--fit-height');
    box.classList.remove('lightbox--zoomed');
    fitMax = '';
    big.style.maxHeight = '';
    box.scrollTop = 0;
    box.hidden = false;
    fitScreen();
    document.documentElement.classList.add('lightbox-open');
    requestAnimationFrame(function () { box.classList.add('is-open'); });
    closeBtn.focus();
  }

  function open(img) {
    if (img.hasAttribute('data-screen')) return openScreen(img);
    opener = img;
    big = bigImg;
    bigScreen.hidden = true;
    bigScreen.innerHTML = '';
    bigImg.hidden = false;
    big.src = img.getAttribute('data-full') || img.currentSrc || img.src;
    big.alt = img.alt;
    // Phone screenshots open fitted to the screen height so the whole screen
    // is visible; clicking the image zooms in. A phone shot = a narrow,
    // portrait image; very long page captures (over 4:1) still scroll at width
    var w = img.naturalWidth, h = img.naturalHeight;
    var portrait = w > 0 && w <= 1080 && h > w * 1.2 && h < w * 4;
    box.classList.toggle('lightbox--fit-height', portrait || !!img.closest('[data-fit="height"], .tabs__ba, .hero__phones'));
    box.classList.remove('lightbox--zoomed');
    // ...but small crops are not blown up beyond 1.5x their real size. A
    // cropped thumbnail opens its full screen (data-full), so the cap follows
    // the full image once it loads
    fitMax = img.naturalHeight ? img.naturalHeight * 1.5 + 'px' : '';
    big.style.maxHeight = fitMax;
    big.onload = function () {
      big.onload = null;
      if (!big.naturalHeight || big.naturalHeight <= img.naturalHeight) return;
      fitMax = big.naturalHeight * 1.5 + 'px';
      if (!box.classList.contains('lightbox--zoomed')) big.style.maxHeight = fitMax;
    };
    box.scrollTop = 0;
    box.hidden = false;
    document.documentElement.classList.add('lightbox-open');
    requestAnimationFrame(function () { box.classList.add('is-open'); });
    closeBtn.focus();
  }

  function close() {
    box.classList.remove('is-open');
    document.documentElement.classList.remove('lightbox-open');
    setTimeout(function () { box.hidden = true; bigImg.removeAttribute('src'); bigScreen.innerHTML = ''; }, 200);
    if (opener) opener.focus();
  }

  images.forEach(function (img) {
    img.classList.add('zoomable');
    img.setAttribute('tabindex', '0');
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', 'Expand image: ' + (img.alt || img.getAttribute('aria-label') || ''));
    img.addEventListener('click', function () { open(img); });
    img.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(img); }
    });
  });

  box.addEventListener('click', function (e) {
    if (e.target !== bigImg && !bigScreen.contains(e.target)) close();
  });
  document.addEventListener('keydown', function (e) {
    if (box.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') { e.preventDefault(); closeBtn.focus(); }
  });
})();

// Tabs: click or arrow keys switch panels; [data-tab-target] buttons inside a
// panel jump to another tab. Without JS every panel stays visible.
(function () {
  document.querySelectorAll('[data-tabs]').forEach(function (root, n) {
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));

    function select(tab, focus) {
      var panel = document.getElementById(tab.getAttribute('aria-controls'));
      tabs.forEach(function (t) {
        var on = t === tab, own = document.getElementById(t.getAttribute('aria-controls'));
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        // Tabs may share one panel that updates in place: never hide it, even
        // for a moment, or its entrance animation replays
        if (own !== panel) own.hidden = true;
      });
      panel.hidden = false;
      panel.setAttribute('aria-labelledby', tab.id);
      root.dispatchEvent(new CustomEvent('tabselect', { detail: tab }));
      if (focus) tab.focus();
    }

    // After a refresh, reopen the tab that was showing
    var savedTab = document.getElementById(restore.tab(n));
    select((savedTab && tabs.indexOf(savedTab) > -1 && savedTab) ||
      tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0] || tabs[0]);

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab); });
      tab.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
        if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (e.key === 'Home') next = tabs[0];
        if (e.key === 'End') next = tabs[tabs.length - 1];
        if (next) { e.preventDefault(); select(next, true); }
      });
    });

    root.querySelectorAll('[data-tab-target]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        select(document.getElementById(btn.getAttribute('data-tab-target')), true);
        root.scrollIntoView({ block: 'start' });
      });
    });
  });
})();

// No widows: keep the last two words of every text block together on the last
// line. They are wrapped in a span that doesn't break inside, which also stops
// a break at a hyphen ("developer-ready") or before a small badge at the end.
// Applies to every innermost text block (p, li, headings, labels, pills…).
(function () {
  function isInline(el) { return getComputedStyle(el).display === 'inline'; }

  // Two long words can be wider than a phone: let the pair break when it
  // doesn't fit its block, checked again whenever the block changes size
  // and once the fonts are in
  var kept = [];
  function fit(el) {
    var k = el._keep, cs = getComputedStyle(el);
    var room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (!(room > 0)) return;
    k.style.whiteSpace = '';
    if (k.getBoundingClientRect().width > room + 1) k.style.whiteSpace = 'normal';
  }
  var fits = 'ResizeObserver' in window && new ResizeObserver(function (entries) {
    entries.forEach(function (e) { fit(e.target); });
  });
  function refit() { kept.forEach(fit); }
  window.addEventListener('load', refit);
  if (document.fonts) {
    document.fonts.ready.then(refit);
    if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', refit);
  }

  // Innermost blocks: not inline themselves, and nothing but inline content inside
  var blocks = Array.prototype.filter.call(
    document.querySelectorAll('main *, footer *'),
    function (el) {
      if (/^(SCRIPT|STYLE|SVG|PATH|IMG|PICTURE|SOURCE|BR|HR)$/i.test(el.tagName)) return false;
      if (el.closest('svg, [data-screen]') || isInline(el)) return false;
      if (!el.textContent.trim()) return false;
      return !Array.prototype.some.call(el.querySelectorAll('*'), function (c) {
        return !c.closest('svg') && !/^(BR)$/.test(c.tagName) && !isInline(c);
      });
    }
  );

  blocks.forEach(function (el) {
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    var nodes = [];
    var n;
    while ((n = walker.nextNode())) nodes.push(n);

    // Scan backwards: skip trailing space, pass the last word, the space
    // before it, then find where the word before that starts
    var state = 0; // 0 trailing space, 1 last word, 2 gap, 3 second-to-last word
    var startNode = null, startOffset = 0;
    for (var i = nodes.length - 1; i >= 0 && state < 4; i--) {
      var d = nodes[i].data;
      for (var j = d.length - 1; j >= 0; j--) {
        var space = /\s/.test(d[j]);
        if (state === 0 && !space) state = 1;
        else if (state === 1 && space) state = 2;
        else if (state === 2 && !space) state = 3;
        else if (state === 3 && space) { startNode = nodes[i]; startOffset = j + 1; state = 4; break; }
        if (state === 3) { startNode = nodes[i]; startOffset = j; }
      }
    }
    if (state < 3 || !startNode) return; // fewer than two words
    // Only one line's worth of text before it? Then there's nothing to protect
    if (!/\S\s+\S/.test(el.textContent.trim().slice(0, -1))) return;

    // In a flex or grid box a wrapper span becomes its own item and the space
    // before it is dropped ("ProductDesigner"), so there just make the space
    // before the last word non-breaking instead.
    if (/flex|grid/.test(getComputedStyle(el).display)) {
      for (var a = nodes.length - 1; a >= 0; a--) {
        var t = nodes[a].data;
        var m = /\s+(?=\S*\s*$)/.exec(t.replace(/\s+$/, ''));
        if (m && m.index > 0) {
          nodes[a].data = t.slice(0, m.index) + '\u00a0' + t.slice(m.index + m[0].length);
          return;
        }
      }
      return;
    }

    // If the last two words start inside an inline element (a highlight, a
    // link, bold text), cutting there would split that element in two. Keep
    // it whole: wrap from its start if it's only a word or two, otherwise
    // keep only its last two words together.
    var top = startNode;
    while (top.parentNode && top.parentNode !== el) top = top.parentNode;
    var range = document.createRange();
    if (top !== startNode && top.nodeType === 1) {
      if (top.textContent.trim().split(/\s+/).length <= 2) {
        range.setStartBefore(top);
      } else {
        for (var b = nodes.length - 1; b >= 0; b--) {
          var tx = nodes[b].data;
          var mm = /\s+(?=\S*\s*$)/.exec(tx.replace(/\s+$/, ''));
          if (mm && mm.index > 0) {
            // Both words sit in this text: wrap just them, so they can still
            // let go of each other on a narrow screen
            if (b === nodes.length - 1 && fits) {
              var pair = document.createElement('span');
              pair.className = 'nowrap';
              var tail = nodes[b].splitText(tx.slice(0, mm.index).search(/\S+$/));
              tail.parentNode.insertBefore(pair, tail);
              pair.appendChild(tail);
              el._keep = pair;
              kept.push(el);
              fits.observe(el);
              return;
            }
            nodes[b].data = tx.slice(0, mm.index) + '\u00a0' + tx.slice(mm.index + mm[0].length);
            return;
          }
        }
        return;
      }
    } else {
      range.setStart(startNode, startOffset);
    }
    range.setEnd(el, el.childNodes.length);
    var keep = document.createElement('span');
    keep.className = 'nowrap';
    keep.appendChild(range.extractContents());
    range.insertNode(keep);
    if (fits) { el._keep = keep; kept.push(el); fits.observe(el); }
  });
})();

// Folder cards: the title's first line sits on the tab, so size the tab to the
// title (at least the default 58%), leaving room for the curve on the right.
// A title too long even for that wraps onto the panel below.
(function () {
  var cards = document.querySelectorAll('.folder');
  if (!cards.length) return;

  function fit() {
    cards.forEach(function (card) {
      var body = card.querySelector('.folder__body');
      var title = card.querySelector('.folder__head b');
      var curve = card.querySelector('.folder__curve');
      if (!body || !title) return;
      card.style.removeProperty('--tab-w');
      card.style.removeProperty('--title-max');

      var pad = parseFloat(getComputedStyle(body).paddingLeft);
      var gap = pad / 2;
      var bodyW = body.getBoundingClientRect().width;
      var maxTab = bodyW - (curve ? curve.getBoundingClientRect().width : 0) - pad;

      // Measure the text itself, not the block it sits in
      title.style.whiteSpace = 'nowrap';
      title.style.display = 'inline-block';
      var textW = title.getBoundingClientRect().width;
      title.style.whiteSpace = '';
      title.style.display = '';

      // The tab hugs the title: padding + text + a small gap, never past the card
      var tab = Math.min(pad + textW + gap, maxTab);
      card.style.setProperty('--tab-w', tab + 'px');
      card.style.setProperty('--title-max', (tab - pad - gap) + 'px');
    });
  }

  fit();
  window.addEventListener('load', fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(fit);
    cards.forEach(function (c) { ro.observe(c); });
  } else {
    window.addEventListener('resize', fit);
  }
})();

// Iteration deck: click the card (or Enter/Space, or the arrow buttons) to
// bring the next iteration forward. After the final one it starts over.
(function () {
  document.querySelectorAll('[data-flip]').forEach(function (root) {
    var stage = root.querySelector('.flip__stage');
    var cards = Array.prototype.slice.call(root.querySelectorAll('.flip__card'));
    var rail = root.querySelector('[data-flip-rail]');
    var count = root.querySelector('[data-flip-count]');
    var status = root.querySelector('[data-flip-status]');
    var prev = root.querySelector('[data-flip-prev]');
    var next = root.querySelector('[data-flip-next]');
    var last = cards.length - 1;
    // The card marked data-final is the design taken forward (defaults to the last)
    var fin = cards.findIndex(function (c) { return c.hasAttribute('data-final'); });
    if (fin < 0) fin = last;
    var i = 0;

    // Text tabs, as in the hotspots iterations: 'Final', then V1, V2… in order
    var tabs = [];
    if (rail) {
      var v = 0;
      cards.forEach(function (c, k) {
        var b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'tab');
        b.textContent = k === fin ? 'Final' : 'V' + (++v);
        if (k === fin) b.classList.add('is-final');
        b.addEventListener('click', function () { takeOver(); i = k; render(); });
        rail.appendChild(b);
        tabs.push(b);
      });
    }

    function render() {
      cards.forEach(function (c, k) {
        c.classList.toggle('is-current', k === i);
        c.classList.toggle('is-next', k === i + 1);
        c.classList.toggle('is-next2', k === i + 2);
        c.classList.toggle('is-past', k < i);
      });
      tabs.forEach(function (b, k) {
        b.setAttribute('aria-selected', k === i ? 'true' : 'false');
        b.tabIndex = k === i ? 0 : -1;
      });
      if (count) count.textContent = (i + 1) + ' of ' + cards.length;
      status.textContent = i === fin ? 'Final · taken forward' : 'Explored';
      status.classList.toggle('iter__tag--final', i === fin);
      prev.disabled = i === 0;
      stage.setAttribute('aria-label', i === last ? 'Start again from the first card' : 'Show the next iteration');
    }

    function go(step) {
      i = i + step > last ? 0 : Math.max(0, i + step);
      render();
    }

    // Autoplay: steps through on its own while the deck is on screen, holds a
    // little longer on the final card, pauses on hover or focus, and stops for
    // good once someone takes over. Off for reduced motion.
    var STEP = 1500, HOLD_FINAL = 3000;
    var timer = null, visible = false, paused = false, stopped = false;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function schedule() {
      clearTimeout(timer);
      if (stopped || reduce || !visible || paused) return;
      timer = setTimeout(function () { go(1); schedule(); }, i === fin ? HOLD_FINAL : STEP);
    }

    function takeOver() {
      stopped = true;
      clearTimeout(timer);
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        schedule();
      }, { threshold: 0.5 }).observe(stage);
    }
    root.addEventListener('mouseenter', function () { paused = true; schedule(); });
    root.addEventListener('mouseleave', function () { paused = false; schedule(); });
    root.addEventListener('focusin', function () { paused = true; schedule(); });
    root.addEventListener('focusout', function () { paused = false; schedule(); });

    root.classList.add('is-ready');
    stage.addEventListener('click', function () { takeOver(); go(1); });
    stage.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); takeOver(); go(1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); takeOver(); go(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); takeOver(); go(-1); }
    });
    prev.addEventListener('click', function () { takeOver(); go(-1); });
    next.addEventListener('click', function () { takeOver(); go(1); });
    render();
  });
})();

// Screens rebuilt in code are laid out at their real app size; scale each
// one to the width of its frame
(function () {
  var frames = document.querySelectorAll('[data-screen]');
  if (!frames.length) return;
  function fit(frame) {
    var screen = frame.firstElementChild;
    if (screen && frame.clientWidth) {
      frame.style.setProperty('--s', frame.clientWidth / screen.offsetWidth);
    }
  }
  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(function (entries) {
      entries.forEach(function (e) { fit(e.target); });
    });
    Array.prototype.forEach.call(frames, function (f) { ro.observe(f); });
  } else {
    Array.prototype.forEach.call(frames, fit);
    window.addEventListener('resize', function () { Array.prototype.forEach.call(frames, fit); });
  }
})();

// Touchpoint bar: shown while the touchpoint sections scroll, with the
// section in view marked as current
(function () {
  var track = document.querySelector('.jtrack');
  if (!track) return;
  var wrap = track.parentElement;
  var links = Array.prototype.slice.call(track.querySelectorAll('a'));
  var stops = links.map(function (a) { return document.querySelector(a.getAttribute('href')); });
  var ticking = false;
  function update() {
    ticking = false;
    var vh = window.innerHeight;
    var box = wrap.getBoundingClientRect();
    track.classList.toggle('is-on', box.top < vh * 0.5 && box.bottom > vh * 0.4);
    var current = -1;
    stops.forEach(function (s, i) {
      if (s && s.getBoundingClientRect().top < vh * 0.45) current = i;
    });
    links.forEach(function (a, i) {
      if (i === current) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
    });
  }
  function onScroll() {
    if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  update();
})();

// Iteration viewer: one version at a time, picked from the rail or the arrows.
// Each screen opens scrolled to the part that changed (data-focus, in points
// of a 360-wide screen). Prototypes load only when asked.
// A composed viewer (.iter__phone--compose) keeps one static screen and swaps
// only its hotspots band, easing the band's height between versions.
// While a viewer is on screen and untouched it steps forward on its own,
// slowly; any click, key or hover pauses it for a while.
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var STEP = 5000;   // time on each version when playing on its own
  var HOLD = 8000;   // extra time on the final version before starting over
  var IDLE = 15000;  // how long a user action pauses the auto-play

  document.querySelectorAll('[data-iter]').forEach(function (root) {
    var compose = root.querySelector('.iter__phone--compose');
    var slot = compose && compose.querySelector('.hc__slot');
    // In a composed viewer each step is a band in the slot or a prototype
    // overlay, ordered by data-i
    var shots = compose
      ? Array.prototype.slice.call(compose.querySelectorAll('[data-i]')).sort(function (a, b) { return a.getAttribute('data-i') - b.getAttribute('data-i'); })
      : Array.prototype.slice.call(root.querySelectorAll('.iter__shot'));
    function isBand(el) { return el.classList.contains('hc__band'); }
    var notes = Array.prototype.slice.call(root.querySelectorAll('.iter__note'));
    var rail = root.querySelector('.iter__rail');
    var count = root.querySelector('.iter__count');
    var navBox = root.querySelector('.iter__nav');
    var panel = root.querySelector('.iter__panel');
    // Keep prev / next level with the active version's title
    function placeNav() {
      var h = notes[current] && notes[current].querySelector('h4');
      if (!h || !navBox || !panel) return;
      var t = h.getBoundingClientRect(), p = panel.getBoundingClientRect();
      navBox.style.top = (t.top - p.top + (t.height - navBox.offsetHeight) / 2) + 'px';
    }
    window.addEventListener('resize', function () { placeNav(); });
    var prev = root.querySelector('[data-step="-1"]');
    var next = root.querySelector('[data-step="1"]');
    var current = 0;
    var buttons = notes.map(function (note, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.textContent = note.getAttribute('data-label');
      if (i === notes.length - 1) b.classList.add('is-final');
      b.addEventListener('click', function () { show(i); });
      rail.appendChild(b);
      return b;
    });
    function focus(shot) {
      var f = parseFloat(shot.getAttribute('data-focus')) || 0;
      shot.scrollTop = f * shot.clientWidth / 360;
    }

    // Hand-drawn arrow beside the phone, pointing at the part that changed
    // (data-arrow: y in points of a 360-wide screen; the Home deck points at
    // its swapped band). It redraws on every version and follows the screen
    // as it scrolls; it fades out when its target is out of view.
    var stage = root.querySelector('.iter__stage');
    var phone = root.querySelector('.iter__phone');
    var arrow = document.createElement('span');
    arrow.className = 'iter__arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.innerHTML =
      '<svg viewBox="0 0 64 44" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
      '<path class="iter__arrow-line" pathLength="1" d="M61 6 C 48 3, 34 12, 38 21 C 41 28, 52 26, 49 19 C 45 11, 26 20, 6 27"/>' +
      '<path class="iter__arrow-head" pathLength="1" d="M15 18.5 L 6 27 L 17.5 31"/></svg>';
    stage.appendChild(arrow);
    var TIP = 27; // the tip's y inside the 44-high drawing

    function placeArrow() {
      var shot = shots[current];
      var y = null;
      if (compose && !isBand(shot)) {
        y = null;
      } else if (compose) {
        var b = slot.getBoundingClientRect();
        y = b.top + Math.min(b.height / 2, 48);
      } else if (shot.hasAttribute('data-arrow')) {
        var p = parseFloat(shot.getAttribute('data-arrow'));
        y = shot.getBoundingClientRect().top + p * shot.clientWidth / 360 - shot.scrollTop;
      }
      var ph = phone.getBoundingClientRect();
      var st = stage.getBoundingClientRect();
      var inView = y !== null && y > ph.top + 12 && y < ph.bottom - 12;
      arrow.classList.toggle('is-off', !inView);
      if (y === null) return;
      var scale = arrow.offsetHeight / 44;
      arrow.style.left = (ph.right - st.left + 2) + 'px';
      arrow.style.top = (y - st.top - TIP * scale) + 'px';
    }
    function drawArrow() {
      arrow.classList.remove('is-drawn');
      void arrow.offsetWidth; // restart the drawing
      placeArrow();
      arrow.classList.add('is-drawn');
    }
    shots.forEach(function (sh) {
      if (!compose) sh.addEventListener('scroll', placeArrow, { passive: true });
    });
    window.addEventListener('resize', placeArrow);
    function fitBand() {
      var img = shots[current];
      if (!isBand(img) || !img.naturalWidth) return;
      slot.style.height = (slot.clientWidth * img.naturalHeight / img.naturalWidth) + 'px';
    }
    function show(i) {
      current = (i + notes.length) % notes.length;
      if (compose && !isBand(shots[current])) {
        // A prototype covers the screen; the band underneath stays as it was
        shots.forEach(function (s, n) { if (!isBand(s)) s.classList.toggle('is-active', n === current); });
      } else {
        shots.forEach(function (s, n) { s.classList.toggle('is-active', n === current); });
      }
      notes.forEach(function (s, n) { s.classList.toggle('is-active', n === current); });
      buttons.forEach(function (b, n) { b.setAttribute('aria-selected', n === current ? 'true' : 'false'); });
      count.textContent = (current + 1) + ' of ' + notes.length;
      placeNav();
      prev.disabled = current === 0;
      next.disabled = current === notes.length - 1;
      if (compose) {
        var band = shots[current];
        if (isBand(band) && !band.complete) band.addEventListener('load', function () { fitBand(); placeArrow(); }, { once: true });
        fitBand();
        drawArrow();
        // the band eases to its new height, so follow it
        setTimeout(placeArrow, 400);
        return;
      }
      var img = shots[current].querySelector('img');
      if (img && !img.complete) img.addEventListener('load', function () { focus(shots[current]); }, { once: true });
      focus(shots[current]);
      // The hint only shows when the screen is taller than the frame
      var hint = root.querySelector('.iter__hint');
      if (hint) {
        var cur = shots[current];
        var check = function () { hint.hidden = cur.scrollHeight <= cur.clientHeight + 2; };
        var im = cur.querySelector('img');
        if (im && !im.complete) im.addEventListener('load', check, { once: true });
        check();
      }
      if (img && !img.complete) img.addEventListener('load', placeArrow, { once: true });
      drawArrow();
    }

    // Auto-play
    var timer = null, visible = false, hovered = false, pausedUntil = 0, stopped = false;
    function schedule() {
      clearTimeout(timer);
      if (reduce || stopped || !visible) return;
      var wait = current === notes.length - 1 ? STEP + HOLD : STEP;
      timer = setTimeout(tick, wait);
    }
    function tick() {
      if (hovered || Date.now() < pausedUntil) { timer = setTimeout(tick, 1000); return; }
      show(current + 1);
      schedule();
    }
    function userAct() { pausedUntil = Date.now() + IDLE; schedule(); }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) schedule(); else clearTimeout(timer);
      }, { threshold: 0.4 }).observe(root);
    }
    root.addEventListener('mouseenter', function () { hovered = true; });
    root.addEventListener('mouseleave', function () { hovered = false; });
    root.addEventListener('click', userAct);
    root.addEventListener('keydown', userAct);
    root.addEventListener('touchstart', userAct, { passive: true });

    prev.addEventListener('click', function () { show(current - 1); });
    next.addEventListener('click', function () { show(current + 1); });
    rail.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { show(current + 1); buttons[current].focus(); }
      if (e.key === 'ArrowLeft') { show(current - 1); buttons[current].focus(); }
    });
    root.querySelectorAll('.iter__load').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var box = btn.closest('.iter__proto');
        var f = document.createElement('iframe');
        f.src = box.getAttribute('data-src');
        f.title = box.querySelector('b').textContent + ' prototype';
        f.setAttribute('allowfullscreen', '');
        f.loading = 'lazy';
        box.appendChild(f);
        stopped = true;
        clearTimeout(timer);
      });
    });
    if (compose) window.addEventListener('resize', fitBand);
    show(current);
  });
})();


// Nav: shown at the top of the page and while scrolling up; slides away
// while scrolling down. Comes back if a link in it gets keyboard focus.
(function () {
  var nav = document.querySelector('.nav');
  if (!nav) return;
  var root = document.documentElement;
  var lastY = window.scrollY;
  var ticking = false;
  var NUDGE = 8; // ignore tiny scroll jitter

  function set(hidden) {
    nav.classList.toggle('is-hidden', hidden);
    root.classList.toggle('nav-hidden', hidden);
  }

  function update() {
    ticking = false;
    var y = window.scrollY;
    if (y <= 0) { set(false); lastY = y; return; }
    if (Math.abs(y - lastY) < NUDGE) return;
    set(y > lastY); // scrolling down hides it, scrolling up shows it
    lastY = y;
  }

  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
  }, { passive: true });
  nav.addEventListener('focusin', function () { set(false); });
})();

// Mobile → desktop transition (see .morph in the CSS). Progress runs from 0
// to 1 while the pinned card scrolls through a fixed distance.
(function () {
  var roots = document.querySelectorAll('[data-morph]');
  if (!roots.length) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var wide = window.matchMedia('(min-width: 1000px)');
  var items = [];

  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function clamp(v) { return Math.max(0, Math.min(1, v)); }

  Array.prototype.forEach.call(roots, function (root) {
    var stage = root.querySelector('.morph__stage');
    var card = stage.querySelector('.surface');
    var desk = card.querySelector('.morph__desk');
    var phones = Array.prototype.slice.call(card.querySelectorAll('.surface__shots .callouts'));
    var fades = Array.prototype.slice.call(card.querySelectorAll('.surface__intro p, .surface__intro .surface__cues, .surface__shots figcaption'));
    var labels = Array.prototype.slice.call(card.querySelectorAll('.callout'));
    var it = { root: root, stage: stage, card: card, desk: desk, phones: phones, fades: fades, labels: labels, on: false };
    items.push(it);
  });

  function off(it) {
    it.on = false;
    it.root.classList.remove('is-on');
    it.root.style.height = '';
    it.stage.style.top = '';
    it.desk.removeAttribute('style');
    it.phones.forEach(function (p) { p.style.transform = ''; p.style.zIndex = ''; });
    it.fades.concat(it.labels).forEach(function (e) { e.style.opacity = ''; });
  }

  function measure(it) {
    // Lay out at the start state to read positions
    it.phones.forEach(function (p) { p.style.transform = ''; });
    it.root.classList.add('is-on');
    var c = it.card.getBoundingClientRect();
    var cs = getComputedStyle(it.card);
    var padL = parseFloat(cs.paddingLeft), padR = parseFloat(cs.paddingRight), padB = parseFloat(cs.paddingBottom);
    var title = it.card.querySelector('.surface__intro b').getBoundingClientRect();
    // Pin so the card's bottom sits just above the viewport's bottom edge
    // (the whole card is visible before the change starts); if the card is
    // taller than the viewport its top tucks under, so the end state is laid
    // out inside the part that stays on screen.
    var h0 = it.stage.offsetHeight;
    it.stickTop = Math.min(120, window.innerHeight - h0 - 24);
    var top = Math.max(title.bottom - c.top + 32, 140 - it.stickTop);
    var scale = 0.5;
    var step = 22;
    it.starts = it.phones.map(function (p) {
      var r = p.getBoundingClientRect();
      return { x: r.left - c.left, y: r.top - c.top, w: p.querySelector('img').getBoundingClientRect().width };
    });
    var phoneW = it.starts[0].w * scale;
    var phoneH = it.phones[0].querySelector('img').getBoundingClientRect().height * scale;
    var stackRight = padL + phoneW + (it.phones.length - 1) * step;
    var left = stackRight + 56;
    var width = c.width - padR - left;
    var img = it.desk.querySelector('img');
    var ratio = img.naturalWidth ? img.naturalHeight / img.naturalWidth : 0.6;
    var CAP = 64; // the desktop caption above the image
    var bottom = c.height - padB;
    width = Math.min(width, (bottom - top - CAP) / ratio);
    // Centre the end state in the part of the card that stays on screen
    var deskH = width * ratio + CAP;
    var y = top + Math.max(0, (bottom - top - deskH) / 2);
    var stackH = phoneH + (it.phones.length - 1) * step * 0.7;
    var sy = Math.max(top, y + CAP + (deskH - CAP - stackH) / 2);
    it.targets = it.starts.map(function (s, i) { return { x: padL + i * step, y: sy + i * step * 0.7 }; });
    it.scale = scale;
    // Positions above are in card coordinates; the desktop view is placed
    // against its own containing block, which may be inset from the card
    var op = (it.desk.offsetParent || it.card).getBoundingClientRect();
    it.desk.style.left = (left - (op.left - c.left)) + 'px';
    it.desk.style.width = width + 'px';
    // The caption can wrap, so fit the view to its real height: shrink until
    // the whole desktop view sits inside the card's padding, then centre it
    for (var k = 0; k < 4; k++) {
      var dh = it.desk.offsetHeight;
      if (dh <= bottom - top - 2) break;
      width -= (dh - (bottom - top - 2)) / ratio + 1;
      it.desk.style.width = width + 'px';
    }
    y = top + Math.max(0, (bottom - top - it.desk.offsetHeight) / 2);
    it.desk.style.top = (y - (op.top - c.top)) + 'px';
    it.slide = c.width - left + 24;
    it.run = Math.round(window.innerHeight * 0.9);
    it.root.style.height = (h0 + it.run) + 'px';
    it.stage.style.top = it.stickTop + 'px';
    it.on = true;
  }

  function paint(it) {
    var r = it.root.getBoundingClientRect();
    var raw = clamp((it.stickTop - r.top) / it.run);
    var p = ease(raw);
    it.phones.forEach(function (ph, i) {
      var s = it.starts[i], t = it.targets[i];
      var sc = 1 - (1 - it.scale) * p;
      ph.style.transform = 'translate(' + ((t.x - s.x) * p) + 'px,' + ((t.y - s.y) * p) + 'px) scale(' + sc + ')';
      ph.style.zIndex = String(it.phones.length - i);
    });
    var fade = String(clamp(1 - p * 2.5));
    it.fades.forEach(function (e) { e.style.opacity = fade; });
    var lab = String(clamp(1 - p * 4));
    it.labels.forEach(function (e) { e.style.opacity = lab; });
    it.desk.style.transform = 'translateX(' + ((1 - p) * it.slide) + 'px)';
    it.desk.style.opacity = String(clamp(p * 1.6));
  }

  function setupAll() {
    var active = wide.matches && !reduce;
    items.forEach(function (it) {
      off(it);
      if (active) { measure(it); paint(it); }
    });
  }
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      items.forEach(function (it) { if (it.on) paint(it); });
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  var rt;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(setupAll, 150); });
  if (document.readyState === 'complete') setupAll();
  else window.addEventListener('load', setupAll);
})();

// Iteration reel: a filmstrip of every version that glides right to left at
// one steady speed and loops (copies of the versions sit on both sides). The
// phone passing the middle is the active one: it grows, its note shows, and a
// hand-drawn arrow points at the part that changed. Drag to scroll; click a
// phone to bring it to the middle; hovering pauses the glide. It only runs
// while on screen, and not at all with reduced motion.
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SPEED = 32; // px per second

  document.querySelectorAll('[data-reel]').forEach(function (root) {
    var view = root.querySelector('.reel__view');
    var track = root.querySelector('.reel__track');
    var real = Array.prototype.slice.call(track.querySelectorAll('.reel__slide'));
    var notes = Array.prototype.slice.call(root.querySelectorAll('.iter__note'));
    var n = real.length;

    function copy(s) {
      var c = s.cloneNode(true);
      c.classList.remove('is-active');
      c.classList.add('reel__slide--copy');
      c.setAttribute('aria-hidden', 'true');
      c.setAttribute('inert', '');
      return c;
    }
    var before = real.map(copy), after = real.map(copy);
    before.forEach(function (c) { track.insertBefore(c, real[0]); });
    after.forEach(function (c) { track.appendChild(c); });
    var all = before.concat(real, after);
    all.forEach(function (s) { s.querySelectorAll('img').forEach(function (i) { i.setAttribute('draggable', 'false'); }); });
    track.style.transition = 'none';

    // Arrow
    var arrow = document.createElement('span');
    arrow.className = 'iter__arrow is-off';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.innerHTML =
      '<svg viewBox="0 0 64 44" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
      '<path class="iter__arrow-line" pathLength="1" d="M61 6 C 48 3, 34 12, 38 21 C 41 28, 52 26, 49 19 C 45 11, 26 20, 6 27"/>' +
      '<path class="iter__arrow-head" pathLength="1" d="M15 18.5 L 6 27 L 17.5 31"/></svg>';
    view.appendChild(arrow);
    var arrowY = null; // offset of the arrow tip from the active phone's top
    function measureArrow() {
      var slide = all[active], phone = slide.querySelector('.reel__phone');
      var band = phone.querySelector('.hc__band-fixed');
      var pb = phone.getBoundingClientRect();
      var y = null;
      if (band) {
        var bb = band.getBoundingClientRect();
        y = bb.top - pb.top + Math.min(bb.height / 2, 40);
      } else if (slide.hasAttribute('data-arrow')) {
        var img = phone.querySelector('img');
        var f = img ? parseFloat(img.style.getPropertyValue('--f')) || 0 : 0;
        y = (parseFloat(slide.getAttribute('data-arrow')) - f) * pb.width / 360;
      }
      // measured on the grown phone, so scale back to its resting size
      if (y !== null && (y < 10 || y > pb.height - 10)) y = null;
      return y === null ? null : y / pb.height;
    }
    function placeArrow() {
      if (arrowY === null) return;
      var phone = all[active].querySelector('.reel__phone');
      var vb = view.getBoundingClientRect(), pb = phone.getBoundingClientRect();
      var scale = arrow.offsetHeight / 44;
      arrow.style.left = (pb.right - vb.left + 2) + 'px';
      arrow.style.top = (pb.top - vb.top + arrowY * pb.height - 27 * scale) + 'px';
    }
    var arrowTimer;
    function showArrow() {
      clearTimeout(arrowTimer);
      arrow.classList.remove('is-drawn');
      arrow.classList.add('is-off');
      // wait for the phone to finish growing, then measure and draw
      arrowTimer = setTimeout(function () {
        arrowY = measureArrow();
        if (arrowY === null) return;
        placeArrow();
        arrow.classList.remove('is-off');
        void arrow.offsetWidth;
        arrow.classList.add('is-drawn');
      }, reduce ? 0 : 650);
    }

    // Position: P is how far the strip has moved left; the phone whose centre
    // is nearest the middle of the view is active.
    var P = 0, setW = 0, centreOf = [], active = -1, current = -1;
    function layout() {
      var half = view.clientWidth / 2;
      centreOf = all.map(function (s) { return s.offsetLeft + s.offsetWidth / 2 - half; });
      setW = centreOf[n] - centreOf[0];
    }
    function wrap() {
      var home = centreOf[n];
      if (P > home + setW / 2) P -= setW;
      if (P < home - setW / 2) P += setW;
    }
    function nearest() {
      var best = 0, d = Infinity;
      centreOf.forEach(function (c, k) { var e = Math.abs(c - P); if (e < d) { d = e; best = k; } });
      return best;
    }
    function setActive(k) {
      if (k === active) return;
      var sameVersion = active >= 0 && (k - active) % n === 0;
      if (sameVersion) {
        // the loop jumped a whole set: swap to the matching phone unseen
        [all[active], all[k]].forEach(function (s) { s.style.transition = 'none'; });
      }
      if (active >= 0) all[active].classList.remove('is-active');
      all[k].classList.add('is-active');
      if (sameVersion) {
        void track.offsetWidth;
        [all[active], all[k]].forEach(function (s) { s.style.transition = ''; });
      }
      active = k;
      var v = k % n;
      if (v !== current) {
        current = v;
        notes.forEach(function (s, i) { s.classList.toggle('is-active', i === v); });
        real.forEach(function (s, i) { s.setAttribute('aria-hidden', i === v ? 'false' : 'true'); });
        showArrow();
      }
    }
    function render() {
      wrap();
      track.style.transform = 'translateX(' + (-P) + 'px)';
      setActive(nearest());
      if (!arrow.classList.contains('is-off')) placeArrow();
    }

    // Glide
    var visible = false, hovered = false, dragging = false, tween = null, last = 0, raf = 0;
    function frame(t) {
      raf = 0;
      var dt = last ? Math.min(t - last, 64) / 1000 : 0;
      last = t;
      if (tween) {
        var k = Math.min(1, (t - tween.t0) / tween.dur);
        var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        P = tween.from + (tween.to - tween.from) * e;
        if (k === 1) tween = null;
      } else if (!hovered && !dragging && !reduce) {
        P += SPEED * dt;
      }
      render();
      loop();
    }
    function loop() {
      if (!raf && visible) raf = requestAnimationFrame(frame);
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        last = 0;
        loop();
      }, { threshold: 0.1 }).observe(root);
    }
    view.addEventListener('mouseenter', function () { hovered = true; });
    view.addEventListener('mouseleave', function () { hovered = false; });

    // Click a phone to bring it to the middle
    all.forEach(function (s, k) {
      s.addEventListener('click', function () {
        if (k === active || moved) return;
        tween = { from: P, to: centreOf[k], t0: performance.now(), dur: 650 };
        loop();
      });
    });

    // Drag to scroll
    var drag = null, moved = false;
    view.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.target.closest('button, a, iframe')) return;
      drag = { x0: e.clientX, y0: e.clientY, p0: P, id: e.pointerId, live: false };
      moved = false;
    });
    view.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x0;
      if (!drag.live) {
        if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - drag.y0)) return;
        drag.live = true;
        moved = true;
        dragging = true;
        tween = null;
        try { view.setPointerCapture(e.pointerId); } catch (err) { /* drag without capture */ }
        view.classList.add('is-dragging');
      }
      P = drag.p0 - dx;
      render();
      // the loop may have shifted P by a whole set: carry that into the drag
      drag.p0 = P + dx;
    });
    function endDrag(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var live = drag.live;
      drag = null;
      dragging = false;
      if (!live) return;
      view.classList.remove('is-dragging');
      last = 0;
      loop();
    }
    view.addEventListener('pointerup', endDrag);
    view.addEventListener('pointercancel', endDrag);
    view.addEventListener('click', function (e) {
      if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; }
    }, true);

    root.querySelectorAll('.iter__load').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var box = btn.closest('.iter__proto');
        var f = document.createElement('iframe');
        f.src = box.getAttribute('data-src');
        f.title = box.querySelector('b').textContent + ' prototype';
        f.setAttribute('allowfullscreen', '');
        box.appendChild(f);
      });
    });

    function reset() {
      layout();
      if (active < 0) P = centreOf[n];
      render();
    }
    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(reset, 100); });
    window.addEventListener('load', function () { layout(); render(); });
    reset();
  });
})();

// SRP mock: the entry point's cycle (icon → Abu Dhabi → Dubai) starts only
// once the mock is in view, so the first change is seen, not missed
(function () {
  var mocks = document.querySelectorAll('.srp');
  if (!mocks.length) return;
  if (!('IntersectionObserver' in window)) {
    Array.prototype.forEach.call(mocks, function (m) { m.classList.add('is-playing'); });
    return;
  }
  // Watch the phone's visible frame, not the mock: the frame crops the mock,
  // so the mock itself never reads as mostly in view
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target._srp.classList.add('is-playing'); io.unobserve(e.target); }
    });
  }, { threshold: 0.4 });
  Array.prototype.forEach.call(mocks, function (m) {
    var box = m.closest('figure') || m.parentElement;
    box._srp = m;
    io.observe(box);
  });
})();

// Live prototypes: load the iframe once it is mostly in view, so whatever
// plays on load (the snackbar's entrance) is seen. Replay reloads it.
(function () {
  var boxes = document.querySelectorAll('[data-live]');
  if (!boxes.length) return;
  function load(box) {
    var f = box.querySelector('iframe');
    if (!f.getAttribute('src')) f.setAttribute('src', f.getAttribute('data-src'));
  }
  Array.prototype.forEach.call(boxes, function (box) {
    box.querySelector('[data-live-replay]').addEventListener('click', function () {
      var f = box.querySelector('iframe');
      f.setAttribute('src', 'about:blank');
      setTimeout(function () { f.setAttribute('src', f.getAttribute('data-src')); }, 50);
    });
  });
  if (!('IntersectionObserver' in window)) { Array.prototype.forEach.call(boxes, load); return; }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { load(e.target); io.unobserve(e.target); }
    });
  }, { threshold: 0.5 });
  Array.prototype.forEach.call(boxes, function (b) { io.observe(b); });
})();


// Swap tabs: the rows pick which before/after pair shows, and move on by
// themselves. Hover or focus pauses; a click picks a row and restarts the
// timer. Reduced motion: no auto-advance, rows still work as tabs.
(function () {
  var boxes = document.querySelectorAll('[data-swapx]');
  if (!boxes.length) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MS = 4500;
  Array.prototype.forEach.call(boxes, function (box) {
    var tabs = Array.prototype.slice.call(box.querySelectorAll('[role="tab"]'));
    var timer = null, current = 0, paused = false, inView = false;
    box.style.setProperty('--swapx-ms', MS + 'ms');
    function show(i, focus) {
      current = (i + tabs.length) % tabs.length;
      tabs.forEach(function (t, j) {
        var on = j === current;
        var panel = document.getElementById(t.getAttribute('aria-controls'));
        t.classList.toggle('is-on', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        panel.classList.toggle('is-on', on);
        if (on) panel.removeAttribute('hidden'); else panel.setAttribute('hidden', '');
      });
      if (focus) tabs[current].focus();
      // restart the progress bar
      var bar = tabs[current].querySelector('.swapx__progress');
      if (bar) { bar.style.display = 'none'; void bar.offsetWidth; bar.style.display = ''; }
    }
    function stop() { clearInterval(timer); timer = null; }
    function start() {
      stop();
      if (reduce || paused || !inView) return;
      box.classList.add('is-auto');
      timer = setInterval(function () { show(current + 1); }, MS);
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { show(i); start(); });
      t.addEventListener('keydown', function (e) {
        var k = e.key;
        if (k === 'ArrowDown' || k === 'ArrowRight') { e.preventDefault(); show(current + 1, true); start(); }
        else if (k === 'ArrowUp' || k === 'ArrowLeft') { e.preventDefault(); show(current - 1, true); start(); }
        else if (k === 'Home') { e.preventDefault(); show(0, true); start(); }
        else if (k === 'End') { e.preventDefault(); show(tabs.length - 1, true); start(); }
      });
    });
    function pause() { paused = true; box.classList.add('is-paused'); stop(); }
    function resume() { paused = false; box.classList.remove('is-paused'); start(); }
    box.addEventListener('mouseenter', pause);
    box.addEventListener('mouseleave', resume);
    box.addEventListener('focusin', pause);
    box.addEventListener('focusout', function (e) { if (!box.contains(e.relatedTarget)) resume(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          inView = e.isIntersecting;
          if (inView) { show(current); start(); } else stop();
        });
      }, { threshold: 0.4 }).observe(box);
    } else { inView = true; start(); }
  });
})();

// InputField lab: the properties panel drives a real field, and typing in the
// field updates the panel's State, as the component would in Figma.
(function () {
  var root = document.querySelector('[data-lab]');
  if (!root) return;
  var q = function (s) { return root.querySelector(s); };
  var inp = q('.inp'), field = q('.inp input'), area = q('.inp textarea');
  var type = q('#lab-type'), state = q('#lab-state'), text = q('#lab-text');
  var START = { type: 'Text Field', state: 'Default', text: 'Label', label: true, lead: true, leadicon: 'Plus', trail: true, trailicon: 'CaretRight', help: true, req: true, status: true };
  var p = {};

  function active() { return p.type === 'Text Area' ? area : field; }
  function glyph(slot, name) {
    Array.prototype.forEach.call(q(slot).querySelectorAll('[data-glyph]'), function (g) { g.hidden = g.getAttribute('data-glyph') !== name; });
  }
  // A property the current variant doesn't use dims and stops responding
  function rest(name, off) {
    var row = q('[data-row="' + name + '"]');
    row.classList.toggle('is-off', off);
    row.querySelector('button, select').disabled = off;
  }
  function render() {
    var isArea = p.type === 'Text Area', phone = p.type === 'Phone Number', err = p.state === 'Error', off = p.state === 'Disabled';
    // While selected, the clear X is the trailing icon
    var clear = p.state === 'Selected' && !isArea;
    inp.setAttribute('data-type', p.type);
    inp.setAttribute('data-state', p.state);
    type.value = p.type; state.value = p.state;
    if (text.value !== p.text) text.value = p.text;
    q('[data-label]').textContent = p.text;
    q('.inp__label').hidden = !p.label;
    q('.inp__label').htmlFor = isArea ? 'lab-area' : 'lab-input';
    q('[data-req]').hidden = !p.req;
    q('[data-lead]').hidden = !p.lead || phone;
    q('[data-code]').hidden = !phone;
    q('[data-trail]').hidden = !p.trail || clear;
    glyph('[data-lead]', p.leadicon); glyph('[data-trail]', p.trailicon);
    q('#lab-leadicon').value = p.leadicon; q('#lab-trailicon').value = clear ? 'X' : p.trailicon;
    q('[data-clear]').hidden = !clear || !p.trail;
    // In Error the message and its icon are always on
    q('[data-help]').hidden = !(p.help || err);
    q('[data-helptext]').textContent = err ? 'Error message' : 'Supporting text';
    q('[data-status]').hidden = err || !p.status;
    q('[data-warn]').hidden = !err;
    field.hidden = isArea; area.hidden = !isArea;
    [field, area].forEach(function (f) {
      f.disabled = off; f.required = p.req;
      f.setAttribute('aria-invalid', err ? 'true' : 'false');
      if (p.label) f.removeAttribute('aria-label'); else f.setAttribute('aria-label', p.text || 'Input');
    });
    field.inputMode = phone ? 'tel' : 'text';
    Array.prototype.forEach.call(root.querySelectorAll('.lab__sw'), function (b) {
      b.setAttribute('aria-checked', p[b.getAttribute('data-prop')] ? 'true' : 'false');
    });
    rest('lead', phone); rest('leadicon', phone || !p.lead);
    rest('trailicon', !p.trail || clear);
    rest('help', err); rest('status', err || !p.help);
    q('[data-size]').textContent = inp.offsetWidth + ' \u00d7 ' + inp.offsetHeight + ' Hug';
  }
  function fill(v) { field.value = v; area.value = v; }
  function reset() { p = {}; for (var k in START) p[k] = START[k]; fill(''); render(); }

  area.id = 'lab-area';
  type.addEventListener('change', function () {
    p.type = type.value;
    if (p.type === 'Phone Number' && /[^\d ]/.test(field.value)) fill('');
    if (p.type === 'Phone Number' && (p.state === 'Filled' || p.state === 'Error') && !field.value) fill('98765 43210');
    render();
  });
  state.addEventListener('change', function () {
    p.state = state.value;
    // Filled and Error need something to show; the empty states clear it
    if (p.state === 'Filled' || p.state === 'Error') { if (!active().value) fill(p.type === 'Phone Number' ? '98765 43210' : 'Value'); }
    else if (p.state !== 'Selected') fill('');
    render();
  });
  ['leadicon', 'trailicon'].forEach(function (k) {
    q('#lab-' + k).addEventListener('change', function (e) { p[k] = e.target.value; render(); });
  });
  text.addEventListener('input', function () { p.text = text.value; render(); });
  Array.prototype.forEach.call(root.querySelectorAll('.lab__sw'), function (b) {
    b.addEventListener('click', function () { var k = b.getAttribute('data-prop'); p[k] = !p[k]; render(); });
  });
  q('[data-reset]').addEventListener('click', reset);

  [field, area].forEach(function (f) {
    f.addEventListener('focus', function () { if (p.state !== 'Error') { p.state = 'Selected'; render(); } });
    f.addEventListener('input', function () {
      if (p.type === 'Phone Number') f.value = f.value.replace(/[^\d ]/g, '').slice(0, 11);
      (f === field ? area : field).value = f.value;
    });
    f.addEventListener('blur', function () {
      if (p.state !== 'Selected') return;
      p.state = f.value ? 'Filled' : 'Default'; render();
    });
  });
  // Keep focus in the field while clearing it
  q('[data-clear]').addEventListener('mousedown', function (e) { e.preventDefault(); });
  q('[data-clear]').addEventListener('click', function () { fill(''); active().focus(); });
  window.addEventListener('resize', render);
  reset();

  // The viewer's cursor becomes a named one, exactly under the pointer
  var cur = q('.lab__cur');
  function track(e) {
    if (e.pointerType !== 'mouse') return;
    var r = root.getBoundingClientRect(), tag = cur.querySelector('em');
    cur.style.transform = 'translate(' + (e.clientX - r.left) + 'px,' + (e.clientY - r.top) + 'px)';
    // Near the right edge the name flips to the other side
    tag.style.left = e.clientX - r.left + 24 + tag.offsetWidth > r.width ? -(tag.offsetWidth + 2) + 'px' : '';
    root.classList.add('has-cur');
  }
  ['pointerenter', 'pointermove', 'pointerdown'].forEach(function (n) { root.addEventListener(n, track); });
  root.addEventListener('pointerleave', function () { root.classList.remove('has-cur', 'is-down'); });
  root.addEventListener('pointerdown', function () { root.classList.add('is-down'); });
  window.addEventListener('pointerup', function () { root.classList.remove('is-down'); });
})();

// Layer stack: CSS does the sticking. This eases each covered card back a
// touch as the next one lands on it, so the pile has depth.
(function () {
  var root = document.querySelector('[data-layers]');
  if (!root) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var cards = Array.prototype.slice.call(root.children), queued = false;
  function update() {
    queued = false;
    var step = parseFloat(getComputedStyle(root).getPropertyValue('--step')) || 72;
    var stuck = getComputedStyle(cards[0]).position === 'sticky';
    cards.forEach(function (c, i) {
      var depth = 0;
      if (stuck) for (var j = i + 1; j < cards.length; j++) {
        // 0 when the later card is clear of this one, 1 once it has landed
        var from = c.offsetHeight - step * (j - i), gap = cards[j].offsetTop - c.offsetTop - step * (j - i);
        depth += Math.max(0, Math.min(1, 1 - gap / from));
      }
      c.style.transform = depth ? 'scale(' + (1 - depth * 0.025) + ')' : '';
    });
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(update); } }
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  update();
})();

// Button spec: one button that eases from size to size, redlines counting along.
(function () {
  var spec = document.querySelector('[data-spec]');
  if (!spec) return;
  var root = spec.closest('[data-tabs]'), btn = spec.querySelector('.bs__btn'), stage = spec.querySelector('.bs__stage');
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var KEYS = ['h', 'w', 'pv', 'ph', 'r', 'ic'], NAMES = ['pvn', 'phn', 'rn'];
  var now = null, frame = 0;

  function read(tab) {
    var v = tab.getAttribute('data-size').split(' '), o = {};
    KEYS.forEach(function (k, i) { o[k] = +v[i]; });
    NAMES.forEach(function (k, i) { o[k] = v[KEYS.length + i]; });
    return o;
  }
  function draw(v) {
    now = v;
    ['h', 'pv', 'ph', 'r', 'ic'].forEach(function (k) { btn.style.setProperty('--' + k, v[k]); });
    spec.querySelectorAll('[data-n]').forEach(function (el) {
      var t = String(Math.round(v[el.getAttribute('data-n')]));
      if (el.textContent !== t) el.textContent = t;
    });
  }
  function show(tab, instant) {
    var to = read(tab), from = now, start = 0;
    cancelAnimationFrame(frame);
    stage.setAttribute('aria-label', tab.textContent + ' primary button with its measurements: ' + to.h + ' high, ' + to.pv + ' vertical and ' + to.ph + ' horizontal padding, 4 gap');
    spec.querySelectorAll('[data-t]').forEach(function (el) {
      var t = to[el.getAttribute('data-t')];
      if (el.textContent === t) return;
      el.textContent = t;
      if (!instant && el.animate && !still.matches) el.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
    });
    if (instant || !from || still.matches) return draw(to);
    frame = requestAnimationFrame(function step(time) {
      start = start || time;
      var p = Math.min(1, (time - start) / 480), e = 1 - Math.pow(1 - p, 4), v = {};
      KEYS.forEach(function (k) { v[k] = p === 1 ? to[k] : from[k] + (to[k] - from[k]) * e; });
      draw(v);
      if (p < 1) frame = requestAnimationFrame(step);
    });
  }

  show(root.querySelector('[aria-selected="true"]'), true);
  root.addEventListener('tabselect', function (e) { show(e.detail); });
})();

// Bricks hero: pick a piece up and it springs back; the toggle, checkbox and
// heart switch on click. Decorative, so mouse only.
(function () {
  var root = document.querySelector('[data-play]');
  if (!root || !window.PointerEvent) return;
  root.querySelectorAll('.pc').forEach(function (pc) {
    var x = 0, y = 0, moved = false;
    var flips = pc.matches('.pc--tog, .pc--chk, .pc--heart');
    pc.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button) return;
      e.preventDefault();
      x = e.clientX; y = e.clientY; moved = false;
      pc.setPointerCapture(e.pointerId);
      pc.classList.add('is-held');
    });
    pc.addEventListener('pointermove', function (e) {
      if (!pc.classList.contains('is-held')) return;
      var dx = e.clientX - x, dy = e.clientY - y;
      if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
      pc.style.translate = dx + 'px ' + dy + 'px';
    });
    function drop() { pc.classList.remove('is-held'); pc.style.translate = ''; }
    pc.addEventListener('pointerup', drop);
    pc.addEventListener('pointercancel', drop);
    pc.addEventListener('click', function () { if (flips && !moved) pc.classList.toggle('is-off'); });
  });
})();
