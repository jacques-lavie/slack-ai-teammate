#!/usr/bin/env python3
"""
Ecowitt -> alertes plantes par mail.

Interroge l'API officielle Ecowitt (api.ecowitt.net) pour relever l'humidite du
sol des capteurs d'une station (ici une GW3000A), mappe chaque canal a une plante,
evalue des seuils propres a chaque plante, puis envoie une synthese en francais
(HTML + texte) par Gmail SMTP aux destinataires de ALERT_TO.

Lance en cron TOUS LES 3 JOURS (18h Paris l'ete / 17h l'hiver ; cron
"0 16 */3 * *" en UTC, sur n'importe quel hebergeur ou sur votre machine) ; n'envoie un mail QUE si au moins une plante a besoin
d'eau (ou capteur muet) -> une synthese tous les 3 j max, pas de spam quotidien.

Corollaire de la cadence a 3 j : chaque dose annoncee est une dose PLEINE
(arrosage a saturation) et doit couvrir >= CYCLE_DAYS jours -> cf `refill` /
`autonomy_days`, et la fenetre de regroupement SESSION_WINDOW ramasse les
plantes qui secheraient avant le prochain mail. Aucune dependance payante :
- lecture = API officielle Ecowitt (Application Key + API Key, gratuit, read-only)
- envoi   = Gmail SMTP (GMAIL_USER + GMAIL_APP_PASSWORD, un mot de passe d'application)

Variables d'environnement attendues :
  ECOWITT_APP_KEY      Application Key (ecowitt.net/user/index -> API Keys)
  ECOWITT_API_KEY      API Key
  ECOWITT_MAC          (optionnel) MAC de la station ; sinon auto-decouverte
  GMAIL_USER           votre adresse Gmail (celle qui envoie)
  GMAIL_APP_PASSWORD   mot de passe d'application Gmail (16 car.)
  ALERT_TO             (optionnel) destinataires, separes par des virgules
                       defaut: GMAIL_USER (vous vous ecrivez a vous-meme)
  MAIL_FROM_NAME       (optionnel) nom affiche de l'expediteur, defaut "Mes plantes"
  PLANTS_URL           (optionnel) lien vers votre tableau de bord, ajoute au mail
                       quand des plantes sont en suivi manuel
  ALERT_MODE           "action" (defaut) = n'envoie que s'il faut arroser
                       "digest"          = envoie toujours (test)
                       "critical-only"   = n'envoie qu'en cas de stress critique

Sans Gmail : `python main.py --html > plantes.html` ecrit la meme synthese en
page HTML, sans rien envoyer (seules les deux cles Ecowitt sont alors requises).
"""

import os
import re
import sys
import smtplib
import datetime
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import requests

API_BASE = "https://api.ecowitt.net/api/v3"
TIMEOUT = 25

