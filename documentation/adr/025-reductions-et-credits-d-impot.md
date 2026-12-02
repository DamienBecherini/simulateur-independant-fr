# ADR-025: Réductions et crédits d'impôt, et année de naissance

- **Date :** 2026-12-02
- **Statut :** Proposé. Les décisions ci-dessous attendent le propriétaire ; la maquette de la première livraison (année de naissance) les accompagne.

## Contexte

La phase 17 continue par le point 6 : les réductions et crédits d'impôt qu'un indépendant rencontre le plus, l'emploi d'un salarié à domicile, la garde des jeunes enfants et les dons. Aujourd'hui, le simulateur n'en connaît aucun : un foyer qui emploie une aide ménagère ou fait garder son enfant voit un impôt trop haut, et le comparateur sous-estime ce qui lui reste quel que soit le statut.

La garde ne vaut que pour un enfant de moins de 6 ans, et l'emploi à domicile est majoré pour un membre du foyer de plus de 65 ans : le simulateur doit connaître l'âge des personnes. La feuille de route le prévoyait en phase 15 (point 5, « Date de naissance ») ; le propriétaire a choisi le 2026-12-02 de le faire d'abord, comme première livraison de ce point.

La recherche est dans `documentation/recherche/reductions-et-credits-d-impot.md` : les règles de 2024 à 2026 et leurs sources (dont les brochures de l'impôt sur le revenu 2025 et 2026 et l'algorithme de l'avis d'impôt, lus le 2026-12-02), les cas calculés à la main, les pièges.

## Ce que dit la recherche, en bref

**L'âge** (code général des impôts, art. 196 et 196 bis ; service-public F2633 et F3085, lus le 2026-12-02) :

- la situation de famille s'apprécie au 1er janvier de l'année des revenus, mais un enfant né ou adopté pendant l'année compte pour l'année entière (« au 31 décembre », art. 196 bis) ;
- un enfant de moins de 18 ans est à charge : pour les revenus de 2025, celui « né en 2007 ou plus tard ». L'année de ses 18 ans, le foyer peut le garder à charge toute l'année ;
- un majeur célibataire peut demander son rattachement jusqu'à 21 ans, 25 ans s'il poursuit des études (pour les revenus de 2025 : né en 2004 ou après, 2000 ou après pour un étudiant), à tout âge s'il est invalide ;
- la garde : enfant de moins de 6 ans au 1er janvier (né en 2020 ou après pour 2026) ; la majoration de l'emploi à domicile : membre « âgé de plus de 65 ans au 31 décembre ».

Toutes ces conditions ne demandent que **l'année** de naissance.

**Les réductions et crédits** (mêmes règles de 2024 à 2026, sauf les dons à 75 %) :

