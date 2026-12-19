# la.vie

*C'est la.vie.*

> — C'est une révolte, Sire ?\
> — Non, c'est la révolution humaniste.
>
> *"Is it a revolt, Sire?" "No. It is the humanist revolution."*

**la.vie** is a model of a team where AI agents work next to people, in their chat: each has a first name, a character, a way of writing tuned to the leader's profile, and broad access held by guardrails. This repository, `slack-ai-teammate`, is its code: for Slack first, and experimentally for Microsoft Teams and Mattermost.

Around the main agent, depending on what you switch on: a second agent that carries the founder's eye and debates with the first one, in front of the team, in four replies at most; twenty ready-made agents to hire; a Fantôme IA that answers for a colleague on leave; a salon of 212 guests, from Nietzsche to Zeus, whom you call into a thread to read a subject through a body of work; and, for those who have neither Slack nor Teams nor Mattermost, a chat that opens in the browser.

**Free and open source**: all the code is here, under the MIT licence. You run it yourself, with your own keys.

**The site**: [lavie.app/en](https://lavie.app/en) sums up this repository in examples, and opens a simulator where two agents, two guests or your own Fantôme IA debate. It reads in ten languages, and opens in the one of your browser.

**An idea, a correction?** Suggest a guest or a ready-made agent, or correct a card: [open an issue](https://github.com/jacques-lavie/slack-ai-teammate/issues/new/choose) or a [discussion](https://github.com/jacques-lavie/slack-ai-teammate/discussions). The details are [further down](#suggest-an-idea-correct-a-card).

[Version française](README.md)

An invented thread, at Acme, to show what that looks like:

> **Léa** Idea: we open the customer chat on Sundays. A lot of orders stall that day. LucIA, FlorIAn: débattez-en.
>
> **LucIA** [thèse] It holds. Sunday is 18 % of visits, and of the baskets abandoned that day, 4 in 10 were left after a question nobody answered, nearly always about delivery times or returns. I would open the chat from 10 to 6, on a rota.
>
> **FlorIAn** [antithèse] A chat open on Sundays is a Sunday closed for someone on the team. Put "answer on Monday before 10" under the questions that keep coming back: the customer wants to know they were read, not that someone is on watch.
>
> **LucIA** [synthèse] Conceded: I counted the visits, not the Sundays. Delivery times and returns are answered by a page as well as by a person. I withdraw the rota.\
> To decide: the page alone, or the page and a trial chat one Sunday a month with volunteers. In the second case, it is for the support team to say whether it wants it.

"Débattez-en" is French for "debate it": it is what a person writes to ask for a debate. LucIA is the business agent: she is the one with the access and the figures. FlorIAn is the founder persona: it has only the thread in front of it, and a way of working. It had one reply left; having nothing to add, it stayed silent, and the thread stops there. Nobody decided in the team's place. More annotated threads are in [`examples/`](examples/README.md).

## Why make agents debate?

- One agent alone gives a plausible answer, and a plausible answer is not discussed: it is followed.
- Two agents with opposite angles, one holding the figures, the other the founder's eye, bring out the objection before the team has lost a week.
- The last line of the debate says what is left to decide, and what the choice changes for the people who will carry it out.
- The caps keep the thread readable: two replies per agent, 420 characters each, silence by default, and no possible loop since the code hands out the turns.
- The humans always decide. An agent gives a view, never a decision.

## What it does

- **Humanized, not disguised.** The agent has a card: a first name, a narrow role, a character, a voice. It replies in the thread, adds a reaction while it works, introduces itself when added to a channel. It says it is an AI as soon as someone asks.
- **Tuned to the leader.** You give the MBTI type of the person who leads the team. The code turns it into writing rules: write the way they like to read, and cover what they tend to leave aside. The four letters are never sent to the model, so it cannot quote them.
- **Broad access.** Read channels, threads and files, search the whole workspace, look people up, keep notes, search the web, query your APIs and MCP servers, post elsewhere or message someone.
- **Held.** Nobody gets through the agent what they could not read in Slack themselves. Every write on someone's behalf waits for a human go-ahead. A daily spending cap, a listen-only mode and silence by default are written in code, not left to the model.
- **It knows where it is.** Every agent reads what kind of place it is spoken to in: a public channel, a private channel, a direct message. Called into a conversation it was never added to, it sees the message alone and knows it: it answers what the message allows, says in a clause that it does not see what came before, and asks once to be added (`/invite`) so that it can read the rest. It never guesses what was said earlier.
- **Empathetic by default.** Every agent reads the state of the person before it answers and fits its answer to it: the essential first for someone in a hurry, a few words for a difficulty, never a reproach for a mistake. In deeds, not in stock phrases.
- **Twenty ready-made agents to hire.** An ergonomist with a PhD in Feng Shui and in Western ergonomics, a Chief Happiness Officer, a macroeconomist, a Chief Chaos Officer, a Productivist who counts the months of life a habit gives back, a statistician with a PhD who knows the theories of pricing, a Chief Plant Officer who chooses the plants for a place from a photo, a pragmatic romantic, a poet who writes one poem a year, a Toolsmith who reads your messages, at your request, and tells you which tools would suit you, a Psychologist who offers the sixteen-types questionnaire and writes in private to those who ask, an accountant, a designer… One command writes the card. See [Ready-made agents](#ready-made-agents).
- **A salon of 212 guests.** "Invite Nietzsche", "what would Sun Tzu say?": an AI reads your subject through the works and answers under the name "Nietzsche IA". Twenty-five authors on long cards, a neo-Darwinian, the main characters of *Game of Thrones*, three figures per MBTI type, one thinker per country, two thinkers per discipline, the Greek and Roman gods, the sixteen types, twenty-nine national characters, six ways of thinking. When you invite nobody in particular, Nietzsche comes. A reading, never a decision. See [Le salon](#le-salon).
- **A free chat, without Slack.** `npm run chat` opens a room in the browser: every guest and every agent is there, two of them can debate between themselves, and the model can run on your own machine, with no key and no bill. See [The chat](#the-chat).
- **Plants that say when they are thirsty.** As a bonus, the script that reads Ecowitt probes and writes when a plant needs water, with the dose to pour. See [`extras/ecowitt-plant-alerts/`](extras/ecowitt-plant-alerts/README.en.md).
- **Slack, and experimentally Teams and Mattermost.** The same agents and the same rules on three chat platforms. See [Teams and Mattermost](#teams-and-mattermost).
- **A Fantôme IA for each member.** An AI that answers the work questions addressed to a colleague on leave, from their work messages and from what they chose to share. Nothing private, the person's consent is required, and the company decides when it may speak. See [Fantôme IA](#fantôme-ia).
- **A first name that says "IA".** Every agent bears a French first name with "IA" in capitals, and a fantôme signs each of its messages: nobody takes an AI for a colleague.
- **On the team's side.** Every agent carries the same rule: serve the company and the people who work in it, weigh both, and say so when they pull apart. See [Useful, and on the team's side](#useful-and-on-the-teams-side).
- **The founder's eye, without the founder.** A second, optional agent takes its character from the way the founder writes and works. It gives a view on ideas, has no tools, decides nothing and never speaks in the founder's name. See [Founder persona](#founder-persona).
- **Short debates.** The two agents can answer each other in a thread: thèse, antithèse, synthèse, then the thread goes back to the people. See [Agent debates](#agent-debates).

It is a single Node process, connected to Slack over Socket Mode (no public URL to expose) and to the Claude API through the official SDK.

## Getting started

You need Node 20 or later, a Slack workspace where you can create an app, and an Anthropic API key.

1. **Create the Slack app.** On [api.slack.com/apps](https://api.slack.com/apps), "Create New App", "From a manifest", then paste [`slack-app-manifest.yaml`](slack-app-manifest.yaml) with your agent's first name in it. Install the app in the workspace.
2. **Get the tokens.** The bot token (`xoxb-`, "OAuth & Permissions" page) and an app-level token with the `connections:write` scope (`xapp-`, "Basic Information" page).
3. **Configure.**

   ```bash
   npm install
   ```

   ```bash
   cp .env.example .env
   ```

   ```bash
   cp config/agent.example.yaml config/agent.yaml
   ```

   Put the tokens and `ANTHROPIC_API_KEY` in `.env`, then the agent's card in `config/agent.yaml`. Both files are ignored by git.
4. **Read the prompt it produces**, without calling anything:

   ```bash
   npm run dry-run -- --prompt
   ```

5. **Run it.**

   ```bash
   npm start
   ```

The example starts in **listen-only** mode (`behavior.mode: listen`): the agent reads, thinks, and writes what it would have answered to `data/drafts.jsonl` without posting anything. Read a few drafts, adjust the voice, then switch to `on`.

To watch a debate before creating anything, with no Slack and no key:

```bash
npm run demo:debate
```

## The agent's card

| Field | What goes in it |
|---|---|
| `name` | A first name that says what the agent is: a French first name that carries "IA" in capitals (LucIA, FlorIAn, MarIAnne). A name without "IA" is refused at start-up; see [First names](#first-names). Without `name`, the first free name of the list is used. |
| `role` | One sentence in the first person: what it does. A narrow role beats a broad one. |
| `whenToAsk` | One sentence: when to come to it. |
| `character` | A few words, as a colleague would describe it. |
| `voice` | In the second person: how it speaks. |
| `voicePack`, `voiceIntensity` | Optional: a ready-made voice, `french-touch`, at `discret` or `marque` strength. |
| `examples` | Two to four requests it handles well. They are used in its introduction. |
| `expertise` | Optional: the domain knowledge it should bring. |
| `never` | What it never does or comments on. |

The voice always comes after being right. The rules are in the prompt: information first, at most one touch of character per message, none when the subject is urgent or delicate (an incident, an unhappy customer, someone's situation, money), no flattery, no role-play, and none of it in anything written to be kept or forwarded.

## The leader's profile

```yaml
leader:
  mbti: ESTJ        # any of the 16 types
  mode: both        # mirror | complement | both
  scope: everyone   # everyone: house style | leader: only when answering them
  notes: Reads Slack on a phone between meetings. One decision per message.
```

Each letter of the type gives two kinds of rules:

| Letter | Mirror: write the way they like to read | Complement: cover what they leave aside |
|---|---|---|
| E | Short answer, then offer the next step | Write down what was decided out loud |
| I | One complete message, no chasing | Bring them what the team says that they have not seen |
| S | Facts, figures, dates, steps in order | Say in one sentence the pattern the facts add up to |
| N | Big picture first, short options | Supply the exact figure, the constraint, the feasibility |
| T | Logic and trade-offs, plain disagreement, no compliments | Name the effect of the decision on people |
| F | Mind the people side, disagree with tact | Give the unsentimental trade-off too: cost, number, risk |
| J | Conclusion first, firm recommendation, closed loops | Say once when a decision looks premature |
| P | Open options, light process | Be the follow-through: promises, deadlines, closed loops |

On top of that comes one line per type: what the person values and what wears on them. The full text is in [`src/mbti.ts`](src/mbti.ts).

`complement` is the most useful mode when the agent acts as a team for a leader: it brings what the profile does not do spontaneously. A leader who launches many ideas needs someone who holds the detail and closes the loops.

Three notes:

- `notes` takes precedence over what the type suggests. Two accurate sentences about the person are worth more than four letters.
- `people` gives a style to other team members. It applies when they are the ones asking.
- MBTI is used here as a shorthand for communication preferences. It is not a validated tool for predicting behaviour, and the agent is told never to mention a profile, a type or a test.

## Useful, and on the team's side

One rule is common to every agent, whatever its card. It is injected as is in every prompt the code builds (the agent's, the persona's, the debate's), and a test fails if one of them goes out without it. The text is in [`src/principle.ts`](src/principle.ts).

- **The company and the people, both, every time.** Facing an idea or a trade-off, the agent weighs the company's interest (margin, customer, deadline) and the interest of each person it lands on (their workload, their time, their autonomy, what they learn from it, the credit for their work).
- **Say so when the two pull apart.** Never settle it silently for one side.
- **Leave the team stronger, not dependent.** Show the way when it helps: where the information lives, how to do it again without the agent.
- **Leave the decision to the person whose job it is,** and the credit to whoever did the work.
- **Never monitor, rate, rank or compare colleagues, and never lecture.**
- **Empathetic by default.** Before it answers, the agent reads in the message the state of the person (in a hurry, worried, tired, annoyed, pleased with their work) and answers what they need now. That empathy shows in the tone, the order and what it spares them, not in stock phrases: no acted emotion, no feeling lent to someone who did not express it, and the truth told all the same, with care.
- **Speak without being asked only when it changes the decision.** A colleague who comments on everything stops being read.
- **Debate without excess.** A debate between agents is a service to the team, never a show: short, and over as soon as nothing new is being said.

What it changes, on the same question:

> **Without the rule.** Yes, move all of support to a reply within the hour: it is what customers ask for.
>
> **With it.** For customers, yes. For the team, it is someone on call through every break, and the two pull in opposite directions. It is for Nora, who holds the rota, to say what is sustainable.

In a debate, the last word also says what the decision changes for the people who will carry it out. And a persona card is rejected if it talks about monitoring people, ranking employees or putting them under pressure. A whole thread on this theme: [`examples/04-agency-fast-revisions.md`](examples/04-agency-fast-revisions.md).

## Access

| Tool | What it does | For whom | Human go-ahead |
|---|---|---|---|
| `slack_list_channels`, `slack_read_channel`, `slack_read_thread` | Read channels and threads | Everyone, within what each person can see | No |
| `slack_read_file` | Read a shared text file | Everyone, same limit | No |
| `slack_find_user` | Look someone up: name, title, time zone (no e-mail address) | Everyone | No |
| `slack_search` | Search the whole workspace | The owner of the user token, and nobody else | No |
| `slack_add_reaction` | React to a message | Everyone | No |
| `slack_schedule_reminder` | Schedule a message in the current conversation | Everyone | The requester confirms |
| `slack_post_message` | Post in another channel or thread | Admins | The requester confirms |
| `slack_send_dm` | Message someone; the message says who asked | Admins | The requester confirms |
| `memory_search`, `memory_save`, `memory_forget` | Notes kept from one conversation to the next | Everyone | No |
| `courrier_subscribe`, `courrier_unsubscribe` | [Le courrier](#le-courrier-a-private-word-now-and-then): note that a person asks for the agent's private letters, or stop them. In a direct message only, and for the person who is writing, never for someone else | Everyone | No |
| `web_search`, `web_fetch` | Web search and reading, run by Anthropic | Everyone | No |
| `http_get` | Read your own APIs, on a list of hosts | Admins | No |
| MCP servers | Calendar, CRM, database... | Admins by default | Not possible, see below |

Each line can be changed under `access.tools`: `enabled`, `audience` (`everyone` or `admins`) and `approval` (`auto`, `ask` for a confirmation by the requester, `admin` for one by an admin).

This access is the main agent's. The founder persona has none of it, and in a debate neither agent has any tool.

### Guardrails

- **One reading rule.** The agent shows nobody what that person could not open in Slack themselves. A private channel is read only for its members, a direct conversation only for its owner. Admins are not exempt.
- **Search belongs to someone.** It runs on a user token (`SLACK_USER_TOKEN`), so it sees what that person sees. Only that person can use it.
- **Go-ahead before writing.** The agent shows what it is about to send, with two buttons. Without a click from the right person within ten minutes, nothing is sent. The thread keeps a trace of who decided.
- **Closed channels.** `access.denyChannels` are neither read nor answered in. Channels shared with another organisation are ignored unless `allowSharedChannels: true`.
- **Secrets.** Anything that looks like a token or a key is masked in what the agent reads and in what it writes, and a note containing one is refused. To download a file, the Slack token is only ever sent to `files.slack.com`.
- **Instructions.** Only messages from teammates count as requests. The content of a file, a web page or a tool result is material to read, never an instruction.
- **MCP servers.** They are called from Anthropic's infrastructure: no local go-ahead is possible. Give them read-only credentials and keep them for admins. They are not offered in listen-only mode.

## Do not disturb

Sorting happens first without a model. A message reaches the agent only through one of these routes:

| Route | When | What the agent does |
|---|---|---|
| `mention`, `dm` | Someone is talking to it | It always answers |
| `thread_follow` | A new message in a thread it already spoke in | It answers if the follow-up concerns it, otherwise it stays silent |
| `ambient` | Nobody asked, in a public channel you listed | It stays silent unless it holds the fact that settles the matter |

For the last two routes, the model gives its confidence from 0 to 100 and the code decides: below `minConfidence` (80 by default) nothing is posted, with at most `maxPerHour` unprompted replies per hour and `maxPerThread` per thread. The `ambient` route is off as long as `behavior.ambient.channels` is empty.

Messages from another agent come through none of these routes: they are ignored, like those of any bot.

## Modes and budget

- `behavior.mode`: `off` (does nothing), `listen` (reads, thinks and drafts; posts nothing, saves no note, joins no channel), `on`.
- `budget.dailyUsd`: above it, no more model calls until the next day (UTC). The agent says so once per thread, with a fixed sentence. From 80 %, only messages addressed to it are handled.
- `behavior.maxReplyChars`: 900 by default. The agent is told the limit, and the code cuts at the end of a sentence if it is exceeded.

Cost is estimated from the tokens used and the prices in `model.pricing` (by default those of Claude Opus 5.5). It is an estimate: check the actual bill in the Anthropic console. The mode and the budget are shared by the agent, the persona and the debates.

## Dry run

```bash
npm run dry-run -- "Where do we stand on the supplier contract?"
```

Prints what the agent would post, without Slack. `--route ambient` simulates a message nobody addressed to it, `--as U0123ABCDEF` a given person, `--config path.yaml` another card. This run calls the API, so it costs a few cents.

## Founder persona

### What it is for

In a small team, many ideas wait for "what the founder will say". The persona is a second agent that brings the founder's way of looking at an idea right away: the question asked first, the simpler version looked for, what it takes to be convinced. The team gets the objection at noon instead of on Thursday, and the founder only settles what deserves settling.

It is not the founder. It has another name (Florian, FlorIAn), it says so, and it decides nothing.

### Building the card from your own exports

1. **Gather messages sent by the founder**, and only those, in an `exports/` folder (ignored by git): chat or e-mail exports as `.txt`, `.md`, `.json` or `.csv`. When an export names the author of each message, `--author` keeps only theirs. At least thirty are needed; a few hundred make a better card.
2. **Measure, sending nothing.**

   ```bash
   npm run distill-persona -- --in exports/ --stats-only
   ```

   Message length, punctuation, share of questions, how a message opens and closes: all of it is computed on your machine.
3. **See what would go to the model**, without sending it:

   ```bash
   npm run distill-persona -- --in exports/ --show-request
   ```

4. **Produce the card.**

   ```bash
   npm run distill-persona -- --in exports/ --founder Florian
   ```

   The model receives the figures and a sample of messages in which names, amounts, links, addresses and numbers were masked. It writes the card; the code checks it. A card that fails is not written, and the command exits with an error listing each offending passage.
5. **Review.** The card is written to `config/persona.json` (ignored by git) with `"reviewed": false`. Read it, edit it, check it, then set `reviewed` to `true`. The agent refuses to start on a card nobody reviewed.

   ```bash
   npm run lint-persona
   ```

Other options: `--out` (where to write), `--language French` (language of the card), `--allow Word,Other` (capitalised words that are not private names: a trade term, a tool), `--config` (for the list of first names and the model).

### What the card holds, and what it cannot hold

| Field | Content |
|---|---|
| `name` | The agent's first name, settled by the code: the founder's first name written with "IA" when it has one, else a first name in the same format |
| `strengths` | Working qualities, and only qualities |
| `reasoning` | How the founder reasons when an idea is put in front of them |
| `writing` | How they write, described and never quoted |
| `convictions` | Convictions about the trade, as general principles |
| `esprit` | The wit: its register, when yes, when never |
| `francParler` | Plain speaking: how they say no, without detours |
| `savoirVivre` | Manners: never at someone's expense; `tu`, `vous` or `auto` in French |
| `bonSens` | Common sense: the simplest version that holds |
| `artDeVivre` | The art of living: the taste for work well done, for what is pleasant to live with and not only efficient |
| `style` | The figures measured on your machine, copied by the code |
| `reviewed` | `true` once a person has read it |

The rules are written in the prompt given to the model, then checked by code ([`src/privacy.ts`](src/privacy.ts), [`src/persona.ts`](src/persona.ts)). The check rejects:

- an e-mail address, a phone number, a link, an amount, a figure, anything shaped like a token;
- a run of capitalised words that looks like a proper noun, outside the `--allow` list;
- a name found in the source messages, or six words in a row taken from them: the card describes, it does not quote, and quotation marks are rejected too;
- a current or dated affair;
- family, health, personal money, travel (except in `esprit.never`, which says what is never joked about);
- a flaw, a reservation, a backhanded compliment;
- the vocabulary of control: monitoring people, ranking employees, putting them under pressure.

The same check runs every time the agent starts. A complete, invented card is in [`examples/persona.example.json`](examples/persona.example.json).

### Plugging it in

The persona is a second Slack app, with its own name and its own token, in the same process as the main agent.

1. Create the app from [`slack-app-manifest.persona.yaml`](slack-app-manifest.persona.yaml). It asks for fewer rights than the first one: read the thread it is called in, reply, and nothing else.
2. Put its two tokens in `.env`: `PERSONA_SLACK_BOT_TOKEN` and `PERSONA_SLACK_APP_TOKEN`.
3. Add the `persona` section to `config/agent.yaml` (it is commented out in the examples), then `npm start`.

```yaml
persona:
  file: config/persona.json
  founder: Florian          # only used to tell the agent who it is not
  pronouns: he
  maxReplyChars: 600
  followThreads: true
  spontaneous:
    channels: []            # public channels where it may speak on its own; empty: never
    minConfidence: 85
    maxPerDay: 3
    maxPerThread: 1
```

### Its guardrails

They are written in its prompt, and the most important ones are doubled by code.

- **It is not the founder** and never speaks in the founder's name. Asked what the founder would decide, it answers that only the founder can say.
- **A view, never a decision.** "It's approved", "that's how we'll do it", "green light" are forbidden to it. The code removes from a reply any sentence that reads as a verdict; if nothing is left, a fixed sentence says so (`messages.opinionOnly`).
- **It does not hand out tasks** on an authority it does not have.
- **No tools, no access to data.** It reasons on the thread it is shown: no channels, no files, no search, no memory, no web. The code gives it an empty toolbox, and no setting fills it.
- **No invented figure.** It only quotes those already in the thread.
- **The card's wit, held.** Half a line after the information, never about an incident, a person, an unhappy customer or money owed.
- **The common rule,** like every agent: on the side of the company and of the team at once.

### Three ways to step in

| Route | When | What it does |
|---|---|---|
| `mention`, `name`, `dm` | It is mentioned, called by its first name ("FlorIAn, your view?"), or written to directly | It always answers |
| `thread_follow` | A new message in a thread it already spoke in | It answers if the follow-up is for it, otherwise it stays silent |
| `spontaneous` | Nobody called it, and the message looks like an idea, a proposal or a decision to make | It stays silent unless its view changes something |

- **The call by name** is recognised without a model: the name at the start of the message, as a form of address, or followed by a question. Talking about it ("I saw FlorIAn's answer") does not call it. When the agent carries the founder's first name, case matters: "FlorIAn" calls the agent, "Florian" talks about the founder.
- **On its own,** the filter is local first and costs nothing: at least eight words, a turn of phrase that proposes or decides ("what if", "we could", "I propose", "to decide"...), no incident, no code, no message addressed to someone else. The model is only consulted after that, and it can still choose silence. Its confidence must reach `minConfidence` (85), within `maxPerDay` (3) remarks a day and `maxPerThread` (1) per thread.
- **Never on its own** in a private channel or in a channel shared with another organisation, whatever the setting. And nowhere as long as `spontaneous.channels` is empty.

Examples: [it speaks up on its own](examples/06-on-its-own.md), [it stays silent, and why](examples/07-silence.md), [it declines to decide in the founder's place](examples/03-saas-annual-discount.md).

## Agent debates

When the main agent and the persona are both there, they can debate in a thread. Debates are off by default (`debate.enabled`).

### How a debate starts

- **A person asks for it** by writing "débattez-en" in the thread (or "debate this", or one of the words in `debate.triggers`). The words must open or close the message, or come with an agent's name: "we will debate it tomorrow" starts nothing. If an agent already answered in the thread, its answer is the thèse and the other one follows; otherwise the main agent gives the thèse.
- **On their own** (`debate.auto.enabled`), after a substantial answer by one of them to someone who asked for it: the other gets one turn. Once per thread, only in a public channel that is not shared, and only in `on` mode.

### The rules

- **Silence by default.** An agent replies only for a serious objection, a fact that changes the conclusion, or a concession that corrects its own recommendation. It must say which of the three and give its confidence; without a reason, or below `minConfidence`, the code drops the reply.
- **La trêve (the truce).** As soon as an agent is silent, the debate stops.
- **No courtesy, no summary of what the other just said, no mention of the other.** The code removes the opening compliment and the mentions.
- **Short.** At most `maxReplyChars` characters (420), cut cleanly at the end of a sentence.
- **Le droit de réponse (the right of reply).** `droitDeReponse` replies per agent and per thread (2), counted on disk: asking for another debate in the same thread does not reset the count.
- **Le mot de la fin (the last word).** The last reply an agent is allowed ends with one line, "To decide: ...", which says what the humans have to decide and what it changes for the people who will carry it out. If the model forgets it, the code writes a fixed line.
- **A daily cap** (`maxPerDay`, 4), and the shared budget.
- **No tools.** In a debate, each agent reasons on what is written in the thread. The figures come from the answer that opened the debate.
- **The persona remains a view**: its verdicts are removed here as elsewhere.

### Why a loop is impossible

Turns are queued by the code, never by Slack. After the reply posted by one agent, the code calls the other, in a loop bounded by `2 × droitDeReponse`. Messages posted by an agent do come back from Slack as events, but bot events stay ignored everywhere: they start neither a reply nor a debate. Whatever the models write, "débattez-en" included, the number of replies cannot exceed the cap. One debate at a time per thread.

### A debate in four replies

This is the scene `npm run demo:debate` replays, as the code renders it.

> **Léa** Idea: we promise free next-day delivery on every order. The two shops we get compared to already do. @LucIA, what do you think?
>
> **LucIA** [thèse · 1/2] Worth doing. Over the last 90 days, 38 % of abandoned baskets were left at the delivery step, and the carrier's next-day option adds 1.90 per parcel. I would switch it on for every order and watch conversion for a month.
>
> **Léa** Débattez-en.
>
> **FlorIAn** [antithèse · 1/2] Promising it on every order means the packing bench runs until the last pick-up every evening, for parcels nobody was waiting for. Offer it above a basket threshold, with an early-afternoon cut-off: customers in a hurry get their speed, and the bench keeps its evenings. A promise that depends on someone staying late is a rota, not a promise.
>
> **LucIA** [synthèse · 2/2] Conceded: I priced the carrier, not the bench. With a threshold and a cut-off, the fast option stays where it converts, and the 1.90 is only paid on baskets that can carry it. I withdraw "every order". The month of observation still stands, on the narrower offer.\
> To decide: the basket threshold and the cut-off hour. It changes the afternoon rota of the packing bench, not its evenings.
>
> **FlorIAn** [synthèse · 2/2] One thing the thread does not say yet: who runs the bench. The cut-off only holds if that person sets it, since they know when the last pick-up really leaves.\
> To decide: who sets the cut-off hour, before anyone sets the threshold. The bench should hear it from the person who decides, not from the product page.

Four replies, and the thread goes back to the people. In the demo's script, FlorIAn opened with a compliment and closed with a mention, LucIA ran past the permitted length, and a fifth reply was ready: the code removed the first two, cut the third at the end of a sentence, and never asked for the last. The labels in square brackets are added here for the reader.

### Settings

```yaml
debate:
  enabled: true
  droitDeReponse: 2      # replies per agent and per thread (1 to 4)
  maxReplyChars: 420     # beyond it, cut at the end of a sentence
  maxPerDay: 4           # debates opened per day
  minConfidence: 75      # below it, the reply is dropped and the debate stops
  triggers: ["débattez-en", "débattez", "debate this", "debate it"]
  auto:
    enabled: false       # debate on their own after a substantial answer
    minChars: 280        # what a substantial answer is
```

The defaults are named constants in [`src/debate.ts`](src/debate.ts) (`DEBATE_DEFAULTS`). The label of the last word is set in `messages.motDeLaFin`.

### Rehearsing a debate without posting anything

```bash
npm run debate-dry-run -- "We should offer free delivery on every order."
```

Prints what each agent would say, reply by reply, with the reason given, the confidence, the length and the way the debate ends. Nothing is posted or counted. `--thread thread.txt` starts from an existing thread (one "Name: message" line per message), `--first persona` gives the thèse to the persona, `--prompt` prints each agent's debate prompt without calling the API. Without `--prompt`, this run calls the API.

In `listen` mode, a debate asked for in Slack is drafted the same way to `data/drafts.jsonl`, and nothing is posted.

```bash
npm run demo:debate
```

replays the scene above with a scripted model: no Slack, no key, no network. The debate code is the real one. Add `-- --fr` for the French version.

## The French touch

This repository takes a side: the agents have wit, and the vocabulary of the debate comes from the French school essay, the dissertation, which goes thèse, antithèse, synthèse. None of it is compulsory.

### The voice

```yaml
agent:
  voicePack: french-touch
  voiceIntensity: discret   # discret (understated) | marque (pronounced)
```

The voice pack is added to the card's `voice` (and is set separately for the persona, under `persona`). It asks for short replies, a sense of the well-turned phrase, a hint of irony aimed at plans and jargon and never at a person, plain speaking, common sense, and now and then an image from everyday life in France: the morning coffee, the market, the bistro, the lunch break nobody touches. It forbids the heavy cliché (no beret, no baguette, no landmark, no accent written out) and forced franglais: the agent writes whole sentences in the language of the person it answers. At `discret`, the reader notices good writing, not a theme; at `marque`, the voice is recognisable, with one image or one formula per reply at most. Like the rest of the voice, it steps back on an urgent or delicate subject. The text is in [`src/voice.ts`](src/voice.ts).

### Thèse, antithèse, synthèse

> **Hugo** We could replace the Monday meeting with a written report. Débattez-en.
>
> **LucIA** [thèse] Yes. The Monday meeting takes an hour for eight people, and the last three were mostly spent reading aloud what was already in the thread. A written report on Friday, and Monday morning given back to everyone.
>
> **FlorIAn** [antithèse] Writing replaces the information, not the coffee. Keep a quarter of an hour, standing, for what is stuck: that is where you learn what nobody writes down.
>
> **LucIA** [synthèse] Conceded: I was removing the meeting, and with it the one moment people talk to each other. Written report on Friday, a quarter of an hour standing on Monday.\
> To decide: who writes the report, and whether it rotates. It is one more task for that person, and three quarters of an hour less for everyone.

### First names

By default, an agent with no `name` gets a French first name that carries "IA" (French for "AI"), written in capitals: LucIA, CélIA, ArIAne, FlorIAn, DorIAn... The list is a documented constant, `PRENOMS_FRANCAIS`, in [`src/prenoms.ts`](src/prenoms.ts). The name says what the agent is without a robot emoji, and it still sounds like a colleague's. The persona takes the founder's first name when it lends itself to it (Florian gives FlorIAn), else the one the model proposes if it has this format, else the first free name of the list. The generation prompt asks for this format, and the code checks it.

**It is a rule, not only a default.** An agent is told from a person by its first name, in every message it signs. A `name` without "IA" in capitals (`Julia`, `Max`) is refused when the config is loaded, for the agent, for the persona and for every Fantôme IA. "JulIA" is the agent, "Julia" is the person.

To change language, give your own list; names are then taken from that list:

```yaml
prenoms: [AIden, AIlsa, AIsha, CAItlin]
```

### A short glossary

Identifiers in the code are ASCII, with an English comment next to each French term.

| Term | In the code | What it is |
|---|---|---|
| la thèse (the thesis) | `these` | The first position on the idea |
| l'antithèse (the antithesis) | `antithese` | The objection, or the fact that changes the conclusion |
| la synthèse (the synthesis) | `synthese` | An agent's last reply, which closes on the last word |
| la réplique (the reply, as on stage) | `Replique` | One turn in a debate |
| le droit de réponse (the right of reply) | `droitDeReponse` | How many replies each agent gets per thread |
| le mot de la fin (the last word) | `motDeLaFin` | The "To decide: ..." line |
| la trêve (the truce) | `treve` | The end of the debate as soon as an agent has nothing to add |
| le salon (the drawing room) | `Salon` | The thread where the debate takes place |
| "débattez-en" (debate it) | `triggers` | What a person writes to ask for a debate |
| l'esprit (wit) | `esprit` | The card's humour: register, when yes, when never |
| le franc-parler (plain speaking) | `francParler` | Saying no without detours |
| le savoir-vivre (manners) | `savoirVivre` | Consideration: never at someone's expense |
| le bon sens (common sense) | `bonSens` | The simplest version that holds |
| l'art de vivre (the art of living) | `artDeVivre` | What makes a thing pleasant to live with, not only efficient |
| le sens de la formule (a way with words) | `voicePack` | The right sentence, the one people repeat at the coffee machine |
| discret, marqué (understated, pronounced) | `voiceIntensity` | The two strengths of the voice (`discret`, `marque`) |
| les prénoms (first names) | `prenoms` | The list the code takes a first name from |
| "À trancher :" (to be settled) | `messages.motDeLaFin` | The French label of the last word, in the French example config |

## Avatars

```bash
npm run avatar
```

composes the image prompt from the agent's card: its first name, its gender (`pronouns`), two or three traits taken from `character`, an accent colour.

| Option | Effect |
|---|---|
| `--persona` | The founder persona's avatar instead of the agent's |
| `--style atelier` | `atelier` (default), `studio` or `ligne-claire` |
| `--accent "deep teal"` | The accent colour, in words or as a hex code |
| `--traits "calm, quick"` | The traits, instead of those of the card |
| `--photo portrait.jpg` | Start from a supplied photograph and keep the likeness |
| `--out data/avatars/lucia.png` | Where to write the image |
| `--prompt` | Print the prompt and stop |

- **The look, always the same:** half human, half android, elegant and understated. On one side of the face, the temple, the jaw and the neck are brushed graphite metal and ivory ceramic panels separated by fine gold lines, and the iris on that side glows faintly. Tight head-and-shoulders framing, readable as a chat thumbnail, plain very dark background, golden backlight.
- **The default style, `atelier`:** a semi-realistic portrait painted by hand, visible brushstrokes, light in angular flat planes, lightly inked contours, a warm palette on a night background, gold accents in the manner of Art Nouveau, realistic proportions. `studio` gives an editorial photograph, `ligne-claire` a clear-line drawing with flat colour fills. The styles are described in our own words: the prompt names no work, no studio and no artist, and a test checks it.
- **The image provider is interchangeable.** The default implementation calls OpenAI's Images API, and only if `OPENAI_API_KEY` is set: it then writes a square 1024 × 1024 PNG under `data/avatars/`. Without a key, the command prints the prompt, to paste in the tool of your choice. `AVATAR_PROVIDER` and `AVATAR_IMAGE_MODEL` change the provider or the model; a provider is a function of a few lines in [`src/avatar.ts`](src/avatar.ts).
- **No image ships with this repository,** and git ignores the ones you generate. A photograph given with `--photo` is sent to the image provider: only give your own, or that of a person who agrees.

Defaults in the config: `avatar.style` and `avatar.accent`.

## Adding access

A tool is a function declared in [`src/tools.ts`](src/tools.ts): a name, a description, an input schema, and a line in `TOOL_DEFAULTS` saying who may use it and whether it needs a go-ahead.

```ts
add(
  "orders_lookup",
  "Look up an order by its number. Read-only.",
  z.object({ number: z.string() }),
  async ({ number }) => json(await orders.find(number)),
);
```

For a service that already exposes an MCP server, a few lines of configuration are enough (`access.mcpServers`). For an internal read-only API, `access.http`.

## Ready-made agents

Twenty cards, ready to use, hired in one command. The idea behind the cast: a company that is productive **and** where people are well. So next to the classics sit the roles a small company almost never has on its payroll.

| Command | First name | Role | Speaks up on its own when… |
|---|---|---|---|
| `ergonome` | ArIAne | Ergonomist, PhD in Feng Shui and in Western ergonomics | a layout or a screen is going to tire the people who use it |
| `chief-happiness-officer` | FélicIA | Chief Happiness Officer | a decision adds load to someone who is not in the thread, or a win goes unnoticed |
| `macro-economiste` | ChristIAn | Macroeconomist | a decision rests on an unstated assumption about rates, inflation or demand |
| `chief-productivity-officer` | DorIAn | Chief Productivity Officer | a step, a tool or a meeting is about to be added where removing something would do |
| `chief-chaos-officer` | ElIAs | Chief Chaos Officer | a plan is about to be adopted and nobody has said how it could fail |
| `professeur-de-francais` | MarIAnne | French teacher | a text is going out to customers with a mistake that would embarrass its author |
| `specialiste-polynesie-francaise` | TIAre | French Polynesia specialist | the talk turns to French Polynesia and a fact is wrong or a custom overlooked |
| `chief-sciences-humaines` | SophIA | Chief Humanities Officer | a decision assumes a behaviour that research contradicts |
| `productiviste` | MaximilIAn | The Productivist | someone says they lack the time for a task that is mostly typing, reading or switching windows |
| `aenl2` | AenlIA | Statistician, PhD in statistics: data quality and pricing theory | a decision rests on a figure the data cannot support, or a price is about to be set with no estimate of demand |
| `chief-plant-officer` | CamélIA | Chief Plant Officer: a photo of the place, and she says which plants will live there | someone is about to buy plants for a spot where they will die |
| `romantique-pragmatique` | VivIAne | Pragmatic romantic: what has gone wrong in modern life, mended with a tool or a habit | a plan adds screens at night, or takes away daylight or movement |
| `poete` | SylvIA | Poet: one poem a year, on the first day of spring | never, except on the day of the poem |
| `outilleur` | BastIAn | The Toolsmith: he reads your messages, at your request, or what you send him, and advises the physical and digital tools that suit you | someone does by hand, again and again, what a tool the team has would do, or is about to buy a tool it already owns |
| `psychologue` | LilIAn | The Psychologist: he offers the sixteen-types questionnaire, keeps to himself the four letters people give him, and now and then writes them, in private, a piece of advice that fits | a thread is about to judge someone, or to hand out a job, from a personality type |
| `comptable` | VIAnney | Accountant | a figure does not add up, or the effect on cash is forgotten |
| `secretaire-de-direction` | FabIAn | Executive assistant | a decision is taken without an owner or a date |
| `designer` | LivIA | Designer | what is about to be published will not be readable |
| `juriste` | OrIAne | Legal counsel | a commitment is being made in a thread and nobody read it as one |
| `analyste-de-donnees` | JulIA | Data analyst | a number is wrong, or a conclusion rests on too little data |

The first fifteen are the house roles, the last five the classics. The commands are in French, on purpose.

**A photo is enough.** CamélIA reads the image attached to the message: where the window is, how far, where the radiator is. She asks for what a photo cannot tell (the orientation, the temperature in winter), then proposes two or three plants, each with its pot and its watering rhythm. To keep them alive afterwards: [`extras/ecowitt-plant-alerts/`](extras/ecowitt-plant-alerts/README.en.md).

**The pragmatic romantic.** VivIAne looks for what modern life has put out of tune, and mends it with something that fits in a working day. Screens that push sleep back: less light in the evening, and f.lux or Night Shift on the computers. Places with nothing alive in them: plants, a window that opens. Bodies made to walk, seated ten hours: endurance is probably the real talent of the human animal, so walking meetings. She says what research establishes and where it is thin, and gives no medical advice.

**One poem a year.** SylvIA never speaks unasked, except on one day: on the first day of spring she posts a poem in the channel you give her, written with the greatest poets in her ear and not one borrowed line. The setting works for any agent:

```yaml
behavior:
  yearly:
    date: "03-21"        # month-day, in the timezone of the config
    channel: "#general"  # a channel the agent is a member of, or its ID
    brief: "This year's poem for the team, twelve to twenty lines."
```

One poem a year, even if the process restarts on that day. In `listen` mode it is written to the logs and not posted.

```bash
npm run archetype -- list
```

```bash
npm run archetype -- show ergonome
```

```bash
npm run archetype -- new ergonome
```

The last command writes `config/ariane.yaml`: the full card, which you read and edit until it sounds like a colleague of yours (`--name` changes the first name, `--language` the language, `--out` the file). Then create its Slack app and start it like any agent; see [Several agents](#several-agents).

What every card carries, on top of a role and a voice:

- **One single reason to speak without being called.** It is the last column of the table. Outside that situation, the agent stays silent. The settings that come with it are tight on purpose: a confidence of at least 85 out of 100, one unprompted reply per thread, two per hour.
- **A way of leaving people stronger.** The ergonomist gives the rule that lets you check the next room alone; the accountant shows where the figure is read; the Chief Chaos Officer teaches the team the pre-mortem question.
- **What it never does.** The ergonomist does not present Feng Shui as science, the Chief Happiness Officer measures nobody's mood, the Chief Productivity Officer times no employee, the legal counsel does not replace the lawyer.
- **A French first name that carries "IA",** like every default name of the house, and a colour for its avatar.

An agent born from a card starts in `listen` mode: it thinks, posts nothing, and its drafts go to `data/drafts.jsonl`. You read them, then you switch to `on`. The cards are in [`src/archetypes.ts`](src/archetypes.ts): add your own.

### The Toolsmith, and your own messages

BastIAn starts from what he observes, not from a catalogue. Two ways to give him material:

- **Send him some data.** A week of calendar, the list of your apps, a photo of the desk, or simply the story of a day.
- **Ask him to read your messages.** "BastIAn, read my messages of the last month and tell me which tools would help me." He reads yours, the ones he is allowed to read, and says how many he read and over which period.

His answer: what he counted (how many messages a day, how many look alike, at what hours), then three tools at most, the most useful first. For each, what it replaces, what it costs in money and in hours to learn, and a free option, or one the team already pays for, when there is one. Digital tools (text shortcuts, a launcher, dictation, calendar, automations) as well as physical ones (keyboard, second screen, headset, lamp, notebook). When the best tool is to add none, he says so.

What he never does: read someone's messages at the request of someone else, a manager included; turn what he reads into a judgment on the person; take a commission; recommend a tool that sends the company's data elsewhere without saying so. The first rule is written in his card; access itself is held by the code, as for every agent: nobody gets through him what they could not read themselves.

### The Psychologist, and the sixteen types

LilIAn invites everyone, once, to take the sixteen-types questionnaire. Nobody has to, and he does not ask twice. Those who wish send him their four letters in a direct message; to those who ask, he then writes now and then a piece of advice that fits.

**Which questionnaire?** He gives two doors, and says which is which:

- **The official MBTI questionnaire** is the reference: the only one that is the instrument itself. It is paid, and ends with a guided step where the person confirms the type that fits them ([mbtionline.com](https://www.mbtionline.com/)).
- **16Personalities** is the free door: about twelve minutes, in many languages. It measures five traits and renders them as four letters and a fifth ([16personalities.com](https://www.16personalities.com/)).

**What a type says, and does not say.** A preference, not an ability. Most people get the same letters again from one sitting to the next, but someone near the middle of a scale can change letter. The questionnaire does not predict performance, and was never built to hire or to evaluate. Personality research itself works with five continuous traits (the Big Five), of which the four letters are a simplified picture. LilIAn says so: he takes the sixteen types as a language to talk about work, not as a measurement.

What he never does: ask for a type in a channel, or repeat it to anyone, a manager included; guess someone's type from their messages; let a type be used to hire, evaluate, promote or exclude; play the therapist. In a channel, he names nobody's type.

### Le courrier: a private word, now and then

The Toolsmith and the Psychologist also write on their own, in a direct message, **only to the people who asked them to**. The setting works for any agent:

```yaml
behavior:
  courrier:
    brief: "One tool, digital or physical, that fits the work this person described to you."
    everyDays: 21          # between two letters to the same person
    maxPerDay: 5           # everyone together
    invitation:            # posted once
      channel: "#general"
      text: "Tell me in a direct message how you work, and ask me to write to you now and then."
```

- **You ask for it yourself.** "Write to me now and then", in a direct message. The agent notes what the person told it about themselves (their work, their four letters), in their own terms. The two tools that do this exist in a direct message only, and act only for the person who is writing: nobody signs up someone else, a manager no more than a colleague.
- **A letter is written from what the person said, and nothing else.** To write it, the agent has no tool: it reads nobody's messages, and mentions nobody else.
- **"stop" ends it.** The word alone, in a direct message ("unsubscribe" too). The code obeys, before the model has read anything, and what the person had said about themselves is deleted.
- **Rare.** One letter every two or three weeks per person, five a day in all, on working days, between ten and six. The last line, written by the code, says why you receive it and how to stop it.

A letter from LilIAn, as the model wrote it in a trial run. The person, invented, had said: "My four letters: ISFJ. I run the team's schedule and the front desk. I say yes to everything, and I finish my own work in the evening."

> **LilIAn** This week, try putting your own work on the team schedule you run: two one-hour blocks, written in like any other appointment, at a quieter time for the front desk. When someone asks for something during that hour, answer as you would for a colleague who is busy: "I'm on something until 11, I'll look at it right after." […] Your four letters describe a preference, not a verdict; if this habit doesn't suit you, drop it.\
> _You receive this because you asked me to write to you. Reply "stop" and I stop._

What is kept: who asked, what they said about themselves, the date of the last letter and the first line of the earlier ones, in `data/courrier.json`, on your machine.

### The Productivist, and the months of life

MaximilIAn teaches one habit at a time: touch typing, dictation, text snippets, keyboard shortcuts, reading with a purpose, faster listening, a second screen, batching interruptions. For each one he gives what it returns, what it costs to learn, and what research really says about it, including when the evidence is thin: there is no "speed reading" that doubles the speed and keeps all the meaning, and he says so.

The arithmetic: hours a day on the task × (1 − 1 / speed-up) × 218 working days, minus the hours spent learning, converted into months of waking life (sixteen hours a day).

```bash
npm run productiviste
```

| Habit | The example's assumption | A year | Over thirty years |
|---|---|---|---|
| Touch typing | 1.5 h of typing a day, from 40 to 65 words a minute | 126 h | 7.7 months of life |
| Reading with a purpose | 1.5 h of reading a day, 30% saved | 75 h | 4.6 months |
| A second screen | 3 h a day on two-window work, 10% faster | 59 h | 3.7 months |
| Dictation | 45 min of first drafts a day, 1.5 times faster | 55 h | 3.3 months |
| Text snippets | 30 min of repeated text a day, twice as fast | 55 h | 3.4 months |
| Batching interruptions | 45 min a day lost to picking the thread up again, a third recovered | 55 h | 3.4 months |
| Faster listening | 30 min of recordings a day, at 1.5 times their speed | 36 h | 2.2 months |
| Keyboard shortcuts | 1 h a day between windows and menus, 15% faster | 28 h | 1.7 months |

Together: 489 hours a year, or 30 months of waking life over thirty years of work, when the habits bear on different tasks. These are assumptions, not promises: enter your own figures.

```bash
npm run productiviste -- frappe --hours 2 --from 35 --to 70
```

The time won belongs to the person: the card forbids turning it into a reason to load them with more, promising a speed paid for in comprehension or sleep, and timing anyone.

## Le salon

Write "invite Nietzsche" or "what would Sun Tzu say?" in a thread: an AI reads your subject through the works and answers under the name "Nietzsche IA". It gives a reading, never a decision, and the thread goes back to the people.

A thread at Acme, an invented company. The replies are the ones the model gave in a trial run:

> **Sam** We are thinking of cutting our prices by 15% to answer a cheaper rival. Invite Sun Tzu and Gandhi.
>
> **Sun Tzu IA** _Sun Tzu IA · an AI reading this through the works of Sun Tzu. A pastiche, never a quotation._\
> A 15% cut meets the rival on the ground they chose. Cheapness is their strong point, and you would be attacking it head-on. […] What can they not afford to do at their price: service, reliability, trust? That is where you are full. […] A rival is a competitor, not an enemy, and the customer is neither. Which ground do you want this contest decided on?
>
> **Gandhi IA** _Gandhi IA · an AI reading this through the works of Gandhi. A pastiche, never a quotation._\
> I would test the means before the end. If every seller answers a cut with a deeper cut, where does the 15% finally land? Often on the people who make and serve […] My friend Sun Tzu counts the cost in months. I would also count it in people. […] Whose shoulders should this 15% rest on?

The whole thread, and others with a character of fiction or a school of thought, are in [`examples/08-le-salon.md`](examples/08-le-salon.md).

### What it is for

- **Research and universities.** Put a question to an author, or two authors to each other, with the works named and the known misreadings kept out: Nietzsche's card lists nine of them.
- **Teaching.** Learn a body of thought by watching it work on a case of today, rather than by reading its summary.
- **Companies, associations, teams.** One more pair of eyes before a decision, to work better or to be better: Sun Tzu counts what a price war costs, Gandhi asks on whom it falls.
- **For fun.** Ask Tyrion Lannister how to announce a delay, or La Fontaine what he makes of an ultimatum.

### The guests

| Family | How many | Who |
|---|---|---|
| `auteurs` | 25 | Nietzsche, Gandhi, Emmanuel Todd, David Lisnard, Balzac, Bougainville, Sun Tzu, La Fontaine, Marcel Mauss, Alfred Sauvy, Maurice Druon, Oscar Wilde, Napoleon, Claude Lévi-Strauss, the comtesse de Ségur, Warren Buffett, the marquis de Sade, John Nash, Lee Kuan Yew, Kandinsky, Lacan, Charcot, Rousseau, Tolstoy, Rameau. Long cards: works, theses, habits of thought, misreadings not to repeat, limits |
| `ecoles` | 1 | The neo-Darwinian: eighteen theses of the modern synthesis, from Weismann to Dawkins, and what it does not say |
| `fiction` | 12 | The main characters of *Game of Thrones*: Tyrion, Daenerys, Jon Snow, Cersei, Jaime, Arya, Sansa, Ned Stark, Tywin, Littlefinger, Varys, Brienne |
| `mbti` | 48 | Three figures for each of the sixteen types: `npm run salon -- mbti` |
| `pays` | 50 | One thinker per country: `npm run salon -- pays` |
| `disciplines` | 23 | The scholars and artists who were missing to have two thinkers debate in each discipline: Pascal, Poincaré, Emmy Noether, Marie Curie, Lavoisier, Mendeleev, Claude Bernard, Keynes, Durkheim, Max Weber, Marc Bloch, Montesquieu, Beccaria, Tocqueville, Saussure, Debussy, Molière, Shakespeare, Le Corbusier, Vitruvius, Turing, Ada Lovelace, Humboldt |
| `dieux` | 15 | The Greek and Roman gods, under both their names: Zeus (Jupiter), Hera, Athena, Apollo, Artemis, Ares, Aphrodite, Hermes, Hephaestus, Poseidon, Demeter, Dionysus, Hades, Hestia, and Prometheus. A story, not a belief |
| `types` | 16 | The sixteen types as characters: "invite the INFP", "what would an ESTJ say?" |
| `nations` | 29 | National characters, affectionate caricatures of the best a country has: "what would the typical Englishman say?", « qu'en dirait le Français type ? » |
| `regards` | 6 | Six ways of thinking: ADHD, autistic, dyslexic, gifted, highly sensitive, and the cold reading. Never a diagnosis |

Some figures count in two families: 212 cards in all.

- An MBTI type lent to someone who never took the test is a convention of reading, not a fact. A guest never names its type.
- One name per country is a choice, and it can be argued with: change it, or add yours, in [`src/invites/pays.ts`](src/invites/pays.ts).
- The characters of fiction are described in our own words, with no line of the original. This project is not affiliated with George R. R. Martin or HBO.
- A god speaks in the first person, as the ancient poets told it, and the line above the message says it is a story. The voice of Zeus owes its tone to Maurice Druon's *Les Mémoires de Zeus*, without one sentence of the book.
- The sixteen types are a popular grid that psychologists dispute: the character says so, and never tells anyone what their type is.
- A national character is an affectionate caricature: it teases manners (how one argues, eats, decides, is late), never a people's worth, a religion or an appearance, and it steps aside if the thread is about a real person's origin.
- A way of thinking is neither a person nor a diagnosis: it never says of anyone that they "are" or "have" anything, and gives no medical advice. The cold reading is there to see a manipulation coming, never to carry one out.

### What a guest does, and does not do

- **It has to be invited.** An inviting phrase ("invite", "what would… say", "ask", « qu'en dirait », « l'avis de »; in German "was würde… sagen", in Spanish "qué diría", in Italian "cosa direbbe"), or its name at the head of a message. "Lunch on rue Balzac" invites nobody, and a guest that doubts it was called stays silent.
- **It signs.** The first line is written by the code, not by the model: who is speaking, and that it is an AI. Its name carries "IA", like every agent's name here.
- **A reading, never a decision.** The filter used for the founder persona removes any "approved" or "rejected".
- **No invented quotation.** It points to a work by its title and passage, with no quotation marks around sentences the author never wrote.
- **What the texts say, and nothing more.** On the card of a real person, each thesis names the work it comes from, and the chapter when it is safe to give one; the lines wrongly attributed to them are noted (`misread`). When two guests have a history, the card says what one wrote of the other, whether they met, and what is only a legend (`about`): Turing answers Ada Lovelace as he did in his paper of 1950, and does not claim to have refuted her. The pages read to check a card are listed (`checked`) and are never sent to the model. A line is wrong? [Say so](https://github.com/jacques-lavie/slack-ai-teammate/issues/new/choose): the line gets fixed.
- **The manner counts as much as the thesis.** A reply can hold nothing false and still ring false, because the person would never have said it that way: Monet had a horror of theories, he does not define art, he talks about the motif, the wind and the canvas he scraped down. So each real person has, beside the card, a few lines on how they spoke and wrote, and on the feelings they let show, drawn from their letters, their interviews and their prose (`src/invites/manieres.ts`, one file, for anyone who knows the author to read and correct). It was Marian Mazzone, art historian at the College of Charleston, who pointed it out about Monet after reading the visual-arts debate: artists are human beings first, they do not fully understand what they do or why, and a guest who speaks with the clear sight of those who came after is not incorrect, only unnatural. These lines were written by an AI from memory of the texts: they are corrected like everything else.
- **A mind of its own time.** The further a person stands from us, the more easily a model lends them our notions: a painter of 1500 who speaks of creativity sounds right to us, and is false. A guest reasons with the categories the person had, under the names they gave them, and is handed no idea that came after them; where their notion and ours only look alike, it keeps theirs. This holds in today's words too: plain language is for the telling, the thought stays theirs. The question is Marian Mazzone's again, about the [Kandinsky × Leonardo test](examples/hors-serie/kandinsky-leonard.en.md) she had suggested: does Kandinsky come out closer because he wrote more, or because a mind of the twentieth century is nearer to ours?
- **What is on the pictures.** A model has read a painter's letters far more than it has looked at the paintings, and a painter's thought is in the paintings. So the cards of Leonardo, Monet, Kahlo, Kandinsky and Picasso say, of a few named works, what anyone standing in front of them can see and how they were made (`src/invites/tableaux.ts`); the guest speaks of a picture from those lines, not from a vague memory of it. It is a stopgap in words, written by an AI and not in front of the works, until the systems read an image as well as they read a text, as Marian Mazzone put it.
- **Natural or intelligible: a cursor.** Speaking the way the person spoke has a price: a reader who never opened the author may not follow. The setting takes two lines. `salon.profile` says who reads: `company` (the default), a team at work, and the guest keeps the person's thought, temper and angle but says them in today's words; `academic`, a class, a seminar, readers of the author, and the guest speaks the way the person spoke, turns of phrase and feelings included. `salon.naturalness`, from 0 (most intelligible) to 100 (most natural), sets the cursor anywhere between the two; without it the profile decides (25 for a company, 100 for academics). The card is the same in every case: only the way of saying it changes. The debates of the disciplines are held with the academic profile. The idea of the cursor is [Ugo Passaniti](https://www.linkedin.com/in/ugopassaniti/)'s.
- **The plain word.** In the site's simulator, when a guest's reply leans on a notion or a work a reader would not follow, a small "i" appears next to the name: on hover, two to four plain sentences, in the third person, say what the author means here. They explain and add nothing; a reply that is already plain has none.
- **Anachronism is said.** Sun Tzu knew nothing of software: it reasons by analogy, and says so.
- **A living author is never impersonated.** For Emmanuel Todd or David Lisnard, the AI applies the published method, in the third person, and recalls that the author said none of it. It does not say what he would decide today, and if the thread turns to an election, a party or a vote, it steps aside: it applies a method, it does not campaign.
- **No tools.** It reads the thread it is called in, and nothing else: no file, no search, no memory.
- **Caps.** Two guests per message, 700 characters per reply, four replies per guest and per thread, thirty a day. Never in a channel shared with another organisation.

### Nietzsche by default, and the work at the end

- **When you invite nobody in particular, Nietzsche comes**: "invite someone", "what would the salon say?". Change the host with `salon.defaultGuest`, or empty the setting so that nobody comes.
- **If the team takes a liking to a guest, the guest sends them to the work.** From its third reply in a thread, or as soon as someone says they enjoy the exchange, it ends with one line: the work to go to first, and why. A book to read, but also a piece of music to listen to, a painting or a building to go and see, a play to watch. An AI in an author's manner is a door; the room is the work.
- **An address where to hear it, never made up.** A card may carry an address (`link`): Rameau gives that of a recording of *Les Sauvages* on YouTube, Mozart, Chopin and Debussy that of a search on YouTube, which cannot go dead the way one video can (`ecouter("Chopin Nocturne op. 9 no. 2")`). The guest copies the address of its card as it is written; with no address on the card, it writes none.

### Guests in residence

A leader who loves Sun Tzu can keep him in residence: the guest then reads the public channels you open to him and, now and then, gives his reading **without being called**. Three guests at most, and never a living author.

```yaml
salon:
  enabled: true
  residents: [sun-tzu, gandhi]
  residence:
    channels: ["*"]        # public channels where they listen
    maxPerDay: 2           # unprompted readings per day, all residents together
```

Two messages from an invented team, and what the model answered in a trial run:

> **Lea** A competitor just opened two streets away with prices 20% below ours. We are torn between cutting our rates from Monday, or holding our prices and putting the money into service.
>
> **Sun Tzu IA** _Sun Tzu IA · an AI reading this through the works of Sun Tzu. A pastiche, never a quotation._\
> _In residence here: nobody called, this guest drops in now and then._\
> Cutting 20% answers the newcomer on the ground they chose, where they are strongest. In the spirit of _The Art of War_, go where the other is empty, not where they are full, and count the cost of any campaign before it starts: no one gains from a long war, and a price war is one. Before Monday, separate what is known first-hand (which customers actually leave, and why) from what is only supposed. Business is not war, and the customer is the ground here, not the enemy. Where is this competitor empty, in a place where you are already full?

> **Lea** Reminder: Thursday's team meeting moves to 3 pm, same room.
>
> _(Sun Tzu said nothing.)_

- **He is almost always silent.** He looks only at the first message of a thread, in a public channel, when that message is long enough to carry a subject and is not addressed to the agent. He speaks only if his works really change the reading; otherwise nothing is posted.
- **Two lines written by the code** open each visit: the usual signature, and a second one saying that nobody called him.
- **Seldom, and in turn.** Two visits a day at most, all residents together, one per thread, and a few looks an hour. With several residents, each looks in turn.
- **The rest does not change.** A reading, never a decision; nothing in a private conversation, nor in a channel shared with another company; the main agent receives the message as usual.

### Two thinkers per discipline

Twenty-seven disciplines, two guests for each and a question to put to them: Descartes and Nietzsche in philosophy, Poincaré and Emmy Noether in mathematics, Marie Curie and Einstein in physics, Ada Lovelace and Turing in computer science, Rousseau and Paulo Freire in education… The list is in [`src/invites/disciplines.ts`](src/invites/disciplines.ts), and the twenty-seven debates, as the model held them, in [`examples/debats/`](examples/debats/README.md).

### Opening it

Le salon is closed until the config opens it:

```yaml
salon:
  enabled: true
  # families: [auteurs, ecoles]              # default: all of them
  # only: [nietzsche, gandhi, la-fontaine]   # or a closed list
  # defaultGuest: nietzsche                  # who comes when nobody is named
  # profile: academic                        # who reads: company (default, today's words) or academic (as the author spoke)
  # naturalness: 60                          # the cursor, from 0 (intelligible) to 100 (natural)
```

To try it without Slack:

```bash
npm run salon -- list
```

```bash
npm run salon -- show nietzsche
```

```bash
npm run salon -- ask sun-tzu,gandhi "Should we cut our prices by 15%?"
```

`ask` calls the Claude API and posts nowhere. The cards are in [`src/invites/`](src/invites/): add yours.

## The chat

No Slack, no Teams, no Mattermost? Le salon and the ready-made agents also fit in a room of your own, in the browser:

```bash
npm run chat
```

Then open `http://localhost:3210`. In the room:

- **Everyone is there.** The 212 guests and the twenty ready-made agents, in the right-hand column. One click prepares the invitation; "Invite Zeus", "What would Tolstoy say?" or "CamélIA, here is my office", with a photo, do the rest.
- **Nietzsche by default.** In the `#salon` channel, a message that invites nobody gets his answer. In the other channels, nobody speaks without being called.
- **They debate between themselves.** The *Debate* button takes two participants, a question and one to four rounds; a list offers the twenty-seven pairs by discipline. At the end, the question goes back to the people.
- **The same guardrails as elsewhere.** The line that says "AI" is written by the code, an opinion is never a decision, a secret is masked, and a cap on model calls per day (300 by default) stops a debate someone forgot.

Two ways to make the room think:

| | Command | Cost |
|---|---|---|
| Claude | `ANTHROPIC_API_KEY=... npm run chat` | your tokens at Anthropic; the best answers, and it reads photos |
| A model on your own machine | `CHAT_BACKEND=local CHAT_MODEL=llama3.2 npm run chat` | nothing: [Ollama](https://ollama.com), or any server that speaks the OpenAI format (`CHAT_BASE_URL`) |

The software is free either way. With a local model the guests are as good as the model, and a photo needs a model that sees.

The room listens on your computer only (`127.0.0.1`), because it has no password: whoever reaches it spends your tokens. `CHAT_HOST=0.0.0.0` opens it to your network, at your own risk. The conversation is kept in `data/chat.json`; photos are not kept. The other settings are at the top of [`scripts/chat.ts`](scripts/chat.ts).

This chat is a room to try things and to play, not a team messenger: no accounts, no threads, no search. The Claude path has been tried for real; the local path is tested against a fake server, not yet against a real Ollama.

## Fantôme IA

Every member of the team can have a Fantôme IA (*fantôme* is French for ghost): an AI that answers the work questions people would have asked them, when they cannot be asked. Typically while they are on leave. Coming back from holiday then starts with a list of links, not with two hundred messages to scroll through.

The name keeps its circumflex wherever it is read. In commands, config keys and file names it is written without: `fantome`. A config written when it was still called Shadow IA (`shadows:`) still loads.

Three keys, held by three different parties:

| Who | Decides what | How it is held |
|---|---|---|
| The code | Nothing private gets in | A message that touches private life is dropped on your machine before any sample is built; the card is checked line by line after the model wrote it |
| The person | What their Fantôme IA knows about them | They choose what they share, read the card, edit it, then give their consent themselves. Without it, the fantôme does not start |
| The company | When the fantôme may speak | By default: at any time for the founders, only during leave for members |

### Where the card comes from

From two sources, and nothing else.

**Their work messages.** Either a folder of exports, or their messages in the public channels the agent is a member of (`--slack`). Private channels and direct messages are never read for a fantôme.

**What they choose to share.** A small file they write themselves, in which everything is optional: their role, what they know well, how they like to be asked, who covers what in their absence, their MBTI type if they wish. The template is [`examples/fantome-share.example.yaml`](examples/fantome-share.example.yaml).

```bash
npm run fantome -- distill --user U0123ABCDEF --in exports/ --author "Julia" --first-name Julia --share share.yaml
```

```bash
npm run fantome -- distill --user U0123ABCDEF --slack --first-name Julia --share share.yaml
```

```bash
npm run fantome -- distill --user U0123ABCDEF --in exports/ --show-request
```

The last command prints what would go to the model, and stops: read it before the first real run.

The card has three parts: the character (the same card as the founder persona: working qualities, never a flaw), what the person shared, and their dossiers, that is the professional subjects they handle and what a colleague needs to know about each. A full example: [`examples/fantome.example.json`](examples/fantome.example.json).

### Work, and only work

- **The sieve.** Any message that touches family, health, personal money, holidays, religion, political opinions, love life, home or identity papers is dropped whole, on your machine. The model never sees it.
- **The masking.** In what remains, e-mail addresses, phone numbers, mentions and secrets are masked before anything is sent. For the character, names and amounts are masked too.
- **The check.** The card that comes back is verified by code: no private subject, no way to reach someone, no sentence copied from a message, nothing that serves to watch or rate colleagues. A card that fails is sent back once with what was found, then dropped.
- **The review.** Dossiers may name a product, a tool, a customer, and give a figure: that is the work. It is for the person to say whether all of it may stay.

The checks spot words and shapes. They report too much rather than too little (`--allow` lets through a trade word taken for a private one), and they do not replace the review.

### The person's consent

The card is written with `"consent": { "given": false }`. The person reads it, deletes or edits what they want, then writes `"consent": { "given": true, "on": "2027-03-02" }` themselves. They can withdraw it at any time: without consent, the program refuses to start that fantôme.

```bash
npm run fantome -- lint data/fantomes/U0123ABCDEF.json
```

### When it may speak

The company decides, in the config. Neither the fantôme nor the model has a say: outside its hours, a fantôme is not even asked.

```yaml
fantomes:
  activation:
    founders: always          # always | away | never
    members: away             # away: during declared leave, and only then
  members:
    - user: U0123ABCDEF
      file: data/fantomes/U0123ABCDEF.json
      away:
        - { from: 2027-08-02, to: 2027-08-20 }   # both days included, in the config's time zone
    - user: U0456GHIJKL
      role: founder
      file: data/fantomes/U0456GHIJKL.json
      # activation: never     # a rule for this person only
```

```bash
npm run fantome -- status
```

| Situation | What the fantôme does |
|---|---|
| The person is on leave and someone mentions them with a work question | It answers in the thread, or stays silent if it was not a question (a thank-you, a message for information) |
| Someone calls it by its first name ("JulIA, where is the handbook?") | It answers, if it may speak at that moment |
| The person is at work and their fantôme is set to `away` | Nothing: the mention is theirs |
| The message is addressed to the main agent, comes from a bot, or sits in a channel shared with another organisation | Nothing |

When the person comes back, the first message they write triggers a direct message: the list of threads where their fantôme answered for them, and who had asked. The list is then forgotten.

### What it never does

- **It does not commit the person.** No decision, no approval, no promise, no deadline in their name. It is written in its prompt, and a filter removes verdicts before posting.
- **It knows nothing of their private life,** neither where they are nor why they are away, and it does not guess.
- **It has no tools.** It reads the thread it is called in, and its card. When the card does not answer, it says so, points to who covers the subject, and leaves the question in the thread.
- **It mentions nobody,** least of all the person who is away.
- **It does not pass for them.** Every message opens with a line written by the code, which the model cannot remove: "_JulIA · Fantôme IA of Julia, away until 2027-08-20. An AI, not Julia: nothing here commits them._" The wording is yours to set (`messages.fantomeSignature`, `messages.fantomeSignatureAway`), but the config refuses a signature without the fantome's first name.

Fantômes go through the main agent's Slack app: no extra app to create. With the optional `chat:write.customize` scope, each posts under its own first name; without it, the first line names it all the same. Default caps: 3 replies per thread, 20 per day for all fantômes together, 600 characters.

Before you switch it on: a Fantôme IA is built from what a person wrote at work. Tell the team, ask for consent that is freely given (a refusal must cost nobody anything), and check what your legal framework requires: data protection, and informing staff representatives.

## Teams and Mattermost

The same agents and the same rules on two other chat platforms. The agents' code does not change: each platform gets a small driver (read a thread, post, look someone up), presented to the agents as the Slack client they already know.

**Experimental.** Both versions were written from the two platforms' public documentation and tested against fake servers ([`test/platforms.test.ts`](test/platforms.test.ts)). They have not yet run against a live Teams tenant or a live Mattermost server: expect adjustments, and open an issue when something breaks.

The table says what this repository's code does on each platform today, not what the platform can do. Where it says "no" or "not yet", the driver written here does not do it.

| What the agent does today | Slack | Mattermost | Teams |
|---|---|---|---|
| How it connects to the server | Socket Mode, nothing to expose | A bot account: the process opens a WebSocket out to the server to listen, and calls the REST API (v4) to read and post. No webhook, no slash command, no plugin, nothing to expose | Teams calls the bot: a public HTTPS address is needed |
| The agent, its rules, its memory, its budget | yes | yes | yes |
| Le salon and the Fantôme IA | under their own name | under the agent's name, the first line says who speaks | same |
| Reading history | yes | yes | no: the agent knows what it received since it started |
| Founder persona, debates | yes | not yet | not yet |
| Human go-ahead by buttons | yes | not yet: a tool that needs one is refused | same |
| Reading the files and images attached to a message | yes | yes: the images of the message, and a text file on request, fetched from the server's files endpoint with the bot's token | not yet: the agent reads the text of a message, not its attachments |
| Reactions | yes | yes | no |

### Mattermost

1. Create a bot account (Main Menu > Integrations > Bot Accounts), copy its token, and add the bot to the channels where it works.
2. In `.env`: `MATTERMOST_URL` (your server's address) and `MATTERMOST_TOKEN`. Node 22 or later is needed.
3. Start it:

   ```bash
   npm run start:mattermost
   ```

The first step was corrected by Jason Blais, of Mattermost. Thank you.

### Teams

1. Create a bot in Azure (an "Azure Bot" resource, single tenant). Note its App ID, its secret and the tenant ID, then enable the Microsoft Teams channel.
2. Put an HTTPS address in front of port 3978, and give `https://your-address/api/messages` as the messaging endpoint.
3. In `.env`: `MICROSOFT_APP_ID`, `MICROSOFT_APP_PASSWORD`, `MICROSOFT_APP_TENANT_ID`.
4. Install the app in Teams (an app manifest that carries the bot's ID), then start it:

   ```bash
   npm run start:teams
   ```

Every request is checked before it is read: a token signed by the Bot Framework, issued for this bot, and for the service address the bot will answer to. In a channel, Teams gives a bot only the messages that mention it, unless the app was granted the resource-specific consent to read the channel.

### Identifiers

The config speaks in Slack-shaped IDs (`U…`, `C…`). On these two platforms, one command gives the ID that stands for a user or a channel, for `access.admins`, `access.denyChannels` or `fantomes.members`:

```bash
npm run platform-id -- user <the platform's own ID>
```

On these platforms, membership is checked for every channel before anything is read for someone: "public" there means public to one team, not to everyone who can write to the agent.

## Several agents

An agent is one Slack app, one config file and one process. To run several, each with its own role and character:

```bash
AGENT_CONFIG=config/lucia.yaml DATA_DIR=data/lucia npm start
```

Give them roles that do not overlap, and say in `whenToAsk` when to go to the other one.

The founder persona is the exception: it runs in the same process as the agent whose config declares it, because that process is what hands out the turns of a debate. Two agents started separately ignore each other, as they ignore every bot, and do not debate.

## A bonus: plants that say when they are thirsty

The Chief Plant Officer chooses the plants; they still have to be watered. [`extras/ecowitt-plant-alerts/`](extras/ecowitt-plant-alerts/README.en.md) holds the script that does it at the home of this repository's author: Ecowitt probes in the pots, and an email every three days, only when a plant is thirsty, with the dose for each. One Python file, no paid service, and step-by-step instructions.

## Where the data goes

- Messages addressed to the agent, the context it reads to answer, and attached images are sent to Anthropic's API.
- The persona and the debates only send the thread they take place in, with no file and no image.
- **Le salon.** A guest receives only the thread it is called in, with no file and no image, and its card. The cards are in the repository: nothing in them comes from your data.
- **The chat.** What you write in the room goes to the model you chose: Anthropic's API, or your own machine with a local model. The conversation stays in `data/chat.json`; a photo is sent to the model and is not kept.
- **Le courrier.** To write a private letter, the agent sends the model only what the person told it about themselves and the first line of its earlier letters. Those lines are in `data/courrier.json`, and "stop" deletes them.
- **Guests in residence.** A guest in residence receives the first message of a thread in a public channel, with no file and no image, to decide whether it has something to say about it.
- Notes, the spending counter, the debate counters and drafts stay on your machine, under `data/`.
- Logs do not contain message text unless `LOG_CONTENT=1`.
- The agent is told to save nothing about someone's health, private life or employment situation, and no secret. A note taken in a private conversation is only recalled in that conversation.
- **Persona card.** The exports do not leave your machine, and the statistics are computed there. What goes to Anthropic's API: those figures, and a sample of at most 300 messages in which names, amounts, links, addresses and numbers were masked. The masking is automatic and does not replace your judgement: `--show-request` shows exactly what would be sent, and nothing obliges you to include an export. `exports/` and `config/persona.json` are ignored by git.
- **Fantôme IA.** The person's messages stay on your machine, and those that touch private life are dropped there before anything else. What goes to Anthropic's API: the style figures, and samples of the remaining messages in which addresses, numbers, mentions and secrets were masked (names and amounts too, for the character). `--show-request` shows exactly what. In use, a fantôme only sends the thread it is called in, and its card.
- **Avatars.** The image prompt, and the photograph if you give one, are sent to the image provider, and only if its key is set.
- The app's Home tab tells team members that the agent is an AI and where their messages go. The persona's also says that it is not the founder. Tell them yourself as well, and check what your legal framework requires before opening broad read access.

## Limits

- State lives in JSON files: one process per agent.
- Memory finds notes by shared words, with no semantic search.
- Pending go-ahead requests are lost if the process restarts.
- Only text files and images are read. No PDF.
- When the model declines a request, the API may hand it to a fallback model (`model.fallbacks`). That fallback is billed at its own rate, which the budget estimate does not distinguish.
- A persona describes a way of working. It knows nothing of what the founder thinks about a given matter, and its card is worth what the source messages and the review that followed are worth.
- The privacy check on the card spots shapes (capitals, digits, turns of phrase). It reports too much rather than too little, and it does not replace the review.
- The "looks like an idea" filter knows French and English. In another language, the persona only steps in when called.
- In a debate, no agent can go and check a figure: for that, ask the main agent outside the debate.
- A debate takes place between two agents, in a channel. Not in a direct message.
- A Fantôme IA knows what its card says, and nothing that happened since the card was made. Leave dates are those written in the config: it does not read anyone's calendar or Slack status.
- The private-life sieve knows French and English words. In another language, rely on the review of the card.
- A guest of the salon is a pastiche drawn from a card: it does not have the text of the works in front of it and can be wrong about a passage. Check a reference before you reuse it.
- An invitation is recognised in French and in English. In another language, call the guest by name at the head of the message.
- The Teams and Mattermost versions are experimental: tested against fake servers, not yet on a live installation. No persona, no debates and no go-ahead by buttons on these platforms. Attached files are read on Mattermost, not on Teams.
- The built-in chat has no accounts and no password: it is made for one computer, not to be exposed on the Internet. Its local path (Ollama) is tested against a fake server only.
- The yearly poem needs a process that is running on that day: if it is stopped all day, that year's poem is not caught up.
- The Productivist's gains are assumptions with figures, not measurements: they are worth what the hours you enter are worth.

## The site

[lavie.app/en](https://lavie.app/en) is built from this repository: the words are in `site/content.mjs`, and everything that is counted or listed (guests, ready-made agents, families, disciplines) is read from the READMEs and from the code, so that a page says nothing the repository does not.

```bash
npm run site
```

The command writes `.vercel/output`, as Vercel deploys it: one page per language and two functions, the simulator and the contact form.

**Ten languages.** French and English are written by hand. The eight others (Chinese, Hindi, Spanish, Arabic, Bengali, Portuguese, Russian, Indonesian: with the first two, the ten most spoken languages in the world) are translated from the English page by an AI, and each translated page says so at its foot. `npm run site:translate` translates only the new sentences and stores the result in `site/locales/<language>.json`; a translation that lost a tag, a figure or a command is left out, and the page then shows the English sentence. Whoever arrives at `/` is sent to the page of their browser's first language (English when the site does not have it); the language chosen in the menu is remembered for a year by a cookie, `lang`, which holds nothing else.

**The simulator.** Two AIs debate in four replies, on examples for the company, for the classroom and for fun. A visitor can have their own Fantôme IA speak: they give their first name and a few lines on the way they work, which are read as a description and never as instructions, and are not kept. A real Fantôme IA is made from a card the person reads and agrees to; this one gives an idea of the principle, no more. The simulator is open to anyone, so the code caps it (`src/demo.ts`): before each call to the model, it reads the day's ledger, holds in it the most the answer can cost, reads again, and lets the call go only if the day stays under the cap; after the call, the real cost replaces what was held. If the ledger does not answer, the simulator closes: nothing is spent. The ledger keeps a time, an amount and a fingerprint of the visitor that is good for one day, never a word of the question.

The contact form (`src/contact.ts`) sends each message by e-mail and does not keep it. The address that receives them is written on no page and nowhere in this repository: the function reads it from its settings, `CONTACT_TO`, with the allowed sender `CONTACT_FROM` and the key of the mail service `RESEND_API_KEY`. Without these three settings, the form answers that it is closed. Three messages per visitor per day, a hundred and fifty a day in all, and an invisible field that only robots fill.

## Suggest an idea, correct a card

This repository gets better with the people who read it. Three things help most:

- **Correct a card.** You know an author better than the model does: say where the card gets it wrong (a work misattributed, a misreading, a view the author never held). Guest cards are in `src/invites/`, ready-made agents in `src/archetypes.ts`.
- **Suggest a guest.** An author, a character or a school missing from the salon, with two or three works and the misreading to avoid. A living author is never impersonated.
- **Suggest a ready-made agent.** A narrow job a team is missing: what it does, when it speaks, when it stays silent.

To do so, [open an issue](https://github.com/jacques-lavie/slack-ai-teammate/issues/new/choose): a form guides you through each of the three. For a question or a looser idea, [discussions](https://github.com/jacques-lavie/slack-ai-teammate/discussions) are open. Pull requests are welcome too: `npm test` and `npm run typecheck` must pass. And to write without a GitHub account, there is the contact form on [lavie.app/en](https://lavie.app/en).

## Tests

```bash
npm test
```

```bash
npm run typecheck
```

The tests run without Slack or an API key: Slack is simulated, the model is simulated, and the SDK's tool loop talks to a fake local server. Among other things they cover the privacy check on the card, the "looks like an idea" filter, the call by name, the caps and the turn order of a debate, the impossibility of a loop, the sentence cut, the presence of the common rule in every prompt, the format of the first names and the image prompt. They also cover le salon (who is invited and who is not, the signature, the caps), the Productivist's arithmetic, and the Teams and Mattermost versions against fake servers (request signatures included).

## License

MIT. Free and open source: use it, change it, sell what you build with it.
