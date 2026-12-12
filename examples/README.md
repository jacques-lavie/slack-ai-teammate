# Examples

Eight invented settings and one invented persona card. The company is always Acme, in a different trade each time; the business agent is LucIA, the founder persona is FlorIAn (the founder is called Florian). No real company, person or figure appears here.

Read one, and you have the idea: an agent that knows the trade gives a position, an agent with the founder's eye objects, and the thread ends on one line that says what the people have to decide.

| File | Trade | What it shows |
|---|---|---|
| [`01-hotel-late-checkout.md`](01-hotel-late-checkout.md) | Hotels | The agents debate on their own after a substantial answer; the second one stops when it has nothing to add (la trêve) |
| [`02-eshop-free-returns.md`](02-eshop-free-returns.md) | Online shop | A person asks for the debate ("débattez-en"); four replies, the maximum; a reply cut at the end of a sentence |
| [`03-saas-annual-discount.md`](03-saas-annual-discount.md) | Software | A debate, then someone asks the persona to decide for the founder, and it declines |
| [`04-agency-fast-revisions.md`](04-agency-fast-revisions.md) | Agency | An idea that is good for the company and heavy for the team: the persona says both, plainly |
| [`05-restaurant-phone-bookings.md`](05-restaurant-phone-bookings.md) | Restaurant | A figure read too fast, corrected by the agent that quoted it |
| [`06-on-its-own.md`](06-on-its-own.md) | Bike workshops | The persona speaks up without being asked, once, then leaves the thread to the people |
| [`07-silence.md`](07-silence.md) | Online shop | Seven moments where the persona or the debate stayed silent, and which rule decided |
| [`08-le-salon.md`](08-le-salon.md) | Several | Guests called into a thread: two authors answering each other, a fable, a school of thought, a living author kept in the third person, a character of fiction |
| [`debats/`](debats/README.md) | 27 disciplines | Two thinkers per discipline debate a question of today, in French and in English: Descartes and Nietzsche, Marie Curie and Einstein, Ada Lovelace and Turing… Held by the model, published unedited |
| [`persona.example.json`](persona.example.json) | | A complete persona card, with the French fields, as `npm run distill-persona` would write it and a person would approve it |

## How to read a thread

```
> **LucIA** [thèse] ...                 the first position
> **FlorIAn** [antithèse · 1/2] ...     the objection; first of FlorIAn's two replies
> **LucIA** [synthèse · 2/2] ...        LucIA's last reply
> To decide: ...                        le mot de la fin: what the people have to decide
```

The labels in square brackets are added here for the reader. In Slack, a reply is plain text under the agent's name.

Each example ends with the same two lists: what the debate brought, and what the guardrails prevented. The second list describes what the code did behind the scene in that invented run: a reply cut, a courtesy removed, a turn never asked for.

## Try it

```bash
npm run demo:debate
```

replays a debate of this kind in the terminal, with a scripted model: no Slack, no API key. Add `-- --fr` for the French version.

```bash
npm run lint-persona -- examples/persona.example.json
```

checks the example card the way the agent checks yours when it starts.
