# मेरा रास्ता (My Way In)

My Way In is a web page for people in India who get a job offer abroad, or a strange call or message, and want to check it before they pay. They speak or paste it in Hindi. The page asks independent websites that can check it, then gives one answer in Hindi, with English underneath if wanted.

For example, an agent asks for ₹80,000 for a warehouse job in Dubai. One site compares the fee with the legal limit in India. Another looks for signs of a job scam in the message. The person sees a warning to stop, the reasons, and what to do next.

The page is an entry for the Open Agentic Web Challenge. The websites it asks are "agentic" sites: they publish functions that another site's AI agents can call from the browser.

## Try the example

You need Node.js and a copy of the challenge repository, which contains the local server and the build script. In the commands below, replace `KIT` with the path to its `skills/agentify-website` folder.

```
node KIT/scripts/serve_site.mjs . --port 8137
```

Open `http://localhost:8137/` and choose "See an example first". It needs no AI key, because the AI's part was written beforehand. The other sites are asked live.

To ask your own question, open the AI settings on the page and connect a provider. The key stays in your browser and goes only to that provider.

## How a question is handled

1. The page hides phone numbers, email addresses, UPI IDs and common ID numbers in the message. It finds them by their format. It does not hide names.
2. The `guide` agent picks up to three sites and works out what each one needs. If a fact is missing, it asks the person.
3. The page shows the name of each site and the exact data it would receive. The person can untick a site or refuse them all.
4. The page contacts the allowed sites. `guide` is told whether each site answered. It does not see the answers.
5. The `reader` agent reads the answers and writes them in Hindi. It has no way to contact a site.

Splitting the work this way limits what a hostile answer can do: the agent that reads it cannot send anything.

## Checks made by code

These rules are in `js/case.js`, `js/helpers.js` and `js/words.js`. They apply whatever the AI writes.

- Permission covers one exact request and can be used once.
- The warning at the top comes from the sites' own verdicts, and the strongest warning is shown. If a site finds no signs of fraud, the page says "not proven".
- Each reason or step must quote the site it came from. The page refuses a quote or a number that is not in that site's answer.
- The page runs only the functions that other sites mark as reads.

## Limits

- The Hindi is written by an AI model. Code checks its numbers and quotes, but cannot check the whole meaning.
- The page depends on other people's sites. If one does not answer, the page says so.
- You can add a site that is not on the list. Nobody here has checked such a site, and `guide` reads its descriptions of its own functions. The permission card says that it is unchecked.
- The agents have been tested with scripted replies. They have not yet been tested with a real AI model.

## Change and test it

`my_way_in.hocon` holds the agents' instructions. Build after editing it, then run the tests.

```
node KIT/scripts/build_network.mjs my_way_in.hocon --manifest agent-manifest.json
node --test "tests/*.test.mjs"
```

## Credits and licences

The sites listed in `data/helpers.js` belong to their own makers and are not affiliated with this page. They were chosen from the challenge's public list of agentic websites.

`runtime/` is the challenge's browser runtime, unchanged, under the Apache License 2.0 (see `licenses/`). The typeface is Anek Devanagari, under the SIL Open Font License (see `fonts/OFL.txt`).
