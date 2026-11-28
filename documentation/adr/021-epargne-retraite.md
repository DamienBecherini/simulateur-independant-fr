# ADR-021: Épargne retraite (PER)

- **Date :** 2026-11-26
- **Statut :** Accepté (2026-11-26). Réalisé en trois livraisons : le revenu global le 2026-11-26, le bénéfice ou la rémunération le 2026-11-27, le comparateur le 2026-11-28 (voir « Réalisation de la livraison 1 », « … 2 » et « … 3 »).

## Contexte

Le point 1 de la phase 17 de la feuille de route demande de simuler les versements sur un plan d'épargne retraite (PER) individuel. Aujourd'hui, le simulateur ne les connaît pas : un versement ne peut être saisi que comme une dépense, sans effet sur l'impôt.

Deux textes permettent de déduire un versement :

- **le revenu global** (article 163 quatervicies du CGI), ouvert à tous : le versement se déduit du revenu imposable du foyer, dans la limite d'un plafond calculé sur les revenus professionnels de l'année précédente, et dont la part inutilisée se reporte ;
- **le bénéfice ou la rémunération** (article 154 bis), pour l'entrepreneur individuel au réel et le gérant majoritaire d'EURL : le versement se déduit du revenu professionnel, dans une limite calculée sur l'année même, sans report.

Le contribuable choisit le cadre, et peut partager un versement entre les deux (article 163 quatervicies, I-1-d).

La recherche est dans `documentation/recherche/per.md` : les règles et leurs sources (relues le 2026-11-26), les points incertains, les cas calculés à la main, et le plan de réalisation.

## Décisions du propriétaire (2026-11-25, révisées le 2026-11-26)

1. **Plafond du revenu global :** un seul montant saisi par personne, pour la première année de la session. C'est la ligne « Plafond pour les cotisations versées en N » de l'avis d'impôt. Le détail par année d'origine viendra plus tard.
2. **Ordre de déduction :** le revenu global d'abord, pour tout le monde. Pour l'EI au réel et le gérant d'EURL, ce qui dépasse le plafond se déduit ensuite du bénéfice ou de la rémunération.
3. **Couple marié ou pacsé :** les plafonds sont mis en commun d'office, sans réglage.
4. **Comparateur :** trois réglages (« comme dans la simulation », « aucun versement », « maximum déductible, statut par statut »).
5. **Tranche marginale :** affichée comme indicative ; l'économie d'impôt se calcule par différence.
6. **Trois livraisons :** le revenu global, puis l'excédent sur le bénéfice ou la rémunération, puis le comparateur et l'optimiseur.
7. **Versement sans effet :** un avertissement, qui rappelle l'option pour la non-déduction.
8. **Maquettes** validées le 2026-11-26.

## Décision

### La saisie

- **Le versement** est un flux de la personne, de type « Versement PER », sortant comme une dépense. Le versement de l'année est la somme de ces flux, quel que soit le mois.
- **Le plafond** est un champ facultatif de la fiche de la personne. Il vaut pour la première année de la session ; depuis la livraison 2, cette année est enregistrée avec lui à la saisie.

### Le plafond du revenu global

Le plafond d'une personne pour l'année N est retenu dans cet ordre :

1. le montant saisi, si N est l'année enregistrée avec lui (pour un fichier d'avant cet enregistrement, la première année de la session) ;
2. sinon le plafond calculé sur l'année N-1, si elle est dans la session, plus les reliquats nés dans la session et non expirés ;
3. sinon le minimum légal (10 % du plafond de la sécurité sociale de N-1), et le simulateur le dit.

Le plafond calculé sur une année est le plus grand de deux montants : 10 % des revenus d'activité professionnelle de l'année, retenus dans la limite de 8 plafonds de la sécurité sociale, et 10 % d'un plafond de la sécurité sociale. Il est diminué de ce qui a été déduit du bénéfice ou de la rémunération la même année (livraison 2).

Un reliquat né en 2024 ou 2025 se reporte 3 ans ; un reliquat né à partir de 2026 se reporte 5 ans. La durée est dans les règles de chaque année.

### La déduction

