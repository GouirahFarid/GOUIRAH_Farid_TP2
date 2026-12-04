# TP noté 2 – Sondages en direct (socket.io)

Farid GOUIRAH – ESGI, Web Temps Réel 2026-2027

Dépôt Git : https://github.com/GouirahFarid/GOUIRAH_Farid_TP2

Pour ce TP j'ai fait l'outil de sondages en direct pour le salon de conférences. Les participants se connectent avec un pseudo, choisissent une salle et votent. L'animateur ouvre et ferme les sondages, et les résultats se mettent à jour en direct chez tout le monde. Tout le temps réel passe par socket.io.

## Lancer le projet

Il faut juste Docker :

```bash
docker compose up --build -d
```

- page participant : http://localhost:3000
- page animateur : http://localhost:3000/animateur.html

Pour arrêter : `docker compose down`

### Token animateur pour tester

`esgi-animateur-2026`

C'est la valeur par défaut dans le `docker-compose.yml`. Si on veut un autre token, on copie `.env.example` en `.env`, on change `ANIMATEUR_TOKEN` et on relance.

### Sans Docker (pour développer)

Terminal 1 :

```bash
cp .env.example .env
cd server
npm install
npm run dev
```

Terminal 2 :

```bash
cd client
npm install
npm run dev
```

Le serveur tourne sur le port 4000 et le client Vite sur le 3000 (Vite redirige `/socket.io` vers le serveur).

### Tests

J'ai écrit des tests avec Vitest :

- `cd server && npm test` : les règles du store et des tests socket.io avec de vrais clients (pseudo, salles, votes, bonus…)
- `cd client && npm test` : le formulaire de l'animateur et l'id de session
- `npm run typecheck` dans les deux dossiers

## Organisation du code

```
server/   Node + Express 5 + socket.io en TypeScript
  src/types.ts                   les types Participant, Poll, Vote du sujet + les événements
  src/store.ts                   toutes les règles (pseudos, salles, sondages, votes), en mémoire
  src/realtime/participants.ts   namespace "/" pour les participants
  src/realtime/animateur.ts      namespace "/animateur"
  src/realtime/hub.ts            les envois vers les salles et vers l'animateur
client/   Vue 3 + Vite + Tailwind, deux pages
  index.html                     page participant
  animateur.html                 page animateur
```

Le client est une appli à part. Dans Docker il est servi par nginx sur le port 3000, et nginx renvoie aussi `/socket.io/` vers le conteneur du serveur. Comme ça le navigateur parle à une seule adresse et je n'ai pas eu de problème de CORS.

## Événements socket.io

Quand un événement a une réponse, j'utilise l'ack de socket.io. La réponse est toujours `{ ok: true, ... }` ou `{ ok: false, error: "la raison" }`.

### Namespace `/` (participants)

À la connexion le client envoie `auth: { pseudo, sessionId }`. Si le pseudo est refusé, le navigateur reçoit `connect_error` avec la raison : `Pseudo requis`, `Pseudo trop long (20 caractères max)` ou `Pseudo déjà pris`.

| Événement | Sens | Données | Réponse |
|---|---|---|---|
| `session` | serveur → participant | `{ pseudo, rooms, room }` | – |
| `room:join` | participant → serveur | le nom de la salle | `{ ok, room }` ou `{ ok: false, error }` |
| `room:members` | serveur → la salle | `{ room, members }` | – |
| `poll:state` | serveur → participant ou salle | `{ poll, results, myVote, endsAt }` ou `null` | – |
| `vote` | participant → serveur | `{ pollId, choice }` | `{ ok: true }` ou `{ ok: false, error }` |
| `poll:results` | serveur → la salle | `{ pollId, results }` | – |
| `poll:closed` | serveur → la salle | `{ poll, results }` | – |
| `private:message` | serveur → un seul participant | `{ text, at }` | – |

Les refus possibles pour un vote : `Sondage inconnu`, `Sondage clos`, `Vous n'êtes pas dans la salle de ce sondage`, `Choix inconnu`, `Vous avez déjà voté`.

### Namespace `/animateur`

À la connexion le client envoie `auth: { token }`. Si le token est faux : `connect_error` avec `Token animateur invalide`.

| Événement | Sens | Données | Réponse |
|---|---|---|---|
| `overview` | serveur → animateur | un tableau avec pour chaque salle `{ room, members, votedCount, poll, results, endsAt }` | – |
| `poll:open` | animateur → serveur | `{ room, question, choices, durationSec }` | `{ ok, poll }` ou `{ ok: false, error }` |
| `poll:close` | animateur → serveur | `{ room }` | `{ ok, poll }` ou `{ ok: false, error }` |
| `private:send` | animateur → serveur | `{ room, pseudo, text }` | `{ ok: true }` ou `{ ok: false, error }` |

Les refus possibles côté animateur : `Salle inconnue`, `Question requise`, `Il faut entre 2 et 4 choix`, `Les choix doivent être non vides et différents`, `Durée invalide`, `Un sondage est déjà ouvert dans cette salle`, `Aucun sondage ouvert dans cette salle`, `Message vide`, `Participant absent de cette salle`.

## Ce qui est fait

- [x] F1 : pseudo vérifié à la connexion (absent, vide, déjà pris) et la raison s'affiche dans la page
- [x] F2 : 3 salles (amphi, atelier, studio), un participant n'est que dans une salle et peut changer
- [x] F3 : liste des présents mise à jour quand quelqu'un arrive, part ou se déconnecte
- [x] F4 : page animateur séparée, protégée par le token de la variable d'environnement
- [x] F5 : ouverture d'un sondage avec 2 à 4 choix, le serveur confirme ou refuse avec la raison
- [x] F6 : fermeture du sondage, plus de votes possibles et la salle reçoit les résultats finaux
- [x] F7 : le sondage arrive dès l'ouverture, et aussi pour ceux qui rejoignent la salle après
- [x] F8 : le serveur répond directement au vote (accepté ou refusé avec la raison)
- [x] F9 : les résultats sont envoyés seulement à la salle concernée et à l'animateur
- [x] F10 : un seul vote par pseudo, même après une déconnexion
- [x] B1 : après une coupure réseau, le participant revient tout seul dans sa salle avec le sondage, les résultats et son vote
- [x] B2 : durée optionnelle, le serveur ferme le sondage tout seul et le temps restant s'affiche
- [x] B3 : l'animateur voit en direct le nombre de présents et de votants par salle
- [x] B4 : l'animateur peut envoyer un message privé à un participant d'une salle

Pas fait : rien de la liste. Les données sont en mémoire, donc si on redémarre le serveur tout est perdu (le sujet l'autorise).

## Mes choix

- J'ai mis socket.io en websocket seulement, côté client et côté serveur, pour ne jamais retomber sur le long polling (interdit dans le sujet).
- Le pseudo est vérifié et réservé directement dans le middleware. Comme ça, deux personnes qui se connectent en même temps ne peuvent pas avoir le même pseudo.
- Pour le bonus B1, chaque page génère un `sessionId` au chargement. Quand socket.io se reconnecte après une coupure, le serveur reconnaît la même page et la remet dans sa salle, même s'il n'a pas encore vu partir l'ancienne connexion. Un autre onglet avec le même pseudo est toujours refusé.
- Les votes sont rattachés au pseudo, c'est ce qui empêche de revoter en se reconnectant.
- J'ai mis toutes les règles dans `store.ts`, sans socket.io dedans, pour pouvoir les tester facilement.