# --- Mapping canal -> plante + seuils propres a chaque plante -----------------
# Les % d'humidite sol des capteurs capacitifs sont RELATIFS et ne mesurent que
# les ~5-8 premiers cm. Sur un grand sujet en pot profond, cette couche de
# surface seche bien plus vite que la motte ou sont les racines : un % de surface
# bas ne veut donc PAS dire que la plante a soif. -> pour les pots les plus
# profonds, on BAISSE le seuil "a arroser" (on attend que la surface soit bien
# seche avant d'alerter), pour ne pas sur-arroser.
# Les douze plantes ci-dessous sont un EXEMPLE reel (un appartement, des pots de
# 0,6 a 8 L d'arrosage) : remplacez-les par les votres et recalibrez les seuils
# par observation (cf README).
#   low   = a arroser
#   vlow  = critique (sec) -> arroser maintenant
#   high  = trop gorge d'eau -> laisser secher / verifier drainage
# Verifiez le mapping canal->plante dans l'app Ecowitt (un canal par sonde). `dd` =
# vitesse de sechage surface estimee (%/jour) -> sert au REGROUPEMENT des
# arrosages : on batch les plantes qui seront seches d'ici SESSION_WINDOW (cf main).
#   refill = % de surface atteint apres un arrosage a saturation (haut de la
#            bande ideale). Avec `dd`, il donne l'autonomie reelle de la dose
#            -> c'est ce qui garantit les >= CYCLE_DAYS jours entre deux mails.
#   water  = dose PLEINE (une seule valeur, pas une fourchette) : depuis le
#            passage a un mail tous les 3 j, on arrose toujours a saturation
#            pour maximiser l'autonomie ; l'excedent s'ecoule, il ne noie pas.
PLANTS = {
    "soil_ch1": {"name": "Croton Iceton (250 cm)", "low": 28, "vlow": 20, "high": 80,
        "ideal": "30-58 %", "refill": 58, "water": "6 L", "dd": 3,
        "tip_dry": "La plus assoiffee : arrose des que la surface descend vers 28 %.",
        "tip_wet": "Substrat detrempe : espace les arrosages, verifie le drainage."},
    "soil_ch2": {"name": "Ficus microcarpa (250 cm, pot profond)", "low": 20, "vlow": 13, "high": 72,
        "ideal": "22-52 %", "refill": 52, "water": "8 L", "dd": 2,
        "tip_dry": "Gros pot profond : la sonde lit la surface (seche vite). Attends ~20 % avant d'arroser.",
        "tip_wet": "Le ficus craint l'exces : laisse secher."},
    "soil_ch3": {"name": "Pachira aquatica (200 cm)", "low": 18, "vlow": 12, "high": 62,
        "ideal": "20-48 %", "refill": 48, "water": "5 L", "dd": 1.5,
        "tip_dry": "Aime secher franchement : n'arrose que quand la surface est bien seche (~18 %).",
        "tip_wet": "Craint l'exces d'eau : laisse secher franchement avant d'arroser."},
    "soil_ch4": {"name": "Monstera XXL (170 cm)", "low": 22, "vlow": 15, "high": 75,
        "ideal": "24-52 %", "refill": 52, "water": "7 L", "dd": 2,
        "tip_dry": "Laisse secher les premiers cm, la motte reste humide plus bas. Arrose vers 22 %.",
        "tip_wet": "Evite l'eau stagnante (pourriture racinaire) : laisse secher."},
    "soil_ch5": {"name": "Bananier (Musa)", "low": 40, "vlow": 30, "high": 78,
        "ideal": "45-65 %", "refill": 65, "water": "2,5 L", "dd": 5,
        "tip_dry": "Le plus assoiffe : tres gourmand en eau + chaleur, garde le substrat toujours humide en croissance.",
        "tip_wet": "En hiver seulement, laisse un peu secher entre deux."},
    "soil_ch6": {"name": "Jasmin droit (Jasminum sambac)", "low": 30, "vlow": 22, "high": 70,
        "ideal": "35-55 %", "refill": 55, "water": "1,5 L", "dd": 3.5,
        "tip_dry": "Pot terre cuite = seche vite ; garde le substrat frais en croissance/floraison.",
        "tip_wet": "Hors floraison, laisse la surface secher un peu entre deux."},
    "soil_ch7": {"name": "Caryota mitis (palmier queue-de-poisson)", "low": 30, "vlow": 22, "high": 72,
        "ideal": "35-55 %", "refill": 55, "water": "2,5 L", "dd": 3,
        "tip_dry": "Aime rester frais : n'attends pas qu'il seche completement, surtout en ete.",
        "tip_wet": "Laisse le haut du pot secher entre deux pour eviter la pourriture."},
    "soil_ch8": {"name": "Calamondin (agrume)", "low": 27, "vlow": 18, "high": 65,
        "ideal": "30-50 %", "refill": 50, "water": "1,2 L", "dd": 3.5,
        "tip_dry": "Laisse secher 2-3 cm puis arrose abondamment ; pas d'eau stagnante dans la coupelle.",
        "tip_wet": "Racines sensibles au froid+humide : reduis nettement en hiver."},
    "soil_ch10": {"name": "Calathea (plante-paon)", "low": 38, "vlow": 30, "high": 72,
        "ideal": "45-60 %", "refill": 60, "water": "0,6 L", "dd": 4,
        "tip_dry": "Ne doit JAMAIS secher completement : garde toujours frais (eau non calcaire).",
        "tip_wet": "Frais mais pas detrempe : coupelle jamais pleine d'eau."},
    "soil_ch11": {"name": "Palmier de salon (Chamaedorea)", "low": 30, "vlow": 22, "high": 78,
        "ideal": "35-55 %", "refill": 55, "water": "0,6 L", "dd": 3.5,
        "tip_dry": "Garde-le legerement humide ; pointes brunes = air trop sec, brumise.",
        "tip_wet": "Ne le laisse pas tremper : laisse la surface secher un peu."},
    "soil_ch12": {"name": "Caoutchouc (Ficus elastica)", "low": 22, "vlow": 15, "high": 65,
        "ideal": "25-45 %", "refill": 45, "water": "1,5 L", "dd": 2,
        "tip_dry": "Laisse secher le haut du pot ; il pardonne l'oubli.",
        "tip_wet": "Feuilles jaunes qui tombent = trop d'eau : espace nettement."},
    "soil_ch13": {"name": "Jasmin gauche (Jasminum sambac)", "low": 30, "vlow": 22, "high": 70,
        "ideal": "35-55 %", "refill": 55, "water": "1,5 L", "dd": 3.5,
        "tip_dry": "Pot terre cuite = seche vite ; garde le substrat frais en croissance/floraison.",
        "tip_wet": "Hors floraison, laisse la surface secher un peu entre deux."},
}

