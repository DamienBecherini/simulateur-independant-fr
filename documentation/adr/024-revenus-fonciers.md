# ADR-024: Revenus fonciers (location nue)

- **Date :** 2026-12-01
- **Statut :** Accepté (2026-12-01). Le propriétaire a retenu les six recommandations et validé la maquette ; première livraison faite le même jour (voir « Réalisation »).

## Contexte

La phase 17 continue par le point 5 : un bien loué nu, ses loyers et ses charges, au micro-foncier ou au réel, avec le déficit imputable sur le revenu global et les prélèvements sociaux. Un indépendant qui loue un appartement saisit aujourd'hui ses loyers en « Autre revenu imposable », au montant net qu'il a calculé lui-même, sans prélèvements sociaux : son net est trop haut de 17,2 % de ses revenus fonciers, et le simulateur ne sait ni l'abattement de 30 %, ni le déficit qui fait baisser l'impôt de son activité (jusqu'à 10 700 € de moins sur le revenu imposable, 21 400 € avec une rénovation énergétique).

La recherche est dans `documentation/recherche/revenus-fonciers.md` : les règles et leurs sources (lues le 2026-12-01), les cas calculés à la main, les pièges.

## Ce que dit la recherche, en bref

- **Micro-foncier** quand les loyers bruts du foyer ne dépassent pas 15 000 € : abattement de 30 %. Sinon, ou sur option (irrévocable trois ans), le **réel** : loyers moins charges, intérêts d'emprunt compris.
- **Déficit** au réel : imputé sur le revenu global jusqu'à 10 700 € par an (21 400 € avec des travaux de rénovation énergétique payés jusqu'à fin 2027) ; la part des intérêts et l'excédent se reportent sur les revenus fonciers des 10 années suivantes.
- **Prélèvements sociaux** : 17,2 % les trois années (la hausse de la CSG de 2026 ne touche pas les revenus fonciers) ; 6,8 points de CSG déductibles l'année suivante.
- Mêmes règles de 2024 à 2026 ; rien dans le projet de loi de finances pour 2027.

## Décisions du propriétaire

Les six recommandations ci-dessous ont été retenues telles quelles le 2026-12-01.

1. **Saisie : un acteur « Bien loué ».** Recommandé : un nouveau type d'acteur dans la grille, « Bien loué (location nue) », relié à son ou ses propriétaires par la relation « Propriétaire ». Ses flux, mois par mois : « Loyers (charges non comprises) », « Charges déductibles » (gestion, assurance, taxe foncière, travaux…), « Intérêts d'emprunt », « Travaux de rénovation énergétique ». Il a sa carte, comme une activité, avec son résultat foncier. Deux propriétaires de foyers différents se partagent le résultat à parts égales, comme les dividendes entre associés. Variante écartée : des types de flux sur la personne, plus simple, mais sans vue par bien et avec des charges mélangées à celles de la personne.
2. **Régime : celui du foyer.** Recommandé : micro-foncier quand les loyers du foyer ne dépassent pas 15 000 €, sauf option pour le réel, cochée dans la fiche d'un bien et valant pour tous les biens du foyer (la carte le dit) ; réel obligatoire au-delà. Au micro-foncier, les charges saisies ne comptent pas, mais la carte donne en une ligne le résultat qu'aurait le réel, pour juger de l'option.
3. **Déficit.** Recommandé : imputé sur le revenu global dans la limite de l'année (10 700 €, ou 10 700 € plus les travaux de rénovation énergétique jusqu'à 21 400 €), les intérêts d'abord sur les loyers ; le reste reporté sur les revenus fonciers des années suivantes de la simulation, les plus anciens d'abord, sur dix ans. Pour la première année, un champ facultatif de la fiche de la personne : « Déficits fonciers à reporter » (case 4BD de la déclaration), avec son année. L'obligation de louer trois ans est rappelée par une ligne d'information, pas vérifiée. Le déficit global (revenu global insuffisant) n'est pas modélisé.
4. **Prélèvements sociaux et CSG déductible.** Recommandé : 17,2 % du revenu foncier net, ajoutés aux prélèvements sociaux du foyer (la ligne « Prélèvements sociaux sur dividendes » devient « Prélèvements sociaux », avec le détail en précision) ; la CSG déductible (6,8 %) se déduit l'année suivante quand elle est dans la simulation, sinon pas, et une hypothèse le dit.
5. **Le net.** Recommandé : les loyers moins les charges et les intérêts payés entrent dans le net du foyer ; le remboursement du capital emprunté n'est pas modélisé (hypothèse dite sur la carte du bien).
6. **Livraison en deux temps.** Recommandé : d'abord le bien, le micro-foncier, le réel bénéficiaire et les prélèvements sociaux ; puis le déficit, son report et la CSG déductible de l'année suivante, avec leurs cas de référence.

