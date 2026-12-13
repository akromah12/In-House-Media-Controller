/* The built-in Bible (King James Version, public domain: bible/kjv.json, made by scripts/make-kjv.ps1).
   BIBLE.find(text) -> Promise<{ title, verses: [{ ref, text, book, c, v }] }>
     a reference: "John 3:16", "jn 3 16", "Ps 23", "Rom 8:28-30", "1 Cor 13:4-7", "Song 2"
     anything else: verses that have all the words ("shepherd", "love one another"), at most 200 */
window.BIBLE = (() => {
  let data = null, loading = null;
  const load = () => data ? Promise.resolve(data) : loading || (loading = fetch('bible/kjv.json').then(r => r.json()).then(d => (data = d)));
  // short names people type, on top of "any start of the book's name" (Gen, Exod, Matt, Phil ...)
  const ALIAS = { jn: 'JOH', jhn: 'JOH', joh: 'JOH', mk: 'MAR', mrk: 'MAR', lk: 'LUK', mt: 'MAT', ps: 'PSA', psa: 'PSA', psalm: 'PSA', pss: 'PSA',
    pr: 'PRO', prov: 'PRO', ec: 'ECC', eccl: 'ECC', qoh: 'ECC', song: 'SOL', sos: 'SOL', ss: 'SOL', canticles: 'SOL', jdg: 'JDG', judg: 'JDG',
    jg: 'JDG', ez: 'EZE', ezk: 'EZE', ezek: 'EZE', jl: 'JOE', am: 'AMO', ob: 'OBA', jon: 'JON', jnh: 'JON', mic: 'MIC', na: 'NAH', hab: 'HAB',
    zep: 'ZEP', zeph: 'ZEP', hag: 'HAG', zec: 'ZEC', zech: 'ZEC', mal: 'MAL', php: 'PHI', phil: 'PHI', phm: 'PHM', philem: 'PHM', jas: 'JAM',
    jm: 'JAM', jude: 'JUD', jud: 'JUD', rev: 'REV', re: 'REV', revelations: 'REV', ro: 'ROM', rm: 'ROM', ga: 'GAL', eph: 'EPH', col: 'COL',
    ti: 'TIT', tit: 'TIT', heb: 'HEB', ac: 'ACT', act: 'ACT', acts: 'ACT', dt: 'DEU', deut: 'DEU', lv: 'LEV', nm: 'NUM', nu: 'NUM', ex: 'EXO',
    gn: 'GEN', ge: 'GEN', jos: 'JOS', josh: 'JOS', ru: 'RUT', ezr: 'EZR', ne: 'NEH', neh: 'NEH', es: 'EST', est: 'EST', jb: 'JOB', is: 'ISA',
    isa: 'ISA', jer: 'JER', je: 'JER', la: 'LAM', lam: 'LAM', da: 'DAN', dn: 'DAN', ho: 'HOS', hos: 'HOS' };
  const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  function bookOf(name) {
    let n = norm(name).replace(/^(first|i)(?=[a-z])/, '1').replace(/^(second|ii)(?=[a-z])/, '2').replace(/^(third|iii)(?=[a-z])/, '3');
    if (!n) return null;
    const num = /^[123]/.test(n) ? n[0] : '', rest = num ? n.slice(1) : n;
    if (!num && ALIAS[n]) return data.books.find(b => b.id === ALIAS[n]);
    const hit = data.books.filter(b => { const bn = norm(b.n); return num ? bn.startsWith(num) && bn.slice(1).startsWith(rest) : !/^[123]/.test(bn) && bn.startsWith(rest); });
    if (hit.length) return hit[0];
    if (num && ALIAS[rest]) { const id = num + ALIAS[rest].slice(1); return data.books.find(b => b.id === id) || null; }
    return null;
  }
  const label = (b, c, v) => (b.id === 'PSA' ? 'Psalm' : b.n) + ' ' + c + (v ? ':' + v : '');
  const verse = (b, c, v) => ({ ref: label(b, c, v), text: b.c[c - 1][v - 1], book: b.id, c, v });

  async function find(q) {
    await load();
    q = String(q || '').trim();
    if (!q) return { title: '', verses: [] };
    // book, chapter, verse(s): "1 Cor 13:4-7", "jn 3 16", "Ps 23"
    const m = q.match(/^\s*((?:[123]|i{1,3}|first|second|third)?\s*[a-z][a-z .]*?)\.?\s*(\d+)(?:\s*[:. ]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?\s*$/i);
    if (m) {
      const b = bookOf(m[1]);
      if (b) {
        const c = Math.min(+m[2], b.c.length), ch = b.c[c - 1];
        if (!m[3]) return { title: label(b, c), verses: ch.map((_, i) => verse(b, c, i + 1)) };
        const v1 = Math.min(+m[3], ch.length), v2 = Math.min(Math.max(+(m[4] || v1), v1), ch.length);
        // the asked verses, then the rest of the chapter after them, so ↓ keeps going
        const out = [];
        for (let v = v1; v <= ch.length; v++) out.push(verse(b, c, v));
        return { title: label(b, c, v1) + (v2 > v1 ? '-' + v2 : ''), verses: out, picked: v2 - v1 + 1 };
      }
    }
    // words: every word must be in the verse (whole words: love, not beloved); the verses with the words in a row first.
    // A ready-made lower-case copy of every verse (made once) keeps this fast while typing.
    const words = q.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(w => w.length > 1);
    if (!words.length) return { title: '', verses: [] };
    const idx = index(), phrase = ' ' + words.join(' ') + ' ';
    const rx = words.map(w => new RegExp('\\b' + w.replace(/[^a-z0-9']/g, '') + '\\b'));
    const exact = [], rest = [];
    for (let i = 0; i < idx.t.length; i++) {
      const t = idx.t[i];
      if (!words.every(w => t.includes(w)) || !rx.every(r => r.test(t))) continue;
      const [b, c, v] = idx.at[i];
      (words.length > 1 && (' ' + t + ' ').includes(phrase) ? exact : rest).push(verse(b, c, v));
    }
    const all = exact.concat(rest), out = all.slice(0, 200);
    if (all.length > 200) return { title: '"' + q + '": ' + all.length + ' verses (the first 200)', verses: out, words };
    return { title: '"' + q + '": ' + out.length + ' verse' + (out.length === 1 ? '' : 's'), verses: out, words };
  }
  let idxData = null;
  function index() {
    if (idxData) return idxData;
    const t = [], at = [];
    for (const b of data.books) for (let c = 0; c < b.c.length; c++) for (let v = 0; v < b.c[c].length; v++) {
      t.push(b.c[c][v].toLowerCase().replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim()); at.push([b, c + 1, v + 1]);
    }
    return (idxData = { t, at });
  }
  // books for the suggestions and the Browse grid: { id, n (name), short, ch (verses in each chapter) }
  const SHORT = { GEN: 'Gen', EXO: 'Exod', LEV: 'Lev', NUM: 'Num', DEU: 'Deut', JOS: 'Josh', JDG: 'Judg', RUT: 'Ruth', '1SA': '1 Sam', '2SA': '2 Sam',
    '1KI': '1 Kings', '2KI': '2 Kings', '1CH': '1 Chr', '2CH': '2 Chr', EZR: 'Ezra', NEH: 'Neh', EST: 'Esth', JOB: 'Job', PSA: 'Ps', PRO: 'Prov',
    ECC: 'Eccl', SOL: 'Song', ISA: 'Isa', JER: 'Jer', LAM: 'Lam', EZE: 'Ezek', DAN: 'Dan', HOS: 'Hos', JOE: 'Joel', AMO: 'Amos', OBA: 'Obad',
    JON: 'Jonah', MIC: 'Mic', NAH: 'Nah', HAB: 'Hab', ZEP: 'Zeph', HAG: 'Hag', ZEC: 'Zech', MAL: 'Mal', MAT: 'Matt', MAR: 'Mark', LUK: 'Luke',
    JOH: 'John', ACT: 'Acts', ROM: 'Rom', '1CO': '1 Cor', '2CO': '2 Cor', GAL: 'Gal', EPH: 'Eph', PHI: 'Phil', COL: 'Col', '1TH': '1 Thess',
    '2TH': '2 Thess', '1TI': '1 Tim', '2TI': '2 Tim', TIT: 'Titus', PHM: 'Phlm', HEB: 'Heb', JAM: 'Jas', '1PE': '1 Pet', '2PE': '2 Pet',
    '1JO': '1 John', '2JO': '2 John', '3JO': '3 John', JUD: 'Jude', REV: 'Rev' };
  const bookInfo = b => ({ id: b.id, n: b.id === 'PSA' ? 'Psalm' : b.n, short: SHORT[b.id] || b.n, ch: b.c.map(x => x.length) });
  async function books() { await load(); return data.books.map(bookInfo); }
  // the books a part of a name could be ("jo" -> Job, Joel, John, Jonah, Joshua, 1 John...); exact = the one it names
  async function suggest(q) {
    await load();
    const n = norm(q); if (!n) return { list: [], exact: null };
    const one = bookOf(q), num = /^[123]/.test(n) ? n[0] : '';
    const list = data.books.filter(b => { const bn = norm(b.n), sn = norm(SHORT[b.id] || ''); return bn.startsWith(n) || sn.startsWith(n) || (!num && bn.replace(/^[123]/, '').startsWith(n)); });
    if (one && !list.includes(one)) list.unshift(one);
    const exact = one && (list.length === 1 || norm(one.n) === n || norm(SHORT[one.id] || '') === n || ALIAS[n]) ? one : null;
    return { list: list.slice(0, 14).map(bookInfo), exact: exact ? bookInfo(exact) : null };
  }
  // the verse after / before one, across chapters
  async function step(ref, n) {
    await load();
    const b = data.books.find(x => x.id === ref.book); if (!b) return null;
    let c = ref.c, v = ref.v + n;
    if (v < 1) { if (c === 1) return null; c--; v = b.c[c - 1].length; }
    if (v > b.c[c - 1].length) { if (c === b.c.length) return null; c++; v = 1; }
    return verse(b, c, v);
  }
  return { load, find, step, books, suggest };
})();
