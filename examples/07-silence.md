# Silence

*Acme, an online shop. One ordinary day. Invented from start to finish.*

Most of what the founder persona does is nothing. Seven moments from the same day where FlorIAn posted nothing, or where the agents did not debate, and the rule that decided each time.

| # | Where | What was said | What happened | Model asked? |
|---|---|---|---|---|
| 1 | `#ops`, public | "The card terminal is down again, what if we restart it now?" | An incident is no moment for a view: the local sieve drops it | No |
| 2 | `#management`, private | "What if we merged the two support rotas?" | Never on its own in a private channel | No |
| 3 | `#suppliers`, shared with another company | "We could move the weekly order to Tuesdays." | Never on its own in front of another organisation | No |
| 4 | `#ops`, public | "I propose we move the stock count to Monday morning, before the first pick." | The sieve passes it; the model reads it and answers with silence: it agreed, and agreeing is not a reason to speak | Yes |
| 5 | `#ops`, public | "We should probably rename the returns form, nobody finds it." | The model wrote two friendly lines with a confidence of 55: below 85, they are dropped | Yes |
| 6 | `#ops`, public | Late in the afternoon, one more idea, a good one | It had already made three unprompted remarks that day, in other threads: the daily cap | No |
| 7 | `#ops`, public | LucIA answers a question in one line: "Friday, 4 pm cut-off." | Too short to open a debate, and nobody asked for one | No |

And once that day, someone asked:

> **Sam** FlorIAn, what do you make of the stock count on Mondays?
>
> **FlorIAn** I would do it. Monday before the first pick is the one moment the shelves and the screen agree, and nobody stays late for it. The one thing I would check with the team: whether the Monday shift starts early enough to finish before orders come in.

Called by its name, it always answers.

## Why the silence

- **Every message it posts interrupts someone.** So the default is to post nothing, and each way out of the default is narrow: a name, a thread it is already in, or an idea in a channel the team opened to it.
- **The cheap filter comes first.** Rows 1, 2, 3, 6 and 7 cost nothing: no model was called. The sieve that decides whether a message "looks like an idea" is a handful of patterns that run locally.
- **The model has the last refusal, the code has the last word.** In rows 4 and 5 the model was asked. Once it chose silence itself; once it wanted to speak and the threshold said no.

## What the guardrails prevented

- **Applause.** Row 4 is the common case: the idea was fine. An agent that says "good idea" under every good idea is noise by lunchtime.
- **Leaks by enthusiasm.** Rows 2 and 3: a remark nobody asked for, in a room where not everyone expects a machine to be reading, is a small breach of manners at best.
- **An open tap.** Rows 5 and 6: a confidence threshold and a daily cap, both settings (`persona.spontaneous.minConfidence`, `maxPerDay`), both enforced by the code after the model has answered.