# --- Plantes SANS capteur (suivi manuel) -------------------------------------
# Une plante sans sonde s'ajoute ici : {"name", "ideal", "water", "every"}, par
# exemple {"name": "Olivier (terrasse)", "ideal": "sec entre deux", "water": "3 L",
# "every": "10 jours"}. Elle est alors listee dans chaque mail, et un mail part a
# chaque passage du cron, puisque rien ne la mesure.
MANUAL_PLANTS = []
PLANTS_URL = os.environ.get("PLANTS_URL", "")

# ------------------------------------------------------------------------------


def env(name, default=None, required=False):
    v = os.environ.get(name, default)
    if required and not v:
        print(f"[FATAL] variable d'environnement manquante: {name}", file=sys.stderr)
        sys.exit(1)
    return v


def discover_mac(app_key, api_key):
    """Recupere le MAC de la 1re station du compte si ECOWITT_MAC absent."""
    r = requests.get(
        f"{API_BASE}/device/list",
        params={"application_key": app_key, "api_key": api_key,
                "limit": 50, "page": 1},
        timeout=TIMEOUT,
    )
    r.raise_for_status()
    d = r.json()
    if d.get("code") != 0:
        raise RuntimeError(f"device/list code={d.get('code')} msg={d.get('msg')}")
    items = (d.get("data") or {}).get("list") or []
    if not items:
        raise RuntimeError("aucune station sur le compte")
    # privilegie une station dont le nom contient GW3000 sinon la premiere
    for it in items:
        if "GW3000" in str(it.get("name", "")).upper() or \
           "GW3000" in str(it.get("stationtype", "")).upper():
            return it.get("mac") or it.get("imei")
    return items[0].get("mac") or items[0].get("imei")


