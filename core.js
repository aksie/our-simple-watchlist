/* Watchlist core: reads and writes the one-line-per-title text file. No page code here, so it can be tested on its own. */
(function (root) {
  'use strict';
  var TYPES = ['movie', 'series', 'podcast', 'book'];
  var BALLOON = '🎈';
  /* The people sharing this list. Change the two names here; ids are lowercase, without spaces. */
  var PEOPLE = [{ id: 'stefan', name: 'Stefan' }, { id: 'esther', name: 'Esther' }];
  var IDS = PEOPLE.map(function (p) { return p.id; });
  var WHO_RE = new RegExp('\\s@(' + IDS.join('|') + ')(?=\\s|$)', 'i');
  var BY_RE = new RegExp('\\sdone:(' + IDS.join('|') + ')(?=\\s|$)', 'gi');
  /* Keeps "for whom" and "who is done" consistent: a ticked entry or one meant for a single person needs no separate flags. */
  function settle(it) {
    it.who = IDS.indexOf(it.who) !== -1 ? it.who : '';
    it.by = (it.by || []).filter(function (id, n, a) { return IDS.indexOf(id) !== -1 && a.indexOf(id) === n; });
    if (it.seen || it.who) it.by = [];
    it.watching = !!it.watching && !it.seen && it.type === 'series'; /* "watching" sits between not seen and seen, for series */
    return it;
  }

  function tidy(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function tidyNote(s) { return tidy(String(s || '').replace(/[()]/g, ', ').replace(/\s#/g, ' ')).replace(/(\s*,)+\s*$/, '').replace(/^,\s*/, ''); }
  function key(title) { return String(title || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); }

  /* A label may hold spaces. In the file a space is written as an underscore: "best books" <-> #best_books */
  function unscore(s) { return tidy(String(s || '').replace(/_/g, ' ')); }
  /* Labels typed by a person: separated by ; (or line breaks), spaces allowed inside. Also accepts a ready-made list. */
  function labels(input) {
    var parts = Array.isArray(input) ? input : String(input || '').split(/[;\n]+/), out = [];
    parts.forEach(function (raw) {
      var l = unscore(String(raw).toLowerCase().replace(/[^\p{L}\p{N}_ -]+/gu, ' '));
      if (l && TYPES.indexOf(l) === -1 && out.indexOf(l) === -1) out.push(l);
    });
    return out;
  }
  function parse(text) {
    var head = [], items = [], started = false;
    String(text || '').split(/\r?\n/).forEach(function (raw) {
      var m = raw.match(/^- \[( |x|X)\]\s*(.*)$/);
      if (!m) { if (!started) head.push(raw); return; }
      started = true;
      var rest = ' ' + m[2];
      var it = { seen: m[1] !== ' ', loved: false, title: '', note: '', type: 'movie', tags: [], added: '', links: [], imdb: '', who: '', by: [] };
      rest = rest.replace(WHO_RE, function (_, w) { it.who = w.toLowerCase(); return ''; });
      rest = rest.replace(/\s~watching(?=\s|$)/i, function () { it.watching = true; return ''; });
      rest = rest.replace(BY_RE, function (_, w) { it.by.push(w.toLowerCase()); return ''; });
      rest = rest.replace(/\simdb:(tt\d{5,10})(?=\s|$)/i, function (_, id) { it.imdb = id.toLowerCase(); return ''; });
      if (rest.indexOf(BALLOON) !== -1) { it.loved = true; rest = rest.replace(BALLOON, ' '); }
      rest = rest.replace(/\s(https?:\/\/\S+)/g, function (_, u) { if (it.links.indexOf(u) === -1) it.links.push(u); return ''; });
      rest = rest.replace(/\s\+(\d{4}-\d{2}-\d{2})(?=\s|$)/, function (_, d) { it.added = d; return ''; });
      rest = rest.replace(/\s#([\p{L}\p{N}_-]+)(?=\s|$)/gu, function (_, t) {
        var l = t.toLowerCase();
        if (TYPES.indexOf(l) !== -1) { it.type = l; return ''; }
        l = unscore(l);
        if (l && it.tags.indexOf(l) === -1) it.tags.push(l);
        return '';
      });
      rest = tidy(rest);
      var p = rest.indexOf(' (');
      if (p > 0 && rest.charAt(rest.length - 1) === ')') { it.title = tidy(rest.slice(0, p)); it.note = tidy(rest.slice(p + 2, -1)); }
      else it.title = rest;
      if (it.title) items.push(settle(it));
    });
    return { head: head.join('\n').replace(/\n+$/, ''), items: items };
  }

  function line(it) {
    var s = '- [' + (it.seen ? 'x' : ' ') + '] ' + (it.loved ? BALLOON + ' ' : '') + it.title;
    if (it.note) s += ' (' + it.note + ')';
    s += ' #' + it.type;
    labels(it.tags || []).forEach(function (t) { s += ' #' + t.replace(/ /g, '_'); });
    if (it.who && IDS.indexOf(it.who) !== -1) s += ' @' + it.who;
    else if (!it.seen) (it.by || []).forEach(function (id) { if (IDS.indexOf(id) !== -1) s += ' done:' + id; });
    if (it.watching && !it.seen && it.type === 'series') s += ' ~watching';
    if (it.added) s += ' +' + it.added;
    if (it.imdb) s += ' imdb:' + it.imdb;
    (it.links || []).forEach(function (u) { s += ' ' + u; });
    return s;
  }
  function serialize(head, items) { return (head ? head + '\n\n' : '') + items.map(line).join('\n') + '\n'; }

  /* An IMDb id (tt1234567) picked out of an id or a pasted IMDb link. */
  function imdbId(text) { var m = /tt\d{5,10}/i.exec(String(text || '')); return m ? m[0].toLowerCase() : ''; }

  function guessType(text) {
    var t = String(text || '').toLowerCase();
    if (/podcast/.test(t)) return 'podcast';
    if (/\b(book|boek|novel)\b/.test(t)) return 'book';
    if (/film|movie|bios/.test(t)) return 'movie';
    if (/serie|seizoen|season|npo|hbo|apple|disney/.test(t)) return 'series';
    return 'movie';
  }

  function fromInput(raw, type, today) {
    var s = ' ' + tidy(raw), tags = [], links = [], who = '';
    s = s.replace(WHO_RE, function (_, w) { who = w.toLowerCase(); return ''; });
    s = s.replace(/\s(https?:\/\/\S+)/g, function (_, u) { if (links.indexOf(u) === -1) links.push(u); return ''; });
    s = s.replace(/\s#([\p{L}\p{N}_-]+)/gu, function (_, t) { var l = t.toLowerCase(); if (TYPES.indexOf(l) !== -1) { type = l; return ''; } l = unscore(l); if (l && tags.indexOf(l) === -1) tags.push(l); return ''; });
    s = tidy(s);
    var title = s, note = '', p = s.indexOf('(');
    if (p > 0) { title = s.slice(0, p); note = s.slice(p + 1); }
    title = tidy(title).replace(/[\s,;:-]+$/, '');
    if (!title) return null;
    title = title.charAt(0).toUpperCase() + title.slice(1);
    var imdb = '';
    links = links.filter(function (u) { if (!imdb && /imdb\.com/i.test(u) && imdbId(u)) { imdb = imdbId(u); return false; } return true; });
    return { seen: false, loved: false, title: title, note: tidyNote(note), type: TYPES.indexOf(type) !== -1 ? type : 'movie', tags: tags, added: today || '', links: links, imdb: imdb, who: who, by: [] };
  }

  /* One change, described so it can be replayed on a fresher copy of the list. */
  function apply(items, op) {
    var i = -1, n;
    if (op.kind === 'add') {
      for (n = 0; n < items.length; n++) if (key(items[n].title) === key(op.item.title)) return false;
      var copy = settle(Object.assign({}, op.item, { tags: (op.item.tags || []).slice(), links: (op.item.links || []).slice(), by: (op.item.by || []).slice() }));
      if (typeof op.at === 'number' && op.at >= 0 && op.at <= items.length) items.splice(op.at, 0, copy); else items.push(copy);
      return true;
    }
    for (n = 0; n < items.length; n++) if (key(items[n].title) === op.key) { i = n; break; }
    if (i === -1) return false;
    if (op.kind === 'remove') { items.splice(i, 1); return true; }
    if (op.kind === 'patch') { Object.assign(items[i], op.patch); if (op.patch.tags) items[i].tags = op.patch.tags.slice(); if (op.patch.links) items[i].links = op.patch.links.slice(); if (op.patch.by) items[i].by = op.patch.by.slice(); settle(items[i]); return true; }
    return false;
  }

  function today() { var d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  function prettyDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); if (!m) return iso;
    var names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return Number(m[3]) + ' ' + names[Number(m[2]) - 1] + ' ' + m[1];
  }
  function toBase64(text) {
    var bytes = new TextEncoder().encode(text), bin = '';
    for (var i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(bin);
  }
  function fromBase64(b64) {
    var bin = atob(String(b64).replace(/\s/g, '')), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  /* Shared text (a pasted list, a link, text read from a screenshot) -> title suggestions. */
  var JUNK = /^(\d{1,2}:\d{2}|[\d.,]+\s*[km]?(\s*(views|likes|replies|weergaven))?|follow|following|volgen|reply|share|thread|top|view activity.*|add your reply.*|\d+\s*[hmdu]|\d+\s*\/\s*\d+|\W+)$/i;
  function fold(s) { return key(String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')); }
  /* True when two folded titles are the same thing: one sits inside the other, or they differ by a few characters (text read from an image). */
  function sameTitle(a, b) {
    if (a === b) return true;
    var short = a.length <= b.length ? a : b, long = a.length <= b.length ? b : a;
    if (short.length >= 10 && long.indexOf(short) !== -1) return true;
    if (long.length - short.length > 3 || short.length < 8) return false;
    var allow = Math.max(2, Math.floor(long.length * 0.04)), prev = [], cur, i, j;
    for (j = 0; j <= short.length; j++) prev[j] = j;
    for (i = 1; i <= long.length; i++) {
      cur = [i]; var best = cur[0];
      for (j = 1; j <= short.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (long.charAt(i - 1) === short.charAt(j - 1) ? 0 : 1));
        if (cur[j] < best) best = cur[j];
      }
      if (best > allow) return false;
      prev = cur;
    }
    return prev[short.length] <= allow;
  }
  var MAX_LINE = 160;
  function extract(text) {
    var lines = String(text || '').split(/\r?\n/).map(tidy).filter(Boolean), out = [], folded = [], urls = [];
    function push(title, note, sure) {
      title = tidy(title).replace(/^(\d{1,2}[.)]\s+|[-•*]\s+)/, '').replace(/\s*\[[^\]]*\]?\s*$/, '').replace(/[\s.,;:!–—-]+$/, '');
      var k = fold(title);
      if (title.length < 2 || title.length > MAX_LINE || !k) return;
      for (var n = 0; n < folded.length; n++) if (sameTitle(folded[n], k)) return;
      folded.push(k); out.push({ title: title, note: note || '', url: '', sure: !!sure });
    }
    var rest = [];
    lines.forEach(function (line) {
      if (/^https?:\/\/\S+$/i.test(line)) { urls.push(line); return; }
      var m = line.match(/^(?:\d{1,2}[.)]\s+|[-•*]\s+)?(.{2,70}?)\s*\(((?:19|20)\d{2})\)/);
      if (m) { push(m[1], m[2], true); return; }
      m = line.match(/^\d{1,2}[.)]\s+(.{2,80})$/);
      if (m) { push(m[1].split(/\s[-–—:]\s|,\s|\.\s/)[0], '', true); return; }
      rest.push(line);
    });
    if (!out.length) {
      rest.filter(function (l) { return !JUNK.test(l) && l.length >= 2 && l.length <= MAX_LINE; }).forEach(function (l) { if (out.length < 30) push(l, '', false); });
      if (out.length <= 3) out.forEach(function (c) { c.sure = true; });
    }
    if (!out.length && urls.length) {
      var name = '';
      try { var u = new URL(urls[0]); var seg = u.pathname.split('/').filter(Boolean).pop() || ''; name = /[a-z]{3}/i.test(seg) ? decodeURIComponent(seg).replace(/[-_+]+/g, ' ') : u.hostname.replace(/^www\./, ''); } catch (e) { name = urls[0]; }
      push(name, '', false);
    }
    if (out.length === 1 && urls.length) out[0].url = urls[0];
    return out;
  }

  var api = { people: PEOPLE, labels: labels, imdbId: imdbId, extract: extract, parse: parse, serialize: serialize, line: line, key: key, tidy: tidy, tidyNote: tidyNote, guessType: guessType, fromInput: fromInput, apply: apply, today: today, prettyDate: prettyDate, toBase64: toBase64, fromBase64: fromBase64 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WatchCore = api;
})(typeof window !== 'undefined' ? window : this);