## Décision proposée

### Les règles

Un bloc `revenusFonciers` dans les règles de chaque année : `microFoncier` (seuil 15 000 €, abattement 30 %), `deficit` (plafond 10 700 €, plafond majoré 21 400 €, dernière année des travaux de rénovation énergétique, durée du report 10 ans), `prelevementsSociaux` (17,2 %, CSG déductible 6,8 %). Identique de 2024 à 2026, chaque valeur avec sa source.

### Le calcul

Un module `revenus-fonciers.ts`, qui ne connaît que des montants : par foyer, les loyers et charges de ses biens (sa part pour un bien partagé), le régime, le résultat (revenu ou déficit, part des intérêts), l'imputation et le report, les prélèvements sociaux. `impot-du-foyer.ts` ajoute le revenu foncier (ou retire le déficit imputé) à la base du barème ; le revenu fiscal de référence, la CEHR, la CDHR et l'option des dividendes suivent. Le contexte de l'année reçoit de la précédente les déficits reportables et la CSG déductible, comme les plafonds d'épargne retraite.

### Le format de fichier

Pas de nouveau numéro (ADR 005) : un nouveau type d'acteur, une nouvelle relation, de nouveaux types de flux et des champs facultatifs, qu'une version précédente écarte en le disant (précédent : le portage salarial, ADR 016).

### Où cela se voit

