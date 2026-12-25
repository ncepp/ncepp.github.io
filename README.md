# Pixel Rush Arcade

Pixel Rush est un univers arcade mobile-first composé de **6 mini-jeux addictifs** dans la même direction artistique pastel-néon (thèmes clair et sombre). Le projet utilise du HTML, du CSS et du JavaScript natifs : aucun framework, aucune dépendance à installer et aucune étape de compilation.

## Les 6 jeux

### ⚡ Pixel Rush
Jeu de timing et de précision survolté :
- Traînée comète lumineuse, hit-stop sur chaque **Parfait**, ondes de choc et confettis.
- **Étoile dorée** bonus et **zones mouvantes** dès les niveaux avancés.
- **Jauge Fever ×2** et **Bouclier** après 5 parfaits d'affilée.
- Modes : Classique (3 vies), Rush (1 vie, ×1.5), Endurance (5 vies).

### 🛸 Neon Dodge
Esquive sur trois voies avec déplacements fluides et inclinaison du vaisseau :
- Bonus de **frôlage** quand un obstacle passe sur une voie adjacente.
- Éclats dorés à combo et orbe **Bouclier**.
- Modes : Classique, Rush, Endurance.

### 🧠 Echo Grid
Jeu de mémoire musicale sur une grille 3×3 avec indicateur de progression :
- Modes : Classique (3 erreurs), Sprint (45 s chrono), Miroir (ordre inversé).

### 🏗️ Stack Pulse *(nouveau)*
Empilement de blocs pastel inspiré des jeux viraux de précision :
- Découpe physique des blocs qui dépassent.
- Série de **Parfaits** avec gamme musicale ascendante et bonus d'agrandissement après 3 parfaits d'affilée.
- Modes : Classique, Turbo (×1.5), Zen.

### 🎨 Color Flux *(nouveau)*
Réflexe Stroop ultra-rapide :
- Touche la bonne couleur avant que la jauge ne se vide.
- Modes : Encre (couleur du texte), Blitz 30s (+1 s par série de 5), Piège (alterne entre Encre et Mot !).

### 🌀 Orbit Snap *(nouveau)*
Timing circulaire hypnotique en un tap :
- Stoppe l'orbe pile dans l'arc lumineux pour inverser son sens et activer le Fever ×2.
- Modes : Classique, Fluide (1 vie, ×2), Double (avec arc doré bonus).

## Structure du projet

| Fichier | Rôle |
|---|---|
| `index.html` | Accueil 6 jeux, sélecteur de mode, écrans de jeu, trophées filtrables et réglages |
| `styles.css` | Design system unifié, transitions GPU fluides et thèmes clair/sombre |
| `core.js` | Moteur partagé : synthèse Web Audio, canvas DPR, pool de particules/confettis et stockage en cache |
| `app.js` | Logique de Pixel Rush, trophées globaux, thème, partage 9:16 et navigation |
| `arcade.js` | Logique de Neon Dodge, Echo Grid, Stack Pulse, Color Flux et Orbit Snap |
| `a-propos.html` | Présentation des jeux |
| `confidentialite.html` | Informations sur le stockage local et les services tiers |

## Données et sauvegarde

Aucune inscription requise. Les sauvegardes restent locales :
- `pixelrush-v3` : scores Pixel Rush, statistiques, trophées, thème et son.
- `pixelrush-arcade-v1` : records séparés par jeu et par mode pour les 5 mini-jeux.

## Développement

```bash
python3 -m http.server 8000
```

Ouvrir `http://localhost:8000`.