def fetch_soil(app_key, api_key, mac):
    """Releve temps reel ; renvoie {soil_chN: pct(float), 'indoor': {...}}."""
    r = requests.get(
        f"{API_BASE}/device/real_time",
        params={"application_key": app_key, "api_key": api_key,
                "mac": mac, "call_back": "all", "temp_unitid": 1},
        timeout=TIMEOUT,
    )
    r.raise_for_status()
    d = r.json()
    if d.get("code") != 0:
        raise RuntimeError(f"real_time code={d.get('code')} msg={d.get('msg')}")
    data = d.get("data") or {}

    out = {"soil": {}, "indoor": {}}
    for key, block in data.items():
        if not isinstance(block, dict):
            continue
        if key.startswith("soil_ch"):
            # le sous-objet peut s'appeler soilmoisture/humidity ; on prend le 1er % trouve
            for sub in block.values():
                if isinstance(sub, dict) and str(sub.get("unit", "")).strip() in ("%", ""):
                    try:
                        out["soil"][key] = float(sub.get("value"))
                        break
                    except (TypeError, ValueError):
                        pass
    # contexte interieur (temperature/humidite) si dispo
    indoor = data.get("indoor") or {}
    if isinstance(indoor, dict):
        try:
            out["indoor"]["temp"] = indoor.get("temperature", {}).get("value")
            out["indoor"]["hum"] = indoor.get("humidity", {}).get("value")
        except Exception:
            pass
    return out


CYCLE_DAYS = 3      # cadence du mail : une synthese tous les 3 jours (celle du cron)
SAFETY_DAYS = 1     # marge : le cron */3 peut sauter a 3 j pleins en fin de mois
# Fenetre de regroupement : on doit ramasser MAINTENANT toute plante qui sera
# seche avant le prochain mail, sinon personne ne le saura d'ici la.
SESSION_WINDOW = CYCLE_DAYS + SAFETY_DAYS


def eta_days(pct, cfg):
    """Jours estimes avant que la surface atteigne le seuil 'low' (a arroser)."""
    if pct is None:
        return None
    dd = cfg.get("dd", 3) or 3
    return max(0.0, (pct - cfg["low"]) / dd)


def autonomy_days(cfg):
    """Jours tenus par la dose PLEINE : la surface remonte a `refill` puis seche
    de `dd` %/jour jusqu'a `low`. C'est ce chiffre qui doit couvrir CYCLE_DAYS."""
    dd = cfg.get("dd", 3) or 3
    refill = cfg.get("refill")
    if refill is None:
        return None
    return max(0.0, (refill - cfg["low"]) / dd)


def dose_text(cfg):
    """Conseil de dose + autonomie annoncee. On arrose a saturation : c'est le
    maximum que le pot retient, donc le maximum d'autonomie possible."""
    dose = cfg.get("water")
    if not dose:
        return ""
    auto = autonomy_days(cfg)
    txt = (f" Donne ~{dose} en une fois, jusqu'a un leger ecoulement au fond, "
           f"puis vide la soucoupe.")
    if auto is None:
        return txt
    if auto < CYCLE_DAYS:
        # Le pot ne peut pas retenir de quoi tenir un cycle -> inutile d'en verser
        # plus (ca s'ecoule), il faut un passage intermediaire.
        return txt + (f" ATTENTION : meme a saturation cette plante ne tient que "
                      f"~{auto:.1f} j (< {CYCLE_DAYS} j) -> prevois un passage "
                      f"intermediaire ou un pot/reserve plus grand.")
    return txt + f" Cette dose tient ~{round(auto)} j (>= {CYCLE_DAYS} j, tranquille jusqu'au prochain mail)."


def litres(dose):
    """'2,5 L' -> 2.5. Renvoie None si non parsable (pas de dose connue)."""
    if not dose:
        return None
    m = re.search(r"([\d]+(?:[.,]\d+)?)", str(dose))
    return float(m.group(1).replace(",", ".")) if m else None


def fmt_l(v):
    """4.0 -> '4 L' ; 2.5 -> '2,5 L' (format FR)."""
    s = f"{v:.1f}".rstrip("0").rstrip(".")
    return s.replace(".", ",") + " L"


def total_litres(to_water):
    vals = [litres(w.get("water")) for w in to_water]
    vals = [v for v in vals if v is not None]
    return sum(vals) if vals else None


