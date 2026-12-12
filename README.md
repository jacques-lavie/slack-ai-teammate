# slack-ai-teammate

Un collègue IA dans Slack : un prénom, un caractère, une façon d'écrire réglée sur le profil du dirigeant, et des accès larges tenus par des garde-fous.

[English version](README.en.md)

## Ce que ça fait

- **Humanisé, pas déguisé.** L'agent a une fiche : un prénom, un rôle étroit, un caractère, une voix. Il répond dans le fil, met une réaction pendant qu'il travaille, se présente quand on l'ajoute à un canal. Il dit qu'il est une IA dès qu'on le lui demande.
- **Réglé sur le dirigeant.** Vous donnez le type MBTI de la personne qui dirige l'équipe. Le code en tire des règles d'écriture : écrire comme elle aime lire, et couvrir ce qu'elle laisse de côté. Les quatre lettres ne sont jamais transmises au modèle, qui ne peut donc pas les citer.
- **Des accès larges.** Lire les canaux, les fils et les fichiers, chercher dans tout l'espace, retrouver quelqu'un, garder des notes, chercher sur le web, interroger vos API et vos serveurs MCP, poster ailleurs ou écrire à quelqu'un.
- **Tenu.** Personne n'obtient par l'agent ce qu'il ne pourrait pas lire lui-même dans Slack. Toute écriture au nom de quelqu'un attend un accord humain. Un plafond de dépense par jour, un mode écoute seule et le silence par défaut sont écrits dans le code, pas laissés au modèle.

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

## La fiche de l'agent

| Champ | Ce qu'on y met |
|---|---|
| `name` | Un prénom. Un prénom qui rappelle ce qu'il est fonctionne bien (LucIA, AIden). |
| `role` | Une phrase à la première personne : ce qu'il fait. Un rôle étroit vaut mieux qu'un rôle large. |
| `whenToAsk` | Une phrase : quand venir le voir. |
| `character` | Quelques mots, comme un collègue le décrirait. |
| `voice` | À la deuxième personne : comment il parle. |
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
| `web_search`, `web_fetch` | Recherche et lecture web, exécutées par Anthropic | Tous | Non |
| `http_get` | Lire vos propres API, sur une liste d'hôtes | Admins | Non |
| Serveurs MCP | Agenda, CRM, base de données… | Admins par défaut | Impossible, voir plus bas |

Chaque ligne se règle dans `access.tools` : `enabled`, `audience` (`everyone` ou `admins`) et `approval` (`auto`, `ask` pour une confirmation du demandeur, `admin` pour celle d'un admin).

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

## Modes et budget

- `behavior.mode` : `off` (ne fait rien), `listen` (lit, réfléchit et rédige ; ne poste rien, ne note rien, ne rejoint aucun canal), `on`.
- `budget.dailyUsd` : au-delà, plus aucun appel au modèle jusqu'au lendemain (jour UTC). L'agent le dit une fois par fil, par une phrase fixe. À partir de 80 %, seuls les messages qui lui sont adressés sont traités.
- `behavior.maxReplyChars` : 900 par défaut. La limite est dite à l'agent, et le code coupe en fin de phrase si elle est dépassée.

Le coût est estimé à partir des jetons consommés et des prix de `model.pricing` (par défaut ceux de Claude Opus 5.5). C'est une estimation : vérifiez la facture réelle dans la console Anthropic.

## Essai à blanc

```bash
npm run dry-run -- "Où en est-on sur le contrat fournisseur ?"
```

Affiche ce que l'agent posterait, sans Slack. `--route ambient` simule un message que personne ne lui a adressé, `--as U0123ABCDEF` une personne précise, `--config chemin.yaml` une autre fiche. Cet essai appelle l'API et coûte donc quelques centimes.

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

## Plusieurs agents

Un agent est une app Slack, un fichier de configuration et un processus. Pour en faire tourner plusieurs, chacun avec son rôle et son caractère :

```bash
AGENT_CONFIG=config/lucia.yaml DATA_DIR=data/lucia npm start
```

Donnez-leur des rôles qui ne se recouvrent pas et dites dans `whenToAsk` quand aller voir l'autre.

## Où vont les données

- Les messages adressés à l'agent, le contexte qu'il lit pour répondre et les images jointes sont envoyés à l'API d'Anthropic.
- Les notes, le compteur de dépense et les brouillons restent sur votre machine, dans `data/`.
- Les journaux ne contiennent pas le texte des messages, sauf `LOG_CONTENT=1`.
- L'agent a pour consigne de ne rien noter sur la santé, la vie privée ou la situation professionnelle de quelqu'un, et aucun secret. Une note prise dans une conversation privée n'est rappelée que dans cette conversation.
- L'onglet Accueil de l'app dit aux membres de l'équipe que l'agent est une IA et où partent leurs messages. Prévenez-les aussi vous-même, et vérifiez ce que votre cadre légal demande avant d'ouvrir de larges accès en lecture.

## Limites

- L'état tient dans des fichiers JSON : un seul processus par agent.
- La mémoire retrouve les notes par mots communs, sans recherche sémantique.
- Les demandes d'accord en attente sont perdues si le processus redémarre.
- Seuls les fichiers texte et les images sont lus. Pas de PDF.
- Quand le modèle décline une demande, l'API peut la confier à un modèle de repli (`model.fallbacks`). Ce repli est facturé à son propre tarif, que l'estimation du budget ne distingue pas.

## Tests

```bash
npm test
```

```bash
npm run typecheck
```

Les tests tournent sans Slack ni clé API : Slack est simulé, et la boucle d'outils du SDK parle à un faux serveur local.

## Licence

MIT.
