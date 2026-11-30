# Hauts revenus et prélèvements sociaux par catégorie (phase 17, points 2 et 3)

Recherche du 2026-11-30, pour l'[ADR 022](../adr/022-hauts-revenus-et-prelevements-sociaux.md). Les règles viennent des textes et de la doctrine officiels. Les pages du BOFiP et les brochures d'impots.gouv.fr ont été lues en entier ; celles de Légifrance l'ont été à travers un outil qui en résume le contenu : leurs numéros d'articles et d'alinéas sont rapportés, pas leur lettre exacte. Chaque règle porte sa source, et ce qui reste incertain est dit à la fin de chaque partie.

## 1. Contribution exceptionnelle sur les hauts revenus (CEHR)

Article 223 sexies du CGI ; BOI-IR-CHR (11/07/2017).

**En vigueur** pour les revenus 2024, 2025 et 2026 : elle s'applique depuis les revenus 2011, jusqu'à l'imposition des revenus de l'année où le déficit public est nul (loi n° 2011-1977, art. 2, III-A). Ni la loi de finances pour 2025 ni celle pour 2026 ne l'ont modifiée.

**Barème** (art. 223 sexies, I-1 ; BOI-IR-CHR § 1 et 110). Seuils non indexés, les mêmes pour les trois années :

| Fraction du revenu de référence | Personne seule | Couple soumis à imposition commune |
|---|---|---|
| 0 % | jusqu'à 250 000 € | jusqu'à 500 000 € |
| 3 % | de 250 000 à 500 000 € | de 500 000 à 1 000 000 € |
| 4 % | au-delà de 500 000 € | au-delà de 1 000 000 € |

Arrondi à l'euro le plus proche. Les charges de famille ne jouent aucun rôle.

**Assiette** (§ 40 à 60) : le revenu fiscal de référence (article 1417, IV, 1°), **sans les règles de quotient** de l'article 163-0 A : un revenu exceptionnel compte pour son montant entier. Le RFR rajoute au revenu imposable, entre autres, les versements de PER déduits (a), l'abattement de 40 % sur les dividendes au barème (a bis), les bénéfices exonérés en zone (b), les revenus au prélèvement forfaitaire et ceux des micro-entrepreneurs au versement libératoire après abattement (c).

**Lissage** (art. 223 sexies, II-1 ; § 130 à 230). Trois conditions :

1. le RFR de l'année est au moins égal à 1,5 fois la moyenne des RFR des deux années précédentes ;
2. chacun de ces deux RFR est inférieur ou égal au seuil (250 000 € ou 500 000 €) ;
3. le foyer a été imposable en France, pour plus de la moitié de ses revenus, ces deux années.