- **Emploi à domicile** (art. 199 sexdecies) : crédit de 50 % des dépenses, dans la limite de 12 000 €, plus 1 500 € par enfant à charge et par membre de plus de 65 ans, 15 000 € au plus ; 15 000 € (18 000 €) la première année d'emploi direct ; 20 000 € en cas d'invalidité. Les aides reçues (CMG, APA, PCH, aides de l'employeur) se déduisent.
- **Garde hors du domicile** (art. 200 quater B) : crédit de 50 %, dans la limite de 3 500 € par enfant de moins de 6 ans, aides déduites, repas exclus.
- **Dons** (art. 200) : réduction de 66 % dans la limite de 20 % du revenu imposable au barème, l'excédent reporté sur cinq ans ; 75 % pour l'aide aux personnes en difficulté, jusqu'à 1 000 € en 2024, 2 000 € en 2026 (2025 : 1 000 € jusqu'au 13 octobre, puis 2 000 €).
- **Calcul** : barème, plafonnement du quotient familial, décote, puis les réductions (sur l'impôt au barème seulement), le prélèvement de 12,8 % des dividendes, les crédits (restituables), le seuil de 61 € et celui de 8 € ; le plafonnement global des avantages fiscaux (10 000 €) couvre l'emploi à domicile et la garde, pas les dons.
- **Contribution différentielle sur les hauts revenus** : les crédits de l'emploi à domicile et de la garde la font monter d'autant ; les dons y sont réintégrés à partir des revenus de 2026.
- Rien dans le projet de loi de finances pour 2027.

## Décisions du propriétaire

À prendre. Chaque point porte une recommandation.

### A. L'année de naissance (première livraison)

1. **Une année, pas une date.** Recommandé : un champ facultatif « Année de naissance » sur la fiche de chaque personne. Toutes les règles fiscales n'en demandent pas plus, et le simulateur garde moins de données personnelles. Variante écartée : la date complète, prévue par la feuille de route.
2. **Un enfant pas encore né** (année de naissance après l'année simulée) : il n'est pas dans le foyer cette année-là, ni pour ses parts ni pour le reste ; la carte du foyer le dit. Né pendant l'année : compté pour l'année entière.
Les âges se lisent « dans l'année » (année simulée moins année de naissance) : l'âge au 1er janvier, que demande la loi, est le même ou un de moins, et les seuils ci-dessous en tiennent compte (pour les revenus de 2025, service-public dit « né en 2007 ou plus tard » pour un mineur, 2004 pour un majeur rattaché, 2000 pour un étudiant).

3. **Jusqu'à l'année des 18 ans** : à charge toute l'année, sans proposer l'imposition séparée à partir de la majorité (dite dans les limites).
4. **De 19 à 21 ans dans l'année** : rattaché, comme aujourd'hui, la carte du foyer disant « rattaché sur sa demande ». La déclaration séparée avec pension alimentaire reste pour la phase 15 (« Enfant qui a des revenus »).
5. **De 22 à 25 ans dans l'année** : rattaché seulement avec une case « Poursuit des études » de sa fiche, affichée quand l'âge la rend utile. Sans elle, ou à 26 ans et plus, il déclare seul : il forme son propre foyer, et la carte de ses parents le dit (« Sacha, 26 ans dans l'année : n'est plus rattachable, déclare seul »).
6. **Invalidité** (rattachement à tout âge, majorations) : pas modélisée dans cette livraison, dite dans les limites.
7. **Sans année de naissance** : rien ne change. Un enfant relié reste rattaché à tout âge, comme aujourd'hui ; aucun avertissement tant qu'aucun dispositif n'en a besoin (la garde le demandera, voir B).

### B. Les réductions et crédits (seconde livraison, puis troisième)

1. **Saisie** : des types de flux sur la personne, mois par mois, au reste à charge (après les aides) : « Emploi à domicile », « Frais de garde (enfant de moins de 6 ans) », « Don (66 %) », « Don (75 %, personnes en difficulté) ». Les dons aux partis politiques vont en « Don (66 %) ». Variante écartée : des réglages annuels du foyer.
2. **Frais de garde sur l'enfant** (la personne reliée par « Enfant ») : le plafond est par enfant et l'âge est le sien ; sur un adulte ou un enfant trop âgé, un avertissement.
3. **Emploi à domicile** : une case « première année d'emploi direct » ; l'invalidité et les sous-plafonds (jardinage, bricolage, assistance informatique) non modélisés, rappelés dans l'aide.
4. **Résidence alternée** (moitié des plafonds) : plafonds entiers en attendant la phase 15, dit dans les limites.
5. **Avance de janvier et avance immédiate** : non modélisées. Le crédit est compté l'année des dépenses ; l'aide dit quand il est versé.
6. **Report des dons** : l'excédent sur la limite de 20 % se reporte dans la session sur cinq ans, les plus anciens d'abord, par le même chemin que les déficits fonciers ; pas de champ pour les reports d'avant la session tant que le besoin n'apparaît pas.
7. **Les deux plafonds de 2025 des dons à 75 %** : selon le mois de la grille (janvier à septembre au plafond de 1 000 €, octobre à décembre au plafond de 2 000 €). Les taux de 75 % ponctuels (patrimoine religieux, Mayotte, Chambord) ne sont pas modélisés : ces dons se saisissent en « Don (66 %) », ce qui sous-estime la réduction, et l'aide le dit.
8. **Seuils de 61 € et de 8 €** : modélisés.
9. **Dividendes** : les réductions s'imputent sur l'impôt au barème seulement, avant le prélèvement de 12,8 % ; la limite de 20 % des dons se calcule sur le revenu au barème de chaque option, et le choix entre barème et prélèvement forfaitaire compte les réductions et crédits. Un avertissement quand une réduction est perdue alors que le barème l'aurait gardée.
10. **Plafonnement global** (10 000 €) : modélisé, avec une ligne sur la carte du foyer quand il joue.
11. **Résultat du foyer** : l'impôt sur le revenu reste positif ou nul ; de nouveaux champs donnent les réductions, les crédits et ce qui est restitué, que le net compte comme un encaissement.
12. **Contribution différentielle** : calculée sur l'impôt après réductions et crédits, dons réintégrés à partir de 2026 ; le bloc « Hauts revenus » le dit quand un crédit est repris.
13. **Livraison en trois temps** : l'année de naissance (A) ; l'emploi à domicile, les dons et le calcul (imputation, seuils, plafonnement global, dividendes, contribution différentielle) ; la garde des jeunes enfants.

## Décision proposée

### Le format de fichier

Pas de nouveau numéro (ADR 005) : des champs facultatifs sur la personne (`anneeDeNaissance`, `poursuitDesEtudes`), puis de nouveaux types de flux, qu'une version précédente écarte en le disant.

### L'année de naissance (A)

`foyers.ts` reçoit l'année simulée : avant de rattacher un enfant, il lit son âge au 1er janvier (année simulée moins année de naissance). Un enfant pas encore né n'entre dans aucun foyer ; un majeur qui n'est plus rattachable devient déclarant de son propre foyer, et le foyer de ses parents porte une information. Le moteur n'a rien d'autre à changer : les parts suivent les enfants rattachés.

Où cela se voit, selon la maquette : la fiche de la personne (le champ, la case des études), la carte du foyer (qui est rattaché et pourquoi), les exports (l'année de naissance des personnes), les outils des IA (`decrire_simulation`, `proposer_reglages`, l'explication du foyer).

### Les réductions et crédits (B)

Un module `reductions-et-credits.ts`, qui ne connaît que des montants ; les règles de chaque année dans un bloc `IR.reductionsEtCredits` avec leurs sources ; `impot-du-foyer.ts` les applique dans l'ordre de l'avis d'impôt. Une maquette propre à cette livraison viendra avant son code.

## Ce qui n'est pas modélisé

L'invalidité (rattachement, plafond de 20 000 €, demi-parts), la résidence alternée, l'imposition séparée l'année des 18 ans, la déclaration séparée d'un majeur avec pension alimentaire, les autres réductions et crédits (frais de scolarité, EHPAD, cotisations syndicales, investissements locatifs et dans les PME, Malraux…), les taux de 75 % ponctuels, l'imputation d'une réduction sur le versement libératoire, l'avance de janvier.

## Vérification prévue

L'année de naissance : tests de `foyers.ts` (enfant pas encore né, né dans l'année, 17, 18, 20, 21 ans, étudiant de 24 ans, 25 ans), un cas de référence sur plusieurs années où un enfant naît puis où un autre quitte le foyer, et le test de caractérisation : aucun montant ne change sans année de naissance. Les réductions et crédits : les cas de la recherche en tests du module et en cas de référence 2026.

## Conséquences

- Une session de plusieurs années suit enfin la vie de la famille : une naissance ajoute ses parts l'année venue, un enfant qui grandit quitte le foyer.
- Saisir une année de naissance peut changer les parts d'un foyer ; la carte du foyer dit toujours pourquoi un enfant est, ou n'est plus, rattaché.
- Le point 5 de la phase 15 (« Date de naissance ») est fait par cette première livraison, sous la forme d'une année.
