# top10-word-frequency-sprint

[![make.fun · u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/verrydimah-cpu/top10-word-frequency-sprint/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/verrydimah-cpu/top10-word-frequency-sprint/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Fastest top-10 word frequency in Node.js 22 (standard library only).

The program reads the only file in `/input` (`<id>.in`) — ASCII lowercase
words separated by whitespace — and writes `/output/<id>.out` with the ten
most frequent words, one `<word> <count>` per line, ordered by count
descending and then by word ascending. With fewer than ten distinct words
it prints all of them. If `/input` is missing or holds no `.in` file, it
falls back to reading stdin and writing stdout.

## Run

```
node main.ts
```

Sample: input `beta alpha beta gamma alpha beta` / `delta alpha` prints

```
alpha 3
beta 3
delta 1
gamma 1
```

## How it works

One pass over the raw input buffer. While scanning a word the program
maintains a djb-xor hash and, for words up to 10 letters, a packed integer
key (5 bits per letter, sentinel-led, exact in a double). Counts live in a
custom open-addressing hash table (`Float64Array` keys, `Int32Array`
counts, linear probing), so no string is allocated per word occurrence and
equality for short words is a single numeric compare. Words longer than
10 letters share the same table and are compared byte by byte against
their first occurrence; their offset/length arrays are allocated lazily.
Table capacity is the smallest power of two at least `bytes / 4`, which
provably exceeds the number of distinct words (words of 4+ letters cost at
least 5 bytes each with a separator; words of at most 3 letters have only
18,278 spellings), so probing always terminates. Top-10 selection walks
only the occupied slots and materialises a word string only for candidates
that can still reach the top ten.

## Benchmarks

In-process solve time (best of 15–25 runs, Node 22, this machine; excludes
process start-up). Datasets: the kit practice file (1.37 MB, ~210k words,
20k distinct), generated Zipf text, near-all-distinct text, and long-word
(30–230 letters) text.

| approach | practice 1.37 MB | Zipf 4 MB | distinct 4 MB | long words 4 MB |
| --- | ---: | ---: | ---: | ---: |
| `split` + `Map<string>` | 61.5 ms | 125 ms | 944 ms | — |
| latin1 scan + `Map<string>` | 48.0 ms | 98 ms | 925 ms | — |
| packed-key `Map<number>` | 23.0 ms | 76 ms | 156 ms | — |
| byte-hash table | 10.6 ms | 30.2 ms | 48.9 ms | 16.1 ms |
| **packed-key hash table (this entry)** | **9.6 ms** | **28.9 ms** | 57.1 ms | 16.9 ms |

The packed-key table wins on the practice-like (Zipf, bounded vocabulary)
distribution the bounty uses; the plain byte-hash table is faster only on
near-all-distinct text. End to end, `node main.ts` on the practice file
takes ~0.16 s wall including Node start-up.

## Correctness

Verified against all four kit examples (including the 1.37 MB practice
case, in both stdin and `/input` → `/output` file mode) and against a
reference implementation on 73 further cases: randomised texts (vocabulary
1–5,000, word lengths 1–40, mixed space/tab/CR/LF separators, optional
trailing newline), ties at 10th place, prefix ties, empty and
separator-only input, a single word, `constructor`-style words, words of
1,500–2,000 letters, the 10/11-letter boundary, and counts above 65,535.
