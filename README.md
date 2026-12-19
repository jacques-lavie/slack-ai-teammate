# la.vie

*C'est la.vie.*

> — C'est une révolte, Sire ?\
> — Non, c'est la révolution humaniste.

**la.vie** est un modèle d'équipe où des agents IA travaillent à côté des humains, dans leur messagerie : chacun a un prénom, un caractère, une façon d'écrire réglée sur le profil du dirigeant, et des accès larges tenus par des garde-fous. Ce dépôt, `slack-ai-teammate`, en est le code : pour Slack d'abord, et à l'essai pour Microsoft Teams et Mattermost.

Autour de l'agent principal, selon ce que vous activez : un second agent qui porte le regard du fondateur et débat avec le premier, devant l'équipe, en quatre répliques au plus ; vingt agents types à embaucher ; un Fantôme IA qui répond pour un collègue en congé ; un salon de 212 invités, de Nietzsche à Zeus, qu'on appelle dans un fil pour lire un sujet à travers une œuvre ; et, pour qui n'a ni Slack, ni Teams, ni Mattermost, un chat qui s'ouvre dans le navigateur.

**Libre et gratuit** : tout le code est ici, sous licence MIT. Vous le lancez chez vous, avec vos propres clés.

**Le site** : [lavie.app](https://lavie.app) résume ce dépôt en exemples, et ouvre un simulateur où faire débattre deux agents, deux invités, ou votre propre Fantôme IA. Il se lit en dix langues, et s'ouvre dans celle de votre navigateur.

**Une idée, une correction ?** Proposez un invité, un agent type, ou corrigez une fiche : [ouvrez une issue](https://github.com/jacques-lavie/slack-ai-teammate/issues/new/choose) ou une [discussion](https://github.com/jacques-lavie/slack-ai-teammate/discussions). Le détail est [plus bas](#proposer-une-idée-corriger-une-fiche).

[English version](README.en.md)

Un fil inventé, chez Acme, pour voir ce que cela donne :

> **Léa** Une idée : on ouvre le chat client le dimanche. Beaucoup de commandes calent ce jour-là. LucIA, FlorIAn : débattez-en.
>
> **LucIA** [thèse] Ça tient. Le dimanche pèse 18 % des visites, et sur les paniers abandonnés ce jour-là, 4 sur 10 l'ont été après une question restée sans réponse, presque toujours sur les délais ou les retours. J'ouvrirais le chat de 10 h à 18 h, à tour de rôle.
>
> **FlorIAn** [antithèse] Un chat ouvert le dimanche, c'est un dimanche fermé pour quelqu'un de l'équipe. Affichez plutôt « réponse lundi avant 10 h » sous les questions qui reviennent : le client veut savoir qu'on l'a lu, pas qu'on veille.
>
> **LucIA** [synthèse] Accordé : j'ai compté les visites, pas les dimanches. Délais et retours, une page y répond aussi bien qu'une personne. Je retire le tour de rôle.\
> À trancher : la page seule, ou la page et un essai de chat un dimanche par mois avec des volontaires. Dans le second cas, c'est à l'équipe support de dire si elle en veut.

LucIA est l'agent métier : c'est elle qui a les accès et les chiffres. FlorIAn est le persona du fondateur : il n'a que le fil sous les yeux et une façon de travailler. Il lui restait une réplique ; n'ayant rien à ajouter, il s'est tu, et le fil s'arrête là. Personne n'a tranché à la place de l'équipe. D'autres fils commentés sont dans [`examples/`](examples/README.md).

## Pourquoi faire débattre des agents ?

- Un agent seul donne une réponse plausible, et une réponse plausible ne se discute pas : on la suit.
- Deux agents aux angles opposés, l'un qui tient les chiffres, l'autre qui tient le regard du fondateur, font sortir l'objection avant que l'équipe ait perdu une semaine.
- La dernière ligne du débat dit ce qu'il reste à trancher, et ce que le choix change pour ceux qui l'exécuteront.
- Les plafonds gardent le fil lisible : deux répliques par agent, 420 caractères chacune, le silence par défaut, et aucune boucle possible puisque c'est le code qui donne la parole.
- Les humains tranchent toujours. Un agent donne un avis, jamais une décision.

## Ce que ça fait

- **Humanisé, pas déguisé.** L'agent a une fiche : un prénom, un rôle étroit, un caractère, une voix. Il répond dans le fil, met une réaction pendant qu'il travaille, se présente quand on l'ajoute à un canal. Il dit qu'il est une IA dès qu'on le lui demande.
- **Réglé sur le dirigeant.** Vous donnez le type MBTI de la personne qui dirige l'équipe. Le code en tire des règles d'écriture : écrire comme elle aime lire, et couvrir ce qu'elle laisse de côté. Les quatre lettres ne sont jamais transmises au modèle, qui ne peut donc pas les citer.
- **Des accès larges.** Lire les canaux, les fils et les fichiers, chercher dans tout l'espace, retrouver quelqu'un, garder des notes, chercher sur le web, interroger vos API et vos serveurs MCP, poster ailleurs ou écrire à quelqu'un.
- **Tenu.** Personne n'obtient par l'agent ce qu'il ne pourrait pas lire lui-même dans Slack. Toute écriture au nom de quelqu'un attend un accord humain. Un plafond de dépense par jour, un mode écoute seule et le silence par défaut sont écrits dans le code, pas laissés au modèle.
- **Il sait où il est.** Chaque agent lit dans quel lieu on lui parle : canal public, canal privé, message direct. Si on l'interpelle dans une conversation où il n'a pas été ajouté, il ne voit que le message et le sait : il répond à ce que le message permet, dit en une incise qu'il ne voit pas ce qui précède, et demande une fois à être ajouté (`/invite`) pour pouvoir lire la suite. Il ne devine jamais ce qui s'est dit avant.
- **Empathe par défaut.** Chaque agent lit l'état de la personne avant de répondre et ajuste sa réponse : l'essentiel d'abord pour qui est pressé, quelques mots pour une difficulté, jamais un reproche pour une erreur. En actes, pas en formules.
- **Vingt agents types à embaucher.** Une ergonome docteure en Feng Shui et en ergonomie occidentale, une Chief Happiness Officer, un macro-économiste, un Chief Chaos Officer, un Productiviste qui compte les mois de vie qu'une habitude rend, un statisticien docteur qui connaît les théories du prix, une Chief Plant Officer qui choisit les plantes d'un lieu d'après une photo, une romantique pragmatique, une poète qui écrit un poème par an, un Outilleur qui lit vos messages, à votre demande, et vous dit quels outils vous iraient, un Psychologue qui propose le questionnaire des seize types et écrit en privé à ceux qui le demandent, un comptable, un designer… Une commande écrit la fiche. Voir [Les agents types](#les-agents-types).
- **Un salon de 212 invités.** « Invite Nietzsche », « qu'en dirait Sun Tzu ? » : une IA lit votre sujet à travers l'œuvre et répond sous le nom « Nietzsche IA ». Vingt-cinq auteurs en fiches longues, un néodarwinien, les personnages de *Game of Thrones*, trois figures par type MBTI, un penseur par pays, deux penseurs par discipline, les dieux grecs et romains, les seize types, vingt-neuf caractères nationaux, six façons de penser. Quand on n'invite personne en particulier, c'est Nietzsche qui vient. Une lecture, jamais une décision. Voir [Le salon](#le-salon).
- **Un chat gratuit, sans Slack.** `npm run chat` ouvre une salle dans le navigateur : les invités et les agents y sont tous, deux d'entre eux peuvent débattre entre eux, et le modèle peut tourner sur votre machine, sans clé ni facture. Voir [Le chat](#le-chat).
- **Des plantes qui préviennent.** En prime, le script qui lit des sondes Ecowitt et écrit quand une plante a soif, avec la dose à verser. Voir [`extras/ecowitt-plant-alerts/`](extras/ecowitt-plant-alerts/README.md).
- **Slack, et à l'essai Teams et Mattermost.** Les mêmes agents et les mêmes règles sur trois messageries. Voir [Teams et Mattermost](#teams-et-mattermost).
- **Un Fantôme IA par membre.** Une IA qui répond aux questions de travail adressées à un collègue en congé, à partir de ses messages professionnels et de ce qu'il a choisi de partager. Rien de privé, accord de la personne obligatoire, et c'est l'entreprise qui décide quand il peut parler. Voir [Le Fantôme IA](#le-fantôme-ia).
- **Un prénom qui dit « IA ».** Tous les agents portent un prénom français avec « IA » en capitales, et un fantôme signe chacun de ses messages : personne ne prend une IA pour un collègue.
- **Du côté de l'équipe.** Tous les agents portent la même règle : servir l'entreprise et les personnes qui y travaillent, peser les deux, et le dire quand elles tirent en sens contraire. Voir [Utile, et du côté de l'équipe](#utile-et-du-côté-de-léquipe).
- **Le regard du fondateur, sans le fondateur.** Un second agent, facultatif, tire son caractère de la façon d'écrire et de travailler du fondateur. Il donne un avis sur les idées, n'a aucun outil, ne décide rien et ne parle jamais en son nom. Voir [Persona du fondateur](#persona-du-fondateur).
- **Des débats courts.** Les deux agents peuvent se répondre dans un fil : thèse, antithèse, synthèse, puis la main revient aux humains. Voir [Débats entre agents](#débats-entre-agents).

Le tout tient en un processus Node, connecté à Slack en Socket Mode (aucune adresse publique à exposer) et à l'API Claude par le SDK officiel.

## Démarrer

Il faut Node 20 ou plus, un espace Slack où vous pouvez créer une app, et une clé API Anthropic.

1. **Créer l'app Slack.** Sur [api.slack.com/apps](https://api.slack.com/apps), « Create New App », « From a manifest », puis collez [`slack-app-manifest.yaml`](slack-app-manifest.yaml) après y avoir mis le prénom de votre agent. Installez l'app dans l'espace.
2. **Récupérer les jetons.** Le jeton du bot (`xoxb-`, page « OAuth & Permissions ») et un jeton d'app avec la portée `connections:write` (`xapp-`, page « Basic Information »).
3. **Configurer.**

   ```bash
   npm install
   ```

   ```bash
   cp .env.example .env
   ```

   ```bash
   cp config/agent.exemple.fr.yaml config/agent.yaml
   ```

   Renseignez les jetons et `ANTHROPIC_API_KEY` dans `.env`, puis la fiche de l'agent dans `config/agent.yaml`. Ces deux fichiers sont ignorés par git.
4. **Lire la consigne produite**, sans rien appeler :

   ```bash
   npm run dry-run -- --prompt
   ```

5. **Lancer.**

   ```bash
   npm start
   ```

L'exemple démarre en **écoute seule** (`behavior.mode: listen`) : l'agent lit, réfléchit, et écrit ce qu'il aurait répondu dans `data/drafts.jsonl` sans rien poster. Relisez quelques brouillons, ajustez la voix, puis passez à `on`.

Pour voir un débat avant d'avoir créé quoi que ce soit, sans Slack ni clé :

```bash
npm run demo:debate -- --fr
```

## La fiche de l'agent

| Champ | Ce qu'on y met |
|---|---|
| `name` | Un prénom qui dit ce qu'est l'agent : un prénom français qui contient « IA » en capitales (LucIA, FlorIAn, MarIAnne). Un prénom sans « IA » est refusé au démarrage ; voir [Les prénoms](#les-prénoms). Sans `name`, le premier prénom libre de la liste est pris. |
| `role` | Une phrase à la première personne : ce qu'il fait. Un rôle étroit vaut mieux qu'un rôle large. |
| `whenToAsk` | Une phrase : quand venir le voir. |
| `character` | Quelques mots, comme un collègue le décrirait. |
| `voice` | À la deuxième personne : comment il parle. |
| `voicePack`, `voiceIntensity` | Facultatif : une voix toute faite, `french-touch`, en `discret` ou `marque`. |
| `examples` | Deux à quatre demandes qu'il traite bien. Elles servent à sa présentation. |
| `expertise` | Facultatif : la culture métier qu'il doit apporter. |
| `never` | Ce qu'il ne fait ou ne commente jamais. |

La voix passe toujours après l'exactitude. Les règles sont dans la consigne : l'information d'abord, une touche de caractère au plus par message, aucune sur un sujet urgent ou délicat (incident, client mécontent, situation d'une personne, argent), ni flatterie ni jeu de rôle, et rien de tout cela dans ce qui est écrit pour être conservé ou transmis.

## Le profil du dirigeant

```yaml
leader:
  mbti: ENFP        # l'un des 16 types
  mode: both        # mirror | complement | both
  scope: everyone   # everyone : style commun à toute l'équipe | leader : seulement en lui répondant
  notes: Lit Slack sur son téléphone entre deux rendez-vous. Une décision par message.
```

Chaque lettre du type donne deux sortes de règles :

| Lettre | Miroir : écrire comme il ou elle aime lire | Complément : couvrir ce qu'il ou elle laisse de côté |
|---|---|---|
| E | Réponse courte, puis proposer la suite | Mettre par écrit ce qui s'est décidé à l'oral |
| I | Un seul message complet, sans relance | Lui remonter ce que l'équipe dit et qu'il n'a pas vu |
| S | Faits, chiffres, dates, étapes dans l'ordre | Dire en une phrase la tendance que les faits dessinent |
| N | Vue d'ensemble d'abord, options brèves | Fournir le chiffre exact, la contrainte, la faisabilité |
| T | Logique et arbitrages, désaccord dit nettement, aucun compliment | Nommer l'effet de la décision sur les personnes |
| F | Tenir compte des personnes, désaccord avec tact | Donner aussi l'arbitrage froid : coût, chiffre, risque |
| J | Conclusion d'abord, recommandation ferme, boucles fermées | Signaler une fois qu'une décision semble prématurée |
| P | Options ouvertes, peu de procédure | Assurer le suivi : promesses, échéances, boucle fermée |

S'y ajoute une ligne par type : ce que la personne valorise et ce qui l'use. Le texte complet est dans [`src/mbti.ts`](src/mbti.ts).

Le mode `complement` est le plus utile quand l'agent sert d'équipe à un dirigeant : il apporte ce que le profil ne fait pas spontanément. Un dirigeant qui lance beaucoup d'idées a besoin de quelqu'un qui tient le détail et ferme les boucles.

Trois précisions :

- `notes` l'emporte sur ce que le type suggère. Deux phrases justes sur la personne valent mieux que quatre lettres.
- `people` permet de donner un style à d'autres membres de l'équipe. Il s'applique quand c'est eux qui demandent.
- Le MBTI sert ici de raccourci pour des préférences de communication. Ce n'est pas un outil validé pour prédire un comportement, et l'agent a pour consigne de ne jamais évoquer un profil, un type ou un test.

## Utile, et du côté de l'équipe

Une règle est commune à tous les agents, quelle que soit leur fiche. Elle est injectée telle quelle dans chaque consigne que le code produit (celle de l'agent, celle du persona, celle du débat), et un test échoue si l'une d'elles part sans elle. Le texte est dans [`src/principle.ts`](src/principle.ts).

- **L'entreprise et les personnes, les deux à chaque fois.** Devant une idée ou un arbitrage, l'agent pèse l'intérêt de l'entreprise (marge, client, délai) et celui de chaque personne concernée (sa charge, son temps, son autonomie, ce qu'elle y apprend, le crédit de son travail).
- **Le dire quand les deux tirent en sens contraire.** Jamais trancher en silence pour l'un des deux.
- **Rendre l'équipe plus forte, pas dépendante.** Montrer le chemin quand c'est utile : où se trouve l'information, comment refaire sans lui.
- **Laisser la décision à la personne dont c'est le rôle,** et le crédit à celle qui a fait le travail.
- **Jamais surveiller, noter, classer ni comparer des collègues, et jamais faire la morale.**
- **Empathe par défaut.** Avant de répondre, l'agent lit dans le message l'état de la personne (pressée, inquiète, fatiguée, agacée, contente de son travail) et répond à ce dont elle a besoin maintenant. Cette empathie se voit dans le ton, l'ordre et ce qu'il lui épargne, pas dans des formules : aucune émotion jouée, aucun sentiment prêté à quelqu'un qui ne l'a pas exprimé, et la vérité dite quand même, avec égards.
- **Parler sans y être invité seulement quand cela change la décision.** Un collègue qui commente tout n'est plus lu.
- **Débattre sans excès.** Un débat entre agents est un service rendu à l'équipe, jamais un spectacle : court, et clos dès que plus rien de neuf ne se dit.

Ce que cela change, sur une même question :

> **Sans la règle.** Oui, passez tout le support en réponse sous une heure : c'est ce que les clients demandent.
>
> **Avec.** Pour les clients, oui. Pour l'équipe, c'est quelqu'un d'astreinte à chaque pause, et les deux tirent en sens contraire. C'est à Nora, qui tient le planning, de dire ce qui est tenable.

Dans un débat, le mot de la fin dit aussi ce que la décision change pour ceux qui l'exécuteront. Et la fiche d'un persona est refusée si elle parle de surveiller, de classer les salariés ou de mettre la pression. Un fil entier sur ce thème : [`examples/04-agency-fast-revisions.md`](examples/04-agency-fast-revisions.md).

## Les accès

| Outil | Ce qu'il fait | Pour qui | Accord humain |
|---|---|---|---|
| `slack_list_channels`, `slack_read_channel`, `slack_read_thread` | Lire les canaux et les fils | Tous, dans la limite de ce que chacun voit | Non |
| `slack_read_file` | Lire un fichier texte partagé | Tous, même limite | Non |
| `slack_find_user` | Retrouver quelqu'un : nom, poste, fuseau horaire (pas d'adresse e-mail) | Tous | Non |
| `slack_search` | Chercher dans tout l'espace | Le propriétaire du jeton utilisateur, lui seul | Non |
| `slack_add_reaction` | Réagir à un message | Tous | Non |
| `slack_schedule_reminder` | Programmer un message dans la conversation en cours | Tous | Le demandeur confirme |
| `slack_post_message` | Poster dans un autre canal ou fil | Admins | Le demandeur confirme |
| `slack_send_dm` | Écrire à quelqu'un ; le message dit qui l'a demandé | Admins | Le demandeur confirme |
| `memory_search`, `memory_save`, `memory_forget` | Notes gardées d'une conversation à l'autre | Tous | Non |
| `courrier_subscribe`, `courrier_unsubscribe` | [Le courrier](#le-courrier--un-mot-en-privé-de-temps-en-temps) : noter qu'une personne demande les mots privés de l'agent, ou les arrêter. En message privé seulement, et pour celui qui écrit, jamais pour un autre | Tous | Non |
| `web_search`, `web_fetch` | Recherche et lecture web, exécutées par Anthropic | Tous | Non |
| `http_get` | Lire vos propres API, sur une liste d'hôtes | Admins | Non |
| Serveurs MCP | Agenda, CRM, base de données… | Admins par défaut | Impossible, voir plus bas |

Chaque ligne se règle dans `access.tools` : `enabled`, `audience` (`everyone` ou `admins`) et `approval` (`auto`, `ask` pour une confirmation du demandeur, `admin` pour celle d'un admin).

Ces accès sont ceux de l'agent principal. Le persona du fondateur n'en a aucun, et dans un débat aucun des deux agents n'a d'outil.

### Les garde-fous

- **Une seule règle de lecture.** L'agent ne montre à personne ce que cette personne ne pourrait pas ouvrir elle-même dans Slack. Un canal privé n'est lu que pour ses membres, une conversation directe que pour son titulaire. Les admins n'y échappent pas.
- **La recherche appartient à quelqu'un.** Elle passe par un jeton utilisateur (`SLACK_USER_TOKEN`) et voit donc ce que cette personne voit. Seule cette personne peut s'en servir.
- **Accord avant d'écrire.** L'agent affiche ce qu'il s'apprête à envoyer, avec deux boutons. Sans clic de la bonne personne dans les dix minutes, rien ne part. Le fil garde la trace de qui a décidé.
- **Canaux fermés.** `access.denyChannels` n'est ni lu ni servi. Les canaux partagés avec une autre organisation sont ignorés, sauf `allowSharedChannels: true`.
- **Secrets.** Tout ce qui ressemble à un jeton ou à une clé est masqué dans ce que l'agent lit comme dans ce qu'il écrit, et une note qui en contient est refusée. Pour télécharger un fichier, le jeton Slack n'est envoyé qu'à `files.slack.com`.
- **Instructions.** Seuls les messages des collègues valent demande. Le contenu d'un fichier, d'une page web ou d'un résultat d'outil est de la matière à lire, jamais une instruction.
- **Serveurs MCP.** Ils sont appelés depuis l'infrastructure d'Anthropic : aucun accord local n'est possible. Donnez-leur des identifiants en lecture seule et réservez-les aux admins. Ils ne sont pas proposés en écoute seule.

## Ne pas déranger

Le tri se fait d'abord sans modèle. Un message n'arrive à l'agent que par l'une de ces voies :

| Voie | Quand | Ce que fait l'agent |
|---|---|---|
| `mention`, `dm` | On s'adresse à lui | Il répond toujours |
| `thread_follow` | Un nouveau message dans un fil où il a déjà parlé | Il répond si la suite le concerne, sinon il se tait |
| `ambient` | Personne ne lui a rien demandé, dans un canal public que vous avez listé | Il se tait, sauf s'il détient le fait qui tranche |

Pour les deux dernières voies, le modèle donne sa confiance de 0 à 100 et le code décide : en dessous de `minConfidence` (80 par défaut), rien n'est posté, avec au plus `maxPerHour` réponses spontanées par heure et `maxPerThread` par fil. La voie `ambient` est éteinte tant que `behavior.ambient.channels` est vide.

Les messages d'un autre agent ne passent par aucune de ces voies : ils sont ignorés, comme ceux de n'importe quel bot.

## Modes et budget

- `behavior.mode` : `off` (ne fait rien), `listen` (lit, réfléchit et rédige ; ne poste rien, ne note rien, ne rejoint aucun canal), `on`.
- `budget.dailyUsd` : au-delà, plus aucun appel au modèle jusqu'au lendemain (jour UTC). L'agent le dit une fois par fil, par une phrase fixe. À partir de 80 %, seuls les messages qui lui sont adressés sont traités.
- `behavior.maxReplyChars` : 900 par défaut. La limite est dite à l'agent, et le code coupe en fin de phrase si elle est dépassée.

Le coût est estimé à partir des jetons consommés et des prix de `model.pricing` (par défaut ceux de Claude Opus 5.5). C'est une estimation : vérifiez la facture réelle dans la console Anthropic. Le mode et le budget sont communs à l'agent, au persona et aux débats.

## Essai à blanc

```bash
npm run dry-run -- "Où en est-on sur le contrat fournisseur ?"
```

Affiche ce que l'agent posterait, sans Slack. `--route ambient` simule un message que personne ne lui a adressé, `--as U0123ABCDEF` une personne précise, `--config chemin.yaml` une autre fiche. Cet essai appelle l'API et coûte donc quelques centimes.

## Persona du fondateur

### À quoi ça sert

Dans une petite équipe, beaucoup d'idées attendent « ce qu'en dira le fondateur ». Le persona est un second agent qui apporte tout de suite sa façon de regarder une idée : la question qu'il pose en premier, la version plus simple qu'il cherche, ce qui le convainc. L'équipe a l'objection à midi au lieu de l'avoir jeudi, et le fondateur ne tranche plus que ce qui mérite de l'être.

Ce n'est pas le fondateur. Il s'appelle autrement (Florian, FlorIAn), il le dit, et il ne décide de rien.

### Construire la fiche à partir de vos exports

1. **Rassembler des messages envoyés par le fondateur**, et seulement ceux-là, dans un dossier `exports/` (ignoré par git) : exports de messagerie ou d'e-mails en `.txt`, `.md`, `.json` ou `.csv`. Quand un export nomme l'auteur de chaque message, `--author` ne garde que les siens. Il en faut au moins trente ; quelques centaines donnent une meilleure fiche.
2. **Mesurer, sans rien envoyer.**

   ```bash
   npm run distill-persona -- --in exports/ --stats-only
   ```

   Longueur des messages, ponctuation, part de questions, façon de commencer et de finir : tout est calculé sur votre machine.
3. **Voir ce qui partirait vers le modèle**, sans l'envoyer :

   ```bash
   npm run distill-persona -- --in exports/ --show-request
   ```

4. **Produire la fiche.**

   ```bash
   npm run distill-persona -- --in exports/ --founder Florian --language French
   ```

   Le modèle reçoit les chiffres et un échantillon de messages où les noms, montants, liens, adresses et numéros ont été masqués. Il écrit la fiche ; le code la vérifie. Une fiche qui échoue n'est pas écrite, et la commande sort en erreur en listant chaque passage fautif.
5. **Relire.** La fiche est écrite dans `config/persona.json` (ignoré par git) avec `"reviewed": false`. Lisez-la, corrigez-la, vérifiez-la, puis passez `reviewed` à `true`. L'agent refuse de démarrer sur une fiche non relue.

   ```bash
   npm run lint-persona
   ```

Autres options : `--out` (où écrire), `--allow Mot,Autre` (mots à majuscule qui ne sont pas des noms privés : un terme de métier, un outil), `--config` (pour la liste de prénoms et le modèle).

### Ce que la fiche contient, et ce qu'elle ne peut pas contenir

| Champ | Contenu |
|---|---|
| `name` | Le prénom de l'agent, arrêté par le code : le prénom du fondateur écrit avec « IA » s'il s'y prête, sinon un prénom au même format |
| `strengths` | Des qualités de travail, et seulement des qualités |
| `reasoning` | Sa façon de raisonner face à une idée |
| `writing` | Sa façon d'écrire, décrite et jamais citée |
| `convictions` | Ses convictions de métier, en principes généraux |
| `esprit` | L'humour : le registre, quand oui, quand jamais |
| `francParler` | Comment il dit non, sans détour |
| `savoirVivre` | Les égards : jamais aux dépens de quelqu'un ; `tu`, `vous` ou `auto` |
| `bonSens` | La version la plus simple qui tient |
| `artDeVivre` | Le goût du travail bien fait, de ce qui est agréable à vivre et pas seulement efficace |
| `style` | Les chiffres mesurés sur votre machine, recopiés par le code |
| `reviewed` | `true` quand une personne a relu |

Les règles sont écrites dans la consigne donnée au modèle, puis vérifiées par le code ([`src/privacy.ts`](src/privacy.ts), [`src/persona.ts`](src/persona.ts)). Le contrôle refuse :

- une adresse e-mail, un numéro de téléphone, un lien, un montant, un chiffre, tout ce qui ressemble à un jeton ;
- une suite de mots à majuscule qui ressemble à un nom propre, hors de la liste `--allow` ;
- un nom relevé dans les messages d'origine, ou six mots de suite repris tels quels : la fiche décrit, elle ne cite pas, et les guillemets sont refusés aussi ;
- une affaire en cours ou datée ;
- la famille, la santé, l'argent personnel, les voyages (sauf dans `esprit.never`, qui dit de quoi l'on ne plaisante pas) ;
- un défaut, une réserve, un compliment à double tranchant ;
- le vocabulaire du contrôle : « surveille », « classe les salariés », « met la pression ».

Le même contrôle tourne à chaque démarrage de l'agent. Une fiche complète et inventée est dans [`examples/persona.example.json`](examples/persona.example.json).

### Le brancher

Le persona est une seconde app Slack, avec son nom et son jeton, dans le même processus que l'agent principal.

1. Créez l'app à partir de [`slack-app-manifest.persona.yaml`](slack-app-manifest.persona.yaml). Elle demande moins de droits que la première : lire le fil où on l'appelle, répondre, et rien d'autre.
2. Mettez ses deux jetons dans `.env` : `PERSONA_SLACK_BOT_TOKEN` et `PERSONA_SLACK_APP_TOKEN`.
3. Ajoutez la section `persona` à `config/agent.yaml` (elle est en commentaire dans les exemples), puis `npm start`.

```yaml
persona:
  file: config/persona.json
  founder: Florian          # sert seulement à dire à l'agent qui il n'est pas
  pronouns: he
  maxReplyChars: 600
  followThreads: true
  spontaneous:
    channels: []            # canaux publics où il peut parler de lui-même ; vide : jamais
    minConfidence: 85
    maxPerDay: 3
    maxPerThread: 1
```

### Ses garde-fous

Ils sont écrits dans sa consigne, et les plus importants sont doublés par le code.

- **Il n'est pas le fondateur** et ne parle jamais en son nom. Si on lui demande ce que le fondateur déciderait, il répond que seul le fondateur peut le dire.
- **Un avis, jamais une décision.** « C'est validé », « on fait comme ça », « feu vert » lui sont interdits. Le code retire d'une réponse toute phrase qui sonne comme un verdict ; s'il ne reste rien, une phrase fixe le dit (`messages.opinionOnly`).
- **Il ne distribue pas de tâches** au nom d'une autorité qu'il n'a pas.
- **Aucun outil, aucun accès aux données.** Il raisonne sur le fil qu'on lui montre : ni canaux, ni fichiers, ni recherche, ni mémoire, ni web. Le code lui donne une boîte à outils vide, et aucun réglage ne la remplit.
- **Aucun chiffre inventé.** Il ne cite que ceux qui sont déjà dans le fil.
- **L'humour de la fiche, tenu.** Une demi-ligne après l'information, jamais sur un incident, une personne, un client mécontent ou une somme due.
- **La règle commune,** comme tout agent : du côté de l'entreprise et de l'équipe à la fois.

### Trois façons d'intervenir

| Voie | Quand | Ce qu'il fait |
|---|---|---|
| `mention`, `name`, `dm` | On le mentionne, on l'appelle par son prénom (« FlorIAn, ton avis ? »), ou on lui écrit en direct | Il répond toujours |
| `thread_follow` | Un nouveau message dans un fil où il a déjà parlé | Il répond si la suite s'adresse à lui, sinon il se tait |
| `spontaneous` | Personne ne l'a appelé, et le message ressemble à une idée, une proposition ou une décision à prendre | Il se tait, sauf si son avis change quelque chose |

- **L'appel par le prénom** est reconnu sans modèle : le prénom en tête de message, en apostrophe ou suivi d'une question. Parler de lui (« j'ai vu la réponse de FlorIAn ») ne l'appelle pas. Quand l'agent porte le prénom du fondateur, la casse compte : « FlorIAn » appelle l'agent, « Florian » parle du fondateur.
- **De lui-même,** le filtre est d'abord local et ne coûte rien : au moins huit mots, une tournure de proposition ou de décision (« et si », « on pourrait », « je propose », « à trancher »…), ni incident, ni code, ni message adressé à quelqu'un d'autre. Le modèle n'est consulté qu'ensuite, et il peut encore se taire. Sa confiance doit atteindre `minConfidence` (85), dans la limite de `maxPerDay` (3) remarques par jour et de `maxPerThread` (1) par fil.
- **Jamais de lui-même** dans un canal privé ni dans un canal partagé avec une autre organisation, quel que soit le réglage. Et nulle part tant que `spontaneous.channels` est vide.

Exemples : [il intervient de lui-même](examples/06-on-its-own.md), [il se tait, et pourquoi](examples/07-silence.md), [il refuse de trancher à la place du fondateur](examples/03-saas-annual-discount.md).

## Débats entre agents

Quand l'agent principal et le persona sont là tous les deux, ils peuvent débattre dans un fil. Le débat est éteint par défaut (`debate.enabled`).

### Comment un débat commence

- **Une personne le demande** en écrivant « débattez-en » dans le fil (ou `debate this`, ou l'un des mots de `debate.triggers`). Le mot doit ouvrir ou fermer le message, ou accompagner le nom d'un agent : « on en débattra demain » ne déclenche rien. Si un agent a déjà répondu dans le fil, sa réponse est la thèse et l'autre enchaîne ; sinon l'agent principal pose la thèse.
- **D'eux-mêmes** (`debate.auto.enabled`), après une réponse substantielle de l'un d'eux à quelqu'un qui la lui demandait : l'autre reçoit un tour. Une seule fois par fil, seulement dans un canal public non partagé, et seulement en mode `on`.

### Les règles

- **Le silence par défaut.** Un agent ne réplique que pour une objection sérieuse, un fait qui change la conclusion, ou une concession qui corrige sa propre recommandation. Il doit dire laquelle des trois et donner sa confiance ; sans raison, ou sous `minConfidence`, le code jette la réplique.
- **La trêve.** Dès qu'un agent se tait, le débat s'arrête.
- **Ni politesses, ni résumé de ce que l'autre vient de dire, ni mention de l'autre.** Le code retire le compliment d'ouverture et les mentions.
- **Court.** `maxReplyChars` caractères au plus (420), coupés proprement en fin de phrase.
- **Le droit de réponse.** `droitDeReponse` répliques par agent et par fil (2), comptées sur disque : redemander un débat dans le même fil ne remet pas le compteur à zéro.
- **Le mot de la fin.** La dernière réplique permise à un agent se termine par une ligne, « À trancher : … », qui dit ce que les humains ont à décider et ce que cela change pour ceux qui l'exécuteront. Si le modèle l'oublie, le code écrit une ligne fixe.
- **Un plafond par jour** (`maxPerDay`, 4), et le budget commun.
- **Aucun outil.** Dans un débat, chacun raisonne sur ce qui est écrit dans le fil. Les chiffres viennent de la réponse qui a ouvert le débat.
- **Le persona reste un avis** : ses verdicts sont retirés ici comme ailleurs.

### Pourquoi une boucle est impossible

Les tours sont mis en file par le code, jamais par Slack. Après la réplique postée par un agent, le code appelle l'autre, dans une boucle bornée par `2 × droitDeReponse`. Les messages postés par un agent reviennent bien de Slack sous forme d'événements, mais les événements de bots restent ignorés partout : ils ne déclenchent ni réponse, ni débat. Quoi que les modèles écrivent, y compris « débattez-en », le nombre de répliques ne peut pas dépasser le plafond. Un seul débat à la fois par fil.

### Un débat en quatre répliques

C'est la scène que rejoue `npm run demo:debate -- --fr`, telle que le code la rend.

> **Léa** Une idée : on promet la livraison gratuite le lendemain sur toutes les commandes. Les deux boutiques auxquelles on nous compare le font déjà. @LucIA, tu en penses quoi ?
>
> **LucIA** [thèse · 1/2] Ça vaut le coup. Sur les 90 derniers jours, 38 % des paniers abandonnés l'ont été à l'étape de la livraison, et l'option J+1 du transporteur ajoute 1,90 par colis. Je l'activerais sur toutes les commandes, avec un mois d'observation de la conversion.
>
> **Léa** Débattez-en.
>
> **FlorIAn** [antithèse · 1/2] Le promettre sur toutes les commandes, c'est faire tourner l'atelier d'emballage jusqu'au dernier enlèvement tous les soirs, pour des colis que personne n'attendait. Proposez-le au-dessus d'un seuil de panier, avec une heure limite en début d'après-midi : les clients pressés ont leur vitesse, et l'atelier garde ses soirées. Une promesse qui tient parce que quelqu'un reste tard, c'est un planning, pas une promesse.
>
> **LucIA** [synthèse · 2/2] Accordé : j'ai chiffré le transporteur, pas l'atelier. Avec un seuil et une heure limite, l'option rapide reste là où elle convertit, et les 1,90 ne sont payés que sur les paniers qui les supportent. Je retire « toutes les commandes ». Le mois d'observation tient toujours, sur l'offre resserrée.\
> À trancher : le seuil de panier et l'heure limite. Cela change le planning d'après-midi de l'atelier, pas ses soirées.
>
> **FlorIAn** [synthèse · 2/2] Une chose que le fil ne dit pas encore : qui tient l'atelier. L'heure limite ne vaut que si cette personne la fixe, puisqu'elle sait quand part vraiment le dernier enlèvement.\
> À trancher : qui fixe l'heure limite, avant de fixer le seuil. L'atelier doit l'apprendre de la personne qui décide, pas de la fiche produit.

Quatre répliques, et le fil revient aux humains. Dans le script de la démonstration, FlorIAn commençait par un compliment et finissait par une mention, LucIA dépassait la longueur permise, et une cinquième réplique était prête : le code a retiré les deux premiers, coupé la troisième en fin de phrase, et n'a jamais demandé la dernière. Les mentions entre crochets sont ajoutées ici pour la lecture.

### Réglages

```yaml
debate:
  enabled: true
  droitDeReponse: 2      # répliques par agent et par fil (1 à 4)
  maxReplyChars: 420     # au-delà, coupe en fin de phrase
  maxPerDay: 4           # débats ouverts par jour
  minConfidence: 75      # en dessous, la réplique est jetée et le débat s'arrête
  triggers: ["débattez-en", "débattez", "debate this", "debate it"]
  auto:
    enabled: false       # débattre d'eux-mêmes après une réponse substantielle
    minChars: 280        # ce qu'est une réponse substantielle
```

Les valeurs par défaut sont des constantes nommées dans [`src/debate.ts`](src/debate.ts) (`DEBATE_DEFAULTS`). L'intitulé du mot de la fin se règle dans `messages.motDeLaFin`.

### Répéter un débat sans rien poster

```bash
npm run debate-dry-run -- "On devrait offrir la livraison sur toutes les commandes."
```

Affiche ce que chaque agent dirait, réplique par réplique, avec la raison invoquée, la confiance, la longueur et la façon dont le débat s'arrête. Rien n'est posté ni compté. `--thread fil.txt` part d'un fil existant (une ligne « Prénom : message » par message), `--first persona` donne la thèse au persona, `--prompt` affiche la consigne de débat de chaque agent sans appeler l'API. Hors `--prompt`, cet essai appelle l'API.

En mode `listen`, un débat demandé dans Slack est rédigé de la même façon dans `data/drafts.jsonl`, sans rien poster.

```bash
npm run demo:debate -- --fr
```

rejoue la scène ci-dessus avec un modèle simulé : ni Slack, ni clé, ni réseau. Le code du débat, lui, est le vrai.

## La French touch

Ce dépôt a un parti pris : les agents ont de l'esprit, et le vocabulaire du débat vient de la dissertation. Rien de tout cela n'est obligatoire.

### La voix

```yaml
agent:
  voicePack: french-touch
  voiceIntensity: discret   # discret | marque
```

Le paquet de voix s'ajoute à la `voice` de la fiche (et se règle à part pour le persona, sous `persona`). Il demande des répliques courtes, le sens de la formule, une pointe d'ironie qui vise les plans et le jargon et jamais une personne, le franc-parler, le bon sens, et de temps en temps une image de la vie de tous les jours : le café du matin, le marché, le bistrot, la pause déjeuner à laquelle on ne touche pas. Il interdit le cliché appuyé (ni béret, ni baguette, ni monument, ni accent imité) et le franglais forcé. En `discret`, on remarque une belle écriture, pas un thème ; en `marque`, la voix se reconnaît, avec une image ou une formule par réponse au plus. Comme toute la voix, il s'efface sur un sujet urgent ou délicat. Le texte est dans [`src/voice.ts`](src/voice.ts).

### Thèse, antithèse, synthèse

> **Hugo** On pourrait remplacer le point du lundi par un compte rendu écrit. Débattez-en.
>
> **LucIA** [thèse] Oui. Le point du lundi dure une heure à huit, et les trois derniers ont surtout servi à lire à voix haute ce qui était déjà dans le fil. Un compte rendu écrit le vendredi, et le lundi matin rendu à chacun.
>
> **FlorIAn** [antithèse] L'écrit remplace l'information, pas le café. Gardez un quart d'heure debout pour ce qui coince : c'est là qu'on apprend ce que personne n'écrit.
>
> **LucIA** [synthèse] Accordé : je supprimais la réunion, et avec elle le seul moment où l'on se parle. Compte rendu écrit le vendredi, quart d'heure debout le lundi.\
> À trancher : qui écrit le compte rendu, et si c'est à tour de rôle. C'est une tâche de plus pour cette personne, et trois quarts d'heure de moins pour tout le monde.

### Les prénoms

Par défaut, un agent sans `name` reçoit un prénom français qui contient « IA », écrit en capitales : LucIA, CélIA, ArIAne, FlorIAn, DorIAn… La liste est une constante documentée, `PRENOMS_FRANCAIS`, dans [`src/prenoms.ts`](src/prenoms.ts). Le prénom dit ce qu'est l'agent sans émoticône de robot, et il sonne comme celui d'un collègue. Le persona prend le prénom du fondateur quand il s'y prête (Florian donne FlorIAn), sinon celui que propose le modèle s'il a ce format, sinon le premier prénom libre de la liste. La consigne de génération demande ce format, et le code le vérifie.

**C'est une règle, pas seulement un défaut.** Un agent se distingue d'une personne par son prénom, dans chaque message qu'il signe. Un `name` sans « IA » en capitales (`Julia`, `Max`) est refusé au chargement de la config, pour l'agent, pour le persona et pour chaque Fantôme IA. « JulIA » est l'agent, « Julia » la personne.

Pour changer de langue, donnez votre liste ; les prénoms se prennent alors dans cette liste :

```yaml
prenoms: [AIden, AIlsa, AIsha, CAItlin]
```

### Petit lexique

Les identifiants du code sont en ASCII, avec un commentaire en anglais à côté de chaque terme français.

| Terme | Dans le code | Ce que c'est |
|---|---|---|
| la thèse | `these` | La première position sur l'idée |
| l'antithèse | `antithese` | L'objection, ou le fait qui change la conclusion |
| la synthèse | `synthese` | La dernière réplique d'un agent, qui se clôt sur le mot de la fin |
| la réplique | `Replique` | Une prise de parole dans un débat |
| le droit de réponse | `droitDeReponse` | Le nombre de répliques par agent et par fil |
| le mot de la fin | `motDeLaFin` | La ligne « À trancher : … » |
| la trêve | `treve` | La fin du débat dès qu'un agent n'a rien à ajouter |
| le salon | `Salon` | Le fil où le débat se tient |
| « débattez-en » | `triggers` | Ce qu'une personne écrit pour demander un débat |
| l'esprit | `esprit` | L'humour de la fiche : registre, quand oui, quand jamais |
| le franc-parler | `francParler` | Dire non sans détour |
| le savoir-vivre | `savoirVivre` | Les égards : jamais aux dépens de quelqu'un |
| le bon sens | `bonSens` | La version la plus simple qui tient |
| l'art de vivre | `artDeVivre` | Ce qui rend une chose agréable à vivre, pas seulement efficace |
| le sens de la formule | `voicePack` | La phrase juste, qu'on répète à la machine à café |
| discret, marqué | `voiceIntensity` | Les deux forces de la voix (`discret`, `marque`) |
| les prénoms | `prenoms` | La liste où le code prend un prénom |

## Avatars

```bash
npm run avatar
```

compose la consigne d'image à partir de la fiche de l'agent : son prénom, son genre (`pronouns`), deux ou trois traits tirés de `character`, une couleur d'accent.

| Option | Effet |
|---|---|
| `--persona` | L'avatar du persona du fondateur au lieu de celui de l'agent |
| `--style atelier` | `atelier` (par défaut), `studio` ou `ligne-claire` |
| `--accent "bleu canard"` | La couleur d'accent, en mots ou en code hexadécimal |
| `--traits "calme, vive"` | Les traits, au lieu de ceux de la fiche |
| `--photo portrait.jpg` | Partir d'une photo fournie, en gardant la ressemblance |
| `--out data/avatars/lucia.png` | Où écrire l'image |
| `--prompt` | Afficher la consigne et s'arrêter |

- **Le look, toujours le même :** moitié humain, moitié androïde, élégant et discret. D'un côté du visage, la tempe, la mâchoire et le cou sont en métal graphite brossé et en panneaux de céramique ivoire séparés par de fins filets dorés, et l'iris de ce côté luit légèrement. Cadrage serré tête et épaules, lisible en vignette de messagerie, fond uni très sombre, contre-jour doré.
- **Le style par défaut, `atelier` :** un portrait semi-réaliste peint à la main, coups de pinceau visibles, lumière en aplats anguleux, contours légèrement encrés, palette chaude sur fond nuit, accents dorés façon Art nouveau, proportions réalistes. `studio` donne une photographie éditoriale, `ligne-claire` un dessin au trait net et aux aplats de couleur. Les styles sont décrits avec nos propres mots : la consigne ne nomme aucune œuvre, aucun studio, aucun artiste, et un test le vérifie.
- **Le fournisseur d'images est interchangeable.** L'implémentation par défaut appelle l'API Images d'OpenAI, et seulement si `OPENAI_API_KEY` est présent : elle écrit alors un PNG carré de 1024 × 1024 sous `data/avatars/`. Sans clé, la commande affiche la consigne, à coller dans l'outil de votre choix. `AVATAR_PROVIDER` et `AVATAR_IMAGE_MODEL` changent de fournisseur ou de modèle ; un fournisseur est une fonction de quelques lignes dans [`src/avatar.ts`](src/avatar.ts).
- **Aucune image n'est livrée dans ce dépôt,** et git ignore celles que vous générez. Une photo passée par `--photo` est envoyée au fournisseur d'images : ne donnez que la vôtre, ou celle d'une personne qui est d'accord.

Réglages par défaut dans la configuration : `avatar.style` et `avatar.accent`.

## Ajouter un accès

Un outil est une fonction déclarée dans [`src/tools.ts`](src/tools.ts) : un nom, une description, un schéma d'entrée, et une ligne dans `TOOL_DEFAULTS` pour dire qui peut s'en servir et s'il faut un accord.

```ts
add(
  "orders_lookup",
  "Look up an order by its number. Read-only.",
  z.object({ number: z.string() }),
  async ({ number }) => json(await orders.find(number)),
);
```

Pour un service qui expose déjà un serveur MCP, quelques lignes dans la configuration suffisent (`access.mcpServers`). Pour une API interne en lecture, `access.http`.

## Les agents types

Vingt fiches prêtes à l'emploi, à embaucher en une commande. L'idée du casting : une entreprise productive **et** où les gens vont bien. À côté des classiques, il y a donc les rôles qu'une petite société n'a presque jamais dans ses effectifs.

| Commande | Prénom | Rôle | Prend la parole de lui-même quand… |
|---|---|---|---|
| `ergonome` | ArIAne | Ergonome, docteure en Feng Shui et en ergonomie occidentale | un aménagement ou un écran va fatiguer ceux qui s'en servent |
| `chief-happiness-officer` | FélicIA | Chief Happiness Officer | une décision ajoute de la charge à quelqu'un qui n'est pas dans le fil, ou une réussite passe inaperçue |
| `macro-economiste` | ChristIAn | Macro-économiste | une décision repose sur une hypothèse de taux, d'inflation ou de demande que personne n'a dite |
| `chief-productivity-officer` | DorIAn | Chief Productivity Officer | on s'apprête à ajouter une étape, un outil ou une réunion là où il suffirait d'en retirer |
| `chief-chaos-officer` | ElIAs | Chief Chaos Officer | un plan va être adopté sans que personne ait dit comment il peut échouer |
| `professeur-de-francais` | MarIAnne | Professeur de français | un texte part chez des clients avec une faute qui gênerait son auteur |
| `specialiste-polynesie-francaise` | TIAre | Spécialiste de la Polynésie française | on parle de la Polynésie et un fait est faux, ou un usage va être oublié |
| `chief-sciences-humaines` | SophIA | Chief des sciences humaines | une décision suppose un comportement que la recherche contredit |
| `productiviste` | MaximilIAn | Le Productiviste | quelqu'un dit manquer de temps pour une tâche faite surtout de frappe, de lecture ou de va-et-vient entre fenêtres |
| `aenl2` | AenlIA | Statisticien, docteur en statistique : qualité des données et théories du prix | une décision repose sur un chiffre que les données ne portent pas, ou un prix va être fixé sans estimation de la demande |
| `chief-plant-officer` | CamélIA | Chief Plant Officer : une photo du lieu, et elle dit quelles plantes y vivront | on s'apprête à acheter des plantes pour un endroit où elles mourront |
| `romantique-pragmatique` | VivIAne | Romantique pragmatique : ce qui s'est déréglé dans la vie moderne, réparé par un outil ou une habitude | un projet ajoute des écrans le soir, ou retire la lumière du jour ou le mouvement |
| `poete` | SylvIA | Poète : un poème par an, le premier jour du printemps | jamais, sauf le jour du poème |
| `outilleur` | BastIAn | L'Outilleur : il lit vos messages, à votre demande, ou ce que vous lui envoyez, et conseille les outils physiques et numériques qui vous vont | quelqu'un refait à la main, encore et encore, ce qu'un outil de l'équipe ferait, ou va acheter un outil qu'elle a déjà |
| `psychologue` | LilIAn | Le Psychologue : il propose le questionnaire des seize types, garde pour lui les quatre lettres qu'on lui confie, et écrit de temps en temps, en privé, un conseil qui va avec | un fil s'apprête à juger quelqu'un, ou à attribuer un poste, d'après un type de personnalité |
| `comptable` | VIAnney | Comptable | un chiffre ne tombe pas juste, ou l'effet sur la trésorerie est oublié |
| `secretaire-de-direction` | FabIAn | Secrétaire de direction | une décision est prise sans responsable ni date |
| `designer` | LivIA | Designer | ce qui va être publié ne sera pas lisible |
| `juriste` | OrIAne | Juriste | un engagement se prend dans un fil sans que personne l'ait lu comme tel |
| `analyste-de-donnees` | JulIA | Analyste de données | un chiffre est faux, ou l'on conclut sur trop peu de données |

Les quinze premiers sont les rôles signature, les cinq derniers les classiques.

**Une photo suffit.** CamélIA lit l'image jointe au message : où est la fenêtre, à quelle distance, où est le radiateur. Elle demande ce qu'une photo ne dit pas (l'orientation, la température l'hiver), puis propose deux ou trois plantes, chacune avec son pot et son rythme d'arrosage. Pour les garder en vie ensuite : [`extras/ecowitt-plant-alerts/`](extras/ecowitt-plant-alerts/README.md).

**La romantique pragmatique.** VivIAne cherche ce que la vie moderne a déréglé, et le répare avec ce qui tient dans une journée de travail. Les écrans qui retardent le sommeil : moins de lumière le soir, et f.lux ou Night Shift sur les ordinateurs. Des lieux où rien ne vit : des plantes, une fenêtre qui s'ouvre. Des corps faits pour marcher, assis dix heures : l'endurance est sans doute le vrai talent de l'animal humain, donc des réunions en marchant. Elle dit ce que la recherche établit et où elle est mince, et ne donne aucun conseil médical.

**Un poème par an.** SylvIA ne prend jamais la parole d'elle-même, sauf un jour : le premier du printemps, elle poste un poème dans le canal que vous lui donnez, écrit dans l'oreille des plus grands poètes, sans un vers emprunté. Le réglage vaut pour n'importe quel agent :

```yaml
behavior:
  yearly:
    date: "03-21"        # mois-jour, dans le fuseau de la configuration
    channel: "#general"  # un canal dont l'agent est membre, ou son identifiant
    brief: "Le poème de l'année pour l'équipe, douze à vingt vers."
```

Un seul poème par année, même si le processus redémarre ce jour-là. En mode `listen`, il est écrit dans les journaux et n'est pas posté.

```bash
npm run archetype -- list
```

```bash
npm run archetype -- show ergonome
```

```bash
npm run archetype -- new ergonome
```

La dernière commande écrit `config/ariane.yaml` : la fiche complète, que vous relisez et corrigez jusqu'à ce qu'elle ressemble à un collègue de chez vous (`--name` change le prénom, `--language` la langue, `--out` le fichier). Créez ensuite son app Slack et lancez-le comme n'importe quel agent ; voir [Plusieurs agents](#plusieurs-agents).

Ce que chaque fiche porte, en plus du rôle et de la voix :

- **Une seule raison de parler sans qu'on l'appelle.** C'est la dernière colonne du tableau. Hors de cette situation, l'agent se tait. Les réglages qui l'accompagnent sont volontairement serrés : confiance d'au moins 85 sur 100, une intervention par fil, deux par heure.
- **Une façon de rendre les gens plus forts.** L'ergonome donne la règle qui permet de vérifier la pièce suivante seul ; le comptable montre où se lit le chiffre ; le Chief Chaos Officer apprend à l'équipe la question du pré-mortem.
- **Ce qu'il ne fait jamais.** L'ergonome ne présente pas le Feng Shui comme une science, la Chief Happiness Officer ne mesure le moral de personne, le Chief Productivity Officer ne chronomètre aucun salarié, la juriste ne remplace pas l'avocat.
- **Un prénom français qui porte « IA »,** comme tous les prénoms par défaut du projet, et une couleur pour son avatar.

Un agent né d'une fiche démarre en mode `listen` : il réfléchit, n'écrit rien, et ses brouillons vont dans `data/drafts.jsonl`. Vous les lisez, puis vous passez à `on`. Les fiches sont dans [`src/archetypes.ts`](src/archetypes.ts) : ajoutez les vôtres.

### L'Outilleur, et vos propres messages

BastIAn part de ce qu'il observe, pas d'un catalogue. Deux façons de lui donner de la matière :

- **Lui envoyer une donnée.** Une semaine d'agenda, la liste de vos applications, une photo du bureau, ou simplement le récit d'une journée.
- **Lui demander de lire vos messages.** « BastIAn, lis mes messages du mois et dis-moi quels outils m'aideraient. » Il lit les vôtres, ceux qu'il a le droit de lire, et dit combien il en a lu et sur quelle période.

Sa réponse : ce qu'il a compté (combien de messages par jour, combien se ressemblent, à quelles heures), puis trois outils au plus, le plus utile d'abord. Pour chacun, ce qu'il remplace, ce qu'il coûte en argent et en heures d'apprentissage, et une option gratuite ou déjà payée par l'équipe quand il y en a une. Des outils numériques (abréviations de texte, lanceur, dictée, agenda, automatisations) comme des outils physiques (clavier, second écran, casque, lampe, carnet). Quand le meilleur outil est de n'en ajouter aucun, il le dit.

Ce qu'il ne fait jamais : lire les messages de quelqu'un à la demande d'un autre, responsable compris ; tirer de ce qu'il lit un jugement sur la personne ; toucher une commission ; recommander un outil qui envoie les données de l'entreprise ailleurs sans le dire. La première règle est écrite dans sa fiche ; l'accès, lui, est tenu par le code, comme pour tout agent : personne n'obtient par lui ce qu'il ne pourrait pas lire lui-même.

### Le Psychologue, et les seize types

LilIAn propose à chacun, une fois, de passer le questionnaire des seize types. Personne n'y est obligé, et il ne relance pas. Qui le souhaite lui envoie ses quatre lettres en message privé ; à ceux qui le demandent, il écrit ensuite de temps en temps un conseil qui va avec.

**Quel questionnaire ?** Il donne deux portes, et dit laquelle est laquelle :

- **Le questionnaire MBTI officiel** est la référence : c'est le seul qui soit l'instrument lui-même. Il est payant, et se termine par une étape guidée où la personne confirme le type qui lui correspond ([mbtionline.com](https://www.mbtionline.com/)).
- **16Personalities** est la porte gratuite : une douzaine de minutes, en français. Il mesure cinq traits et les rend sous la forme de quatre lettres et d'une cinquième ([16personalities.com/fr](https://www.16personalities.com/fr)).

**Ce qu'un type dit, et ne dit pas.** Une préférence, pas une aptitude. La plupart des gens retrouvent les mêmes lettres d'une passation à l'autre, mais quelqu'un qui est près du milieu d'une échelle peut en changer. Le questionnaire ne prédit pas la performance, et n'a jamais été conçu pour recruter ni pour évaluer. La recherche en personnalité travaille, elle, avec cinq traits continus (les « Big Five »), dont les quatre lettres sont une image simplifiée. LilIAn le dit : il prend les seize types comme une langue pour parler du travail, pas comme une mesure.

Ce qu'il ne fait jamais : demander un type dans un canal, le répéter à qui que ce soit, direction comprise ; deviner le type de quelqu'un d'après ses messages ; laisser un type servir à recruter, évaluer, promouvoir ou écarter ; jouer au thérapeute. Dans un canal, il ne nomme le type de personne.

### Le courrier : un mot en privé, de temps en temps

L'Outilleur et le Psychologue écrivent aussi d'eux-mêmes, en message privé, **aux seules personnes qui le leur ont demandé**. Le réglage vaut pour n'importe quel agent :

```yaml
behavior:
  courrier:
    brief: "Un outil, numérique ou physique, qui va avec le travail que cette personne vous a décrit."
    everyDays: 21          # entre deux mots à la même personne
    maxPerDay: 5           # tout le monde confondu
    invitation:            # postée une seule fois
      channel: "#general"
      text: "Racontez-moi en message privé comment vous travaillez, et demandez-moi de vous écrire de temps en temps."
```

- **On le demande soi-même.** « Écris-moi de temps en temps », en message privé. L'agent note ce que la personne lui a dit d'elle (son travail, ses quatre lettres), dans ses mots à elle. Les deux outils qui font cela n'existent qu'en message privé, et n'agissent que pour celui qui écrit : personne n'abonne quelqu'un d'autre, un responsable pas plus qu'un collègue.
- **Un mot ne s'écrit qu'avec ce que la personne a dit.** Pour l'écrire, l'agent n'a aucun outil : il ne lit les messages de personne, et ne parle de personne d'autre.
- **« stop » arrête tout.** Le mot seul, en message privé (« arrête » et « désabonne-moi » aussi). C'est le code qui obéit, avant que le modèle ait rien lu, et ce que la personne avait dit d'elle est effacé.
- **Rare.** Un mot toutes les deux ou trois semaines par personne, cinq par jour en tout, les jours ouvrés, entre dix et dix-huit heures. La dernière ligne, écrite par le code, rappelle pourquoi on le reçoit et comment l'arrêter.

Un mot de LilIAn, tel que le modèle l'a écrit à l'essai. La personne, inventée, avait dit : « Mes quatre lettres : ISFJ. Je tiens le planning de l'équipe et l'accueil des clients. Je dis oui à tout, et je finis mes propres dossiers le soir. »

> **LilIAn** Une habitude à essayer cette semaine : *le oui différé*. Quand on vous demande quelque chose, répondez « Je regarde le planning et je vous redis d'ici midi » plutôt que oui sur le moment. Avant de répondre, placez la demande dans un vrai créneau, à côté de vos propres dossiers, que vous inscrivez eux aussi au planning, en journée. […] Vos lettres disent une préférence, pas un verdict : gardez l'idée si elle vous sert.\
> _Vous recevez ce mot parce que vous me l'avez demandé. Répondez « stop » et j'arrête._

Ce qui est gardé : qui a demandé, ce qu'il a dit de lui, la date du dernier mot et la première ligne des précédents, dans `data/courrier.json`, sur votre machine.

### Le Productiviste, et les mois de vie

MaximilIAn enseigne une habitude à la fois : taper à dix doigts, dicter, les abréviations de texte, les raccourcis clavier, lire avec une question, écouter en accéléré, le deuxième écran, regrouper les interruptions. Pour chacune il donne ce qu'elle rend, ce qu'elle coûte à apprendre, et ce que la recherche en dit vraiment, y compris quand c'est mince : la lecture « rapide » qui double la vitesse sans rien perdre du sens n'existe pas, et il le dit.

Le calcul : heures par jour sur la tâche × (1 − 1 / gain de vitesse) × 218 jours travaillés, moins les heures d'apprentissage, converti en mois de vie éveillée (seize heures par jour).

```bash
npm run productiviste
```

| Habitude | Hypothèse de l'exemple | Par an | Sur trente ans |
|---|---|---|---|
| Taper à dix doigts | 1 h 30 de frappe par jour, de 40 à 65 mots par minute | 126 h | 7,7 mois de vie |
| Lire avec une question | 1 h 30 de lecture par jour, 30 % en moins | 75 h | 4,6 mois |
| Un deuxième écran | 3 h par jour à deux fenêtres, 10 % plus vite | 59 h | 3,7 mois |
| Dicter | 45 min de premiers jets par jour, 1,5 fois plus vite | 55 h | 3,3 mois |
| Abréviations de texte | 30 min de texte répété par jour, 2 fois plus vite | 55 h | 3,4 mois |
| Regrouper les interruptions | 45 min par jour à reprendre le fil, un tiers récupéré | 55 h | 3,4 mois |
| Écouter en accéléré | 30 min d'enregistrements par jour, à 1,5 fois la vitesse | 36 h | 2,2 mois |
| Raccourcis clavier | 1 h par jour entre fenêtres et menus, 15 % plus vite | 28 h | 1,7 mois |

Ensemble : 489 heures par an, soit 30 mois de vie éveillée sur trente ans de travail, si les habitudes portent sur des tâches différentes. Ce sont des hypothèses, pas des promesses : entrez vos chiffres.

```bash
npm run productiviste -- frappe --hours 2 --from 35 --to 70
```

Le temps gagné appartient à la personne : la fiche interdit d'en faire une raison de la charger davantage, de promettre une vitesse payée en compréhension ou en sommeil, et de chronométrer qui que ce soit.

## Le salon

Écrivez « invite Nietzsche » ou « qu'en dirait Sun Tzu ? » dans un fil : une IA lit votre sujet à travers l'œuvre, et répond sous le nom « Nietzsche IA ». Elle donne une lecture, jamais une décision, puis le fil revient aux humains.

Un fil chez Acme, société inventée. La réponse est celle que le modèle a donnée à l'essai :

> **Léa** Deux concurrents viennent de refondre toute leur offre, et on hésite à faire pareil. Qu'en dirait Nietzsche ?
>
> **Nietzsche IA** _Nietzsche IA · une IA qui lit ce sujet à travers l'œuvre de Nietzsche. Un pastiche, jamais une citation._\
> « Parce que deux concurrents l'ont fait » : la décision commence par regarder dehors. C'est un *non* au retard, pas encore un *oui* à quelque chose. Un élan qui a besoin d'un rival reste attaché à ce qu'il imite. L'épreuve du retour (_Le Gai Savoir_ §341) est plus froide : referiez-vous cette refonte, encore et encore, si ces deux-là n'avaient rien bougé ? Si oui, leur mouvement n'est qu'un signal, et vous savez déjà pourquoi refondre. Si non, c'est la peur de l'immobilité qui parle. Reste ce que le fil ne dit pas : qu'en voient vos clients ? Et que voulez-vous construire, vous, que l'offre actuelle empêche ?

D'autres fils, à deux invités ou avec un personnage de fiction, sont dans [`examples/08-le-salon.md`](examples/08-le-salon.md).

### À quoi ça sert

- **Recherche et université.** Confronter une question à un auteur, ou deux auteurs entre eux, avec les œuvres nommées et les contresens connus écartés : la fiche de Nietzsche en liste neuf.
- **Enseignement.** Apprendre une pensée en la voyant travailler sur un cas d'aujourd'hui, plutôt qu'en lisant son résumé.
- **Entreprises, associations, équipes.** Un regard de plus avant une décision, pour mieux travailler ou pour aller mieux : Sun Tzu compte ce que coûte une guerre des prix, Gandhi demande sur qui elle retombe.
- **Pour le plaisir.** Demander à Tyrion Lannister comment annoncer un retard, ou à La Fontaine ce qu'il pense d'un ultimatum.

### Les invités

| Famille | Combien | Qui |
|---|---|---|
| `auteurs` | 25 | Nietzsche, Gandhi, Emmanuel Todd, David Lisnard, Balzac, Bougainville, Sun Tzu, La Fontaine, Marcel Mauss, Alfred Sauvy, Maurice Druon, Oscar Wilde, Napoléon, Claude Lévi-Strauss, la comtesse de Ségur, Warren Buffett, le marquis de Sade, John Nash, Lee Kuan Yew, Kandinsky, Lacan, Charcot, Rousseau, Tolstoï, Rameau. Des fiches longues : œuvres, thèses, gestes de pensée, contresens à ne pas répéter, limites |
| `ecoles` | 1 | Le néodarwinien : dix-huit thèses de la synthèse moderne, de Weismann à Dawkins, et ce qu'elle ne dit pas |
| `fiction` | 12 | Les personnages principaux de *Game of Thrones* : Tyrion, Daenerys, Jon Snow, Cersei, Jaime, Arya, Sansa, Ned Stark, Tywin, Littlefinger, Varys, Brienne |
| `mbti` | 48 | Trois figures pour chacun des seize types : `npm run salon -- mbti` |
| `pays` | 50 | Un penseur par pays : `npm run salon -- pays` |
| `disciplines` | 23 | Les savants et les artistes qui manquaient pour faire débattre deux penseurs par discipline : Pascal, Poincaré, Emmy Noether, Marie Curie, Lavoisier, Mendeleïev, Claude Bernard, Keynes, Durkheim, Max Weber, Marc Bloch, Montesquieu, Beccaria, Tocqueville, Saussure, Debussy, Molière, Shakespeare, Le Corbusier, Vitruve, Turing, Ada Lovelace, Humboldt |
| `dieux` | 15 | Les dieux grecs et romains, sous leurs deux noms : Zeus (Jupiter), Héra, Athéna, Apollon, Artémis, Arès, Aphrodite, Hermès, Héphaïstos, Poséidon, Déméter, Dionysos, Hadès, Hestia, et Prométhée. Un récit, pas une croyance |
| `types` | 16 | Les seize types en personnages : « invite l'INFP », « qu'en dirait un ESTJ ? » |
| `nations` | 29 | Des caractères nationaux, caricatures tendres de ce qu'un pays a de meilleur : « qu'en dirait le Français type ? » |
| `regards` | 6 | Six façons de penser : TDAH, autiste, dyslexique, haut potentiel, hypersensible, et le regard à froid. Jamais un diagnostic |

Certaines figures comptent dans deux familles : 212 fiches en tout.

- Un type MBTI prêté à quelqu'un qui n'a jamais passé le test est une convention de lecture, pas un fait. L'invité ne cite jamais son type.
- Un seul nom par pays est un choix, et il se discute : changez-le, ou ajoutez le vôtre, dans [`src/invites/pays.ts`](src/invites/pays.ts).
- Les personnages de fiction sont décrits avec nos mots, sans une réplique de l'œuvre. Ce projet n'est lié ni à George R. R. Martin ni à HBO.
- Un dieu parle à la première personne, comme les poètes anciens l'ont raconté, et la ligne au-dessus de son message dit que c'est un récit. La voix de Zeus doit son ton aux *Mémoires de Zeus* de Maurice Druon, sans une phrase du livre.
- Les seize types sont une grille populaire que les psychologues discutent : le personnage le dit, et ne dit jamais à quelqu'un quel est son type.
- Un caractère national est une caricature tendre : il taquine des manières (discuter, manger, décider, être en retard), jamais la valeur d'un peuple, une religion ou une apparence, et il s'efface si le fil parle de l'origine d'une personne réelle.
- Un regard n'est ni une personne ni un diagnostic : il ne dit jamais de quelqu'un qu'il « est » ou « a » quoi que ce soit, et ne donne aucun conseil médical. Le regard à froid sert à voir venir une manipulation, jamais à en mener une.

### Ce qu'un invité fait, et ne fait pas

- **Il faut l'inviter.** Une tournure d'invitation (« invite », « qu'en dirait », « l'avis de », « what would… say », « ask » ; en allemand « was würde… sagen », en espagnol « qué diría », en italien « cosa direbbe »), ou son nom en tête de message. « On déjeune rue Balzac » n'invite personne, et un invité qui doute d'avoir été appelé se tait.
- **Il signe.** La première ligne est écrite par le code, pas par le modèle : qui parle, et que c'est une IA. Son nom porte « IA », comme tous les noms d'agents ici.
- **Une lecture, jamais une décision.** Le même filtre que pour le persona du fondateur retire tout « validé » ou « refusé ».
- **Pas de citation inventée.** Il renvoie à une œuvre par son titre et son passage, sans guillemets autour de phrases que l'auteur n'a pas écrites.
- **Ce que les textes disent, et rien de plus.** Sur la fiche d'une personne réelle, chaque thèse nomme l'œuvre dont elle vient, et le chapitre quand il est sûr ; les phrases qu'on lui prête à tort y sont notées (`misread`). Quand deux invités ont une histoire commune, la fiche dit ce que l'un a écrit de l'autre, s'ils se sont rencontrés, et ce qui n'est qu'une légende (`about`) : Turing répond à Ada Lovelace comme dans son article de 1950, et ne prétend pas l'avoir réfutée. Les pages relues pour vérifier une fiche sont listées (`checked`) et ne sont jamais envoyées au modèle. Une ligne fausse ? [Dites-le](https://github.com/jacques-lavie/slack-ai-teammate/issues/new/choose) : on corrige la ligne.
- **La manière compte autant que la thèse.** Une réponse peut ne rien contenir de faux et sonner faux, parce que la personne ne l'aurait jamais dit ainsi : Monet avait horreur des théories, il ne définit pas l'art, il parle du motif, du vent et de la toile grattée. Chaque personne réelle a donc, en plus de sa fiche, quelques lignes sur sa façon de parler et d'écrire, et sur ce qu'elle laissait voir de ses émotions, tirées de ses lettres, de ses entretiens et de sa prose (`src/invites/manieres.ts`, un seul fichier, à relire et à corriger par qui connaît l'auteur). C'est Marian Mazzone, historienne de l'art au College of Charleston, qui l'a fait remarquer à propos de Monet après avoir lu le débat des arts visuels : les artistes sont d'abord des êtres humains, ils ne comprennent pas entièrement ce qu'ils font ni pourquoi, et un invité qui parle avec la lucidité de ceux qui sont venus après n'est pas inexact, il est seulement peu naturel. Ces lignes sont écrites de mémoire des textes par une IA : elles se corrigent comme le reste.
- **Un esprit de son temps.** Plus une personne est loin de nous, plus un modèle lui prête facilement nos notions : un peintre de 1500 qui parle de créativité nous paraît juste, et il est faux. Un invité raisonne avec les catégories que la personne avait, sous les noms qu'elle leur donnait, et ne reçoit aucune idée venue après elle ; là où sa notion et la nôtre ne font que se ressembler, il garde la sienne. La règle vaut aussi en mots d'aujourd'hui : la langue simple sert à dire, la pensée reste la sienne. La question est encore de Marian Mazzone, à propos de l'[essai Kandinsky × Léonard](examples/hors-serie/kandinsky-leonard.fr.md) qu'elle avait proposé : Kandinsky sort-il plus juste parce qu'il a davantage écrit, ou parce qu'un esprit du vingtième siècle est plus proche du nôtre ?
- **Ce qui se voit sur les tableaux.** Un modèle a lu les lettres d'un peintre bien plus qu'il n'a regardé ses tableaux, et la pensée d'un peintre est dans ses tableaux. Les fiches de Léonard, Monet, Kahlo, Kandinsky et Picasso disent donc, pour quelques œuvres nommées, ce que chacun peut voir devant elles et comment elles ont été faites (`src/invites/tableaux.ts`) ; l'invité parle d'un tableau d'après ces lignes, pas d'après un souvenir vague. C'est un pis-aller en mots, écrit par une IA et non devant les œuvres, en attendant que les systèmes lisent une image aussi bien qu'un texte, comme l'a dit Marian Mazzone.
- **Naturel ou intelligible : un curseur.** Parler comme la personne parlait a un prix : un lecteur qui n'a jamais ouvert l'auteur peut ne pas suivre. Le réglage tient en deux lignes. `salon.profile` dit qui lit : `company` (par défaut), une équipe au travail, et l'invité garde la pensée, l'humeur et l'angle de la personne mais les dit avec les mots d'aujourd'hui ; `academic`, une classe, un séminaire, des lecteurs de l'auteur, et l'invité parle comme la personne parlait, tournures et émotions comprises. `salon.naturalness`, de 0 (le plus intelligible) à 100 (le plus naturel), place le curseur où l'on veut entre les deux ; sans lui, le profil décide (25 pour une entreprise, 100 pour l'académique). La fiche est la même dans tous les cas : seule la façon de dire change. Les débats des disciplines sont tenus en profil académique. L'idée du curseur est d'[Ugo Passaniti](https://www.linkedin.com/in/ugopassaniti/).
- **Le mot en clair.** Dans le simulateur du site, quand la réponse d'un invité s'appuie sur une notion ou une œuvre qu'un lecteur ne suivrait pas, un petit « i » apparaît à côté de son nom : au survol, deux à quatre phrases simples, à la troisième personne, disent ce que l'auteur veut dire ici. Elles expliquent et n'ajoutent rien ; une réponse déjà claire n'en a pas.
- **L'anachronisme est dit.** Sun Tzu ne connaissait pas le logiciel : il raisonne par analogie, et le dit.
- **Un auteur vivant n'est jamais joué.** Pour Emmanuel Todd ou David Lisnard, l'IA applique la méthode publiée, à la troisième personne, et rappelle que l'auteur n'a rien dit de tel. Elle ne dit pas ce qu'il déciderait aujourd'hui, et si le fil en vient à une élection, à un parti ou à un vote, elle se retire : elle applique une méthode, elle ne fait pas campagne.
- **Aucun outil.** Il ne lit que le fil où on l'appelle : ni fichier, ni recherche, ni mémoire.
- **Des plafonds.** Deux invités par message, 700 caractères par réponse, quatre réponses par invité et par fil, trente par jour. Jamais dans un canal partagé avec une autre organisation.

### Nietzsche par défaut, et l'œuvre à la fin

- **Quand on n'invite personne en particulier, c'est Nietzsche qui vient** : « invite quelqu'un », « qu'en dirait le salon ? ». Changez d'hôte avec `salon.defaultGuest`, ou videz le réglage pour que personne ne vienne.
- **Si l'équipe y prend goût, l'invité renvoie à l'œuvre.** À partir de sa troisième réponse dans un fil, ou dès que quelqu'un dit aimer l'échange, il termine par une ligne : l'œuvre par laquelle commencer, et pourquoi. Un livre à lire, mais aussi une musique à écouter, un tableau ou un bâtiment à aller voir, une pièce à voir jouer. Une IA à la manière d'un auteur est une porte ; la pièce, c'est l'œuvre.
- **Une adresse pour l'écouter, jamais inventée.** Une fiche peut porter une adresse (`link`) : Rameau donne celle d'un enregistrement des *Sauvages* sur YouTube, Mozart, Chopin et Debussy celle d'une recherche sur YouTube, qui ne peut pas disparaître comme une vidéo (`ecouter("Chopin Nocturne op. 9 no. 2")`). L'invité recopie l'adresse de sa fiche telle quelle ; sans adresse sur la fiche, il n'en écrit aucune.

### Les invités à demeure

Un dirigeant qui aime Sun Tzu peut le garder à demeure : l'invité lit alors les canaux publics que vous lui ouvrez et, de temps en temps, donne sa lecture **sans qu'on l'appelle**. Trois invités au plus, et jamais un auteur vivant.

```yaml
salon:
  enabled: true
  residents: [sun-tzu, gandhi]
  residence:
    channels: ["*"]        # canaux publics où ils écoutent
    maxPerDay: 2           # lectures non sollicitées par jour, tous résidents confondus
```

Deux messages d'une équipe inventée, et ce que le modèle a répondu à l'essai :

> **Léa** Un concurrent vient d'ouvrir à deux rues avec des prix 20 % sous les nôtres. On hésite entre baisser nos tarifs dès lundi, ou tenir nos prix et mettre l'argent dans le service.
>
> **Sun Tzu IA** _Sun Tzu IA · une IA qui lit ce sujet à travers l'œuvre de Sun Tzu. Un pastiche, jamais une citation._\
> _À demeure ici : personne n'a appelé, cet invité passe de temps en temps._\
> Dans l'esprit de _L'Art de la guerre_ (un concurrent n'est pas un ennemi, la lecture vaut par analogie) : baisser de 20 % dès lundi, c'est aller là où l'autre est plein, et une guerre des prix se paie chaque jour sans que personne n'y gagne à la longue. Le service est peut-être le point vide, mais il faut le savoir de première main, pas le supposer. Avant lundi : que disent vos clients de ce qui les fait venir chez vous, et combien coûterait chaque mois de prix baissés ?

> **Léa** Rappel : la réunion d'équipe de jeudi est décalée à 15 h, même salle.
>
> _(Sun Tzu n'a rien dit.)_

- **Il se tait presque toujours.** Il ne regarde que le premier message d'un fil, dans un canal public, quand ce message est assez long pour porter un sujet et ne s'adresse pas à l'agent. Il ne parle que si son œuvre change vraiment la lecture ; sinon, rien n'est posté.
- **Deux lignes écrites par le code** ouvrent chaque passage : la signature habituelle, et une seconde qui dit que personne ne l'a appelé.
- **Peu, et à tour de rôle.** Deux passages par jour au plus, tous résidents confondus, un seul par fil, et quelques coups d'œil par heure. S'il y a plusieurs résidents, ils regardent chacun leur tour.
- **Le reste ne change pas.** Une lecture, jamais une décision ; rien dans une conversation privée, ni dans un canal partagé avec une autre entreprise ; l'agent principal reçoit le message comme d'habitude.

### Deux penseurs par discipline

Vingt-sept disciplines, deux invités pour chacune et une question à leur poser : Descartes et Nietzsche en philosophie, Poincaré et Emmy Noether en mathématiques, Marie Curie et Einstein en physique, Ada Lovelace et Turing en informatique, Rousseau et Paulo Freire en éducation… La liste est dans [`src/invites/disciplines.ts`](src/invites/disciplines.ts), et les vingt-sept débats, tels que le modèle les a tenus, dans [`examples/debats/`](examples/debats/README.md).

### L'ouvrir

Le salon est fermé tant que la configuration ne l'ouvre pas :

```yaml
salon:
  enabled: true
  # families: [auteurs, ecoles]              # par défaut : toutes
  # only: [nietzsche, gandhi, la-fontaine]   # ou une liste fermée
  # defaultGuest: nietzsche                  # qui vient quand on n'invite personne
  # profile: academic                        # qui lit : company (défaut, mots d'aujourd'hui) ou academic (comme l'auteur parlait)
  # naturalness: 60                          # le curseur, de 0 (intelligible) à 100 (naturel)
```

Pour essayer sans Slack :

```bash
npm run salon -- list
```

```bash
npm run salon -- show nietzsche
```

```bash
npm run salon -- ask sun-tzu,gandhi "Faut-il baisser nos prix de 15 % ?"
```

`ask` appelle l'API Claude et n'écrit nulle part. Les fiches sont dans [`src/invites/`](src/invites/) : ajoutez les vôtres.

## Le chat

Pas de Slack, pas de Teams, pas de Mattermost ? Le salon et les agents types tiennent aussi dans une salle à vous, dans le navigateur :

```bash
npm run chat
```

Puis ouvrez `http://localhost:3210`. Dans la salle :

- **Tout le monde est là.** Les 212 invités et les vingt agents types, dans la colonne de droite. Un clic prépare l'invitation ; « Invite Zeus », « qu'en dirait Tolstoï ? » ou « CamélIA, voici mon bureau », avec une photo, font le reste.
- **Nietzsche par défaut.** Dans le canal `#salon`, un message qui n'invite personne reçoit sa réponse. Dans les autres canaux, personne ne parle sans être appelé.
- **Ils débattent entre eux.** Le bouton *Débat* prend deux participants, une question et un à quatre tours ; une liste propose les vingt-sept paires par discipline. À la fin, la question revient aux humains.
- **Les mêmes garde-fous qu'ailleurs.** La ligne qui dit « IA » est écrite par le code, un avis n'est jamais une décision, un secret est masqué, et un plafond d'appels par jour (300 par défaut) arrête un débat oublié.

Deux façons de faire penser la salle :

| | Commande | Coût |
|---|---|---|
| Claude | `ANTHROPIC_API_KEY=... npm run chat` | vos jetons chez Anthropic ; les meilleures réponses, et il lit les photos |
| Un modèle sur votre machine | `CHAT_BACKEND=local CHAT_MODEL=llama3.2 npm run chat` | rien : [Ollama](https://ollama.com), ou tout serveur au format OpenAI (`CHAT_BASE_URL`) |

Le logiciel est gratuit dans les deux cas. Avec un modèle local, les invités valent ce que vaut le modèle, et une photo demande un modèle qui voit.

La salle n'écoute que votre ordinateur (`127.0.0.1`), parce qu'elle n'a pas de mot de passe : qui l'atteint dépense vos jetons. `CHAT_HOST=0.0.0.0` l'ouvre à votre réseau, à vos risques. La conversation est gardée dans `data/chat.json` ; les photos ne sont pas conservées. Les autres réglages sont en tête de [`scripts/chat.ts`](scripts/chat.ts).

Ce chat est une salle pour essayer et pour jouer, pas une messagerie d'équipe : ni comptes, ni fils, ni recherche. La voie Claude a été essayée en vrai ; la voie locale est testée contre un faux serveur, pas encore contre un vrai Ollama.

## Le Fantôme IA

Chaque membre de l'équipe peut avoir son Fantôme IA : une IA qui répond aux questions de travail qu'on lui aurait posées, quand on ne peut pas les lui poser. Typiquement pendant ses congés. Le retour de vacances commence alors par une liste de liens, pas par deux cents messages à remonter.

Le nom garde son accent partout où il se lit. Dans les commandes, les clés de configuration et les noms de fichiers, il s'écrit sans : `fantome`. Une configuration écrite quand il s'appelait encore Shadow IA (`shadows:`) se charge toujours.

Trois clés, tenues par trois parties différentes :

| Qui | Décide de quoi | Comment c'est tenu |
|---|---|---|
| Le code | Rien de privé n'entre | Un message qui touche à la vie privée est écarté sur votre machine avant tout échantillon ; la fiche est relue ligne à ligne par un contrôle après le modèle |
| La personne | Ce que son Fantôme IA sait d'elle | Elle choisit ce qu'elle partage, relit la fiche, la corrige, puis donne elle-même son accord. Sans accord, le fantôme ne démarre pas |
| L'entreprise | Quand le fantôme peut parler | Par défaut : à tout moment pour les fondateurs, pendant les congés seulement pour les membres |

### D'où vient la fiche

De deux sources, et de rien d'autre.

**Ses messages de travail.** Soit un dossier d'exports, soit ses messages dans les canaux publics où l'agent est présent (`--slack`). Les canaux privés et les messages directs ne sont jamais lus pour un fantôme.

**Ce qu'elle décide de partager.** Un petit fichier qu'elle écrit elle-même, où tout est facultatif : son rôle, ce qu'elle connaît bien, comment elle aime qu'on la sollicite, qui couvre quoi en son absence, son type MBTI si elle le souhaite. Le modèle est dans [`examples/fantome-share.example.yaml`](examples/fantome-share.example.yaml).

```bash
npm run fantome -- distill --user U0123ABCDEF --in exports/ --author "Julia" --first-name Julia --share partage.yaml
```

```bash
npm run fantome -- distill --user U0123ABCDEF --slack --first-name Julia --share partage.yaml
```

```bash
npm run fantome -- distill --user U0123ABCDEF --in exports/ --show-request
```

La dernière commande affiche ce qui partirait vers le modèle, et s'arrête : à lire avant le premier envoi.

La fiche tient en trois parties : le caractère (la même fiche que le persona du fondateur : des qualités de travail, jamais un défaut), ce que la personne a partagé, et ses dossiers, c'est-à-dire les sujets professionnels qu'elle traite et ce qu'un collègue doit en savoir. Un exemple complet : [`examples/fantome.example.json`](examples/fantome.example.json).

### Le travail, et seulement le travail

- **Le tamis.** Tout message qui touche à la famille, à la santé, à l'argent personnel, aux vacances, à la religion, aux opinions politiques, à la vie amoureuse, au domicile ou aux papiers d'identité est écarté en entier, sur votre machine. Le modèle ne le voit jamais.
- **Le masquage.** Dans ce qui reste, adresses e-mail, numéros de téléphone, mentions et secrets sont masqués avant l'envoi. Pour le caractère, les noms et les montants le sont aussi.
- **Le contrôle.** La fiche revenue du modèle est vérifiée par le code : pas de sujet privé, pas de moyen de joindre quelqu'un, pas de phrase recopiée d'un message, rien qui serve à surveiller ou à noter des collègues. Une fiche qui échoue est renvoyée une fois avec ses défauts, puis abandonnée.
- **La relecture.** Les dossiers peuvent nommer un produit, un outil, un client, donner un chiffre : c'est le travail. C'est à la personne de dire si tout cela peut y figurer.

Les contrôles repèrent des mots et des formes. Ils en signalent trop plutôt que pas assez (`--allow` laisse passer un mot métier pris pour un mot privé) et ne remplacent pas la relecture.

### L'accord de la personne

La fiche sort avec `"consent": { "given": false }`. La personne la lit, supprime ou corrige ce qu'elle veut, puis écrit elle-même `"consent": { "given": true, "on": "2027-03-02" }`. Elle peut le retirer quand elle veut : sans accord, le programme refuse de démarrer ce fantôme.

```bash
npm run fantome -- lint data/fantomes/U0123ABCDEF.json
```

### Quand il peut parler

C'est l'entreprise qui le décide, dans la config. Ni le fantôme ni le modèle n'ont leur mot à dire : hors de ses heures, un fantôme n'est même pas interrogé.

```yaml
fantomes:
  activation:
    founders: always          # always | away | never
    members: away             # away : pendant les congés déclarés, et seulement là
  members:
    - user: U0123ABCDEF
      file: data/fantomes/U0123ABCDEF.json
      away:
        - { from: 2027-08-02, to: 2027-08-20 }   # dates incluses, dans le fuseau de la config
    - user: U0456GHIJKL
      role: founder
      file: data/fantomes/U0456GHIJKL.json
      # activation: never     # une règle propre à cette personne
```

```bash
npm run fantome -- status
```

| Situation | Ce que fait le fantôme |
|---|---|
| La personne est en congé et quelqu'un la mentionne avec une question de travail | Il répond dans le fil, ou se tait si ce n'était pas une question (un merci, un message pour information) |
| On l'appelle par son prénom (« JulIA, où est le guide ? ») | Il répond, s'il a le droit de parler à ce moment-là |
| La personne est là et son fantôme est réglé sur `away` | Rien : la mention est pour elle |
| Le message s'adresse à l'agent principal, vient d'un bot, ou arrive dans un canal partagé avec une autre organisation | Rien |

Au retour, le premier message que la personne écrit déclenche un message direct : la liste des fils où son fantôme a répondu pour elle, avec qui avait demandé. La liste est ensuite oubliée.

### Ce qu'il ne fait jamais

- **Il n'engage pas la personne.** Aucune décision, aucun accord, aucune promesse, aucune échéance en son nom. C'est écrit dans sa consigne, et un filtre retire les verdicts avant l'envoi.
- **Il ne sait rien de sa vie privée,** ni où elle est, ni pourquoi elle est absente, et ne devine pas.
- **Il n'a aucun outil.** Il lit le fil où on l'appelle et sa fiche. Quand la fiche ne répond pas, il le dit, renvoie vers qui couvre le sujet, et laisse la question dans le fil.
- **Il ne mentionne personne,** et surtout pas la personne absente.
- **Il ne se fait pas passer pour elle.** Chaque message s'ouvre sur une ligne écrite par le code, que le modèle ne peut pas retirer : « _JulIA · Fantôme IA de Julia, en congé jusqu'au 20 août. Une IA : rien ici n'engage Julia._ » Le texte est réglable (`messages.fantomeSignature`, `messages.fantomeSignatureAway`), mais la config refuse une signature sans le prénom du fantôme.

Les fantômes passent par l'app Slack de l'agent principal : aucune app de plus à créer. Avec la permission facultative `chat:write.customize`, chacun poste sous son propre prénom ; sans elle, la première ligne le nomme quand même. Plafonds par défaut : 3 réponses par fil, 20 par jour pour tous les fantômes, 600 caractères.

Avant de l'activer : un Fantôme IA se construit à partir des écrits professionnels d'une personne. Informez l'équipe, recueillez un accord libre (un refus ne doit rien coûter à personne) et vérifiez ce que votre cadre légal demande : protection des données, information des représentants du personnel.

## Teams et Mattermost

Les mêmes agents et les mêmes règles sur deux autres messageries. Le code des agents ne change pas : chaque plateforme a un petit pilote (lire un fil, poster, retrouver quelqu'un), présenté aux agents sous la forme du client Slack qu'ils connaissent déjà.

**À l'essai.** Ces deux versions sont écrites d'après la documentation publique des deux plateformes et testées contre de faux serveurs ([`test/platforms.test.ts`](test/platforms.test.ts)). Elles n'ont pas encore tourné sur un vrai tenant Teams ni sur un vrai serveur Mattermost : attendez-vous à des ajustements, et ouvrez un ticket quand quelque chose casse.

Le tableau dit ce que fait le code de ce dépôt sur chaque plateforme aujourd'hui, pas ce que la plateforme sait faire. Là où il dit « non » ou « pas encore », c'est le pilote écrit ici qui ne le fait pas.

| Ce que fait l'agent aujourd'hui | Slack | Mattermost | Teams |
|---|---|---|---|
| Comment il se connecte au serveur | Socket Mode, rien à exposer | Un compte bot : le processus ouvre un WebSocket vers le serveur pour écouter, et appelle l'API REST (v4) pour lire et poster. Ni webhook, ni commande slash, ni plugin, rien à exposer | Teams appelle le bot : il faut une adresse HTTPS publique |
| L'agent, ses règles, sa mémoire, son budget | oui | oui | oui |
| Le salon et les Fantômes IA | sous leur propre nom | sous le nom de l'agent, la première ligne dit qui parle | idem |
| Lire l'historique | oui | oui | non : l'agent sait ce qu'il a reçu depuis son démarrage |
| Persona du fondateur, débats | oui | pas encore | pas encore |
| Accord humain par boutons | oui | pas encore : un outil qui en demande un est refusé | idem |
| Lire les fichiers et les images joints à un message | oui | oui : les images du message, et un fichier texte à la demande, pris sur le serveur par son point d'accès aux fichiers, avec le jeton du bot | pas encore : l'agent lit le texte d'un message, pas ses pièces jointes |
| Réactions | oui | oui | non |

### Mattermost

1. Créez un compte bot (Menu principal > Intégrations > Comptes bot), copiez son jeton, et ajoutez le bot aux canaux où il travaille.
2. Dans `.env` : `MATTERMOST_URL` (l'adresse de votre serveur) et `MATTERMOST_TOKEN`. Il faut Node 22 ou plus.
3. Lancez :

   ```bash
   npm run start:mattermost
   ```

La première étape a été corrigée par Jason Blais, de Mattermost. Merci à lui.

### Teams

1. Créez un bot dans Azure (ressource « Azure Bot », type « single tenant »). Notez son App ID, son secret et l'identifiant du tenant, puis activez le canal Microsoft Teams.
2. Mettez une adresse HTTPS devant le port 3978, et donnez `https://votre-adresse/api/messages` comme point de terminaison de messagerie.
3. Dans `.env` : `MICROSOFT_APP_ID`, `MICROSOFT_APP_PASSWORD`, `MICROSOFT_APP_TENANT_ID`.
4. Installez l'app dans Teams (un manifeste d'app qui porte l'identifiant du bot), puis lancez :

   ```bash
   npm run start:teams
   ```

Chaque requête est vérifiée avant d'être lue : un jeton signé par le Bot Framework, émis pour ce bot, et pour l'adresse de service à laquelle le bot répondra. Dans un canal, Teams ne transmet au bot que les messages qui le mentionnent, sauf si l'app a reçu le consentement propre à la ressource pour lire le canal.

### Les identifiants

La configuration parle en identifiants de forme Slack (`U…`, `C…`). Sur ces deux plateformes, une commande donne celui qui correspond à un utilisateur ou à un canal, pour `access.admins`, `access.denyChannels` ou `fantomes.members` :

```bash
npm run platform-id -- user <identifiant de la plateforme>
```

Sur ces plateformes, l'appartenance est vérifiée pour tout canal avant de lire quoi que ce soit pour quelqu'un : « public » y veut dire public pour une équipe, pas pour tous ceux qui peuvent écrire à l'agent.

## Plusieurs agents

Un agent est une app Slack, un fichier de configuration et un processus. Pour en faire tourner plusieurs, chacun avec son rôle et son caractère :

```bash
AGENT_CONFIG=config/lucia.yaml DATA_DIR=data/lucia npm start
```

Donnez-leur des rôles qui ne se recouvrent pas et dites dans `whenToAsk` quand aller voir l'autre.

Le persona du fondateur fait exception : il tourne dans le même processus que l'agent dont la configuration le déclare, parce que c'est ce processus qui distribue les tours d'un débat. Deux agents lancés séparément s'ignorent, comme ils ignorent tous les bots, et ne débattent pas.

## En prime : des plantes qui préviennent

La Chief Plant Officer choisit les plantes ; encore faut-il les arroser. [`extras/ecowitt-plant-alerts/`](extras/ecowitt-plant-alerts/README.md) contient le script qui s'en charge chez l'auteur de ce dépôt : des sondes Ecowitt dans les pots, et un mail tous les trois jours, seulement quand une plante a soif, avec la dose pour chacune. Un fichier Python, aucun service payant, et le mode d'emploi pas à pas.

## Où vont les données

- Les messages adressés à l'agent, le contexte qu'il lit pour répondre et les images jointes sont envoyés à l'API d'Anthropic.
- Le persona et les débats n'envoient que le fil où ils se tiennent, sans fichier ni image.
- **Le salon.** Un invité ne reçoit que le fil où on l'appelle, sans fichier ni image, et sa fiche. Les fiches sont dans le dépôt : rien n'y vient de vos données.
- **Le chat.** Ce que vous écrivez dans la salle part vers le modèle que vous avez choisi : l'API d'Anthropic, ou votre propre machine avec un modèle local. La conversation reste dans `data/chat.json` ; une photo est envoyée au modèle et n'est pas conservée.
- **Le courrier.** Pour écrire un mot privé, l'agent n'envoie au modèle que ce que la personne lui a dit d'elle et la première ligne de ses mots précédents. Ces lignes sont dans `data/courrier.json`, et « stop » les efface.
- **Les invités à demeure.** Un invité à demeure reçoit le premier message d'un fil de canal public, sans fichier ni image, pour décider s'il a quelque chose à en dire.
- Les notes, le compteur de dépense, les compteurs de débats et les brouillons restent sur votre machine, dans `data/`.
- Les journaux ne contiennent pas le texte des messages, sauf `LOG_CONTENT=1`.
- L'agent a pour consigne de ne rien noter sur la santé, la vie privée ou la situation professionnelle de quelqu'un, et aucun secret. Une note prise dans une conversation privée n'est rappelée que dans cette conversation.
- **Fiche du persona.** Les exports ne quittent pas votre machine, et les statistiques y sont calculées. Ce qui part vers l'API d'Anthropic : ces chiffres, et un échantillon d'au plus 300 messages où noms, montants, liens, adresses et numéros ont été masqués. Le masquage est automatique et ne remplace pas votre jugement : `--show-request` montre exactement ce qui partirait, et rien ne vous oblige à inclure un export. `exports/` et `config/persona.json` sont ignorés par git.
- **Fantôme IA.** Les messages de la personne restent sur votre machine, et ceux qui touchent à la vie privée y sont écartés avant tout le reste. Ce qui part vers l'API d'Anthropic : les chiffres de style, et des échantillons des messages restants où adresses, numéros, mentions et secrets ont été masqués (noms et montants aussi pour le caractère). `--show-request` montre exactement quoi. À l'usage, un fantôme n'envoie que le fil où on l'appelle et sa fiche.
- **Avatars.** La consigne d'image, et la photo si vous en donnez une, sont envoyées au fournisseur d'images, et seulement si sa clé est présente.
- L'onglet Accueil de l'app dit aux membres de l'équipe que l'agent est une IA et où partent leurs messages. Celui du persona dit en plus qu'il n'est pas le fondateur. Prévenez-les aussi vous-même, et vérifiez ce que votre cadre légal demande avant d'ouvrir de larges accès en lecture.

## Limites

- L'état tient dans des fichiers JSON : un seul processus par agent.
- La mémoire retrouve les notes par mots communs, sans recherche sémantique.
- Les demandes d'accord en attente sont perdues si le processus redémarre.
- Seuls les fichiers texte et les images sont lus. Pas de PDF.
- Quand le modèle décline une demande, l'API peut la confier à un modèle de repli (`model.fallbacks`). Ce repli est facturé à son propre tarif, que l'estimation du budget ne distingue pas.
- Un persona décrit une façon de travailler. Il ne sait rien de ce que le fondateur pense d'un dossier précis, et sa fiche ne vaut que ce que valent les messages dont elle est tirée et la relecture qui a suivi.
- Le contrôle de confidentialité de la fiche repère des formes (majuscules, chiffres, tournures). Il signale trop plutôt que pas assez, et il ne remplace pas la relecture.
- Le filtre « ça ressemble à une idée » connaît le français et l'anglais. Dans une autre langue, le persona n'intervient que lorsqu'on l'appelle.
- Dans un débat, aucun agent ne peut aller vérifier un chiffre : pour cela, posez la question à l'agent principal hors débat.
- Un débat se tient entre deux agents, dans un canal. Pas en message direct.
- Un Fantôme IA sait ce que dit sa fiche, et rien de ce qui s'est passé depuis qu'elle a été faite. Les dates de congé sont celles de la config : il ne lit ni l'agenda ni le statut Slack de personne.
- Le tamis de vie privée connaît le français et l'anglais. Dans une autre langue, comptez sur la relecture de la fiche.
- Un invité du salon est un pastiche tiré d'une fiche : il n'a pas le texte des œuvres sous les yeux et peut se tromper sur un passage. Vérifiez une référence avant de la reprendre.
- L'invitation se reconnaît en français et en anglais. Dans une autre langue, appelez l'invité par son nom en tête de message.
- Les versions Teams et Mattermost sont à l'essai : testées contre de faux serveurs, pas encore sur une vraie installation. Ni persona, ni débats, ni accords par boutons sur ces plateformes. Les fichiers joints sont lus sur Mattermost, pas sur Teams.
- Le chat intégré n'a ni comptes ni mot de passe : il est fait pour un ordinateur, pas pour être exposé sur Internet. Sa voie locale (Ollama) est testée contre un faux serveur seulement.
- Le poème annuel demande un processus qui tourne ce jour-là : s'il est arrêté toute la journée, le poème de l'année n'est pas rattrapé.
- Les gains du Productiviste sont des hypothèses chiffrées, pas des mesures : ils valent ce que valent les heures que vous y entrez.

## Le site

[lavie.app](https://lavie.app) se construit à partir de ce dépôt : les textes sont dans `site/content.mjs`, et tout ce qui se compte ou se liste (invités, agents types, familles, disciplines) est lu dans les README et dans le code, pour qu'une page ne dise rien que le dépôt ne dit pas.

```bash
npm run site
```

La commande écrit `.vercel/output`, tel que Vercel le déploie : une page par langue et deux fonctions, le simulateur et le formulaire de contact.

**Dix langues.** Le français et l'anglais sont écrits à la main. Les huit autres (chinois, hindi, espagnol, arabe, bengali, portugais, russe, indonésien : avec les deux premières, les dix langues les plus parlées au monde) sont traduites de la page anglaise par une IA, et chaque page traduite le dit en pied de page. `npm run site:translate` ne traduit que les phrases nouvelles et range le résultat dans `site/locales/<langue>.json` ; une traduction qui a perdu une balise, un chiffre ou une commande est écartée, et la page montre alors la phrase anglaise. Qui arrive sur `/` est envoyé vers la page de la première langue de son navigateur (l'anglais quand le site n'a pas cette langue) ; la langue choisie dans le menu est retenue un an par un cookie, `lang`, qui ne contient rien d'autre.

**Le simulateur.** Deux IA débattent en quatre répliques, sur des exemples pour l'entreprise, pour l'école et pour le plaisir. Le visiteur peut y faire parler son propre Fantôme IA : il donne son prénom et quelques lignes sur sa façon de travailler, lues comme une description et jamais comme des consignes, et qui ne sont pas conservées. Un vrai Fantôme IA se fait d'une fiche que la personne relit et accepte ; celui-ci donne une idée du principe, pas plus. Le simulateur est ouvert à tous, donc plafonné par le code (`src/demo.ts`) : avant chaque appel au modèle, il lit le registre du jour, y réserve le coût maximal de la réponse, relit, et ne laisse partir l'appel que si la journée tient sous le plafond ; après l'appel, le coût réel remplace la réserve. Si le registre ne répond pas, le simulateur ferme : rien n'est dépensé. Le registre ne garde qu'une heure, un montant et une empreinte du visiteur valable un jour, jamais un mot de la question.

Le formulaire de contact (`src/contact.ts`) envoie chaque message par e-mail et ne le conserve pas. L'adresse qui les reçoit n'est écrite ni sur une page ni dans ce dépôt : la fonction la lit dans ses réglages, `CONTACT_TO`, avec l'expéditeur autorisé `CONTACT_FROM` et la clé du service d'envoi `RESEND_API_KEY`. Sans ces trois réglages, le formulaire répond qu'il est fermé. Trois messages par visiteur et par jour, cent cinquante par jour en tout, et un champ invisible que seuls les robots remplissent.

## Proposer une idée, corriger une fiche

Ce dépôt s'améliore avec ceux qui le lisent. Trois choses aident le plus :

- **Corriger une fiche.** Vous connaissez un auteur mieux que le modèle : dites où sa fiche se trompe (une œuvre mal attribuée, un contresens, une idée qu'il n'a jamais soutenue). Les fiches des invités sont dans `src/invites/`, celles des agents types dans `src/archetypes.ts`.
- **Proposer un invité.** Un auteur, un personnage ou une école qui manque au salon, avec deux ou trois œuvres et le contresens à éviter. Un auteur vivant n'est jamais imité.
- **Proposer un agent type.** Un rôle étroit qui manque à une équipe : ce qu'il fait, quand il parle, quand il se tait.

Pour cela, [ouvrez une issue](https://github.com/jacques-lavie/slack-ai-teammate/issues/new/choose) : un formulaire vous guide dans chacun des trois cas. Pour une question ou une idée moins arrêtée, les [discussions](https://github.com/jacques-lavie/slack-ai-teammate/discussions) sont ouvertes. Une proposition de code est bienvenue aussi : `npm test` et `npm run typecheck` doivent passer. Et pour écrire sans compte GitHub, il y a le formulaire de contact de [lavie.app](https://lavie.app).

## Tests

```bash
npm test
```

```bash
npm run typecheck
```

Les tests tournent sans Slack ni clé API : Slack est simulé, le modèle est simulé, et la boucle d'outils du SDK parle à un faux serveur local. Ils couvrent entre autres le contrôle de confidentialité de la fiche, le filtre « ça ressemble à une idée », l'appel par le prénom, les plafonds et l'ordre des tours d'un débat, l'impossibilité d'une boucle, la coupe en fin de phrase, la présence de la règle commune dans chaque consigne, le format des prénoms et la consigne d'image. Ils couvrent aussi le salon (qui est invité et qui ne l'est pas, la signature, les plafonds), le calcul du Productiviste, et les versions Teams et Mattermost contre de faux serveurs (signature des requêtes comprise).

## Licence

MIT. Libre et gratuit : utilisez-le, modifiez-le, vendez ce que vous en faites.