1. Le versement d'une personne s'impute sur son plafond de l'année, puis sur ses reliquats, du plus ancien au plus récent.
2. Dans un couple marié ou pacsé, ce qui dépasse se prend sur ce qui reste au conjoint. Ce qui reste après cela demeure à celui dont le plafond n'est pas épuisé. La carte du foyer rappelle de cocher la case 6QR de la déclaration.
3. **Livraison 2.** Pour l'EI au réel et le gérant d'EURL, ce qui dépasse encore se déduit du bénéfice ou de la rémunération, dans la limite de l'article 154 bis : 10 % du bénéfice retenu dans la limite de 8 plafonds de la sécurité sociale, plus 15 % de sa part au-delà d'un plafond, avec un minimum de 10 % du plafond. Le plafond de la sécurité sociale est celui de l'année, réduit au prorata l'année de création (ADR 020).
4. Ce qui dépasse encore n'est pas déduit, et ne le sera pas les années suivantes.

La part déduite du revenu global :

- réduit la base du barème du foyer, sans la faire passer sous zéro ;
- est rajoutée au revenu fiscal de référence (article 1417).

La part déduite du bénéfice ou de la rémunération (livraison 2) :

- réduit le revenu professionnel imposable ; pour un gérant, elle se déduit avant la déduction pour frais : avec la déduction de 10 %, elle ne vaut donc que 90 % de son montant ;
- n'est pas rajoutée au revenu fiscal de référence ;
- réduit le plafond du revenu global de l'année suivante, sauf pour sa part couverte par les 15 %.

Les cotisations sociales ne changent dans aucun cas : un versement ne réduit pas leur assiette.

### Pourquoi le revenu global d'abord

| | Revenu global d'abord (retenu) | Bénéfice ou rémunération d'abord (écarté) |
|---|---|---|
| Impôt de l'année, EI | Identique | Identique |
| Impôt de l'année, gérant d'EURL | Déduction entière | Déduction de 90 % |
| Plafond de l'année suivante | Préservé | Réduit d'autant |
| Plafonds anciens près d'expirer | Utilisés dès que le versement dépasse le plafond de l'année | Laissés de côté |
| Règle à expliquer | Une seule, la même pour tous | Une par statut |
| Livraisons | La deuxième ajoute une possibilité sans changer les simulations déjà faites | L'EI et le gérant changent de cadre entre deux versions |

Les cas 1 et 2 de la recherche chiffrent l'écart.

### Ce que les résultats disent

- **Par personne :** le versé, le déduit et son cadre, le plafond et son origine (saisi, calculé ou minimum légal), la part prise sur le plafond du conjoint, le non déduit, le plafond calculé sur l'année pour l'année suivante.
- **Par foyer :** le déduit, le montant rajouté au revenu fiscal de référence, l'économie d'impôt, la tranche marginale.
- **L'économie d'impôt** est la différence entre l'impôt du foyer recalculé sans le versement et l'impôt calculé avec. La tranche marginale est affichée comme indicative : la décote, le quotient familial et un changement de tranche font que l'économie n'est pas toujours le versement multiplié par ce taux.
- **Le net après impôts** garde le versement : la somme reste au foyer, sous forme d'épargne. Une ligne « dont épargne retraite » la montre, bloquée jusqu'à la retraite.
- **Avertissements :**
  - un versement dépasse le plafond (montant non déduit, sans report) ;
  - un versement ne réduit pas l'impôt (versement libératoire sans autre revenu au barème, foyer non imposable), avec le rappel de l'option pour la non-déduction, à demander lors du versement ;
  - le plafond n'est pas saisi et le minimum légal est retenu.

### Le comparateur et l'optimiseur (livraison 3)

Un réglage à trois valeurs s'applique à toutes les colonnes :

- **comme dans la simulation** (par défaut) : le versement saisi, placé sur la personne dirigeante ;
- **aucun versement** ;
- **maximum déductible, statut par statut** : chaque colonne verse ce que son statut permet de déduire. C'est le plafond du revenu global, plus la limite de l'article 154 bis pour l'EI et l'EURL, et zéro sans revenu au barème.

L'épargne versée s'affiche à part sous le net. Le classement reste fait sur le net, épargne comprise. L'optimiseur applique le réglage à chaque point, sans nouvelle dimension de recherche.

**Précisé avec Damien le 2026-11-28, avant la mise en œuvre :**

