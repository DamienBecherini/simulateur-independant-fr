# ADR-023: Pensions de retraite et leur abattement de 10 %

- **Date :** 2026-12-01
- **Statut :** Proposé. Décisions et maquette à valider par le propriétaire.

## Contexte

La phase 17 de la feuille de route continue par le point 4 : l'abattement de 10 % propre aux pensions, pour le cumul emploi-retraite. Un retraité qui crée une micro-entreprise, ou qui garde une société, saisit aujourd'hui sa pension en « Autre revenu imposable » : elle est ajoutée telle quelle au barème. Son impôt est donc trop haut d'environ 10 % de sa pension fois son taux marginal (2 400 € d'abattement manquant sur 24 000 € de pension, soit 720 € d'impôt à 30 %), et son revenu fiscal de référence aussi, qui décide du versement libératoire et des contributions sur les hauts revenus.

La recherche est dans `documentation/recherche/pensions-de-retraite.md` : les règles et leurs sources (lues le 2026-12-01), les cas calculés à la main, les pièges.

## Ce que dit la recherche, en bref

- **L'abattement** : 10 % du total des pensions, retraites et rentes du foyer, pensions d'invalidité et pensions alimentaires reçues comprises. Au moins 450 € (revenus 2024) ou 454 € (revenus 2025) **par titulaire**, sans dépasser sa pension ; au plus 4 399 € ou 4 439 € **pour le foyer**. Il est distinct de la déduction de 10 % des salaires.
- **Le montant connu** : le net imposable, prérempli sur la déclaration et écrit sur le relevé annuel de la caisse. Il est un peu plus haut que ce qui arrive sur le compte (CSG non déductible, CRDS et CASA, au plus 3,2 % du brut).
- **Revenus 2026** : la loi de finances pour 2027 n'est pas votée. Son projet relève le minimum et le plafond de 2,1 % (article 2) et ajoute un sous-plafond de 3 000 € pour les seules pensions de retraite (article 3), sans toucher aux pensions alimentaires et d'invalidité.

## Décisions du propriétaire

Recommandations à valider.

1. **Saisie.** Recommandé : un type de flux « Pension de retraite » sur la personne, mois par mois comme un salaire, au montant net imposable (celui de la déclaration ou du relevé de la caisse). Le flux suit le reste de la grille : une pension qui commence en cours d'année se saisit à partir de son premier mois.
2. **Les autres pensions.** Les pensions d'invalidité et les pensions alimentaires reçues ont le même abattement et partagent le même plafond. Recommandé : un second type, « Autre pension (invalidité, pension alimentaire reçue) », traité de la même façon. Deux types dès maintenant, parce que le sous-plafond du projet de loi de finances pour 2027 ne viserait que les pensions de retraite : s'il est voté, seul le calcul change, sans migration des fichiers. Variante écartée : un seul type « Pension », qu'il faudrait scinder plus tard.
3. **Le net encaissé.** Recommandé : la pension compte dans le total encaissé et le net du foyer à son montant net imposable, comme le fait aujourd'hui « Autre revenu imposable » ; une hypothèse le dit sur la carte (« le versement réel est un peu plus bas : CSG non déductible, CRDS et CASA »). Variante écartée : demander aussi le net versé, une saisie de plus pour quelques centaines d'euros sans effet sur l'impôt.
4. **Revenus 2026.** Recommandé : la convention de l'ADR 007, minimum et plafond de 2025 repris (454 € et 4 439 €) jusqu'au vote de la loi de finances pour 2027. La description des règles de 2026 cite le projet (relèvement de 2,1 %, sous-plafond de 3 000 €), et la ligne est ajoutée au suivi des règles de 2027 (`documentation/recherche/regles-2027.md`).
5. **Affichage.** Recommandé : selon la maquette. Sur la carte de la personne, la ligne « Pensions de retraite » (ou « Autres pensions ») et la ligne « Abattement de 10 % sur les pensions », avec une précision quand le minimum ou le plafond joue. Quand le plafond du foyer s'applique, il est réparti entre les membres au prorata de leur abattement avant plafond : sans effet sur l'impôt, pour l'affichage seulement, et la précision le dit (« plafond de 4 439 € pour le foyer, partagé »).
6. **« Autre revenu imposable ».** Recommandé : inchangé, sans migration, puisque sa nature est inconnue ; son aide à la saisie dit d'utiliser les types de pension pour une pension. Le libellé de l'hypothèse « Autres revenus » dans les limites du modèle est relu.

## Décision proposée

### Les règles

Un bloc `IR.abattementPensions` dans les règles de chaque année, sur le modèle de `IR.abattementSalaires` : `taux` (0,1), `minimum` (par titulaire), `maximum` (pour le foyer), avec sa description et sa source. 2024 : 450 € et 4 399 € ; 2025 : 454 € et 4 439 € ; 2026 : ceux de 2025 (décision 4). Les années après 2026 reprennent ceux de 2026.

### Le calcul, dans `impot-du-foyer.ts`

Dans `revenusDuFoyer`, pour chaque membre du foyer (enfants rattachés compris) :

1. ses pensions de l'année, les deux types additionnés ;
2. son abattement avant plafond : 10 % de ses pensions, au moins le minimum, sans dépasser ses pensions ;
3. pour le foyer, la somme ramenée au plafond ; la part de chacun au prorata (décision 5).

Les pensions moins l'abattement s'ajoutent à la base du barème. Le revenu fiscal de référence, la CEHR, la CDHR, l'option des dividendes et l'impôt économisé par le PER suivent d'eux-mêmes. Les pensions ne sont pas des revenus professionnels : elles n'ouvrent aucun plafond d'épargne retraite.

### Le format de fichier

Pas de nouveau numéro (ADR 005) : deux nouveaux types de flux, qu'une version précédente écarte au chargement en le disant, comme le versement PER (ADR 021).

### Où cela se voit

Selon la maquette : la saisie des flux (deux types dans la liste de la personne), la carte de la personne, la carte du foyer (hypothèse), les exports CSV et Markdown (deux lignes par personne), les outils des IA (types de flux, `simuler`, `expliquer_resultat`, `regles_de_l_annee`). Le comparateur, l'optimiseur, le calcul à l'envers et « Sur toutes les années » en tiennent compte d'eux-mêmes : la pension est la même dans toutes les colonnes, elle change le taux marginal de l'activité comparée.

### Ce qui n'est pas modélisé

Les prestations de retraite en capital (taux forfaitaire de 7,5 % ou part d'un retrait de PER sans abattement), les rentes viagères à titre onéreux, la CSG sur les pensions et son taux selon le revenu fiscal de référence, le quotient des arriérés de pension, les règles du cumul emploi-retraite (plafonds de revenus, droits nouveaux). Le sous-plafond du projet de loi de finances pour 2027 tant qu'il n'est pas voté.

## Vérification prévue

- Les cas calculés à la main de la recherche, en tests du calcul : retraité seul, minimum, pension sous le minimum, couple au plafond, minimum et plafond ensemble, retraité aussi salarié, règles 2024.
- Un cas de référence : un retraité en micro-entreprise BNC au versement libératoire, son revenu fiscal de référence compris.
- Le test de caractérisation : aucun montant ne change sans pension saisie.

## Conséquences

- L'impôt des retraités en cumul emploi-retraite baisse, s'ils ressaisissent leur pension avec le nouveau type ; une pension laissée en « Autre revenu imposable » garde l'ancien calcul.
- Le vote de la loi de finances pour 2027 demandera, pour 2026, le relèvement du minimum et du plafond, et peut-être le sous-plafond des pensions de retraite : la séparation des deux types le permet sans migration.
