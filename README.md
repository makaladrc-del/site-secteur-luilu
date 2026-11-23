# Site du Secteur de Luilu

Le site public est généré à partir du contenu géré dans l'espace d'administration (`/admin`, Decap CMS).
Chaque publication enregistre un fichier dans ce dépôt GitHub. Netlify reconstruit alors le site en 1 à 2 minutes.

## Ce que gère l'admin

| Rubrique | Contenu | Sur le site |
|---|---|---|
| Réalisations | titre, date, catégories, localité, photo de couverture, résumé ; en option : article complet, galerie, informations clés | carrousel, mosaïque, page dédiée `realisation-….html` si article ou galerie |
| Vidéos | titre, lien YouTube, date, résumé, couverture (facultative) | carte avec couverture, titre et résumé ; le clic ouvre YouTube. Sans couverture, la miniature YouTube est reprise automatiquement |
| Appels d'offres | référence, nature, objet, résumé, date de publication, date limite, PDF | liste filtrable ; date limite en rouge, puis « Clôturé le … » une fois passée |
| Annonces | titre, date, rubrique, texte court, lien | liste des annonces |
| Réglages | adresse du site, lien de la chaîne YouTube | liens de partage, bouton « Toutes les vidéos » |

Les photos envoyées sont redimensionnées (1 800 px maximum) et converties en WebP pendant la construction.
Décocher « Publié sur le site » retire un élément sans le supprimer.

## Mise en service (une seule fois)

1. **GitHub** : créer un dépôt privé vide, par exemple `site-secteur-luilu`, puis y envoyer ce dossier :
   ```
   git init -b main
   git add .
   git commit -m "Site du Secteur de Luilu avec espace admin"
   git remote add origin https://github.com/COMPTE/site-secteur-luilu.git
   git push -u origin main
   ```
2. **Netlify**, site `bespoke-llama-fa1160` : *Project configuration › Build & deploy › Continuous deployment › Link repository* → GitHub → le dépôt, branche `main`. Netlify lit `netlify.toml` (commande `npm run build`, dossier `dist`).
3. **Netlify Identity** : *Project configuration › Identity* → **Enable Identity**. Dans *Registration*, choisir **Invite only**.
4. **Git Gateway** : *Identity › Services › Git Gateway* → **Enable Git Gateway** (autorise l'admin à écrire dans le dépôt).
5. **Compte administrateur** : *Identity › Invite users* → saisir l'adresse e-mail. La personne reçoit un e-mail, clique sur le lien, choisit son mot de passe, et arrive dans l'admin.

## Accès

- Adresse de l'admin : `https://bespoke-llama-fa1160.netlify.app/admin/` (puis `https://secteurdeluilu.cd/admin/` quand le domaine pointera vers Netlify).
- Mot de passe oublié : bouton « Mot de passe oublié ? » sur l'écran de connexion.
- Ajouter ou retirer un administrateur : *Netlify › Identity*.

## Développement

```
npm install
npm run build      # génère dist/
```

- `src/` : gabarits des pages (issus du Design).
- `content/` : contenu géré par l'admin (fichiers JSON).
- `static/` : fichiers copiés tels quels (images, polices, admin, 404).
- `build.js` : génération du site. Le texte saisi dans l'admin est échappé ; aucun HTML brut n'est accepté.

Logiciels tiers : Decap CMS 3.18.0 et netlify-identity-widget 2.0.3 (MIT), morphdom (MIT), polices Inter et Inter Tight (SIL OFL 1.1), sharp (Apache-2.0).