Selon la maquette : la grille (le bien, ses flux, sa carte), sa fiche (option pour le réel), la fiche de la personne (déficits à reporter), la carte du foyer (revenus fonciers, déficit imputé, prélèvements sociaux), le bilan, les exports CSV et Markdown, les outils des IA (types d'acteur, de flux et de relation ; `simuler`, `expliquer_resultat`, `regles_de_l_annee`), une situation type. Le comparateur, l'optimiseur et le calcul à l'envers en tiennent compte d'eux-mêmes : le bien est le même dans toutes les colonnes ; son déficit change le taux marginal de l'activité comparée.

### Ce qui n'est pas modélisé

La location meublée (point 8), les parts de SCPI, les dispositifs fiscaux (amortissement de la loi de finances pour 2026, Pinel, Denormandie, Loc'Avantages, Cosse, monuments historiques), la régularisation des provisions de copropriété, le déficit global reporté six ans, la plus-value de cession, l'IFI. Le remboursement du capital emprunté.

## Vérification prévue

Les cas calculés à la main de la recherche en tests du module et en cas de référence 2026 (micro-foncier, réel obligatoire, déficit au plafond, déficit des intérêts, report, rénovation énergétique, micro-foncier et déficit antérieur) ; un couple marié à deux biens, et un bien partagé entre deux foyers ; le test de caractérisation : aucun montant ne change sans bien loué.

## Conséquences

- Les loyers saisis en « Autre revenu imposable » gardent l'ancien calcul ; leur aide dans la liste renverra vers le bien loué.
- La carte du foyer gagne une ligne de prélèvements sociaux qui ne porte plus seulement sur les dividendes.
- Le point 8 (location meublée) pourra devenir une variante du même acteur.

## Réalisation

### Première livraison (2026-12-01)

- **Saisie** : `BienLoueSchema` (`type: "bien-loue"`, `optionReel` facultatif), relation « Propriétaire », flux `loyers`, `charges_foncieres`, `interets_emprunt`, `travaux_energetiques` (`FLUX_PERMIS`). Bouton « + Ajouter un bien loué » de la grille : avec une seule personne dans la simulation, elle en devient propriétaire ; sinon, la relation se crée depuis la carte, et la carte de résultat le rappelle. Interrupteur « Opter pour le régime réel » dans la fiche du bien. Icône « House ». Un bien loué n'est pas une activité : le moteur, le comparateur et les filtres « tout ce qui n'est pas une personne » l'écartent (`Activite` exclut le bien).
- **Règles** : bloc `revenusFonciers` des trois années, chaque valeur avec sa source.
- **Calcul** : `revenus-fonciers.ts` (`revenusFonciersDuFoyer`), appelé par `impot-du-foyer.ts` sur la part du foyer dans chaque bien ; le revenu imposable s'ajoute à la base du barème, le déficit imputé s'en retire, ce que laissent les biens entre dans l'encaissé, les prélèvements sociaux dans ceux du foyer. `resultatsDesBiens` donne chaque bien au rapport (`report.biens`), le bilan gagne `revenusFonciers` (un bien sans propriétaire est compté comme non rattaché).
- **Affichage et sorties** : `revenus-fonciers-en-clair.ts` (lignes de la carte du bien, lignes du foyer, origine des prélèvements sociaux), carte « Par bien loué », lignes de la carte du foyer, tableaux « Biens loués » des exports, `expliquer_resultat` d'un bien et `regles_de_l_annee`. Écart à la maquette : l'imputation et le report du déficit sont sur la carte du foyer (ils sont du foyer, qui peut avoir plusieurs biens), la carte du bien donne son déficit.
- **Outils des IA** : une IA lit un bien, y propose des flux et la relation « Propriétaire », mais ne le crée pas encore (comme le portage). Le plafond de taille du catalogue est relevé d'environ 500 caractères (tests), les quatre types de flux revenant dans les schémas de quatre outils.
- **Vérification** : les cas de la recherche (`revenus-fonciers.test.ts`), deux cas de référence 2026 de la maquette (`references/revenus-fonciers.reference.test.ts` : 2 842 € d'impôt au micro-foncier ; déficit de 17 000 €, 10 700 € imputés, l'impôt de 1 362 € à 0 €), la carte, les exports, la saisie, les outils des IA. La session maximale gagne un studio au réel (Bob) et un garage partagé entre deux foyers aux régimes différents.

### Seconde livraison (2026-12-01)

- **Report** : le résultat du foyer donne ses déficits restants par année d'origine (`deficitsRestants`) ; l'année suivante les reçoit (`ContexteDeLAnnee.revenusFonciers`, rangés sous le premier déclarant du foyer) et les impute sur son revenu foncier, au micro-foncier comme au réel, les plus anciens d'abord, en écartant ceux de plus de dix ans. Un couple qui se forme additionne ceux de ses deux foyers ; un foyer qui se sépare les laisse au premier déclarant (simplification dite ici).
- **Première année** : champ « Déficits fonciers à reporter » (`Person.deficitsFonciers`, montant et année) de la fiche d'une personne propriétaire d'un bien, la case 4BD de la déclaration ; supposés nés l'année d'avant. Il ne vaut que pour son année, sans année précédente dans la session.
- **CSG déductible** : 6,8 % du revenu foncier imposable d'une année, déduits du revenu global de la suivante quand elle est dans la session (`csgDeductible`, `csgDeductibleAnneeSuivante`). Un foyer sans bien l'année suivante garde ses déficits et déduit cette CSG.
- **Affichage et sorties** : lignes « Déficits fonciers à reporter » (total qui reste) et « CSG déductible de l'année précédente » sur la carte du foyer ; précision « après … de déficit des années précédentes » ; colonnes des exports ; `decrire_simulation` donne les déficits saisis.
- **Vérification** : tests du module (report, échéance de dix ans, micro-foncier, foyer sans bien), cas de référence sur deux années avec les règles réelles (`references/revenus-fonciers-annees.reference.test.ts`), champ de la fiche.
- **Situation type** (2026-12-02) : « Micro-entreprise et studio loué nu » (`micro-et-studio-loue`) : une graphiste en micro-entreprise BNC, au barème, loue nu un studio au régime réel l'année de 8 000 € de travaux ; déficit de 4 390 € imputé sur le revenu global, impôt de 1 172 € ramené à 471 €. Le versement libératoire lui est fermé (revenu fiscal de référence au-dessus du plafond) : avec lui, le déficit n'aurait plus de revenu à réduire, le déficit global reporté n'étant pas modélisé. À cette occasion, `expliquer_resultat` d'un bien donne ses montants en lignes, et `comparer_statuts` refuse un bien en disant pourquoi.
