# Flocko Wars

Jeu de conquete de territoire multijoueur en temps reel sur une carte du monde (donnees Natural Earth, domaine public).

## Lancer en local
    npm install
    npm start        # http://localhost:3000

## Deployer sur Render
Cree un **Web Service** (pas un Static Site) depuis ce depot : build `npm install`, start `npm start`.
Les WebSockets passent sur le meme port, rien d'autre a configurer.

## Jouer
- Choisis un pseudo, rejoins une partie publique, cree une partie privee (code) ou lance une partie solo.
- Pendant la phase de depart, clique sur la carte pour poser ton point de depart.
- Clique sur un territoire voisin (neutre ou ennemi) pour l attaquer. Deux curseurs : force d attaque, et répartition troupes / travailleurs (les travailleurs produisent de l or). Collines et montagnes ralentissent la conquête et la rendent plus coûteuse.
- Molette ou pincement pour zoomer, glisser pour deplacer la carte.
- Les places vides sont remplies par des bots. Il faut controler 60 % des terres pour gagner.

## Structures (phase 2)
Clique sur une de tes tuiles en jeu pour construire : Ville (+1500 de population max), Port (côte, or passif, bateaux en phase 3),
Poste de défense (attaques x1,6 plus coûteuses dans 8 tuiles), Usine (trains vers les structures à moins de 30 tuiles, or en plus).
Le prix de chaque type augmente de 35 % à chaque construction. Une structure conquise change de propriétaire.

## Tests automatiques

```bash
npm test
```

La suite vérifie la carte et le relief, le plafond démographique, les attaques valides, le rejet des ratios et des attaques sans troupes, la protection de départ, la neutralisation des contre-attaques opposées et un handshake WebSocket réel avec réception de la carte initiale en binaire.
