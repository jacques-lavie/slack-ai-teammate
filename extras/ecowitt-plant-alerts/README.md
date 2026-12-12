# Des plantes qui préviennent quand elles ont soif

*[English version](README.en.md)*

Un seul fichier Python, sans service payant : des sondes Ecowitt plantées dans les pots, un mail tous les trois jours **seulement quand une plante a besoin d'eau**, avec la dose à verser pour chacune et le total à préparer. Douze grandes plantes d'intérieur vivent avec depuis des mois.

C'est le compagnon du **Chief Plant Officer** (`npm run archetype -- chief-plant-officer`) : l'agent choisit les plantes d'un lieu d'après une photo, ce script les garde en vie.

## Ce qu'il fait

1. Il lit l'humidité du sol de chaque sonde par l'API officielle Ecowitt (`api.ecowitt.net`, gratuite, en lecture seule).
2. Il compare chaque valeur aux seuils **de cette plante-là** : à arroser, critique, trop gorgée.
3. Il regroupe les arrosages : tout ce qui est sec, plus tout ce qui le sera avant le prochain mail, se fait en une seule session.
4. Il envoie la synthèse par Gmail (texte et HTML). Rien à signaler : aucun mail.

## Ce qu'il faut

- Une passerelle Ecowitt reliée au Wi-Fi (ici une GW3000 ; toute passerelle qui remonte ses mesures sur ecowitt.net convient).
- Une sonde d'humidité du sol par pot (WH51), chacune sur son canal.
- Un compte Gmail avec la validation en deux étapes, pour créer un mot de passe d'application.
- Python 3.9 ou plus récent, sur n'importe quelle machine qui sait lancer une tâche planifiée.

## Mise en route

**1. Les sondes.** Enfoncez une sonde par pot, à mi-distance entre le tronc et le bord. Dans l'application Ecowitt, notez quel canal (CH1, CH2…) correspond à quelle plante.

**2. Les clés Ecowitt.** Sur ecowitt.net, dans votre compte, ouvrez *API Keys* et créez une *Application Key* et une *API Key*.

**3. Le mot de passe Gmail.** Sur myaccount.google.com : Sécurité, Validation en deux étapes, Mots de passe des applications. Vous obtenez seize caractères : c'est `GMAIL_APP_PASSWORD`. Votre vrai mot de passe ne sert nulle part.

**4. Vos plantes.** Ouvrez `main.py` et remplacez le dictionnaire `PLANTS` par les vôtres. Pour chaque canal :

| Champ | Sens | Comment le trouver |
|---|---|---|
| `low` | à arroser | la valeur lue le jour où la plante a visiblement soif |
| `vlow` | critique | quelques points sous `low` |
| `high` | trop gorgée | au-dessus, on laisse sécher |
| `refill` | la valeur juste après un arrosage à saturation | arrosez jusqu'à écoulement, lisez la sonde une heure après |
| `dd` | points perdus par jour | `(refill − low) ÷ jours observés` entre deux arrosages |
| `water` | la dose pleine | ce que le pot boit avant de s'écouler |

Deux semaines d'observation suffisent pour un premier réglage. Les douze plantes livrées dans le fichier sont un exemple réel :

| Plante | À arroser | Critique | Trop gorgée | Dose pleine | Tient |
|---|---|---|---|---|---|
| Croton (250 cm) | < 28 % | < 20 % | > 80 % | 6 L | ~10 j |
| Ficus microcarpa (250 cm, pot profond) | < 20 % | < 13 % | > 72 % | 8 L | ~16 j |
| Pachira (200 cm) | < 18 % | < 12 % | > 62 % | 5 L | ~20 j |
| Monstera (170 cm) | < 22 % | < 15 % | > 75 % | 7 L | ~15 j |
| Bananier | < 40 % | < 30 % | > 78 % | 2,5 L | ~5 j |
| Calathea | < 38 % | < 30 % | > 72 % | 0,6 L | ~6 j |

**5. Un essai sans rien envoyer.**

```bash
pip install -r requirements.txt
ECOWITT_APP_KEY=... ECOWITT_API_KEY=... python main.py --html > plantes.html
```

Ouvrez `plantes.html` : c'est le mail, en page. Seules les deux clés Ecowitt sont nécessaires.

**6. Un vrai mail.** Copiez `.env.example`, remplissez-le, puis :

```bash
ALERT_MODE=digest python main.py
```

`digest` envoie toujours. Le mode normal, `action`, n'envoie que s'il y a quelque chose à faire.

**7. Tous les trois jours.** Avec cron, à 18 h :

```
0 18 */3 * * cd /chemin/vers/ecowitt-plant-alerts && python main.py
```

N'importe quel hébergeur qui lance des tâches planifiées convient aussi : déclarez les variables de `.env.example` et la commande `python main.py`.

## Les trois idées qui comptent

**La sonde ne lit que la surface.** Les cinq à huit premiers centimètres. Dans un pot profond, la surface sèche bien avant la motte : un pourcentage bas ne veut pas dire que la plante a soif. Plus le pot est profond, plus le seuil `low` doit être bas, sinon on noie la plante.

**Des doses pleines.** Un mail tous les trois jours veut dire que chaque arrosage doit tenir au moins trois jours. On arrose donc à saturation, jusqu'à un léger écoulement, et on vide la soucoupe. L'autonomie se calcule : `(refill − low) ÷ dd`. Si une plante ne tient pas trois jours même à saturation, le mail le dit et demande un passage intermédiaire ou un pot plus grand.

**Une seule session.** La fenêtre de regroupement (quatre jours) ramasse aussi les plantes qui sécheraient avant le prochain mail. On sort l'arrosoir une fois, avec le total en litres déjà calculé. Un arrosage oublié ressort au mail suivant.

## Limites

- Les pourcentages des sondes capacitives sont relatifs : ils se comparent dans le même pot, pas d'un pot à l'autre.
- Les mails sont en français. Pour une autre langue, traduisez les conseils de `PLANTS` et les deux fonctions `render_text` et `render_html`.
- Le tableau de bord avec suivi photo qui accompagne ce script chez son auteur dépend d'un site privé : il n'est pas ici. `--html` en donne l'essentiel.
