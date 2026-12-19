/* RLD — Reproductor. Sin librerías. Lee catalogo.json y la portada solo muestra álbumes con audio.
   Enlaces directos:  /reproductor/#TP1  (álbum)   /reproductor/#TP1-04  (pista)   /reproductor/#singles */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  /* Álbumes sin lanzar: se ven en el reproductor como «Próximamente» y no suenan, aunque ya tengan audio en catalogo.json.
     El día del lanzamiento, quita su código de esta lista. */
  var PROXIMAMENTE = ['R1T', 'R1R'];
  var COLOR = { 'Assorted Minds': '#e85d04', 'Crónicas del Anáhuac': '#c47a1e', 'Tambor de Piedra': '#7a3b2e', 'Relatos de la Otra Honduras': '#3f5e3a' };
  var ICON = {
    play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
    vol: 'M3 9v6h4l5 5V4L7 9zM16.5 12A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4z', mute: 'M3 9v6h4l5 5V4L7 9zM21 9.4 19.6 8 17.5 10.1 15.4 8 14 9.4l2.1 2.1L14 13.6l1.4 1.4 2.1-2.1 2.1 2.1 1.4-1.4-2.1-2.1z'
  };
  var au = new Audio(); au.preload = 'metadata';
  var todos = [], albums = [], queue = [], pos = -1, cur = null, filter = 'Todos', shuffle = false, repeat = 0, dragging = false, resumeAt = 0, lastSave = 0;

  function el(tag, props) {
    var e = document.createElement(tag), i;
    for (i in props || {}) i in e ? e[i] = props[i] : e.setAttribute(i, props[i]);
    for (i = 2; i < arguments.length; i++) if (arguments[i]) e.append(arguments[i]);
    return e;
  }
  function fmt(s) { s = Math.floor(s || 0); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function icon(b, n) { b.querySelector('path').setAttribute('d', ICON[n]); }
  function store(o) { try { if (o) localStorage.setItem('rld-player', JSON.stringify(o)); else return JSON.parse(localStorage.getItem('rld-player')); } catch (e) { return null; } }
  function pad(n) { return ('0' + n).slice(-2); }

  fetch('catalogo.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(init)
    .catch(function () { $('rp-empty').hidden = false; $('rp-empty-t').textContent = 'No se pudo cargar el catálogo. Recarga la página o escucha en Spotify.'; });

  function init(c) {
    todos = c.albumes.concat({ id: 'singles', proyecto: 'Singles', titulo: 'Singles', version: '', portada: '', pagina: '', spotify: '', pistas: c.singles || [] })
      .filter(function (a) { return a.pistas.length; });
    todos.forEach(function (a) {
      a.soon = PROXIMAMENTE.indexOf(a.id) >= 0;
      a.pistas.forEach(function (p, i) {
        p.n = p.n || i + 1; p.album = a; p.key = a.id + '-' + pad(p.n);
        p.cover = p.portada || a.portada; p.url = p.audio && !a.soon && new URL(p.audio, new URL(c.base || './', location.href)).href;
      });
      a.portada = a.portada || a.pistas[0].cover;
    });
    albums = todos.filter(function (a) { return a.soon || playable(a).length; });
    $('rp-empty').hidden = !!albums.length;
    var names = ['Todos'].concat(albums.map(function (a) { return a.proyecto; }).filter(function (x, i, l) { return l.indexOf(x) === i; }));
    if (names.length > 2) names.forEach(function (n) {
      $('rp-filters').append(el('button', { type: 'button', textContent: n, 'aria-pressed': n === filter, onclick: function () {
        filter = n; [].forEach.call($('rp-filters').children, function (b) { b.setAttribute('aria-pressed', b.textContent === n); }); grid();
      } }));
    });
    grid(); restore(); route(); addEventListener('hashchange', route);
  }

  function find(key) { for (var i = 0; i < todos.length; i++) for (var j = 0; j < todos[i].pistas.length; j++) if (todos[i].pistas[j].key === key) return todos[i].pistas[j]; }
  function playable(a) { return a.pistas.filter(function (p) { return p.url; }); }

  /* ---------- vistas ---------- */
  function grid() {
    $('rp-grid').replaceChildren.apply($('rp-grid'), albums.filter(function (a) { return filter === 'Todos' || a.proyecto === filter; }).map(function (a) {
      var n = playable(a).length, card = el('a', { className: 'rp-card', href: '#' + a.id },
        el('img', { src: a.portada, alt: '', loading: 'lazy', width: 400, height: 400 }), el('strong', { textContent: a.titulo }),
        a.version && el('span', { textContent: a.version }), el('span', { textContent: a.soon ? 'Próximamente' : n + (n === 1 ? ' canción' : ' canciones') }));
      card.style.setProperty('--pc', COLOR[a.proyecto] || '#e85d04');
      return el('li', {}, card);
    }));
  }
  function route() {
    var h = location.hash.slice(1), m = h.match(/^(.+)-(\d+)$/), id = m ? m[1] : h;
    var a = todos.filter(function (x) { return x.id.toLowerCase() === id.toLowerCase(); })[0];
    $('rp-home').hidden = !!a; $('rp-album').hidden = !a;
    if (!a) return;
    album(a); scrollTo(0, 0);
    if (m) { var p = find(a.id + '-' + pad(+m[2])); if (p && p.url && p !== cur) { setQueue(a, p); load(p); } }
  }
  function album(a) {
    var v = $('rp-album'), list = el('ol', { className: 'rp-list' });
    v.style.setProperty('--pc', COLOR[a.proyecto] || '#e85d04');
    a.pistas.forEach(function (p) {
      var b = el('button', { type: 'button', className: 'rp-play', disabled: !p.url, onclick: function () { if (cur === p) toggle(); else { setQueue(a, p); load(p); play(); } } },
        a.id === 'singles' && p.cover ? el('img', { src: p.cover, alt: '', loading: 'lazy' }) : el('i', { textContent: pad(p.n) }),
        el('b', { textContent: p.titulo }), el('time', { textContent: a.soon ? '' : p.dur ? fmt(p.dur) : p.url ? '' : a.spotify ? 'Solo en Spotify' : 'Próximamente' }));
      var row = el('li', { className: 'rp-row' }, b, p.letra && el('a', { href: p.letra, target: '_blank', rel: 'noopener', textContent: 'Letra', 'aria-label': 'Letra de ' + p.titulo }));
      row.dataset.key = p.key; list.append(row);
    });
    var side = el('div', { className: 'rp-side' }, el('img', { src: a.portada, alt: 'Portada de ' + a.titulo, width: 400, height: 400 }),
      el('div', {}, el('h2', { textContent: a.titulo }), el('p', { textContent: a.id === 'singles' ? 'RLD ENSEMBLE' : a.proyecto + (a.version ? ' · ' + a.version : '') }), a.soon && el('p', { textContent: 'Próximamente' })),
      el('div', { className: 'rp-acts' },
        playable(a).length && el('button', { type: 'button', className: 'rp-btn main', textContent: 'Reproducir', onclick: function () { var l = playable(a), p = shuffle ? l[Math.floor(Math.random() * l.length)] : l[0]; setQueue(a, p); load(p); play(); } }),
        a.pagina && el('a', { className: 'rp-btn', href: a.pagina, textContent: 'Ver el álbum' }),
        a.spotify && el('a', { className: 'rp-btn', href: a.spotify, target: '_blank', rel: 'noopener', textContent: 'Spotify' })));
    v.replaceChildren(side, el('div', {}, el('a', { className: 'rp-back', href: '#', textContent: '← Todos los álbumes' }), list));
    mark();
  }
  function mark() {
    [].forEach.call(document.querySelectorAll('.rp-row'), function (r) {
      var on = !!cur && r.dataset.key === cur.key, b = r.firstChild, i = b.querySelector('i');
      r.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      if (i) i.textContent = on ? (au.paused ? '❚❚' : '▶') : r.dataset.key.slice(-2);
    });
  }

  /* ---------- reproducción ---------- */
  function setQueue(a, first) {
    queue = playable(a);
    if (shuffle) {
      queue = queue.filter(function (p) { return p !== first; });
      for (var i = queue.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = queue[i]; queue[i] = queue[j]; queue[j] = t; }
      queue.unshift(first);
    }
    pos = queue.indexOf(first);
  }
  function load(p, at) {
    cur = p; pos = queue.indexOf(p); resumeAt = at || 0; $('rp-msg').textContent = '';
    au.src = p.url;
    $('rp-bar').hidden = false; $('rp-bar').style.setProperty('--pc', COLOR[p.album.proyecto] || '#e85d04');
    $('rp-cover').src = p.cover; $('rp-title').textContent = p.titulo; $('rp-now').href = '#' + p.album.id;
    $('rp-sub').textContent = p.album.id === 'singles' ? 'RLD ENSEMBLE' : p.album.titulo + (p.album.version ? ' · ' + p.album.version : '');
    time(resumeAt, p.dur); mark(); save();
    if ('mediaSession' in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({
      title: p.titulo, artist: 'RLD ENSEMBLE', album: p.album.titulo, artwork: [{ src: new URL(p.cover, location.href).href, sizes: '400x400' }] });
  }
  function play() { var r = au.play(); if (r) r.catch(function (e) { if (e.name === 'NotAllowedError') $('rp-msg').textContent = 'Pulsa reproducir para empezar.'; }); }
  function toggle() { if (!cur) return; if (au.error) load(cur, au.currentTime); au.paused ? play() : au.pause(); }
  function go(d, auto) {
    if (!queue.length) return;
    if (d < 0 && au.currentTime > 4) { au.currentTime = 0; return; }
    var n = pos + d;
    if (n >= queue.length) { if (auto && !repeat) { au.currentTime = 0; return; } n = 0; }
    if (n < 0) n = queue.length - 1;
    load(queue[n]); play();
  }
  function time(t, d) {
    var s = $('rp-seek'); d = d || 0; s.max = d || 1; s.value = t;
    s.style.setProperty('--v', (d ? t / d * 100 : 0) + '%'); s.setAttribute('aria-valuetext', fmt(t) + ' de ' + fmt(d));
    $('rp-t').textContent = fmt(t); $('rp-d').textContent = fmt(d);
  }
  function dur() { return isFinite(au.duration) && au.duration || (cur && cur.dur) || 0; }
  function save() { if (cur) store({ key: cur.key, t: Math.floor(au.currentTime || resumeAt), v: au.volume }); }
  function restore() {
    var s = store(); if (!s) return;
    if (s.v >= 0 && s.v <= 1) { au.volume = s.v; volume(); }
    var p = find(s.key); if (p && p.url) { setQueue(p.album, p); load(p, s.t); }
  }
  function volume() { var v = au.muted ? 0 : au.volume; $('rp-v').value = v; $('rp-v').style.setProperty('--v', v * 100 + '%'); icon($('rp-mute'), v ? 'vol' : 'mute'); $('rp-mute').setAttribute('aria-label', v ? 'Silenciar' : 'Activar sonido'); }
  function state() { var p = au.paused; icon($('rp-pp'), p ? 'play' : 'pause'); $('rp-pp').setAttribute('aria-label', p ? 'Reproducir' : 'Pausar'); mark(); if (p) save(); }

  au.addEventListener('play', state); au.addEventListener('pause', state);
  au.addEventListener('loadedmetadata', function () { if (resumeAt && resumeAt < au.duration - 5) au.currentTime = resumeAt; resumeAt = 0; time(au.currentTime, dur()); });
  au.addEventListener('timeupdate', function () { if (!dragging && !resumeAt) time(au.currentTime, dur()); if (Math.abs(au.currentTime - lastSave) > 5) { lastSave = au.currentTime; save(); } });
  au.addEventListener('ended', function () { if (repeat === 2) { au.currentTime = 0; play(); } else go(1, true); });
  au.addEventListener('error', function () { if (cur) { $('rp-msg').textContent = 'No se pudo cargar «' + cur.titulo + '». Revisa tu conexión y vuelve a pulsar reproducir.'; state(); } });

  $('rp-pp').onclick = toggle; $('rp-prev').onclick = function () { go(-1); }; $('rp-next').onclick = function () { go(1); };
  $('rp-shuf').onclick = function () { shuffle = !shuffle; this.setAttribute('aria-pressed', shuffle); if (cur) setQueue(cur.album, cur); };
  $('rp-rep').onclick = function () {
    repeat = (repeat + 1) % 3; this.setAttribute('aria-pressed', repeat > 0); this.querySelector('.one').textContent = repeat === 2 ? '1' : '';
    this.setAttribute('aria-label', ['Repetir: no', 'Repetir: álbum', 'Repetir: canción'][repeat]);
  };
  $('rp-seek').oninput = function () { dragging = true; time(+this.value, dur()); };
  $('rp-seek').onchange = function () { var t = +this.value; dragging = false; if (au.readyState) au.currentTime = t; else resumeAt = t; };
  $('rp-v').oninput = function () { au.muted = false; au.volume = +this.value; volume(); save(); };
  $('rp-mute').onclick = function () { au.muted = !au.muted; volume(); };
  addEventListener('pagehide', save);
  addEventListener('keydown', function (e) {
    if (!cur || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|BUTTON|A|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.key === ' ') { e.preventDefault(); toggle(); }
    else if (e.key === 'ArrowRight') au.currentTime = Math.min(dur(), au.currentTime + 10);
    else if (e.key === 'ArrowLeft') au.currentTime = Math.max(0, au.currentTime - 10);
  });
  if ('mediaSession' in navigator) [['play', play], ['pause', function () { au.pause(); }], ['previoustrack', function () { go(-1); }], ['nexttrack', function () { go(1); }], ['seekto', function (d) { au.currentTime = d.seekTime; }]]
    .forEach(function (h) { try { navigator.mediaSession.setActionHandler(h[0], h[1]); } catch (e) { } });
  volume();
})();
