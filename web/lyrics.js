/* Songs as slides, for the app's own lyrics (no LyricDisplay needed). Song files are written as for LyricDisplay:
     [Verse 1] / [Chorus] ... on their own line          -> a section (the VERSE badge on the hymn graphics)
     a line in brackets right under a line                -> its Twi translation (shown under it)
     // at the start of a line                            -> a note for the stage screen only (not on the hall screen)
     [ti:..] [ar:Artist] [al:..], "# Artist: .." on top  -> song details (the artist is the credit)
     [00:12.34] time stamps (.lrc files)                  -> ignored
     a blank line                                         -> a new group of lines
   LYR.parse(text, {two}) -> { credit, items }  items as LyricDisplay sends them, so the hymn graphics read them alike:
     "[Verse 1]"  |  "a line" (or "line 1\nline 2": two short lines on one slide when two is on)
     | { type: 'group', mainLine, translation }  (a line with its translation) */
window.LYR = (() => {
  const SECTION = /^(verse|chorus|refrain|bridge|pre[- ]?chorus|post[- ]?chorus|intro|outro|tag|ending|interlude|stanza|coda|vamp|hook|instrumental)\b/i;
  const PAIRS = [['[', ']'], ['(', ')'], ['{', '}'], ['<', '>']];
  const META = /^\s*\[\s*(ti|ar|al|au|by|length|offset|re|ve)\s*:\s*(.*?)\s*\]\s*$/i;
  const HEAD = /^\s*#\s*([a-z ]+?)\s*:\s*(.*)$/i;
  const STAMP = /\[\d{1,2}:\d{1,2}(?:[.:]\d{1,3})?\]|<\d{1,2}:\d{1,2}(?:[.:]\d{1,3})?>/g;
  const MAX_SHORT = 45;
  const bracketed = t => t.length > 2 && PAIRS.some(([a, b]) => t.startsWith(a) && t.endsWith(b));
  const inner = t => t.slice(1, -1).trim();
  const isSection = t => (bracketed(t) && SECTION.test(inner(t))) || /^(verse|chorus|refrain|bridge|pre[- ]?chorus|intro|outro|tag|ending|stanza)\s*\d*\s*:$/i.test(t);
  const sectionName = t => (bracketed(t) ? inner(t) : t.replace(/:$/, '')).trim();

  function parse(text, opt) {
    const two = !opt || opt.two !== false;
    const raw = String(text || '').replace(/^﻿/, '').split(/\r?\n/);
    let credit = '', title = '';
    const lines = [];
    let top = true;
    for (let l of raw) {
      const m = l.match(META);
      if (m) { const k = m[1].toLowerCase(); if ((k === 'ar' || k === 'au') && m[2]) credit = credit ? credit + ', ' + m[2] : m[2]; if (k === 'ti') title = m[2]; continue; }
      const h = top && l.match(HEAD);
      if (h) { if (/artist|author|writer|composer/i.test(h[1]) && h[2]) credit = credit ? credit + ', ' + h[2] : h[2]; if (/title/i.test(h[1])) title = h[2]; continue; }
      l = l.replace(STAMP, '').trim();
      if (l) top = false;
      lines.push(l);
    }
    // groups of lines between blank lines -> slides
    const items = [], notes = {};
    let pend = null;   // a short line waiting for a second one
    const flush = () => { if (pend != null) { items.push(pend); pend = null; } };
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i];
      if (!t) { flush(); continue; }
      if (/^\/\//.test(t)) { const n = t.replace(/^\/+\s*/, ''); if (n) notes[items.length] = (notes[items.length] ? notes[items.length] + '\n' : '') + n; continue; }   // stage-only note (the slide it stands with or before)
      if (isSection(t)) { flush(); items.push('[' + sectionName(t) + ']'); continue; }
      const next = lines[i + 1] || '';
      if (bracketed(t)) { flush(); items.push(t); continue; }   // a bracketed line with nothing above it: show it as it is
      if (next && bracketed(next) && !isSection(next)) { flush(); items.push({ type: 'group', mainLine: t, translation: next }); i++; continue; }
      if (two && t.length <= MAX_SHORT) {
        if (pend != null && !pend.includes('\n') && pend.length <= MAX_SHORT) { items.push(pend + '\n' + t); pend = null; }
        else { flush(); pend = t; }
        continue;
      }
      flush(); items.push(t);
    }
    flush();
    return { credit, title, items, notes };
  }
  // the text of one slide, for the lists in the Control window
  const show = it => typeof it === 'string' ? it : it && it.type === 'group' ? it.mainLine + '\n' + it.translation : '';
  const isTag = it => typeof it === 'string' && /^\[[^\]]{1,40}\]$/.test(it) && SECTION.test(inner(it));
  return { parse, show, isTag };
})();