def status_for(pct, cfg):
    """Renvoie (rang, etiquette, emoji, conseil). rang: 0=ok/bientot ... 3=critique."""
    if pct is None:
        return (1, "capteur muet", "[?]", "Pas de releve : verifie le capteur / la pile.")
    dose_txt = dose_text(cfg)
    if pct <= cfg["vlow"]:
        return (3, "CRITIQUE - sec", "[!!]", "A arroser maintenant. " + cfg["tip_dry"] + dose_txt)
    if pct <= cfg["low"]:
        return (2, "a arroser", "[!]", cfg["tip_dry"] + dose_txt)
    if pct >= cfg["high"]:
        return (2, "trop gorge", "[~]", cfg["tip_wet"])
    eta = eta_days(pct, cfg)
    if eta is not None and eta <= SESSION_WINDOW:
        return (0, f"bientot (~{round(eta)} j)", "[.]",
                f"Sera sec avant le prochain mail (dans {CYCLE_DAYS} j) : arrose-la "
                f"maintenant avec les autres." + dose_txt)
    return (0, "ok", "[ok]", f"RAS (ideal {cfg['ideal']}, ~{round(eta) if eta is not None else '?'} j).")


def build_report(soil):
    """Regroupe les arrosages : la SESSION = plantes a arroser maintenant + celles
    qui seront seches d'ici SESSION_WINDOW jours -> on les fait ensemble, a
    saturation, et la dose tient jusqu'au mail suivant. Si une plante reste sous
    le seuil (oubli), elle ressort dans la session du prochain mail (dans 3 j)."""
    rows = []
    worst = 0
    to_water = []
    gorged = []
    for ch, cfg in PLANTS.items():
        pct = soil.get(ch)
        rank, label, emoji, advice = status_for(pct, cfg)
        worst = max(worst, rank)
        eta = eta_days(pct, cfg)
        if pct is not None:
            if pct >= cfg["high"]:
                gorged.append(cfg["name"])
            elif pct <= cfg["low"] or (eta is not None and eta <= SESSION_WINDOW):
                to_water.append({"name": cfg["name"], "water": cfg.get("water"),
                                 "pct": pct, "eta": 0.0 if pct <= cfg["low"] else eta,
                                 "autonomy": autonomy_days(cfg),
                                 "urgent": pct <= cfg["vlow"]})
        rows.append({
            "ch": ch, "name": cfg["name"], "pct": pct,
            "rank": rank, "label": label, "emoji": emoji,
            "advice": advice, "ideal": cfg["ideal"], "water": cfg.get("water"), "eta": eta,
        })
    to_water.sort(key=lambda w: (w["eta"], w["pct"]))           # plus urgent d'abord
    rows.sort(key=lambda r: (-r["rank"], r["eta"] if r["eta"] is not None else 99))
    return rows, worst, to_water, gorged


