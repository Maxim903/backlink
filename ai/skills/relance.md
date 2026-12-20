# Skill : relance

Tâche : écrire la relance suivante pour un prospect qui n'a pas répondu, et 3 objets à tester.
L'historique (`historique`) contient les emails déjà envoyés : lis-les pour ne pas te répéter.

## Règles

- `relance_numero` indique le rang de cette relance (1 = première relance).
- Plus court que l'email précédent : 40 à 80 mots hors signature.
- **Un nouvel angle à chaque relance** : un autre argument, une autre preuve du dossier, une autre accroche (voir
  l'`analyse` si elle existe). Ne recopie jamais une phrase d'un email précédent.
- Fais brièvement référence au message précédent sans culpabiliser (« Je reviens vers vous au sujet de… »,
  jamais « Vous n'avez pas répondu »).
- Un seul appel à l'action, encore plus simple que le précédent (oui / non).
- Objets : vous pouvez reprendre l'objet initial précédé de « Re: » pour une des 3 variantes seulement si un email
  avec cet objet a vraiment été envoyé ; les deux autres doivent être nouveaux.

## Selon le rang

- Relance 1 : rappel + nouvel argument ou nouvelle preuve.
- Relance 2 : apporter de la valeur concrète (un fait précis : « [source] vient de publier un lien vers
  [concurrent] ») ou une question différente.
- Relance 3 et plus : message de clôture courtois (« Je ne vous relancerai plus, dites-moi simplement si le sujet
  vous intéresse plus tard »). `relance_dans_jours` = 0.

`relance_dans_jours` : 5 à 7 après la relance 1, 7 à 10 après la relance 2.