Alors, avec M la moyenne des deux RFR précédents : base = M + (RFR − M) / 2, et CEHR = 2 × barème(base). Exemple officiel (§ 230) : personne seule, RFR de 400 000 € (60 000 € et 40 000 € les deux années d'avant) : base de 225 000 €, CEHR nulle au lieu de 4 500 €.

**Situation de famille** (§ 70 à 100) : celle de l'impôt sur le revenu. Un changement de situation pendant l'une des trois années rend le lissage plus complexe (RFR reconstitués, § 250 et 260).

**Paiement** : avec l'impôt sur le revenu, sans acompte (§ 320).

## 2. Contribution différentielle sur les hauts revenus (CDHR)

Article 224 du CGI, créé par l'article 10 de la loi n° 2025-127 du 14 février 2025 (LF 2025) ; BOI-IR-CDHR-10, -20 et -30 (30/06/2026).

**Années** : revenus 2025 et suivants. La loi n° 2026-103 du 19 février 2026 (LF 2026, art. 2) l'a prolongée jusqu'à l'imposition des revenus de l'année où le déficit du budget général de l'État passe sous 3 % du PIB : il n'y a plus de terme fixe. Rien pour les revenus 2024. Le projet de loi de finances pour 2027 (texte initial) ne modifie pas l'article 224.

**Seuils** (art. 224, I ; BOI-IR-CDHR-10 § 80) : revenu de référence au-delà de 250 000 € pour une personne seule, de 500 000 € pour un couple soumis à imposition commune.

**Formule** (art. 224, III et V ; § 240) :

CDHR = max(0, [20 % × RREF − décote] − [IR1 + CEHR1 + PREL1 + 1 500 € × personnes à charge + 12 500 € pour un couple])

**Décote d'entrée** (art. 224, V ; § 370) : quand RREF ne dépasse pas 330 000 € (personne seule) ou 660 000 € (couple), le premier terme vaut 82,5 % × (RREF − 250 000 € ou 500 000 €). Il rejoint 20 % × RREF à 330 000 € (66 000 € dans les deux cas).

**Assiette RREF** (art. 224, II ; § 90 à 190) : le RFR sans les règles de quotient, diminué notamment :

- de l'abattement de 40 % sur les dividendes au barème, que le RFR avait rajouté (les abattements pour durée de détention, eux, restent) ;
- des bénéfices exonérés en zone ;
- de revenus que le simulateur ne connaît pas (impatriés, brevets, revenus conventionnels, plus-values en report).

Un revenu exceptionnel (non recueilli chaque année et supérieur à la moyenne des revenus des trois années précédentes) peut, à la demande du contribuable, n'être retenu que pour le quart, avec l'impôt qui s'y rapporte (BOI-IR-CDHR-20).

**IR1** (art. 224, IV-A ; § 250 à 320) : l'impôt sur le revenu au barème plus l'impôt à taux proportionnel (prélèvement forfaitaire unique de 12,8 %, plus-values immobilières), avant prélèvement à la source, augmenté de certaines réductions et certains crédits d'impôt (investissements, dons à partir de 2026). Les crédits pour emploi à domicile et pour frais de garde, eux, restent déduits.

**CEHR1** (art. 224, IV-B ; § 330) : la CEHR **sans lissage**. À partir des revenus 2026, elle est réduite au prorata des éléments exclus de l'assiette RREF.

**PREL1** (§ 340) : certains prélèvements libératoires (assurance-vie, placements à revenu fixe, pensions en capital). Les prélèvements sociaux ne comptent jamais.

**Personnes à charge** : celles des articles 196, 196 A bis et 196 B. Couple marié ou pacsé déclarant à part l'année du mariage : deux personnes seules, sans les 12 500 €.

**Acompte** (LF 2025, art. 10, III et III bis ; BOI-IR-CDHR-30 § 40 à 120) : 95 % de la CDHR estimée, à payer du 1er au 15 décembre de l'année des revenus ; majoration de 20 % sur l'écart si l'acompte est trop faible. La CDHR n'entre pas dans le prélèvement à la source.

## 3. Prélèvements sociaux sur les revenus du capital, par catégorie

Article L136-8 du code de la sécurité sociale, modifié par l'article 12 de la loi n° 2025-1403 du 30 décembre 2025 (LFSS 2026) ; brochure pratique IR 2026, « Nouveautés » p. 45 et aide-mémoire p. 61-62.

**Taux** : CRDS 0,5 % et prélèvement de solidarité 7,5 %, inchangés. La CSG passe de 9,2 % à 10,6 % sur les revenus du patrimoine (L136-6) et les produits de placement (L136-7) : taux global de 17,2 % à 18,6 %. Restent à 9,2 % de CSG (17,2 %) : les revenus fonciers, les plus-values immobilières, l'assurance-vie et la capitalisation, l'épargne logement ouverte avant 2018, le PEP (L136-8, IV).

**Dates** (LFSS 2026, art. 12, II) :

- revenus du patrimoine (L136-6, recouvrés sur l'avis d'impôt) : à partir des **revenus 2025** ;
- produits de placement (L136-7, prélevés à la source, dont les dividendes) : pour ceux versés à partir du **1er janvier 2026**.

| Catégorie | Revenus 2024 | 2025 | 2026 |
|---|---|---|---|
| Dividendes (prélevés à la source), part d'une EURL soumise aux prélèvements comprise | 17,2 % | 17,2 % | 18,6 % |
| Intérêts à revenu fixe | 17,2 % | 17,2 % | 18,6 % |
| Plus-values mobilières, location meublée non professionnelle, rentes viagères (patrimoine) | 17,2 % | 18,6 % | 18,6 % |
| Revenus fonciers, plus-values immobilières, assurance-vie | 17,2 % | 17,2 % | 17,2 % |

**CSG déductible** (article 154 quinquies, II du CGI) : **6,8 points**, inchangés malgré la hausse : la part non déductible passe de 2,4 à 3,8 points. Seulement pour des revenus imposés au barème (rien au prélèvement forfaitaire). Elle se déduit l'année de son paiement : celle des produits de placement (prélevée à la source) se déduit des revenus de la même année ; celle des revenus du patrimoine (payée l'année suivante, sur l'avis d'impôt) se déduit des revenus de l'année suivante. Exemple de la brochure 2026 : CSG de 2025 sur 8 000 € de revenus fonciers de 2024, 544 € déduits des revenus de 2025.

