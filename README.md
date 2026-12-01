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
| Offres d'emploi | intitulé, contrat, lieu, dates, description, comment postuler, PDF | rubrique « Offres d'emploi » + page `emploi-….html` par offre |
| Boutique | produits, prix normal, photo, en vente oui/non | cartes produits ; prix recalculés côté serveur à chaque commande |
| Réglages | adresse du site, chaîne YouTube, e-mail de contact, remise boutique, frais de livraison, chiffres clés | liens de partage, contact, boutique, bandeau de chiffres |

Les photos envoyées sont redimensionnées (1 800 px maximum) et converties en WebP pendant la construction.
Décocher « Publié sur le site » retire un élément sans le supprimer.

## Tableau de bord (`/admin/tableau-de-bord/`)

Réservé aux comptes Netlify Identity. Il affiche :
- les visites et pages vues par jour (mesure anonyme, sans cookie, robots exclus), les pages les plus vues et les sites d'origine ;
- les commandes de la boutique, avec changement de statut (nouvelle, confirmée, payée, livrée, annulée) et export CSV ;
- les messages du formulaire de contact (case « Traité ») et les abonnés à la lettre (export CSV).

Les données sont enregistrées par la fonction `netlify/functions/collecte.js` dans Netlify Blobs ; la fonction `admin.js` les sert au tableau de bord après vérification du compte. Netlify Forms reste actif pour les notifications par e-mail.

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

- Tableau de bord : `https://bespoke-llama-fa1160.netlify.app/admin/tableau-de-bord/` (même compte que l'admin).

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