- **Les versements du dirigeant seuls.** « Aucun versement » et « maximum déductible » remplacent les versements de l'année de la personne qui dirige l'activité comparée, ou en est titulaire. Ceux des autres membres du foyer restent comme saisis : le comparateur compare le statut d'une activité, pas l'épargne du foyer. Une activité qu'aucune personne ne dirige ne change rien.
- **Le maximum d'un couple prend aussi ce qui reste du plafond du conjoint**, comme le moteur, qui suppose la case 6QR cochée. Ce reste se compte après les versements du conjoint lui-même.
- **« Combien facturer pour un net visé ? » applique le même réglage** que le tableau au-dessus de lui.
- **Mise en œuvre du maximum.**
  - Le maximum est ce que le moteur déduirait d'un versement assez grand pour tout dépasser : plafonds du dirigeant, reste du conjoint, et part déduite du bénéfice ou de la rémunération. Le moteur le calcule pendant la simulation de la colonne (voir « Réalisation de la livraison 3 »).
  - Le maximum vaut zéro quand le foyer n'a aucun revenu au barème : la micro-entreprise au versement libératoire sans autre revenu, par exemple. Un versement dont une partie seulement réduit l'impôt reste au maximum déductible, et l'avertissement habituel le dit.
  - Le bénéfice d'une société ne dépend pas du versement, puisque les cotisations ne changent pas. Les recherches de rémunération de la société (`beneficeAvantDividendes`) restent donc sans le réglage.

## Hypothèses

1. **Reste du plafond saisi.** On ne connaît qu'un total, pas l'année d'origine de chaque reliquat. Ce qui n'est pas utilisé la première année n'est pas reporté sur les années suivantes de la session.
2. **Assiette de la limite du gérant** (livraison 2) : la rémunération imposable après la déduction de 10 % ou les frais réels, avant le versement. Aucune source ne tranche ; c'est l'assiette la plus basse.
3. **Versement sans effet :** il consomme le plafond quand même. La déduction s'impute sur le plafond qu'elle réduise l'impôt ou non.
4. **Deux activités éligibles** pour une même personne (livraison 2) : l'excédent va sur une seule, celle où la déduction est la plus grande ; à montant égal, un bénéfice plutôt qu'une rémunération (dont la déduction pour frais de 10 % baisse avec elle et en reprend une part), puis le plus grand revenu (sa part de 15 % réduit moins le plafond suivant). Révisée le 2026-11-28 : « le plus grand bénéfice » ne donnait pas la limite la plus haute l'année de création, où le plafond de la sécurité sociale est réduit.
5. **Revenus d'activité professionnelle** retenus pour le plafond :
   - salaires, allocations de chômage et rémunérations de dirigeant, après la déduction de 10 % ou les frais réels ;
   - bénéfices imposables après déduction, bénéfices exonérés en zone rajoutés ;
   - chiffre d'affaires de la micro-entreprise après abattement, versement libératoire compris ;
   - en somme algébrique, déficits compris.

   Les « autres revenus » saisis, de nature inconnue, n'y entrent pas, ni les dividendes.
6. **Bénéfice en zone** (livraison 2) : la limite de l'article 154 bis se calcule sur le bénéfice avant l'exonération de zone (ZFU-TE, QPV) ; l'exonération porte ensuite sur le bénéfice diminué du versement. **Vérifiée le 2026-11-28** dans un navigateur : BOI-BIC-CHG-40-50-40-20 § 10 retient le bénéfice « avant, le cas échéant, prise en compte des abattements prévus aux articles 44 sexies à 44 decies », qui comprennent la ZFU-TE (44 octies A) et le QPV (44 octies B). L'article 41 DN bis de l'annexe III, relu le même jour, ne dit que « avant déduction de ces mêmes cotisations » ; la précision sur les abattements vient du BOFiP.
7. **Part de 15 % qui ne réduit pas le plafond suivant** (livraison 2) : elle se calcule avec le même plafond de la sécurité sociale que la limite, réduit au prorata l'année de création. La loi parle du « montant annuel » du plafond, comme l'article 154 bis lui-même, que le BOFiP réduit pourtant au prorata pour un exercice de moins de douze mois (§ 60) : c'est la même part. **Relue le 2026-11-28 :** BOI-IR-BASE-20-50-20 (§ 340 à 410) ne parle que du plafond annuel, sans cas d'exercice de moins de douze mois ; aucune source ne tranche, l'hypothèse reste.

## Ce qui est écarté