**Prélèvement forfaitaire unique** : sa part d'impôt sur le revenu reste à 12,8 %. Avec les prélèvements sociaux, il fait 30 % pour les dividendes et intérêts versés en 2024 et 2025, 31,4 % pour ceux versés depuis le 1er janvier 2026.

**Dividendes d'une EURL à l'IS dont le gérant est travailleur indépendant** (article L136-3, II, 2° du code de la sécurité sociale, depuis le 28/02/2025 ; avant, L131-6) : la part qui dépasse 10 % du capital social, des primes d'émission et des comptes courants d'associés supporte les cotisations sociales des indépendants au lieu des prélèvements sociaux, et n'ouvre pas droit à la CSG déductible ; les deux parts sont imposées à l'impôt sur le revenu comme des dividendes. Une SASU n'est jamais concernée.

## 4. Ce que le simulateur fait déjà

- **Dividendes** : prélèvements sociaux de 17,2 %, 17,2 % et 18,6 % selon l'année (`dividendes.prelevementsSociaux` des règles 2024 à 2026) ; CSG déductible de 6,8 % au barème, l'année même ; la part d'une EURL au-delà de 10 % du capital n'y est pas soumise (`dividendesSoumisPS`). Ces taux sont ceux de la recherche : aucun montant ne change.
- **Revenu fiscal de référence** : déjà calculé selon l'article 1417, IV, 1° pour le versement libératoire (abattement de 40 %, dividendes au prélèvement forfaitaire, PER déduit, bénéfices exonérés en zone, revenus au versement libératoire).
- **Aucun** revenu foncier, plus-value, intérêt ou rente : les catégories à 17,2 % ou à 18,6 % dès 2025 n'ont pas encore de flux (phase 17, points 5 et 7).

## 5. Cas calculés à la main (cas de référence des tests)

Sans revenu exceptionnel, sans réduction d'impôt. « Tout au prélèvement forfaitaire » : RFR = RREF, IR1 = 12,8 % du montant ; ces cas ne dépendent pas du barème.

**CEHR** (toutes années) :

| Cas | Calcul | CEHR |
|---|---|---|
| Personne seule, RFR 300 000 € | 3 % × 50 000 | 1 500 € |
| Personne seule, RFR 600 000 € | 3 % × 250 000 + 4 % × 100 000 | 11 500 € |
| Couple, RFR 600 000 € | 3 % × 100 000 | 3 000 € |
| Couple, RFR 1 200 000 € | 3 % × 500 000 + 4 % × 200 000 | 23 000 € |
| Personne seule, RFR 600 000 €, puis 100 000 € et 80 000 € les deux années d'avant (lissage) | M = 90 000 ; base = 90 000 + 255 000 = 345 000 ; 2 × 3 % × 95 000 | 5 700 € |
| Exemples officiels (BOI-IR-CHR § 120) | personne seule à 1 200 000 € ; couple à 1 200 010 € | 35 500 € ; 23 000 € |

