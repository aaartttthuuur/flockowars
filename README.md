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

## Commandes

```bash
npm install
npm test
npm start
``

Les tests couvrent les calculs de population, les attaques valides, les ratios hors limites, les attaques sans troupes, la protection de départ, les contre-attaques, un scénario client WebSocket réel et un test d’intégration WebSocket (salon, spawn, attaque et messages falsifiés), la syntaxe du client Canvas et un benchmark de 40 joueurs + 100 bots actifs (expansion et ordres d’attaque). Le benchmark mesure 30 ticks et vérifie p95 et maximum sous 50 ms.

Le workflow GitHub Actions exécute les tests et produit un ZIP de livraison téléchargeable dans les artefacts du workflow (push sur `main`).

## Déploiement

Le déploiement Render est volontairement différé. Pour un Web Service Render : build `npm install`, start `npm start`. Le serveur HTTP et les WebSockets partagent le même port.

## Licence et ressources

Le code du jeu est original. Les données cartographiques utilisées sont Natural Earth, domaine public. Aucun code ni asset d’OpenFront n’est repris.
