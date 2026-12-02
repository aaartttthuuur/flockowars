# Flocko Wars

Jeu de conquête de territoire multijoueur en temps réel sur une carte du monde originale, générée à partir de données Natural Earth (domaine public).

## Lancer en local

```bash
npm install
npm start
``

Puis ouvrir http://localhost:3000.

## Phase 1 — Économie et combat

- Serveur autoritaire Node.js : le client envoie uniquement des intentions, jamais son nombre de troupes, ses ressources ou la propriété des cases.
- Simulation à 10 ticks par seconde (100 ms).
- Carte en grille avec terres, mers et trois reliefs simplifiés : plaine, collines et montagne.
- Population partagée entre troupes et travailleurs, avec curseur de répartition et plafond qui dépend du territoire et des villes.
- Les travailleurs produisent de l’or ; les troupes sont consommées lors des attaques.
- Les fronts avancent de tuile en tuile. Le relief augmente le coût et ralentit la conquête ; les postes de défense renforcent localement les défenseurs.
- Les contre-attaques opposées se neutralisent.
- Choix d’un point de départ avec protection de 30 secondes contre les attaques entre joueurs.
- Les changements de propriété sont envoyés en deltas binaires ; la carte initiale est envoyée en binaire.

## Phase 3 — Marine et débarquements

- Les ports côtiers produisent automatiquement des navires, dans une limite de trois par port.
- Une attaque amphibie se prépare depuis un port possédé, consomme un navire et une fraction des troupes, puis traverse la carte avant de tenter une tête de pont sur une case côtière.
- Les débarquements sont résolus par le serveur ; les positions, délais, pertes et changements de propriétaire ne sont jamais décidés par le navigateur.

## Phase 4 — Arsenal et défense antiaérienne

- Les silos fabriquent des missiles à partir de l’or et peuvent frapper des territoires ennemis dans leur rayon d’action.
- Une frappe réduit les troupes et travailleurs présents et détruit le bâtiment posé sur la case cible.
- Une batterie antiaérienne à proximité de la cible intercepte le missile.
- Les frappes ont un délai de vol, une munition limitée et un temps de recharge.

## Phase 5 — Modes et cartes

- Trois règles de partie : Classique (conquête à 60 %), Blitz (rythme accéléré et seuil de 45 %) et Domination (seuil de 75 %).
- Trois profils de carte : Monde, Archipel (les terres sont découpées par des chenaux) et Hautes terres (relief renforcé).
- Les salons privés permettent de régler le nombre de participants, le mode et le profil de carte. Le serveur valide les options reçues.

## Phase 6 — Expérience de jeu

- Interface mobile compacte avec panneau de classement repliable, commandes de zoom, recentrage et plein écran.
- Déplacement tactile accéléré et pincement à deux doigts plus réactif.
- Les contrôles de construction sont utilisables sur chaque tuile, y compris la première tuile de la carte.
- Les liens visuels des usines sont calculés dans une zone locale plutôt qu’en comparant chaque structure à toutes les autres.

## Commandes

```bash
npm install
npm test
npm start
``

Les tests couvrent l’économie, les attaques, la diplomatie, les débarquements, les missiles, l’interception antiaérienne, les options de carte et les règles de victoire, l’intégration WebSocket, la syntaxe du client Canvas et un benchmark synthétique de 40 joueurs + 100 bots actifs. Le benchmark vérifie un p95 et un maximum inférieurs à 50 ms.

Le workflow GitHub Actions exécute les tests et produit un ZIP de livraison téléchargeable dans les artefacts du workflow (push sur `main`).

## Déploiement

Le service Render est configuré pour déployer automatiquement les commits de `main`. Le build utilise `npm install`, le démarrage `npm start`. Le serveur HTTP et les WebSockets partagent le même port.

## Licence et ressources

Le code du jeu est original. Les données cartographiques utilisées sont Natural Earth, domaine public. Aucun code ni asset d’OpenFront n’est repris.
