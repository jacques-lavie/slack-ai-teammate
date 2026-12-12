# Plants that say when they are thirsty

*[Version française](README.md)*

One Python file, with no paid service: Ecowitt probes in the pots, one email every three days **only when a plant needs water**, with the dose for each and the total to prepare. Twelve large indoor plants have been living with it for months.

It is the companion of the **Chief Plant Officer** (`npm run archetype -- chief-plant-officer`): the agent chooses the plants for a place from a photo, this script keeps them alive.

## What it does

1. It reads the soil moisture of each probe through the official Ecowitt API (`api.ecowitt.net`, free, read-only).
2. It compares each value with the thresholds **of that plant**: to water, critical, waterlogged.
3. It groups the watering: everything that is dry, plus everything that will be dry before the next email, is done in one session.
4. It sends the summary through Gmail (text and HTML). Nothing to report: no email.

## What you need

- An Ecowitt gateway on your Wi-Fi (a GW3000 here; any gateway that reports to ecowitt.net will do).
- One soil-moisture probe per pot (WH51), each on its own channel.
- A Gmail account with two-step verification, to create an app password.
- Python 3.9 or later, on any machine that can run a scheduled job.

## Setting it up

**1. The probes.** Push one probe into each pot, halfway between the trunk and the rim. In the Ecowitt app, note which channel (CH1, CH2…) is which plant.

**2. The Ecowitt keys.** On ecowitt.net, in your account, open *API Keys* and create an *Application Key* and an *API Key*.

**3. The Gmail password.** On myaccount.google.com: Security, 2-Step Verification, App passwords. You get sixteen characters: that is `GMAIL_APP_PASSWORD`. Your real password is used nowhere.

**4. Your plants.** Open `main.py` and replace the `PLANTS` dictionary with yours. For each channel:

| Field | Meaning | How to find it |
|---|---|---|
| `low` | to water | the reading on the day the plant is visibly thirsty |
| `vlow` | critical | a few points under `low` |
| `high` | waterlogged | above it, let the pot dry |
| `refill` | the reading just after watering to saturation | water until it drains, read the probe an hour later |
| `dd` | points lost per day | `(refill − low) ÷ days observed` between two waterings |
| `water` | the full dose | what the pot drinks before it drains |

Two weeks of watching are enough for a first calibration. The twelve plants shipped in the file are a real example (a 2.5 m croton takes 6 L and lasts about ten days; a banana plant takes 2.5 L and lasts five).

**5. A try that sends nothing.**

```bash
pip install -r requirements.txt
ECOWITT_APP_KEY=... ECOWITT_API_KEY=... python main.py --html > plants.html
```

Open `plants.html`: it is the email, as a page. Only the two Ecowitt keys are needed.

**6. A real email.** Copy `.env.example`, fill it in, then:

```bash
ALERT_MODE=digest python main.py
```

`digest` always sends. The normal mode, `action`, sends only when there is something to do.

**7. Every three days.** With cron, at 6 pm:

```
0 18 */3 * * cd /path/to/ecowitt-plant-alerts && python main.py
```

Any host that runs scheduled jobs works too: declare the variables of `.env.example` and the command `python main.py`.

## The three ideas that matter

**The probe reads the surface only.** The top five to eight centimetres. In a deep pot the surface dries long before the root ball: a low percentage does not mean the plant is thirsty. The deeper the pot, the lower `low` must be, or you drown the plant.

**Full doses.** An email every three days means each watering has to last at least three days. So you water to saturation, until a little drains out, and you empty the saucer. The autonomy is computed: `(refill − low) ÷ dd`. If a plant cannot last three days even at saturation, the email says so and asks for a visit in between or a larger pot.

**One session.** The grouping window (four days) also picks up the plants that would dry before the next email. You take the watering can out once, with the total in litres already worked out. A watering you forgot comes back in the next email.

## Limits

- Capacitive probes give relative percentages: compare them within one pot, not from one pot to another.
- The emails are in French. For another language, translate the advice in `PLANTS` and the two functions `render_text` and `render_html`.
- The dashboard with photo tracking that goes with this script at its author's depends on a private site: it is not here. `--html` gives the essential.