- **La sortie** du plan, en capital ou en rente, et son imposition.
- **L'option pour la non-déduction** : le simulateur la rappelle dans un avertissement, sans la simuler.
- **La règle des 70 ans** (plus de déduction pour un versement fait à 70 ans ou plus, depuis le 1er janvier 2026) : le simulateur ne connaît pas l'âge des personnes.
- **Les primo-arrivants** (personnes qui s'installent en France), et les règles qui leur sont propres.
- **L'épargne salariale** (PERECO, PERO) et l'abondement de l'employeur, qui réduisent le plafond de l'année suivante.
- **Le détail du plafond par année d'origine**, tel qu'il figure sur l'avis d'impôt.
- **Les anciens contrats** (PERP, Préfon, Madelin) : ils n'ont pas de saisie propre.

## Réalisation de la livraison 1 (2026-11-26)

Ce que le code a précisé, au-delà de la décision :

- **Format de fichier : pas de nouveau numéro.** Le plan prévoyait le format suivant avec une migration vide. L'ADR 005 dit l'inverse pour ce cas : un nouveau type de flux et un champ facultatif ne changent pas le numéro ; une version précédente écarte les flux « Versement PER » et le signale, et ignore le plafond saisi.
- **Montants à l'euro.** Les versements de l'année et les plafonds sont arrondis à l'euro, comme sur la déclaration et l'avis d'impôt.
- **Dividendes.** Au prélèvement forfaitaire, les dividendes ne sont pas dans le revenu global : la déduction ne porte que sur les autres revenus. Avec l'option pour le barème, elle porte aussi sur eux. Le simulateur retient, comme avant, l'imposition des dividendes la plus favorable, déduction comprise.
- **Revenu imposable plus faible que la déduction.** La déduction s'arrête au revenu imposable au barème. La part en trop n'est ni déduite ni reportée, le plafond est consommé (hypothèse 3), et le foyer est averti. Seule la part réellement déduite est rajoutée au revenu fiscal de référence.
- **Enfant rattaché.** Il a son propre plafond, sans mise en commun ; ses versements se déduisent du revenu du foyer.
- **Première année.** Le plafond saisi vaut pour la première année que le simulateur sait simuler : une année d'avant les premières règles connues, qui n'est pas simulée, ne compte pas. Si l'on ajoute ensuite une année avant elle, le plafond saisi vaut pour cette nouvelle première année, et le libellé du champ le dit ; il en va déjà ainsi du revenu fiscal de référence saisi d'une micro-entreprise. Enregistrer l'année avec le montant éviterait ce glissement : c'est une évolution possible, non retenue ici. Faite à la livraison 2, décision du propriétaire du 2026-11-26 (voir plus bas).
- **Année manquante.** Quand l'année précédente n'est pas dans la session, une année autre que la première retient le minimum légal ; ce qui restait des années plus anciennes n'est pas repris, faute de savoir ce qui s'est passé entre-temps.
- **Année au-delà des dernières règles.** Elle est simulée avec les dernières règles connues ; son minimum légal se calcule alors sur le plafond de la sécurité sociale de ces règles, le dernier connu, et non sur celui de l'année qui les précède.
- **Revenus d'activité professionnelle (hypothèse 5).** Vérifiés à la réalisation sur le document 2041 GX de l'administration : pour les salariés, toute la rubrique « traitements et salaires » de la déclaration, allocations de chômage comprises, nette de frais professionnels.
- **Reste après dépenses.** La ligne « Reste après dépenses saisies » de la carte retire aussi l'épargne retraite, que le net contient mais qui n'est pas disponible.
- **Reste du plafond saisi (hypothèse 1).** Il est affiché la première année, et rappelé dans l'avertissement d'un dépassement des années suivantes tant qu'il pourrait encore servir.
- **Plafond par défaut.** Le minimum légal retenu faute de saisie n'est signalé que s'il sert : la personne a versé, ou son conjoint a pris sur son plafond.
- **Comparateur, en attendant la livraison 3.** Chaque colonne garde les versements saisis sur la personne : c'est le réglage « comme dans la simulation ».
- **Résultat du moteur.** Trois montants du foyer, présents quand il a versé (`versementsEpargneRetraite`, `deductionEpargneRetraite`, `impotEconomiseEpargneRetraite`), que les exports et l'outil `simuler` montrent par la table des champs du foyer ; et `epargneRetraite`, toujours présent, qui porte pour chaque membre son plafond, l'imputation de ses versements, ce qui reste et le plafond calculé sur l'année : c'est ce que l'année suivante en reçoit.

## Réalisation de la livraison 2 (2026-11-27)

Ce que le code a précisé, au-delà de la décision :

- **Deux calculs des activités.** Ce qui dépasse les plafonds du revenu global est connu avant tout calcul de revenu : l'imputation ne dépend ni des revenus de l'année ni de l'impôt (hypothèse 3). La limite, elle, se calcule sur le bénéfice ou la rémunération. Le moteur calcule donc les activités une première fois pour les mesurer, décide de chaque déduction, puis les calcule une seconde fois avec elle (`simulation-engine.ts`). La déduction ne change ni les cotisations ni ce qui est versé, seulement le revenu imposable : le second calcul ne déplace pas la limite. Sans versement au-delà des plafonds, un seul calcul.
- **Limite.** Elle se calcule avec le plafond de la sécurité sociale de la période d'activité (ADR 020) : réduit l'année de création, il donne une limite plus haute au-delà d'un plafond, puisque la part de 15 % commence plus tôt. Une activité pas encore créée dans l'année ne porte aucune déduction.
- **Gérant.** La limite se calcule sur sa rémunération moins sa part de la déduction pour frais, au prorata de ses revenus imposés comme des salaires (hypothèse 2) ; le versement se déduit avant cette déduction, qui baisse d'autant. Sa rémunération imposable ne devient jamais négative. Le bénéfice d'une entreprise individuelle, si : la limite a un minimum même sans bénéfice, et la déduction peut creuser un déficit.
- **Activité retenue** (hypothèse 4) : celle où la déduction est la plus grande, avec sa limite et, pour un gérant, sa rémunération ; à montant égal, le bénéfice, puis le plus grand revenu. Une gérance sans rémunération n'en est pas une.
- **Déduction sans effet.** Une déduction du bénéfice ou de la rémunération qui ne retire rien du revenu imposable au barème (bénéfice exonéré en zone, foyer déjà sans revenu au barème, déficit sans autre revenu) a son propre avertissement (décision 7) : elle n'économise rien cette année et diminue d'ordinaire le plafond suivant. Les messages de la part du revenu global n'en attribuent alors pas la cause à cette déduction.
- **Plafond de l'année suivante.** Calculé sur les revenus après la déduction, puis diminué de la déduction moins sa part de 15 %, calculée sur le revenu après déduction : pour un gérant, sa rémunération après le versement et la déduction pour frais. Il ne devient jamais négatif.
- **Impôt économisé.** Il compte les deux déductions : l'impôt est recalculé sans aucun versement, sur les revenus du premier calcul des activités.
- **Case 6QR.** Quand celui qui prend sur le plafond de son conjoint pourrait encore déduire de son bénéfice ou de sa rémunération (sa limite n'est pas atteinte), ces versements ne seraient pas tous perdus sans la case : la consigne le dit, sans chiffrer un impôt en plus qui supposerait le contraire. Limite atteinte, elle le chiffre comme à la livraison 1.
- **Relecture indépendante** (`/code-review high`, 9 remarques) : corrigés la consigne de la case 6QR quand la limite est pleine, l'année d'un plafond retirée de la session, le champ vidé puis retapé qui changeait d'année, et quatre textes. Écartée : le plafond suivant ne serait pas à réduire deux fois (revenus après déduction, puis déduction moins sa part de 15 %). C'est pourtant la règle : BOI-IR-BASE-20-50-20, § 150 (revenus « sous déduction » des cotisations de l'article 154 bis) et § 330 à 350 ; l'exemple de la brochure (1 545 €) suit ce calcul, et le cas de référence le retrouve.
- **Passe de cohérence** (2026-11-28, trois relecteurs indépendants : moteur, textes, tests). Aucun montant faux ; 1 500 sessions tirées au hasard sans déduction du bénéfice donnent le même résultat qu'avant la livraison. Corrigés : l'activité retenue (hypothèse 4), les avertissements d'une déduction sans effet, l'aide du champ du plafond (vide, une année dont la précédente est simulée a son plafond calculé, pas le minimum), « toute la rémunération imposable » qu'un arrondi masquait, la précision de « Non déduit » dans un couple dont un seul a une entreprise, la limite qui ne disait pas le plafond de la sécurité sociale réduit à la durée d'activité, l'introduction du rapport, le résumé d'une proposition d'un client d'IA (il dit l'année du plafond, et celle qu'il remplace). Gardée : la consigne de la case 6QR ne chiffre pas l'impôt en plus quand le bénéfice pourrait prendre le relais. Le chiffrer comme si ces versements étaient perdus surestimerait beaucoup : 753 € au lieu de 33 € dans le cas de référence du couple, où le bénéfice prendrait 4 501 € des 4 710 € (48 209 € imposables au lieu de 48 000 €, 2 512,81 € d'impôt au lieu de 2 479,42 €) ; le vrai calcul, avec le bénéfice qui prend le relais dans sa limite, attend la livraison 3.
- **Ce que les résultats montrent.** La carte de l'activité porte une ligne « Versement PER déduit du bénéfice » (ou « de la rémunération »), sans signe moins, comme le bénéfice exonéré en zone : elle ne change pas ce que l'activité verse. Le bloc du foyer distingue « Déduit du revenu global » et « Déduit du bénéfice » ; la précision du revenu fiscal de référence dit que seule la première part y est rajoutée. Le champ du foyer des exports s'appelle « PER déduit du revenu global » ; le CSV de l'épargne retraite gagne la part déduite du bénéfice ou de la rémunération, son activité, sa limite et la réduction du plafond calculé ; l'outil `simuler` des clients d'IA rend `versementPerDeduit` pour l'activité.
- **Année du plafond saisi** (décision du 2026-11-26). Le champ `anneeDuPlafondEpargneRetraite` de la personne s'enregistre avec le plafond : à la saisie dans la fiche, la première année simulée de la session à ce moment-là, ou celle déjà enregistrée quand le montant est corrigé, tant qu'elle est dans la session (sinon la première année, pour qu'un plafond corrigé serve de nouveau). Vider le champ laisse l'année : retapé, même en deux temps, le montant vaut pour elle, comme le libellé l'a dit pendant la saisie ; le moteur ignore une année sans plafond. Une proposition d'un client d'IA enregistre toujours la première année, comme la description du réglage le dit (une précision de plus coûtait 54 caractères au catalogue). Le plafond saisi l'emporte sur le plafond calculé et les restes des années d'avant, puisqu'il les contient. Une année ajoutée avant la sienne retient le minimum légal, et le simulateur dit pourquoi ; une année enregistrée absente de la session ne sert à aucune, et l'aide du champ le dit. Un fichier sans année se lit comme avant. Pas de nouveau numéro de format (ADR 005, champ facultatif). Le revenu fiscal de référence saisi d'une micro-entreprise glisse de la même façon ; il n'est pas touché ici.

## Réalisation de la livraison 3 (2026-11-28)

Ce que le code a précisé, au-delà de la décision et des précisions du même jour (« Le comparateur et l'optimiseur ») :

- **Où le réglage s'applique.** Il s'applique dans chaque colonne du comparateur, à chaque point de « Rémunération ou dividendes ? » et dans « Combien facturer pour un net visé ? » : tous passent par la simulation d'une colonne (`simulerAvec`, `simulation-d-un-statut.ts`). Le module `epargne-retraite-du-comparateur.ts` remplace les versements de l'année du dirigeant, et calcule le maximum.
  - **Ce qu'il ne touche pas :** « Sur toutes les années », qui garde les versements de la simulation. Ses stratégies répartissent les dividendes entre les années, et un versement maximal par année y ajouterait une dimension que la décision n'a pas tranchée.
- **Situation saisie.** Avec un autre réglage que « comme dans la simulation », la colonne du statut actuel n'est plus la situation saisie. Son titre le dit (« EI au réel, épargne retraite au maximum »), comme pour un autre partage du bénéfice. La situation saisie, versements compris, reste la référence des écarts.
- **Ce que les colonnes montrent.**
  - Sous le net : « dont … d'épargne retraite ».
  - Une ligne « Épargne retraite versée », quand une colonne en a : à l'écran, elle dit où l'épargne se déduit et l'impôt économisé par le foyer. Les exports ajoutent la ligne de l'impôt économisé, et le réglage parmi les réglages utilisés.
  - Les outils des IA : `comparer_statuts` (paramètre et réglage rendus, épargne de chaque colonne) et `proposer_reglages_comparateur`. Le catalogue passe de 29 696 à 30 134 caractères, sous son plafond de 31 000.
- **Enregistrement.** Le réglage est enregistré pour chaque activité, et vaut pour toutes les années (`ReglagesComparateur.epargneRetraite`). Pas de nouveau numéro de format (ADR 005) : une version précédente ignore ce champ.
- **Le maximum dans le moteur.** La première version simulait chaque colonne deux fois : un essai avec un versement qui dépasse tout, puis la colonne avec ce que le moteur en déduisait. Le calcul à l'envers de la session maximale passait ainsi de 1,0 à 4,6 s. Le moteur calcule désormais le maximum lui-même (`versementMaximal` du contexte, `versementMaximalDeductible` dans `impot-du-foyer.ts`). Après le premier calcul des activités, dont dépendent les limites, il impute un versement sans limite, en retient ce qui se déduit, et continue avec ce versement comme avec un versement saisi : une seule simulation, et les mêmes montants (cas de référence et caractérisation inchangés).
- **Temps de calcul, mesurés sur le même poste le 2026-11-28,** avec aussi les formats de nombre construits une fois (`format.ts`) : les notes de l'exonération en zone et de l'ACRE, écrites à chaque simulation, en reconstruisaient des milliers, la moitié du temps d'un calcul à l'envers de la session maximale.

  | Calcul à l'envers, au meilleur net | Comme dans la simulation | Au maximum |
  |---|---|---|
  | Situations types | 64-99 ms | 76-111 ms |
  | Session maximale (dix acteurs, trois années) | 1,0 s → 0,4 s | 4,6 s → 1,0 s |

  Le comparateur reste sous 20 ms. Ce qui reste du calcul à l'envers vient de sa structure : chaque essai d'un chiffre d'affaires relance la recherche du meilleur net, environ 300 simulations, et chaque point en demande deux (audit de qualité, constat C4).
- **Tests.**
  - Cas de référence dérivés à la main : `epargne-retraite-du-comparateur.reference.test.ts`. Entrepreneur individuel à 60 000 € de bénéfice : 12 501 € au maximum, 7 354 € d'impôt. Couple marié : 16 211 €. La micro-entreprise au versement libératoire ne verse rien.
  - Outils des IA : `outils-ia-epargne-retraite.test.ts`, kinésithérapeute de la situation type, 9 516 € au maximum.
  - L'écran : `ReglagesDuComparateur.test.tsx`.
  - La session maximale règle ses activités sur les trois valeurs ; la caractérisation n'y gagne que l'épargne des colonnes et leurs titres.

## Conséquences

- **Positives :**
  - Un versement PER réduit l'impôt selon les textes, pour tous les statuts, avec une seule règle à expliquer.
  - Le choix retenu est le plus favorable dans les cas calculés : il préserve le plafond de l'année suivante et donne au gérant une déduction entière.
  - La deuxième livraison ne change le résultat des simulations faites avec la première que là où elle ajoute une déduction : un entrepreneur individuel au réel ou un gérant d'EURL qui verse au-delà de ses plafonds (le kinésithérapeute de la situation type économise 1 800 € au lieu de 1 413 €). Le reste est identique.
  - Sur plusieurs années, le plafond et les reliquats se calculent seuls.
- **Négatives ou compromis :**
  - Le résultat dépend du plafond saisi. Sans saisie, le minimum légal peut être trop haut pour qui a déduit, l'année d'avant, des cotisations de retraite de ses revenus professionnels.
  - Quand une déduction du bénéfice ou de la rémunération existe, les activités de l'année sont calculées deux fois. Le chantier 6 de l'audit de qualité l'allège avant la livraison 3, où le réglage « maximum déductible » la demandera dans chaque colonne du comparateur : depuis le 28 novembre 2026, les recherches du brut et du revenu du gérant sont gardées en mémoire, et le comparateur au meilleur net va 2 à 5 fois plus vite.
  - Le revenu fiscal de référence baisse moins qu'avec une déduction du bénéfice.
  - Les reliquats d'avant la session ne servent que la première année (hypothèse 1).
  - Le net après impôts contient une épargne bloquée, dont la sortie sera imposée : deux colonnes du comparateur au même net ne se valent pas si l'une contient plus d'épargne. L'affichage à part le montre.
  - Le contribuable qui préfère déduire d'abord de son bénéfice (pour réduire son revenu fiscal de référence) ne peut pas le simuler.