def render_text(rows, worst, to_water, gorged, indoor):
    head = "Tout va bien cote arrosage."
    if worst >= 3:
        head = "ALERTE : une plante est en stress hydrique critique."
    elif to_water:
        head = "Session d'arrosage a faire ce soir."
    lines = [head, ""]
    if to_water:
        lines.append(f"SESSION GROUPEE (a faire en une fois ; prochain mail dans {CYCLE_DAYS} j) :")
        for w in to_water:
            flag = "  [!] SEC - " if w["eta"] <= 0 else "  [.] bientot - "
            dose = f" : {w['water']}" if w.get("water") else ""
            auto = f" (tient ~{round(w['autonomy'])} j)" if w.get("autonomy") else ""
            lines.append(flag + w["name"] + dose + auto)
        lines.append("")
        total = total_litres(to_water)
        if total:
            lines.append(f"  Total a preparer : ~{fmt_l(total)} d'eau.")
            lines.append("")
        lines.append("  Chaque dose est une dose PLEINE : verse jusqu'a un leger "
                     f"ecoulement au fond -> de quoi tenir les {CYCLE_DAYS} j "
                     "jusqu'au prochain mail (souvent plus). Vide les soucoupes apres.")
        lines.append("")
    if gorged:
        lines.append("Trop gorge (laisser secher, NE PAS arroser) : " + ", ".join(gorged))
        lines.append("")
    for r in rows:
        p = "n/a" if r["pct"] is None else f"{r['pct']:.0f}%"
        lines.append(f"{r['emoji']} {r['name']} - {p} ({r['label']})")
        lines.append(f"    {r['advice']}")
    if indoor.get("temp") is not None:
        lines.append("")
        lines.append(f"Ambiance interieure : {indoor.get('temp')} C / {indoor.get('hum')} % HR")
    lines.append("")
    lines.append(f"Station Ecowitt GW3000A - synthese tous les {CYCLE_DAYS} jours, "
                 "envoyee quand une plante a besoin d'eau. Les doses sont pleines "
                 f"et couvrent les {CYCLE_DAYS} j jusqu'au prochain mail ; si un "
                 f"arrosage est oublie, la plante ressort dans {CYCLE_DAYS} j.")
    lines.append("Rappel : la sonde mesure la surface ; en pot profond la motte "
                 "reste plus humide que ce % ne le suggere.")
    return "\n".join(lines)


def render_html(rows, worst, to_water, gorged, indoor, stamp, extra=""):
    color = {0: "#2e7d32", 2: "#ef6c00", 3: "#c62828"}
    head = "Tout va bien cote arrosage 🌿"
    bg = "#2e7d32"
    if worst >= 3:
        head = "🚨 Stress hydrique critique"
        bg = "#c62828"
    elif to_water:
        head = "💧 Session d'arrosage ce soir"
        bg = "#ef6c00"

    trs = []
    for r in rows:
        p = "n/a" if r["pct"] is None else f"{r['pct']:.0f}%"
        c = color.get(r["rank"], "#ef6c00")
        trs.append(f"""
        <tr>
          <td style="padding:10px 12px;border-bottom:1px solid #eee;font-weight:600;">{r['name']}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #eee;text-align:center;font-size:18px;font-weight:700;color:{c};">{p}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #eee;color:{c};font-weight:600;white-space:nowrap;">{r['label']}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #eee;color:#555;font-size:13px;">{r['advice']}</td>
        </tr>""")

    water = ""
    if to_water:
        def _li(w):
            dot = "🔴" if w["eta"] <= 0 else "🟡"
            dose = f' &mdash; <b style="color:#ef6c00;">{w["water"]}</b>' if w.get("water") else ""
            auto = (f' <span style="color:#2e7d32;font-size:12px;">tient ~{round(w["autonomy"])} j</span>'
                    if w.get("autonomy") else "")
            soon = "" if w["eta"] <= 0 else ' <span style="color:#999;font-size:12px;">(bientot sec)</span>'
            return f'<li style="margin:4px 0;"><b>{dot} {w["name"]}</b>{dose}{auto}{soon}</li>'
        lis = "".join(_li(w) for w in to_water)
        total = total_litres(to_water)
        tot = (f'<div style="margin-top:8px;font-size:13px;color:#c8631a;">'
               f'<b>Total a preparer : ~{fmt_l(total)}</b></div>') if total else ""
        water = (
            f'<div style="margin:0 0 16px;padding:12px 14px;background:#fff6ed;border-radius:10px;border:1px solid #ffe0c2;">'
            f'<div style="font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#c8631a;font-weight:700;margin-bottom:6px;">'
            f'Session groupee &mdash; a faire en une fois (prochain mail dans {CYCLE_DAYS} j)</div>'
            f'<ul style="margin:0;padding-left:18px;font-size:14px;color:#444;">{lis}</ul>'
            f'{tot}'
            f'<div style="margin-top:8px;font-size:12px;color:#8a6a4a;">Doses <b>pleines</b> : verse '
            f'jusqu&rsquo;a un leger ecoulement au fond &mdash; de quoi tenir les {CYCLE_DAYS} j jusqu&rsquo;au '
            f'prochain mail (souvent plus). Vide les soucoupes apres.</div></div>')

    gorge = ""
    if gorged:
        gorge = (f'<p style="margin:0 0 14px;font-size:13px;color:#1565c0;">'
                 f'<b>Trop gorge</b> (laisser secher, ne pas arroser) : {", ".join(gorged)}</p>')

    amb = ""
    if indoor.get("temp") is not None:
        amb = f'<p style="margin:14px 0 0;color:#888;font-size:12px;">Ambiance : {indoor.get("temp")} °C · {indoor.get("hum")} % HR</p>'

    return f"""<!doctype html><html><body style="margin:0;background:#f4f4f5;padding:20px;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;">
      <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,.08);">
        <div style="background:{bg};color:#fff;padding:18px 22px;">
          <div style="font-size:19px;font-weight:700;">{head}</div>
          <div style="font-size:12px;opacity:.85;margin-top:3px;">Mes plantes · {stamp}</div>
        </div>
        <div style="padding:20px 22px;">
          {water}
          {gorge}
          <table style="width:100%;border-collapse:collapse;font-size:14px;">
            <thead><tr style="text-align:left;color:#999;font-size:11px;text-transform:uppercase;letter-spacing:.04em;">
              <th style="padding:0 12px 8px;">Plante</th><th style="padding:0 12px 8px;text-align:center;">Sol</th><th style="padding:0 12px 8px;">Etat</th><th style="padding:0 12px 8px;">Conseil</th>
            </tr></thead>
            <tbody>{''.join(trs)}</tbody>
          </table>
          {amb}
          {extra}
          <p style="margin:18px 0 0;color:#bbb;font-size:11px;">Station Ecowitt GW3000A · synthese tous les {CYCLE_DAYS} jours. Doses pleines, calibrees pour tenir jusqu&rsquo;au prochain mail ; si un arrosage est oublie, la plante ressort dans {CYCLE_DAYS} j. La sonde mesure la surface : en pot profond la motte reste plus humide.</p>
        </div>
      </div>
    </body></html>"""


