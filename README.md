# मेरा रास्ता (My Way In)

My Way In is a web page for people in India who get a job offer abroad, or a strange call or message, and want to check it before they pay. They speak, type or paste it in Hindi or English. The page asks independent websites that can check it, then gives one answer in Hindi, with English underneath if wanted.

For example, an agent asks for ₹80,000 for a warehouse job in Dubai. One site compares the fee with the legal limit in India. Another looks for signs of a job scam in the message. The person sees a warning to stop, the reasons, and what to do next.

The page is an entry for the Open Agentic Web Challenge. The websites it asks are "agentic" sites: they publish functions that another site's AI agents can call from the browser.

## Try the example

You need Node.js 22 or newer. There is nothing to install.

```
npm start
```

Open `http://localhost:8137/` and choose "See an example first". It needs no AI key, because the AI's part was written beforehand. The other sites are asked live.

## The AI key

Visitors do not need a key. When the server has a Groq key, the page says that it is using the developer's key, and the server adds that key to each AI call. The browser never receives it.

To run it with your own key, copy `.env.example` to `.env`, put the key in it and start again. Git ignores `.env`, and the server refuses to serve it.

A visitor can use their own key instead, in the AI settings on the page. It goes from their browser straight to their AI provider. The page keeps it for that tab only and it is gone when the tab closes. If the browser reopens a closed tab, it may bring the key back, so on a shared computer press "Remove my key now".

### Groq's free limits

On 28 December 2026, Groq's free plan allowed 10 calls a minute, 100 calls a day, 8,000 tokens a minute and 200,000 tokens a day for each model. Everyone who visits the site shares these.

- A question takes about three AI calls and 7,000 to 10,000 tokens. If the page has to ask something back, it takes about six calls. The page does the steps that need no decision itself.
- The server knows three models. When one is busy or fails, it tries the next.
- When all are busy for a short time, the page says so, waits and tries again.
- Speech uses Groq's Whisper models, which have their own limit of 100 recordings a day each. The server allows 190 a day, and 15 in 10 minutes for one visitor.
- One visitor can make 30 calls in 10 minutes. The whole site can make 290 a day. `AI_CALLS_PER_VISITOR` and `AI_CALLS_PER_DAY` change this.

This is enough for roughly 60 questions a day. The example uses no AI, so it works even when the allowance is used up.

### Host it on Render

In Render, choose New, then Blueprint, and pick this repository. Render reads `render.yaml` and asks for `GROQ_API_KEY`. A free Render service sleeps when nobody uses it, so the first visit after a quiet time is slow.

## How a question is handled

1. The page hides phone numbers, email addresses, UPI IDs and common ID numbers in the message. It finds them by their format. It does not hide names. A voice recording goes to Groq as it is, to be turned into text, and the details are hidden after that. The page says this while it listens.
2. The `guide` agent picks up to three sites and works out what each one needs. If a fact is missing, it asks the person.
3. The page shows the name of each site and the exact data it would receive. The person can untick a site or refuse them all.
4. The page contacts the allowed sites. `guide` is told whether each site answered. It does not see the answers.
5. The `reader` agent reads the answers and writes them in Hindi. It has no way to contact a site.

Splitting the work this way limits what a hostile answer can do: the agent that reads it cannot send anything.

## What other sites can use

Any agentic site can call two functions here, through `bridge/action-bridge.html`. Both only read, use no AI and need no key.

- `find_helpers` lists checked sites for one kind of errand, with what each does and the inputs it needs.
- `hide_private_details` hides private details in a message written in Hindi or English: phone numbers, Aadhaar, PAN, passport and bank account numbers, UPI IDs, emails, OTPs. It keeps amounts, dates and links. It works in the visitor's browser, so the message does not reach this site's server.

Another site's agents run on their own visitor's model and key, as the challenge describes. This site's AI key works only for its own page.

## Checks made by code

These rules are in `js/case.js`, `js/helpers.js` and `js/words.js`. They apply whatever the AI writes.

- Code reads amounts written in Hindi words, such as डेढ़ लाख. A fee that the person did not say is never sent. The AI gets one chance to correct it, then the page asks the person.
- Permission covers one exact request and can be used once.
- The warning at the top comes from the sites' own verdicts, and the strongest warning is shown. If a site finds no signs of fraud, the page says "not proven".
- The page adds a warning of its own in three cases (`js/own-advice.js`): a fake police call, a message that asks for money when the site found no signs of fraud, and a job in a country the fee check does not cover. Each uses fixed words, quotes a Government of India source, and is marked as the page's own.
- No line may tell or allow the person to pay, or say whether an agent is registered.
- Each reason or step must quote the site it came from. The page refuses a quote or a number that is not in that site's answer. It leaves out a line that fails a check, and shows the rest if at least two lines pass.
- The page runs only the functions that other sites mark as reads.

## Limits

- The Hindi is written by an AI model. Code checks its numbers and quotes, but cannot check the whole meaning.
- The page depends on other people's sites. If one cannot be reached, the page tries once more. If it still does not answer, the page says so, and for the fee check it shows India's limit.
- You can add a site that is not on the list. Nobody here has checked such a site, and `guide` reads its descriptions of its own functions. The permission card says that it is unchecked.
- The agents were tried with Groq's models on a small set of messages: job offers in Hindi, Hinglish and English, a fake police call, money already paid, and a message that told the AI to call the job safe. That is not a measure of how often they are right.

## Change and test it

`my_way_in.hocon` holds the agents' instructions. Building needs a copy of the challenge repository. Replace `KIT` with the path to its `skills/agentify-website` folder.

```
node KIT/scripts/build_network.mjs my_way_in.hocon --manifest agent-manifest.json
npm test
```

## Credits and licences

The sites listed in `data/helpers.js` belong to their own makers and are not affiliated with this page. They were chosen from the challenge's public list of agentic websites.

`runtime/` is the challenge's browser runtime, unchanged, under the Apache License 2.0 (see `licenses/`). The typeface is Anek Devanagari, under the SIL Open Font License (see `fonts/OFL.txt`).
