# ADR-022: Hauts revenus (CEHR, CDHR) et prélèvements sociaux par catégorie

- **Date :** 2026-11-30
- **Statut :** Accepté (2026-11-30). Le propriétaire a retenu les sept recommandations et validé la maquette ; point 2 livré et point 3 marqué fait pour les dividendes le même jour (voir « Réalisation »).

## Contexte

La phase 17 de la feuille de route continue après le PER (point 1, ADR 021) par :

- **le point 2, les hauts revenus** : la contribution exceptionnelle sur les hauts revenus (CEHR, article 223 sexies du CGI) et la contribution différentielle (CDHR, article 224, imposition minimale de 20 %) ;
- **le point 3, les prélèvements sociaux par catégorie** de revenu, et la CSG déductible.

Le simulateur ne connaît aujourd'hui ni l'une ni l'autre contribution. Un dirigeant de SASU qui distribue ses réserves en une fois, ou un couple qui se verse 600 000 € de dividendes, voit un net trop haut, et « Sur toutes les années » ne voit pas ce que le lissage des dividendes évite. Les deux contributions jouent aussi sur le choix entre prélèvement forfaitaire et barème pour les dividendes, et sur ce que rapporte un versement de PER.

La recherche est dans `documentation/recherche/hauts-revenus-et-prelevements-sociaux.md` : les règles et leurs sources (relues le 2026-11-30), les cas calculés à la main, les pièges et les incertitudes.

## Ce que dit la recherche, en bref

- **CEHR** : revenus 2024, 2025 et 2026. 3 % puis 4 % du revenu fiscal de référence (RFR) au-delà de 250 000 € et de 500 000 € (personne seule), de 500 000 € et de 1 000 000 € (couple). Un lissage s'applique quand le RFR fait un bond par rapport aux deux années précédentes.
- **CDHR** : revenus 2025 et suivants, sans terme fixe depuis la loi de finances pour 2026. Au-delà de 250 000 € (personne seule) ou 500 000 € (couple) de revenu de référence, l'impôt sur le revenu et la CEHR doivent atteindre 20 % de ce revenu, après une décote d'entrée et des majorations (12 500 € pour un couple, 1 500 € par personne à charge) ; sinon la différence est due, avec un acompte de 95 % en décembre.
- **Prélèvements sociaux** : les taux du simulateur pour les dividendes sont justes (17,2 % pour ceux versés en 2024 et 2025, 18,6 % depuis 2026 ; CSG déductible de 6,8 points). Les autres catégories ont d'autres taux et d'autres dates (revenus fonciers toujours à 17,2 % ; revenus du patrimoine à 18,6 % dès 2025), mais le simulateur n'a encore aucun de ces revenus.

## Décisions du propriétaire

Les sept recommandations ci-dessous ont été retenues telles quelles le 2026-11-30.

