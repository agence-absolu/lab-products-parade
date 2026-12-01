# Démo Lab Absolu

Une démo de plus dans l’univers du Lab Absolu.

Démo du lab Absolu, publiée sur **https://lab.agence-absolu.com/products-parade/**.

## Développement

```bash
npm install
npm run dev       # http://localhost:5173/products-parade/
npm run build     # compile dans dist/
npm run preview   # prévisualise dist/ sur le même sous-chemin
```

Le site est servi depuis un sous-répertoire du lab : `vite.config.js` déduit la
base des chemins du nom npm (`products-parade`). `BASE_PATH=/ npm run build` pour une
racine de domaine.

## Publication

`.github/workflows/deploy.yml` compile et envoie `dist/` par rsync sur SSH dans
`lab.agence-absolu.com/lab-projects/products-parade/` à chaque push sur `main` — ou à
la demande, onglet Actions. Le hub sert ce dossier sur `/products-parade/` sans
aucune configuration de son côté.

### 1. Le dépôt

```bash
gh repo create agence-absolu/lab-products-parade --public --source=. --remote=origin
gh secret set LAB_PAGE_PASSWORD   # avant le premier push : jamais en ligne sans protection
git push -u origin main
```

**Public, obligatoirement** : les secrets SSH sont définis au niveau de
l'organisation `agence-absolu`, et GitHub ne les partage qu'avec les dépôts
publics (limite du plan gratuit). Un dépôt privé verrait son workflow échouer
faute de secrets.

### 2. Les secrets

Rien à créer dans le dépôt : le workflow lit ceux de l'organisation
(Settings de l'organisation › Secrets and variables › Actions).

| Secret | Contenu |
| --- | --- |
| `LAB_SSH_HOST` | hôte SSH Infomaniak (`…ssh.hosting-ik.com`) |
| `LAB_SSH_USER` | compte SSH |
| `LAB_SSH_PASSWORD` | mot de passe |
| `LAB_SSH_KNOWN_HOSTS` | facultatif — sortie de `ssh-keyscan <hôte>`, pour épingler l'empreinte du serveur |

Sans le dernier, le workflow relève l'empreinte du serveur au premier contact
et la croit sur parole. Un secret de dépôt du même nom, s'il en existe un,
prime sur celui de l'organisation.

**Mot de passe.** Cette démo est protégée : le secret de dépôt
`LAB_PAGE_PASSWORD` (pas dans l'organisation) fait déposer par le déploiement
l'empreinte scrypt du mot de passe dans `.access`, et le hub demande alors
identifiant (libre) et mot de passe avant de servir quoi que ce soit. Le mot de
passe n'apparaît ni dans le code ni sur le serveur. Supprimer le secret rend la
démo publique au déploiement suivant ; le dépôt, lui, reste public dans tous
les cas.

```bash
gh secret set LAB_PAGE_PASSWORD   # saisie masquée, demandée après Entrée
```

Pourquoi un mot de passe et pas une clé : chez Infomaniak, l'authentification
par clé n'est pas disponible sur un site Node.js et le port FTP est filtré.

### 3. Pousser

Premier push sur `main` : le workflow compile, envoie, et la démo apparaît sur
la page d'accueil du lab.

## Règles du hub

- le slug (`"name"` de `package.json`) est en minuscules : lettres, chiffres,
  tirets ;
- `index.html` est revalidé à chaque visite, le reste est mis en cache un an —
  les bundles portent une empreinte dans leur nom (Vite le fait) ;
- une URL sans extension qui ne correspond à aucun fichier retombe sur
  `index.html` (routage côté client).

## Crédits

Ingrédients 3D de la fiche produit (`src/assets/models/ingredients.glb`),
modèles low-poly de [Poly Pizza](https://poly.pizza), retouchés (pièces
retirées, mise à l'échelle) :

| Modèle | Auteur | Licence |
| --- | --- | --- |
| [Chili Pepper](https://poly.pizza/m/eVVfvGBbBD9) (piment) | Poly by Google | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| [Chili Pepper](https://poly.pizza/m/2x3UVYE7D-R) (piment de la fiche, repris de landing-texmex : `chili.glb`) | jeremy | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| [Lime](https://poly.pizza/m/3NwnG7YRk7A) (combava) | Poly by Google | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| [Garlic](https://poly.pizza/m/0obkpR0BuEa) (ail) | Poly by Google | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| [Ginger root](https://poly.pizza/m/7BRpTI0RVnW) (gingembre, curcuma) | Poly by Google | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| [Celery](https://poly.pizza/m/4-iKS5krvwN) (céleri) | jeremy | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| [Capsicum](https://poly.pizza/m/QPAwvDKhxm) (poivron), Leek (poireau) | Kenney ([Food Kit](https://kenney.nl/assets/food-kit)) | CC0 |
| [Onion](https://poly.pizza/m/Q27Be6XKkb), [Tomato](https://poly.pizza/m/EVTveOjwHG) | Kay Lousberg | CC0 |

Feuilles (basilic, laurier, coriandre), brins (thym, romarin) et gousse de
vanille : modélisés pour cette démo.

Ingrédients réalistes de l'ouverture du tube Créoles
(`src/assets/models/ingredients-realistes.glb`), scans photogrammétriques
allégés pour le web :

| Modèle | Auteur | Licence |
| --- | --- | --- |
| [4K Tomato Photogrammetry 3D Model - Low poly](https://sketchfab.com/models/e569c4763db04a32b2bc23361b82b3f0) (tomate) | tayfunozen | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Garlic 03 — Photogrammetry 3D Scan](https://sketchfab.com/models/01b5b09c3c894a3887b6264c96d8e0ae) (ail) | scanwow | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Red Chilli - 3d Scan](https://sketchfab.com/models/92b1bb0824ab4a238c5ec899729067b8) (piment) | muhammadazim | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Food Ginger 01](https://polyhaven.com/a/food_ginger_01) (gingembre), [Food Lime 01](https://polyhaven.com/a/food_lime_01) (combava) | Oliver Harries ([Poly Haven](https://polyhaven.com)) | CC0 |
| [Yellow Onion](https://polyhaven.com/a/yellow_onion) (oignon) | Kuutti Siitonen ([Poly Haven](https://polyhaven.com)) | CC0 |
