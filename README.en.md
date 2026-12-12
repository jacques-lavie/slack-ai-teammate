# slack-ai-teammate

An AI teammate for Slack: a first name, a character, a way of writing tuned to the leader's profile, and broad access held by guardrails.

[Version française](README.md)

## What it does

- **Humanized, not disguised.** The agent has a card: a first name, a narrow role, a character, a voice. It replies in the thread, adds a reaction while it works, introduces itself when added to a channel. It says it is an AI as soon as someone asks.
- **Tuned to the leader.** You give the MBTI type of the person who leads the team. The code turns it into writing rules: write the way they like to read, and cover what they tend to leave aside. The four letters are never sent to the model, so it cannot quote them.
- **Broad access.** Read channels, threads and files, search the whole workspace, look people up, keep notes, search the web, query your APIs and MCP servers, post elsewhere or message someone.
- **Held.** Nobody gets through the agent what they could not read in Slack themselves. Every write on someone's behalf waits for a human go-ahead. A daily spending cap, a listen-only mode and silence by default are written in code, not left to the model.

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

## The agent's card

| Field | What goes in it |
|---|---|
| `name` | A first name. One that hints at what it is works well (AIden, LucIA). |
| `role` | One sentence in the first person: what it does. A narrow role beats a broad one. |
| `whenToAsk` | One sentence: when to come to it. |
| `character` | A few words, as a colleague would describe it. |
| `voice` | In the second person: how it speaks. |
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
| `web_search`, `web_fetch` | Web search and reading, run by Anthropic | Everyone | No |
| `http_get` | Read your own APIs, on a list of hosts | Admins | No |
| MCP servers | Calendar, CRM, database... | Admins by default | Not possible, see below |

Each line can be changed under `access.tools`: `enabled`, `audience` (`everyone` or `admins`) and `approval` (`auto`, `ask` for a confirmation by the requester, `admin` for one by an admin).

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

## Modes and budget

- `behavior.mode`: `off` (does nothing), `listen` (reads, thinks and drafts; posts nothing, saves no note, joins no channel), `on`.
- `budget.dailyUsd`: above it, no more model calls until the next day (UTC). The agent says so once per thread, with a fixed sentence. From 80 %, only messages addressed to it are handled.
- `behavior.maxReplyChars`: 900 by default. The agent is told the limit, and the code cuts at the end of a sentence if it is exceeded.

Cost is estimated from the tokens used and the prices in `model.pricing` (by default those of Claude Opus 5.5). It is an estimate: check the actual bill in the Anthropic console.

## Dry run

```bash
npm run dry-run -- "Where do we stand on the supplier contract?"
```

Prints what the agent would post, without Slack. `--route ambient` simulates a message nobody addressed to it, `--as U0123ABCDEF` a given person, `--config path.yaml` another card. This run calls the API, so it costs a few cents.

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

## Several agents

An agent is one Slack app, one config file and one process. To run several, each with its own role and character:

```bash
AGENT_CONFIG=config/aiden.yaml DATA_DIR=data/aiden npm start
```

Give them roles that do not overlap, and say in `whenToAsk` when to go to the other one.

## Where the data goes

- Messages addressed to the agent, the context it reads to answer, and attached images are sent to Anthropic's API.
- Notes, the spending counter and drafts stay on your machine, under `data/`.
- Logs do not contain message text unless `LOG_CONTENT=1`.
- The agent is told to save nothing about someone's health, private life or employment situation, and no secret. A note taken in a private conversation is only recalled in that conversation.
- The app's Home tab tells team members that the agent is an AI and where their messages go. Tell them yourself as well, and check what your legal framework requires before opening broad read access.

## Limits

- State lives in JSON files: one process per agent.
- Memory finds notes by shared words, with no semantic search.
- Pending go-ahead requests are lost if the process restarts.
- Only text files and images are read. No PDF.
- When the model declines a request, the API may hand it to a fallback model (`model.fallbacks`). That fallback is billed at its own rate, which the budget estimate does not distinguish.

## Tests

```bash
npm test
```

```bash
npm run typecheck
```

The tests run without Slack or an API key: Slack is simulated, and the SDK's tool loop talks to a fake local server.

## License

MIT.