1. **Lissage de la CEHR.** Recommandé : le calculer quand les deux années précédentes sont dans la session (leur RFR est connu, comme le RFR N-2 du versement libératoire). Sans elles, la CEHR est calculée sans lissage, et la carte le dit quand le foyer dépasse le seuil.
2. **Option pour le barème des dividendes.** Recommandé : la choisir sur le total de l'impôt sur le revenu, de la CEHR et de la CDHR, plus seulement sur l'impôt sur le revenu. Le barème retire de l'assiette de la CDHR l'abattement de 40 %, le prélèvement forfaitaire non.
3. **Revenus exceptionnels de la CDHR** (retenus pour le quart, à la demande, sous condition sur les trois années précédentes). Recommandé : pas modélisés ; une hypothèse le dit sur la carte quand une CDHR est due. Relu le 2026-11-30 (BOI-IR-CDHR-20 § 20 à 70 et 150) : des dividendes peuvent être exceptionnels quand ils ne reviennent pas chaque année, une distribution unique de réserves par exemple, et qu'ils dépassent la moyenne des revenus nets des trois années précédentes. Ils comptent alors pour le quart de leur montant avant l'abattement de 40 %, et l'impôt et la CEHR qui s'y rapportent aussi. Le revenu d'une activité habituelle, même très variable, ne l'est jamais. Le cas compte pour ce simulateur, qui compare justement des distributions : c'est une suite possible, qui demanderait de marquer une distribution comme exceptionnelle.
4. **Versement libératoire de la micro-entreprise dans l'impôt comparé de la CDHR** : le texte ne le dit pas. Recommandé : le compter, puisque c'est de l'impôt sur le revenu payé à taux proportionnel, comme le prélèvement forfaitaire ; l'hypothèse est dite. (Le cas est rare : le versement libératoire suppose un RFR N-2 modeste.) Relu le 2026-11-30 : l'article 151-0 parle d'un « versement libératoire de l'impôt sur le revenu », ce qui appuie ce choix. Le BOFiP (BOI-IR-CDHR-10 § 250 et 340) ne le cite ni dans l'impôt sur le revenu ni dans les prélèvements libératoires comptés en plus, qui sont ceux de l'assurance-vie, des placements à revenu fixe et des retraites en capital. L'article 1417, IV, 1°, c nomme pourtant ces revenus à côté des prélèvements. Le point reste une interprétation.
5. **Impôt économisé par le PER** : recommandé de le mesurer sur le total (impôt sur le revenu, CEHR et CDHR). Au-dessus du seuil, la CDHR reprend une partie de l'économie, et la carte doit le montrer.
6. **Point 3** : recommandé de **ne pas** créer maintenant des taux par catégorie sans revenu pour s'en servir. Les dividendes gardent leur règle ; les catégories (patrimoine, placements, foncier) et la CSG déductible l'année suivante arriveront avec les revenus fonciers (point 5) et les placements (point 7). Le point 3 est marqué fait pour les dividendes, avec un test qui fige leurs taux et ceux de la CSG déductible.
7. **Affichage** : voir la maquette (à valider).

## Décision proposée

### Les règles

Un bloc `hautsRevenus` dans les règles de chaque année :

- `contributionExceptionnelle` : les tranches pour une personne seule et pour un couple (taux et seuils), le coefficient du bond (1,5) et la règle du lissage ; identique de 2024 à 2026 ;
- `contributionDifferentielle` : `null` en 2024 ; en 2025 et 2026, le taux minimal (20 %), les seuils, la fin de la décote (330 000 € et 660 000 €) et son taux (82,5 %), les majorations (12 500 € et 1 500 €) et la part de l'acompte (95 %).

Chaque valeur porte sa source. Les années après 2026 reprennent celles de 2026, comme le reste des règles.

### Le calcul, dans `impot-du-foyer.ts`

Après l'impôt sur le revenu du foyer :

1. **CEHR** sur le RFR déjà calculé, avec le barème « couple » pour un foyer de deux déclarants. Lissage selon la décision 1.
2. **CDHR**, si les règles de l'année en ont une :
   - revenu de référence : le RFR, moins l'abattement de 40 % des dividendes imposés au barème, moins les bénéfices exonérés en zone ;
   - impôt comparé : l'impôt sur le revenu (barème et part de 12,8 % du prélèvement forfaitaire, versement libératoire selon la décision 4) plus la CEHR sans lissage, diminuée à partir de 2026 « de la part de son montant se rapportant » aux éléments retirés du revenu de référence (article 224, IV, B, 2°, relu sur Légifrance le 2026-11-30). Ces éléments sont ceux du II, 1° à 7° : l'abattement de 40 % des dividendes au barème en fait partie, pas seulement les bénéfices exonérés en zone, comme le disait la première version de cette ADR. La part retirée est celle de ces éléments dans le revenu fiscal de référence : l'exemple du BOFiP (BOI-IR-CDHR-10 § 380, relu le 2026-11-30) calcule 9 000 − 9 000 × 60 000 / 800 000 = 8 325 €. La CEHR retenue vaut donc la CEHR fois le revenu de référence sur le revenu fiscal de référence, et un test refait cet exemple ;
   - majorations : 12 500 € pour deux déclarants, 1 500 € par enfant rattaché.
