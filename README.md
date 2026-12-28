# मेरा रास्ता · My Way In

Bring a job offer or a strange message, spoken or pasted in Hindi. My Way In picks independent agentic sites that can check it, shows exactly what each would receive, asks them only after you agree, and gives one answer in simple Hindi.

## How it works

| Part | What it does |
| --- | --- |
| `guide` agent | Understands the person, chooses sites, asks for a missing fact. It can contact sites after permission, but gets only a status back, never a listed site's words. |
| `reader` agent | Reads what the sites answered and writes it in Hindi. It cannot contact anyone. |
| Code (`js/case.js`) | Keeps the rules the AI is not trusted with. |

What code enforces, with tests:

- No site is contacted without permission for that exact request. A person can untick any site.
- Phone numbers, emails, UPI IDs, PAN, passport and other long ID numbers are hidden before the AI or a site sees the text. Names are not detected.
- The headline warning comes from the sites' own verdicts. The strongest one wins. "No signs found" is shown as "not proven", never as safe.
- Every point carries an exact quote from a site. A number that is not in the source is refused.
- Only functions marked as reads are run on other sites.

A site the person adds is unchecked: the guide does see that site's function descriptions, and the permission card says it is unchecked.

## Run it

`KIT` is `skills/agentify-website` in the challenge repository.

```
node KIT/scripts/serve_site.mjs . --port 8137
node KIT/scripts/build_network.mjs my_way_in.hocon --manifest agent-manifest.json
node --test "tests/*.test.mjs"
```

The example on the page needs no AI key. Its AI lines are written beforehand, and the sites are asked live.

## Whose work is what

The helper sites in `data/helpers.js` belong to their own makers. They come from the public Agentic Websites list and are not affiliated with this page. `runtime/` is the challenge's browser runtime, unchanged, under the Apache License 2.0 (`licenses/`). The Anek Devanagari font (`fonts/anek-*-wide.woff2` is its widest, heaviest cut) is under the SIL Open Font License (`fonts/OFL.txt`).
