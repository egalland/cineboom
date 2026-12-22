# CinéBoom

![CinéBoom](client/assets/cineboom.webp)

[**Jouer à CinéBoom**](https://cineboom.emmanuel-galland117.chatgpt.site/) · De 2 à 8 joueurs · En ligne ou sur un même écran

Choisis un mode et ton avatar, puis crée une salle. Envoie son lien ou son code à cinq caractères. Les autres joueurs peuvent rejoindre la partie sans compte avant le lancement. L’hôte choisit le rythme et le nombre de vies dans les réglages.

| Mode | Ce que tu vois | Ce que tu écris |
| --- | --- | --- |
| Acteurs | Un acteur ou une actrice | Un film dans lequel cette personne a joué ou prêté sa voix |
| Réalisateurs | Un réalisateur ou une réalisatrice | Un film signé ou cosigné par cette personne |
| Casting | Un film et son année | Un membre de la distribution ou de la réalisation |
| Duos | Deux interprètes | Un de leurs films communs |
| Mix surprise | Les quatre modes à tour de rôle | Une nouvelle catégorie à chaque manche, dans un ordre aléatoire |

## La règle de la mèche

- Un seul sujet et une seule mèche par manche. La bombe circule entre les joueurs en vie.
- Quand ton avatar apparaît, écris un titre ou un nom et valide avec Entrée ou le bouton. Chaque bonne réponse inédite fait passer la bombe. Après une erreur, réessaie aussi vite que possible.
- En **Acteurs**, **Réalisateurs** et **Duos**, tous les films de la fiche comptent, sans plafond. La dernière personne à compléter la liste gagne une vie. Une même personne peut avoir une liste de films joués et une autre de films réalisés.
- En **Casting**, les étoiles sont les rôles principaux. Un second rôle ou le nom du réalisateur fait passer la bombe. La personne qui donne le dernier rôle principal gagne une vie. Si un cinéaste est aussi tête d’affiche, son nom remplit son étoile une seule fois.
- Si la mèche s’éteint avant, le joueur qui tient la bombe perd une vie. Après un bonus ou une explosion, le récapitulatif dure **quatre secondes**. La manche suivante démarre toute seule sur un nouveau sujet. Le joueur en vie suivant prend la bombe.
- La dernière personne en vie gagne. Le podium s’affiche automatiquement et **Revoir les manches** permet de consulter les réponses trouvées et manquantes. On peut ensuite rejouer avec le même groupe.

Le défi **Omar Sy** comporte 60 films dans cette version. Après **Intouchables**, **Samba**, **Chocolat** et **Soul**, la même mèche brûle toujours. Sur **Christopher Nolan**, on peut enchaîner **Inception**, **Tenet** et **Oppenheimer**.

Pour **Titanic**, on peut par exemple proposer **Kate Winslet**, puis **Leonardo DiCaprio**. Les accents, la ponctuation et la casse sont facultatifs. Les titres anglais connus et certains noms abrégés fonctionnent aussi. En cas d’homonymie, essaie le prénom et le nom, ou l’année du film. Le jeu accepte de petites fautes sur les réponses longues. Un titre écrit autrement compte toujours comme une seule réponse.

| Réglage | Choix |
| --- | --- |
| Mèche rapide | 20 à 32 secondes |
| Mèche normale | 35 à 55 secondes |
| Mèche tranquille | 60 à 90 secondes |
| Vies au départ | 1, 2 ou 3 |
| Grand public | 148 interprètes, 100 cinéastes, 133 films et 79 duos |
| Cinéphile | 245 interprètes, 298 cinéastes, 469 films et 193 duos |

La difficulté joue sur le choix des sujets. Elle ne retire aucune réponse de la fiche tirée.

## Lancer le jeu en local

Utilise Node.js 24 ou ultérieur. Les modules du navigateur, les polices et les modèles sont fournis. Le jeu se lance sans clé de service et sans installation npm.

```sh
git clone https://github.com/egalland/cineboom.git
cd cineboom
node --test
node build.mjs
node preview.mjs
```

Ouvre [le serveur local](http://127.0.0.1:48177/). Deux fenêtres de navigateur indépendantes permettent de tester deux joueurs. Le serveur de développement écoute uniquement sur l’adresse locale et utilise SQLite en mémoire. Les salles locales disparaissent à son arrêt. Après une modification, relance `node build.mjs` puis actualise la page.

## Architecture

- [client/engine.js](client/engine.js) gère les manches, les tours, les réponses, les vies et les égalités de saisie. Le même moteur sert au mode partagé et à la partie en ligne.
- [worker/api.js](worker/api.js) arbitre les actions avec l’heure du serveur et écrit une révision atomique par modification. Si plusieurs messages concernent le même tour, un seul peut être accepté.
- [client/rooms.js](client/rooms.js) synchronise la salle par requêtes HTTP. Un identifiant aléatoire conservé dans la session de l’onglet permet d’actualiser la page sans rejoindre deux fois. Seul le code apparaît dans l’invitation.
- [client/theater.js](client/theater.js) dessine le pelage, les yeux, la bombe, les étincelles, les projections et le lettrage en 3D. Si WebGL 2 manque, une animation en sprites prend le relais. Les bruitages sont synthétisés avec Web Audio.
- [build.mjs](build.mjs) assemble le module Worker et ses fichiers dans `dist`. En production il faut un hébergement compatible Workers avec une base D1 liée sous le nom `DB` et la migration [drizzle/0000_rooms.sql](drizzle/0000_rooms.sql). Les identifiants de déploiement restent hors du dépôt public.

Dans la salle, touche la bombe 3D pour la taquiner en attendant les autres. Une partie en ligne continue quand un joueur ouvre un menu. Le serveur fixe la fin de la mèche et l’heure de reprise commune. La première synchronisation à l’échéance lance la transition, même si l’hôte est absent. Les écritures concurrentes sont départagées par le numéro de révision de la salle. Si tous les appareils sont déconnectés, la prochaine transition est traitée au retour du premier joueur. Si l’hôte disparaît, un autre joueur présent peut reprendre la salle au bout de 46 secondes. Un départ en cours de manche conserve la mèche et la saisie des autres. Le classement reste disponible si le gagnant part. En mode sur écran partagé, la pause suspend la mèche.

## Données et images

[Le catalogue](data/bank.json) regroupe **1 205 défis**, **13 758 films distincts** et **33 782 associations entre un défi et une réponse**. Cela inclut 14 647 crédits d’interprétation en mode Acteurs et 5 740 crédits de réalisation. Chaque duo propose l’intersection des deux filmographies. Les 2 à 6 rôles principaux par film sont une sélection éditoriale.

Les relations sont compilées à partir des données [Wikidata](https://www.wikidata.org/wiki/Wikidata:Copyright) sous CC0, notamment la [distribution](https://www.wikidata.org/wiki/Property:P161), les [voix](https://www.wikidata.org/wiki/Property:P725), la [réalisation](https://www.wikidata.org/wiki/Property:P57) et les [genres](https://www.wikidata.org/wiki/Property:P136). Les [filmographies francophones](https://fr.wikipedia.org/wiki/Omar_Sy#Doublage) ont permis de compléter des crédits de doublage. Les titres incluent aussi des films d’animation, des courts métrages et des téléfilms. La validation se fait sur ce catalogue embarqué, sans consultation externe pendant la saisie. Certains titres, doublages et caméos peuvent manquer.

Les 48 illustrations thématiques de films, le logo et les portraits des petites créatures sont des créations pour le jeu. Les illustrations peuvent servir à plusieurs titres, selon le film ou son genre. Un clap accompagne les titres sans illustration. Les photos des interprètes et des cinéastes sont chargées depuis Wikimedia Commons sans référent. Touche un portrait pour consulter l’original, son attribution et sa licence. La [table des crédits](client/images.js) associe chaque identifiant au chemin du fichier, à son auteur, à sa licence et à sa page de licence. Les photos sont recadrées à l’affichage. En l’absence de photo ou en cas d’échec réseau, le jeu affiche les initiales de la personne.

Les réglages, les avatars et les pseudos sont conservés dans le navigateur. En ligne, la base enregistre aussi les membres de la salle, leurs identifiants de session, les réponses validées et l’état de la partie. Les erreurs de saisie ne sont pas ajoutées à l’historique de jeu. La dernière personne qui quitte explicitement ferme la salle. Une salle inactive expire au bout de six heures. Un nettoyage des salles expirées s’effectue lors de la création de nouvelles salles. L’affichage des photos entraîne des requêtes vers les serveurs de Wikimedia.

## Création et licences

Les sources de la bombe et du mot « BOUM ! » sont dans [art/modeles.py](art/modeles.py). Pour reconstruire le modèle depuis un environnement Python muni du module bpy compatible, exécute `python art/modeles.py`. L’option `--blend` enregistre aussi une copie de travail au format Blender dans le dossier parent. Les personnages sont générés en temps réel dans le navigateur.

- [Three.js](client/vendor/three-LICENSE.txt) sous licence MIT
- [Outfit](client/assets/outfit-LICENSE.txt) et [Lilita One](client/assets/lilita-one-LICENSE.txt) sous licence SIL Open Font License
- [Notes de fabrication des éléments graphiques](art/VISUELS.md)