3. **Option des dividendes** selon la décision 2 : les deux options sont calculées en entier.
4. Le résultat du foyer gagne `contributionExceptionnelle` et `contributionDifferentielle`, avec leur détail (assiette, lissage, acompte). Les deux viennent en moins du net et s'ajoutent aux prélèvements.

Aucune saisie nouvelle : le format de fichier ne change pas.

### Où cela se voit

Selon la maquette : la carte du foyer, le bilan de l'année, le détail du comparateur, les exports CSV et Markdown, les outils des IA (`simuler`, `expliquer_resultat`, `regles_de_l_annee`). Le comparateur, l'optimiseur, le calcul à l'envers et « Sur toutes les années » en tiennent compte d'eux-mêmes, puisqu'ils comparent le net du foyer.

### Ce qui n'est pas modélisé

Les revenus exceptionnels de la CDHR et le quotient de l'impôt sur le revenu ; les réductions et crédits d'impôt (point 6) ; les changements de situation de famille en cours d'année ; les revenus que le simulateur ne connaît pas (plus-values, brevets, revenus étrangers). L'acompte de la CDHR est dit, pas déduit d'une année sur l'autre.

## Vérification prévue

- Les cas calculés à la main de la recherche, en cas de référence : CEHR d'une personne seule et d'un couple, lissage, CDHR avec et sans décote, couple sous le minimum.
- Un cas où le barème des dividendes l'emporte grâce à la CDHR, et un cas où le PER économise moins à cause d'elle.
- Le test de caractérisation : aucun montant ne change sous 250 000 € de RFR. La session maximale gagne un foyer au-dessus du seuil.

## Conséquences

- Les nets des foyers à hauts revenus baissent ; « Sur toutes les années » peut désigner une autre stratégie de distribution.
- `impot-du-foyer.ts` grossit : les deux contributions vivent dans un module à part (`hauts-revenus.ts`), qui ne connaît ni la grille ni les activités.

## Réalisation (2026-11-30)

- **Règles :** bloc `hautsRevenus` dans les règles 2024 à 2026. La forme des fichiers devant rester la même, la contribution différentielle de 2024 porte `enVigueur: false` au lieu de `null`. `contributionExceptionnelleAuProrata` vaut `true` à partir de 2026.
- **Calcul :** `hauts-revenus.ts` (barème, lissage, contribution différentielle) ; `impot-du-foyer.ts` calcule chaque option des dividendes en entier (impôt, revenu fiscal de référence, contributions) et garde le total le plus bas. Le lissage lit le revenu fiscal de référence des deux années précédentes du foyer (`rfrN1` rejoint `rfrN2` dans le contexte de l'année). Les relations, donc les foyers, sont les mêmes toutes les années d'une session : le revenu du premier déclarant suffit.
- **Résultats :** `contributionExceptionnelle`, `contributionDifferentielle` et le détail `hautsRevenus` sur le foyer ; les deux au bilan ; `contributionsHautsRevenus` sur chaque colonne du comparateur, chaque point de l'optimiseur et la répartition saisie ; `contributionDifferentielleEnPlus` dans l'épargne retraite du foyer.
- **Textes :** `hauts-revenus-en-clair.ts`, partagé par la carte du foyer et `expliquer_resultat`.
- **Vérification :** les cas de la recherche (`hauts-revenus.test.ts`, `references/hauts-revenus.reference.test.ts`), dont un couple avec quatre enfants pour qui le barème l'emporte grâce à la contribution différentielle, et un versement PER entièrement repris par elle. Caractérisation : seuls des champs à zéro s'ajoutent sous le seuil ; la session maximale gagne un foyer au-dessus (Dan et Chloé).
- **Point 3 :** un test des règles fige les taux des dividendes et la CSG déductible (décision 6).