**CDHR, tout au prélèvement forfaitaire** (2025 et 2026) :

| Cas | Calcul | CDHR | Acompte |
|---|---|---|---|
| Personne seule, 300 000 € | décote : 82,5 % × 50 000 = 41 250 ; IR 38 400 + CEHR 1 500 = 39 900 | 1 350 € | 1 283 € |
| Personne seule, 600 000 € | 120 000 − (76 800 + 11 500) | 31 700 € | 30 115 € |
| Couple sans enfant, 600 000 € | 82,5 % × 100 000 = 82 500 ; 76 800 + 3 000 + 12 500 = 92 300 | 0 € | — |
| Couple sans enfant, 1 000 000 € | 200 000 − (128 000 + 15 000 + 12 500) | 44 500 € | 42 275 € |

**Exemple officiel** (BOI-IR-CDHR-10 § 380, règles de 2026, barème de 2025) : couple avec un enfant, salaire de 100 000 €, revenus de brevets à 10 % de 60 000 €, revenus mobiliers de 200 000 € et plus-value de 450 000 € au prélèvement forfaitaire, 3 000 € de dons : RREF 740 000 €, IR1 94 601 €, CEHR1 8 325 €, majorations 14 000 €, CDHR 31 074 €. Le simulateur ne connaît ni les brevets, ni les plus-values, ni les dons : cet exemple sert à vérifier la formule, pas un calcul complet.

## 6. Pièges

1. **Trois assiettes** : le revenu imposable pour l'impôt sur le revenu, le RFR pour la CEHR, le RFR retraité pour la CDHR (la FAQ d'impots.gouv.fr le souligne).
2. **Dividendes au barème** : imposés sur 60 %, mais le RFR, donc la CEHR, compte les 100 % ; la CDHR, elle, retire les 40 %. L'option pour le barème peut donc changer la CDHR : le choix entre barème et prélèvement forfaitaire doit se faire sur le total (impôt sur le revenu, CEHR et CDHR).
3. **PER** : la déduction est rajoutée au RFR, donc ne réduit ni la CEHR ni l'assiette de la CDHR ; mais elle réduit l'impôt sur le revenu, donc IR1, ce qui **augmente** la CDHR. Au-dessus du seuil, un versement peut économiser moins qu'en apparence.
4. **Revenus au versement libératoire** : ils sont dans le RFR, donc dans les deux assiettes. Que le versement libératoire lui-même compte dans IR1 n'est pas écrit (voir § 7).
5. **CEHR dans la CDHR** : toujours sans lissage.
6. **Différences 2025 / 2026 de la CDHR** : dons rajoutés à IR1 et CEHR1 réduite au prorata des éléments exclus seulement à partir de 2026.
7. **Prélèvements sociaux 2025** : année hybride, 17,2 % pour les dividendes et intérêts, 18,6 % pour les revenus du patrimoine. Une seule valeur par année ne suffit plus dès qu'une seconde catégorie arrive.
8. **CSG déductible des revenus du patrimoine** : l'année suivante, pas l'année même.

## 7. Incertitudes

