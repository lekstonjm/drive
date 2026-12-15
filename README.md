# Sunset Drive 🌴

Balade rétro en pseudo‑3D, hommage aux jeux de course arcade des années 80,
en direction artistique **vaporwave / pixel art**. PWA jouable hors‑ligne.

Tu es dans l'habitacle : tableau de bord, compteurs, radio, horloge, volant,
rétroviseur central et rétros latéraux (qui affichent vraiment la route et les
voitures derrière toi). Le circuit fait une boucle autour de Los Angeles :

| Zone | Ambiance |
|---|---|
| Pacific Coast Hwy | plage, océan, cocotiers, parasols, poste de secours |
| Canyon Road | désert néon, cactus, montées |
| Sunset Hills | lacets, montées et descentes |
| Freeway 10 | grande descente, grille néon, panneaux pub |
| Downtown L.A. | immeubles, enseignes néon, lampadaires |
| Palm Boulevard | avenue bordée de palmiers, retour vers l'océan |

Pas de chrono : c'est une balade, avec de la circulation. L'heure tourne
(1 h de jeu = 30 s) : après‑midi, coucher de soleil, nuit étoilée, aube…
L'autoradio a quatre stations, générées en temps réel (Web Audio) :
- **NEON FM 86.4** : synthwave entraînante ;
- **DOWNTEMPO 99.1** : downtempo planant à 63 BPM, piano électrique et nappes
  très étouffés, bande qui pleure, réverbération de 7 s, chœurs fantômes,
  saxo lointain, craquements de vinyle ;
- **VAPOR MALL 101.7** : vaporwave groovy façon « future funk », fabriquée
  comme dans le genre. Le jeu « enregistre » d'abord une boucle de city‑pop
  80s à 120 BPM (piano électrique FM, nappes en chorus large, basse ronde,
  bouts de voix, boîte à rythmes 4 temps à réverb gatée), puis la rejoue
  ralentie comme un vieux sample (112 BPM, un demi‑ton plus bas), avec une
  compression qui pompe sur chaque temps, des boucles, des bégaiements et des
  breaks sans batterie. Réglée sur l'analyse d'un morceau de référence
  (tempo, tonalité, ligne de basse, rythme, équilibre des fréquences).
- **FRENCH TOUCH 106.3** : house filtrée à la française, 123 BPM en fa♯ mineur.
  Une boucle disco (cordes, accords « stab » à contretemps, guitare funky en
  doubles croches, basse qui saute d'octave, bouts de voix) pressée en trois
  pistes (musique, grosse caisse, percussions), rejouée avec la recette du
  genre : filtre passe‑bas résonant qui s'ouvre et se referme sur 8 à 16
  mesures, phaser, compression qui pompe sur le kick, charleston ouvert à
  contretemps, breaks et montées. Également calée sur un morceau de référence.

Les stations « à sample » partagent le même moteur (`js/sampler.js`) ; leurs
boucles sont pré‑calculées en arrière‑plan au premier passage sur la station.

**Touche l'autoradio** sur le tableau de bord (ou `R` au clavier) pour changer
de station. La station choisie est mémorisée.

## Contrôles (3C)

**Mode volant (mobile)** — téléphone en paysage, à deux mains :
- **tourner** le téléphone comme un volant → direction. L'image est
  contre‑tournée pour que l'horizon reste horizontal ;
- **pencher l'écran en avant** → accélérer (proportionnel) ;
- **pencher en arrière** → freiner. Les deux axes sont indépendants : on peut
  freiner en plein virage.

Un calibrage de 3 s mémorise ta position neutre (Pause → *Recalibrer*).
Le jeu se base sur le vecteur gravité ; il gère aussi l'écran verrouillé en
portrait et les navigateurs dont les capteurs ont une convention inversée.
Réglages : inverser la direction / les pédales, sensibilité, régulateur.

**Mode tactile** — glisser à gauche pour tourner, à droite : haut = gaz, bas = frein.
**Clavier** — ← → / ↑ gaz / ↓ frein / R radio / P pause.

## Lancer

Aucune dépendance, aucun build : ce sont des fichiers statiques.

```sh
npx http-server -p 8080 .
```

⚠️ Les capteurs de mouvement ne fonctionnent qu'en **HTTPS** (ou localhost).
Pour tester sur téléphone, le plus simple est GitHub Pages : le workflow
`.github/workflows/pages.yml` déploie la branche `main`
(Settings → Pages → Source : *GitHub Actions*). Ensuite « Ajouter à l'écran
d'accueil » pour l'installer en plein écran paysage.

Sur iPhone, Safari demande l'autorisation d'accéder aux mouvements au
lancement du mode volant.

## Structure

```
index.html, style.css     interface (titre, pause, réglages)
js/main.js                boucle de jeu, physique, IA de circulation
js/render.js              rendu pseudo‑3D, ciel/heure, rétroviseurs
js/cockpit.js             habitacle, compteurs, volant
js/input.js               inclinaison, tactile, clavier
js/track.js               circuit, zones, décors, voitures
js/sprites.js             pixel art généré procéduralement
js/audio.js               moteur + radio synthwave (Web Audio)
js/font.js                police bitmap 3x5
sw.js, manifest.webmanifest   PWA hors‑ligne
tools/make-icons.mjs      génération des icônes (Playwright)
```
