# Pixel Rush Arcade

Pixel Rush est un petit univers arcade mobile-first composé de trois jeux indépendants. Le projet utilise du HTML, du CSS et du JavaScript natifs : aucun framework, aucune dépendance à installer et aucune étape de compilation.

## Les jeux

### Pixel Rush
Jeu de précision et de timing : arrêter le curseur dans la zone cible, enchaîner les réussites et construire un meilleur score.
- Classique : 3 vies.
- Rush : 1 vie, vitesse plus élevée.
- Endurance : 5 vies, rythme plus progressif.

### Neon Dodge
Jeu d'esquive sur trois voies. Déplacer le joueur à gauche ou à droite pour éviter les blocs et récupérer les éclats.
- Classique : 3 vies et difficulté progressive.
- Rush : 1 vie et vagues plus rapides.
- Endurance : 5 vies et montée en difficulté plus lente.

### Echo Grid
Jeu de mémoire sur une grille de neuf cases. Observer une séquence lumineuse puis la reproduire.
- Classique : 3 erreurs autorisées.
- Sprint : temps limité, gagné à chaque manche et perdu en cas d'erreur.
- Miroir : reproduire la séquence dans l'ordre inverse, avec une seule erreur autorisée.

## Structure du projet

| Fichier | Rôle |
|---|---|
| `index.html` | Accueil, navigation, écrans de jeu et fenêtres de réglages |
| `styles.css` | Identité visuelle, mise en page responsive et thèmes clair/sombre |
| `app.js` | Jeu Pixel Rush, trophées, statistiques, son, thème et partage |
| `arcade.js` | Logique indépendante de Neon Dodge et Echo Grid |
| `a-propos.html` | Présentation des jeux |
| `confidentialite.html` | Informations sur le stockage local et les services tiers |

## Données et sauvegarde

Aucun compte n'est nécessaire. Les données sont conservées dans le stockage local du navigateur :
- `pixelrush-v3` : scores du jeu principal, statistiques, trophées et préférences.
- `pixelrush-arcade-v1` : records de Neon Dodge et Echo Grid, séparés par jeu et par mode.

Effacer les données du site dans le navigateur efface également ces sauvegardes. Les scores ne sont pas envoyés à un serveur dans la version actuelle.

## Développement

Le site peut être servi avec n'importe quel serveur statique. Par exemple, depuis le dossier du projet :

```bash
python3 -m http.server 8000
```

Ouvrir ensuite `http://localhost:8000`. Le son démarre après une interaction de l'utilisateur, conformément aux restrictions habituelles des navigateurs mobiles. Les fonctions de partage dépendent des possibilités du navigateur et de l'appareil.

## Principes de maintenance

- Garder chaque jeu indépendant afin qu'une modification ne casse pas les autres.
- Garder les records séparés par jeu et par mode.
- Arrêter les animations et minuteries lors d'une sortie ou d'une mise en arrière-plan.
- Éviter les effets coûteux en boucle d'animation, surtout sur mobile.
- Mettre à jour les paramètres de cache dans `index.html` lorsqu'un fichier CSS ou JavaScript change.
