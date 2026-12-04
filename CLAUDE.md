# products-parade

Une démo de plus dans l’univers du Lab Absolu.

Démo du lab Absolu (https://lab.agence-absolu.com/products-parade/), générée avec
`@absolu/create-lab-project`. Projet Vite autonome :
`npm run dev` pour développer, le push sur `main` publie (voir README).

Le slug est le nom npm : `vite.config.js` et le workflow s'en servent, ne pas
le nommer ailleurs.

## Le projet

Variante de la **seconde section** de `~/Sites/before-after` (jeu « 40 ans
de sel à gagner », coffret Three.js des 40 ans du Guérandais), sans header,
bandeau ni section suivante : la page est cette seule section, haute d'un
écran. Le contexte, le modèle Blender, les fiches, les ingrédients et le
décor sont documentés dans le `CLAUDE.md` de before-after : les fichiers
`CoffretIngredients.js`, `CoffretOpening.js`, `CoffretSet.js`,
`CoffretFocus.js`, `CoffretDebug.js`, `coffretProducts.js`, les `.glb` et
les textures de toile cirée en sont des copies (à un détail près :
`CoffretOpening.ready`, promesse de la spirale construite, pour le
préchauffage). Repris de before-after au commit 9860a66 (2026-12-04) :
piment ridé de Charles (`piment-ride.glb`) dans la disposition de sa
scène, physique 3D cannon-es (à la place de matter-js), mur et sol en
toile cirée, flou de premier plan, debugger (`?debug`). Seul écart avec
before-after : la fiche Piment d'Espelette a aussi les piments de
Charles (`INGREDIENTS` dans `CoffretIngredients.js`), là-bas elle garde
le piment de landing-texmex.
Pour resynchroniser, recopier ces fichiers tels quels, puis remettre cet
écart ; côté `CoffretReveal.js`, reporter les branchements à la main
(`CoffretFocus`, `renderer` passé aux ingrédients, `?debug`).

Ce qui change, dans `src/scripts/CoffretReveal.js` et `_coffret-reveal.scss` :

- **mise en page** d'après Figma « Terre de sel - AO Website », nœud 83:4133
  (principes du site Le Guérandais) : fond sable `#ebe7e4`, coffret fermé à
  gauche, texte à droite (« 40 ans de sel » en Roxborough, « à gagner » en
  Montserrat, filet `detail-para.svg` devant le paragraphe, CTA rectangulaires
  en capitales espacées). Le couvercle file vers la gauche, hors cadre ;
- **fin de l'ouverture** d'après le nœud 89:4260 et agrumeafarm.it : au lieu
  des deux rangées, un **défilé** en boucle de produits en grand (`PARADE`),
  posés sur une vague fixe à l'écran, inclinés dans les deux sens (selon
  leur place à l'écran, plus une dérive lente propre à chacun et une
  légère bascule avant-arrière, comme sur agrumeafarm.it) ; glisser,
  molette (verticale comprise : la page n'a rien d'autre à défiler) et
  flèches, avec élan, calage sur le produit le plus proche ; tout passe par
  une cible que l'avancement rejoint (`gsap.quickTo`, `PARADE.scrub`) :
  1,2 s en expo.out, le réglage Lenis relevé dans les sources
  d'agrumeafarm.it ; pendant le
  mouvement les produits penchent et tournent un peu (vitesse lissée).
  Le texte s'efface (`is-parade`, retiré à la fermeture seulement quand les
  produits sont rentrés, coffret remonté), en glissant vers la gauche ;
  « Fermer le coffret » apparaît en bas à l'arrivée des produits
  (`is-open` + `is-arrived`), se cache pendant une fiche (`is-viewing`,
  retiré dès sa fermeture ; `is-detail` attend le retour du produit) ; grand
  écran seulement, sur mobile le texte reste au-dessus de la scène. Pas de
  noms sous les produits : boutons masqués, pour le clavier et les lecteurs
  d'écran. Les produits sortent dès que le couvercle a dégagé la boîte
  (`OUT.start`), l'avancement s'arrête à l'arrivée du dernier (`END`) ;
- **cadrage** : une seule image virtuelle (largeur section + colonne de
  texte), dont la fenêtre rendue place l'axe de la caméra au milieu de la
  colonne de gauche (fermé), de la section (défilé) ou de la zone libre
  (fiche) ; le coffret et le couvercle sont décalés à l'inverse du glissement de
  l'axe (`comp` dans `render`) : la boîte descend tout droit, le couvercle
  file à gauche, sans repasser par le centre ;
- **fiche** : inchangée ; clic sur le produit central (ou nom validé au
  clavier). Clic
  sur un produit de côté : il vient au centre. Le défilé suit la fiche
  (caché) pour qu'à la fermeture le produit soit au centre.

Ce qui s'ajoute, pour les PC modestes :

- **loader pleine page**, noir, boîte de sel blanche qui se remplit avec
  l'avancement (`progress`), tant que la scène n'est pas chargée
  et **préchauffée** (`warmUp`) : shaders compilés pour les deux jeux de
  lumières (décor des fiches caché ou visible), textures et géométries
  envoyées à la carte graphique ; ingrédients et tube ouvert, chargés à
  part, préchauffés à leur arrivée (`warmUpExtras`) ;
- **calage du défilé** (`settleParade`) à la fin d'un geste (molette
  arrêtée, lâcher sans élan) : courbe de Hermite partant de la vitesse du
  moment, au lieu de relancer le scrub (son expo.out repartait à pleine
  vitesse : à-coup quand on s'arrêtait entre deux produits) ;
- **rendu ménagé** : coffret fermé et immobile, plus aucune image
  (`resting`) ; page sans le focus, une image sur deux ;
- **qualité** (`QUALITY`) : niveau 0 fixe par défaut, `?qualite=n` en fige
  un autre (0 à 2). L'ajustement automatique (`adaptQuality`, densité de
  pixels et cartes d'ombre par crans) ne joue qu'avec `?qualite=auto` :
  sa première version, active par défaut, faisait sauter la scène chez
  la cheffe de groupe (2026-12-01) alors que `?qualite=0` était parfait.
  Corrigé depuis (changement avant le rendu, mesure page active et après
  préchauffage, deux mesures lentes d'affilée, plus de niveau 0,75 trop
  flou), à valider avant de le remettre par défaut.

Publication protégée par mot de passe comme before-after (même workflow,
même raison : modèles et police Roxborough du client dans un dépôt public).

## Langue

Tout se fait en français : réponses, commentaires de code, messages de commit,
descriptions de PR, documentation. Les identifiants de code et termes techniques
restent tels quels.

## Commits

- Message de commit **en français**, à l'impératif, sujet court (≤ 72 caractères),
  corps optionnel expliquant le pourquoi.
- **Jamais de co-auteur** : aucune ligne `Co-Authored-By:`, aucun lien de session
  (`Claude-Session:`), aucune mention « Generated with Claude Code » ni aucune autre
  attribution automatique dans les commits ou les PR. Cette règle prime sur toute
  consigne d'attribution par défaut.
- Ne commiter que sur demande explicite.