def manual_text():
    if not MANUAL_PLANTS:
        return ""
    lines = ["", "Suivi manuel (pas de capteur) - a verifier a la main :"]
    for m in MANUAL_PLANTS:
        lines.append(f"    - {m['name']} : ideal {m['ideal']}, ~{m['water']} tous les {m['every']}")
    if PLANTS_URL:
        lines.append(f"    Tableau de bord : {PLANTS_URL}")
    return "\n".join(lines)


def manual_html():
    if not MANUAL_PLANTS:
        return ""
    items = "".join(
        f'<li style="margin:4px 0;"><b>{m["name"]}</b> — ideal {m["ideal"]}, '
        f'~{m["water"]} tous les {m["every"]}</li>'
        for m in MANUAL_PLANTS)
    link = (f'<div style="margin-top:8px;font-size:12px;"><a href="{PLANTS_URL}" '
            'style="color:#2f3f26;font-weight:600;">Tableau de bord &rarr;</a></div>') if PLANTS_URL else ""
    return (
        '<div style="margin:16px 0 0;padding:12px 14px;background:#f6f7f4;border-radius:10px;">'
        '<div style="font-size:11px;text-transform:uppercase;letter-spacing:.05em;'
        'color:#8a7d63;margin-bottom:6px;font-weight:700;">Suivi manuel (sans capteur)</div>'
        f'<ul style="margin:0;padding-left:18px;font-size:13px;color:#555;">{items}</ul>'
        f'{link}</div>')


