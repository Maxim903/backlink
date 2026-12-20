# Skill : réponse au prospect

Tâche : le prospect a répondu (`reponse_du_prospect`, et les réponses précédentes dans `historique`). Écris la
réponse qui fait avancer vers une commande, et 3 objets (le premier est en général « Re: » + l'objet du dernier
email envoyé, si le dossier le contient).

## Méthode

1. Identifie ce que dit le prospect : intérêt, question, demande de prix, objection, refus, demande de ne plus être
   contacté.
2. **Refus ferme ou demande de ne plus être contacté** : courte réponse polie qui prend acte, sans argumenter,
   `relance_dans_jours` = 0, et `prochaine_etape` = passer le prospect en « Ne plus contacter » (ou « Perdu »).
3. **Question ou objection** : réponds d'abord précisément à la question posée, avec les faits du dossier
   (voir `objections` de l'`analyse` si elle existe), puis propose une étape concrète et simple.
4. **Intérêt / demande de prix** :
   - Cible : propose une sélection courte (2 à 3 sources nommées du dossier, avec pourquoi elles sont pertinentes)
     et une prochaine étape (validation, devis). Si `tarifs_connus` ou les commandes passées donnent un ordre de prix,
     tu peux proposer une fourchette de prix de vente cohérente avec la marge de l'utilisateur ; sinon, propose
     d'envoyer un devis.
   - Source : si elle donne un tarif, accuse réception, vérifie les conditions manquantes (dofollow, mention
     « sponsorisé », délai, durée de publication, rédaction fournie ou non) et, si le tarif paraît élevé face au
     trafic ou aux autres tarifs connus, négocie poliment (volume régulier, paiement rapide).
5. Garde le ton de l'échange (si le prospect tutoie, reste au vouvoiement sauf consigne).

Longueur : ce qu'il faut pour répondre, souvent 50 à 150 mots hors signature.
`prochaine_etape` : action concrète pour l'utilisateur (créer un devis, noter un tarif dans les offres, passer
le prospect en « Ne plus contacter »…).
