# Word Hunt

**Play now: <https://iamyvj.github.io/wordhunt/>**

A quiet, typographic word-finding game. Trace letters through neighbouring tiles
of a shared grid to spell words — longer words score far more. Play solo, or host
a room and race friends **peer to peer** (WebRTC via PeerJS). It is a purely static
site (vanilla ES modules, no build step) made for GitHub Pages, installable as a PWA.

## Play

Drag across neighbouring tiles (diagonals included, each tile once per word), or
just type and press Enter. `Qu` is one tile. Scoring: 3–4 letters = 1, 5 = 2,
6 = 3, 7 = 5, 8+ = 11.

| Mode | Solo | Multi | Rule |
| --- | :-: | :-: | --- |
| Classic | ✓ | ✓ | 4×4, 3 minutes |
| Unique | | ✓ | Words found by 2+ players score nothing |
| Longest | ✓ | ✓ | 2 minutes, only your longest word counts |
| Big Board | ✓ | ✓ | 5×5, 4 minutes, words of 4+ letters |
| Co-op | | ✓ | One shared list, one team score |
| Sprint | ✓ | | 60 s; each word adds `length − 2` seconds |
| Zen | ✓ | | No clock; reveal everything you missed |
| Daily | ✓ | | One seeded board per day, one attempt |

Multiplayer is host-authoritative: the host's tab generates the board, re-validates
every submitted word against the dictionary and the board, and computes results.
Players reconnect to the same seat automatically if their connection drops.

## Dictionary

`data/words.txt` is generated from the SCOWL word list used by the
[localfishbowl](https://github.com/IamYVJ/localfishbowl) repo (`server/words.txt`),
filtered to 3–16 letter a–z words and front-coded (~1 MB, ~350 KB gzipped on Pages).

```bash
node scripts/build-dict.mjs path/to/localfishbowl/server/words.txt
```

SCOWL is © Kevin Atkinson and contributors; see <http://wordlist.aspell.net/>.

Signaling uses PeerJS's free public broker only to set up connections; to self-host,
edit `PEER_BROKER` in `js/config.js`.