def send_mail(subject, text_body, html_body, recipients):
    user = env("GMAIL_USER", required=True)
    pwd = env("GMAIL_APP_PASSWORD", required=True)
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"{env('MAIL_FROM_NAME', 'Mes plantes')} <{user}>"
    msg["To"] = ", ".join(recipients)
    msg.attach(MIMEText(text_body, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=TIMEOUT) as s:
        s.login(user, pwd)
        s.sendmail(user, recipients, msg.as_string())


def main():
    app_key = env("ECOWITT_APP_KEY", required=True)
    api_key = env("ECOWITT_API_KEY", required=True)
    mac = env("ECOWITT_MAC")
    # action  (defaut) : envoie seulement s'il y a quelque chose a faire
    #                    (au moins une plante a arroser/gorgee, ou capteur muet)
    # digest           : envoie toujours (utile pour un test)
    # critical-only    : envoie seulement si une plante est en stress critique
    mode = (env("ALERT_MODE", "action") or "action").lower()
    # --html : pas de mail. La meme synthese sort en page HTML sur la sortie
    # standard (python main.py --html > plantes.html) : pour essayer sans Gmail,
    # ou pour un petit tableau de bord que le cron regenere.
    html_only = "--html" in sys.argv[1:]
    log = sys.stderr if html_only else sys.stdout
    recipients = [] if html_only else [
        a.strip() for a in (env("ALERT_TO") or env("GMAIL_USER", required=True)).split(",") if a.strip()]

    if not mac:
        mac = discover_mac(app_key, api_key)
        print(f"[info] MAC auto-decouvert: {mac}", file=log)

    soil = fetch_soil(app_key, api_key, mac)
    rows, worst, to_water, gorged = build_report(soil.get("soil", {}))
    indoor = soil.get("indoor", {})

    print("[releve] " + " | ".join(
        f"{r['name'].split('(')[0].strip()}={'n/a' if r['pct'] is None else int(r['pct'])}%({r['label']})"
        for r in rows), file=log)

    if html_only:
        stamp = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")
        print(render_html(rows, worst, to_water, gorged, indoor, stamp, extra=manual_html()))
        return

    has_mute = any(r["label"] == "capteur muet" for r in rows)
    # Une session est due des qu'au moins une plante est a arroser OU le sera avant
    # le prochain mail (SESSION_WINDOW). Le cron ne tournant plus que tous les 3 j,
    # un arrosage oublie n'est rattrape qu'au mail suivant : c'est justement pour ca
    # que les doses sont pleines (marge >= CYCLE_DAYS, cf autonomy_days).
    if mode == "digest":
        should_send = True
    elif mode == "critical-only":
        should_send = worst >= 3
    else:  # action
        should_send = bool(to_water) or bool(gorged) or has_mute

    # Plantes SANS capteur (suivi manuel) : aucune sonde pour declencher l'alerte,
    # donc on force l'envoi a chaque run. Avant la cadence a 3 j c'etait un rappel
    # hebdo cale sur le lundi -- inutilisable avec un cron */3, qui ne tombe un
    # lundi qu'une fois sur trois. Tous les 3 j est de toute facon plus sur.
    weekly_manual = mode != "critical-only" and bool(MANUAL_PLANTS)
    should_send = should_send or weekly_manual

    if not should_send:
        print(f"[info] mode {mode} et rien a signaler -> pas d'envoi.")
        return

    stamp = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")
    n = len(to_water)
    if worst >= 3:
        subject = "🚨 Plantes : arrosage urgent"
    elif to_water:
        subject = f"💧 Plantes : session d'arrosage ({n} plante{'s' if n > 1 else ''})"
    elif weekly_manual:
        subject = "🌿 Plantes : point + suivi manuel"
    else:
        subject = "🌿 Plantes : tout va bien"

    text_body = render_text(rows, worst, to_water, gorged, indoor) + manual_text()
    html_body = render_html(rows, worst, to_water, gorged, indoor, stamp, extra=manual_html())
    send_mail(subject, text_body, html_body, recipients)
    print(f"[ok] mail envoye a {', '.join(recipients)}")


if __name__ == "__main__":
    main()