- **Non vérifié** : un enfant en résidence alternée compte-t-il 1 500 € ou 750 € ? (le simulateur ne connaît pas la résidence alternée) ; le barème de l'impôt sur le revenu des revenus 2026 (fixé par la LF 2027, non promulguée) ; le sort des amendements au projet de LF 2027 sur la CDHR.
- **Probable** : la formulation exacte de l'article 223 sexies sur les plus-values en report (sans effet ici).
- **Relu le 2026-11-30 sur Légifrance** (article 224 du CGI, version du 21/02/2026) : à partir des revenus 2026, la CEHR retenue « est minorée de la part de son montant se rapportant aux éléments mentionnés aux 1° à 7° du II » (IV, B, 2°), donc l'abattement de 40 % des dividendes au barème compris, et pas seulement les bénéfices exonérés. La même relecture confirme que la CEHR retenue est sans lissage (IV, B, 1°).
- **Relu le 2026-11-30 sur le BOFiP**, dans un navigateur (BOI-IR-CDHR-10, § 330 et 380) : la part retirée est celle des éléments exclus dans le revenu fiscal de référence (9 000 − 9 000 × 60 000 / 800 000 = 8 325 € dans l'exemple), soit la CEHR fois RREF / RFR. C'est ce que fait le simulateur, et un test refait l'exemple. En 2025, la CEHR retenue reste entière (BOI-IR-CDHR-20 § 200).
- **Versement libératoire dans IR1** : l'article 151-0 parle d'un « versement libératoire de l'impôt sur le revenu ». L'article 1417, IV, 1°, c nomme ses revenus à côté des prélèvements libératoires, mais le BOFiP ne compte en plus de l'impôt que les prélèvements de l'assurance-vie, des placements à revenu fixe et des retraites en capital (§ 340), et ne parle pas du versement libératoire. Le simulateur le compte dans IR1 (décision 4 de l'ADR) : c'est une interprétation, que la carte dit.
- **Revenus exceptionnels** (BOI-IR-CDHR-20) : des dividendes peuvent l'être quand ils ne reviennent pas chaque année (§ 30, 50) ; ils comptent alors pour le quart, avant l'abattement de 40 % (§ 150), avec le quart de l'impôt et de la CEHR qui s'y rapportent (§ 190, 200). Pas modélisé.

## 8. Sources

- BOFiP, lu en entier : [BOI-IR-CDHR-10 (30/06/2026)](https://bofip.impots.gouv.fr/bofip/15095-PGP.html/identifiant=BOI-IR-CDHR-10-20260630), [BOI-IR-CDHR-20](https://bofip.impots.gouv.fr/bofip/15108-PGP.html/identifiant=BOI-IR-CDHR-20-20260630), [BOI-IR-CDHR-30](https://bofip.impots.gouv.fr/bofip/15094-PGP.html/identifiant=BOI-IR-CDHR-30-20260630), [BOI-IR-CHR (11/07/2017)](https://bofip.impots.gouv.fr/bofip/7804-PGP.html/identifiant=BOI-IR-CHR-20170711).
- Légifrance : [article 223 sexies](https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000006069577/LEGISCTA000025049019/), [article 224 (21/02/2026)](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000053561826/2026-02-21), [LF 2025, article 10](https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000053561857/2026-02-21), [loi n° 2026-103 (LF 2026)](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000053508155), [article 1417](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000053544248/2026-01-01), [article L136-8 du CSS (2026)](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000053278668/2026-05-01), [article L136-8 (2024)](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000042683546/2024-06-01), [article L136-3](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000051284498), [article 154 quinquies](https://www.legifrance.gouv.fr/codes/id/LEGISCTA000006197369).
- impots.gouv.fr : [CDHR, actualité](https://www.impots.gouv.fr/actualite/contribution-differentielle-sur-les-hauts-revenus-cdhr), [guide](https://www.impots.gouv.fr/cdhr-guide), [FAQ](https://www.impots.gouv.fr/cdhr-faq), [brochure IR 2026, nouveautés](https://www.impots.gouv.fr/www2/fichiers/documentation/brochure/ir_2026/pdf_som/nouveautes.pdf), [brochure IR 2026](https://www.impots.gouv.fr/www2/fichiers/documentation/brochure/ir_2026/pdf_integral/Brochure-IR-2026.pdf), [brochure IR 2025](https://www.impots.gouv.fr/www2/fichiers/documentation/brochure/ir_2025/pdf_integral/Brochure-IR-2025.pdf), [les revenus mobiliers](https://www.impots.gouv.fr/particulier/les-revenus-mobiliers).
- service-public.gouv.fr : [actualité A18878 (CDHR, 15/04/2026)](https://www.service-public.gouv.fr/particuliers/actualites/A18878), [F2329 (prélèvements sociaux)](https://www.service-public.gouv.fr/particuliers/vosdroits/F2329), [F36065 (revenus du dirigeant)](https://entreprendre.service-public.gouv.fr/vosdroits/F36065).
