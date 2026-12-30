// Repairing a store's malformed JSON-LD without touching anything inside a string.
//
// eXtra started shipping a trailing comma in its Product block on 30 Dec 2026, which is not valid
// JSON: every one of its 65 product pages failed a strict parse and the collector recorded "no
// product payload" for all of them, publishing zero offers while the site kept serving the previous
// day's prices. The comma sits before a NESTED closing brace (measured on /p/100002725: char 1382,
// after an array closes and before the brace that closes the address object), so a repair that only
// looks at the final closing brace does not fix it.
//
// The obvious repair - raw.replace(/,\s*([}\]])/g, '$1') - is wrong in a way that would take months to
// notice: it cannot tell a structural comma from one inside a string, so a product called
// "Cable,} 2m" would be published as "Cable} 2m". This walks the text instead, tracking whether it is
// inside a string literal (and inside an escape), and drops a comma only when it is outside a string
// and the next non-space character closes an object or an array. It cannot move, add or reinterpret a
// field; the caller still re-checks that the payload belongs to the page it came from.
export function stripTrailingCommas(text) {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; out += ch; continue; }
    if (ch === ',') {
      let j = i + 1;
      while (j < text.length && /\s/.test(text[j])) j++;
      if (text[j] === '}' || text[j] === ']') continue;
    }
    out += ch;
  }
  return out;
}
