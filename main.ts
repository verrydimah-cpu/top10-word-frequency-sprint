// top10-word-frequency-sprint
// Reads the only file in /input (<id>.in), writes /output/<id>.out with the
// ten most frequent lowercase words: "<word> <count>" per line, count
// descending, ties broken by word ascending. Fewer than ten distinct words
// prints all of them. If /input is missing or holds no .in file, falls back
// to stdin -> stdout (the local sample check).
//
// Approach (benchmarked against split+Map, latin1-scan+Map, buffer-slice+Map,
// packed-key Map and a plain byte-hash table; see README for numbers):
//   * One pass over the raw buffer. While scanning a word we maintain a
//     djb-xor hash and, for words up to 10 letters, a packed integer key
//     (5 bits per letter, sentinel-led, exact in a double).
//   * Counts live in a custom open-addressing table (Float64Array keys,
//     Int32Array counts, linear probing). No string is allocated per
//     occurrence; equality for short words is one numeric compare.
//   * Words longer than 10 letters share the same table (key slot -1) and
//     are compared byte by byte against their first occurrence; the
//     start/length arrays for them are allocated lazily.
//   * Table capacity is the smallest power of two >= bytes/4 (min 1024).
//     Distinct words are always fewer than that: words of 4+ letters cost
//     at least 5 bytes each including a separator, and words of at most 3
//     letters have only 18,278 possible spellings, so the table can never
//     fill up and probing always terminates.
//   * Top-10 selection walks only the occupied slots, materialising a word
//     string only for candidates that can still reach the top ten.
const fs = require('node:fs');

let buf = null;
let outPath = null;
try {
  const names = fs.readdirSync('/input');
  for (let i = 0; i < names.length; i++) {
    if (names[i].endsWith('.in')) {
      buf = fs.readFileSync('/input/' + names[i]);
      outPath = '/output/' + names[i].slice(0, -3) + '.out';
      break;
    }
  }
} catch (e) { /* no /input: stdin fallback below */ }
if (buf === null) buf = fs.readFileSync(0);

const n = buf.length;
let cap = 1024;
while (cap < n / 4) cap <<= 1;
const mask = cap - 1;
const keys = new Float64Array(cap); // packed key; 0 = empty, -1 = long word
const cnts = new Int32Array(cap);
let starts = null; // long-word first-occurrence offsets, allocated on demand
let lens = null;
const occupied = [];

let i = 0;
while (i < n) {
  let c = buf[i];
  if (c < 97 || c > 122) { i++; continue; }
  const st = i;
  let h = 5381;
  let key = 1;
  let len = 0;
  while (i < n) {
    c = buf[i];
    if (c < 97 || c > 122) break;
    h = (Math.imul(h, 33) ^ c) | 0;
    if (len < 10) key = key * 32 + (c - 96);
    len++;
    i++;
  }
  let idx = h & mask;
  if (len <= 10) {
    for (;;) {
      const k = keys[idx];
      if (k === key) { cnts[idx]++; break; }
      if (k === 0) { keys[idx] = key; cnts[idx] = 1; occupied.push(idx); break; }
      idx = (idx + 1) & mask;
    }
  } else {
    if (starts === null) { starts = new Int32Array(cap); lens = new Int32Array(cap); }
    for (;;) {
      const k = keys[idx];
      if (k === 0) {
        keys[idx] = -1; starts[idx] = st; lens[idx] = len; cnts[idx] = 1;
        occupied.push(idx);
        break;
      }
      if (k === -1 && lens[idx] === len) {
        const s0 = starts[idx];
        let eq = true;
        for (let q = 0; q < len; q++) {
          if (buf[s0 + q] !== buf[st + q]) { eq = false; break; }
        }
        if (eq) { cnts[idx]++; break; }
      }
      idx = (idx + 1) & mask;
    }
  }
}

// Decode a packed key back to its word.
function decode(key) {
  const chars = [];
  while (key > 1) {
    chars.push(String.fromCharCode(96 + (key % 32)));
    key = Math.floor(key / 32);
  }
  return chars.reverse().join('');
}

const top = []; // [count, word], kept sorted, at most 10
let minCount = -1;
for (let j = 0; j < occupied.length; j++) {
  const idx = occupied[j];
  const count = cnts[idx];
  if (top.length === 10 && count < minCount) continue;
  const k = keys[idx];
  const word = k === -1
    ? buf.toString('latin1', starts[idx], starts[idx] + lens[idx])
    : decode(k);
  top.push([count, word]);
  top.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1));
  if (top.length > 10) top.length = 10;
  minCount = top[top.length - 1][0];
}

let out = '';
for (let r = 0; r < top.length; r++) out += top[r][1] + ' ' + top[r][0] + '\n';
if (outPath !== null) fs.writeFileSync(outPath, out);
else process.stdout.write(out);
