# Réductions et crédits d'impôt (phase 17, point 6)

Recherche du 2026-12-02, préalable à l'ADR du point 6. Sources officielles lues ce jour-là :

- service-public.gouv.fr : F12 (emploi d'un salarié à domicile), F8 (frais de garde hors du domicile), F426 (dons), F427 (dons aux partis politiques), F35936 (versement des réductions et crédits, avance de 60 %), F34328 (calcul de l'impôt) ; toutes « vérifiées le 15 avril 2026 », sauf F35936 (« 1er janvier 2026 »).
- Aides du simulateur officiel d'impots.gouv.fr, « Réductions et crédits » : revenus 2024 (SIM25 = https://simulateur-ir-ifi.impots.gouv.fr/calcul_impot/2025/aides/reductions.htm) et revenus 2025 (SIM26 = la même adresse avec `2026`).
- impots.gouv.fr, question « Quelle est la différence entre une réduction et un crédit d'impôt ? ».
- Légifrance, versions en vigueur au 2026-12-02 : CGI art. 197, 199 sexdecies, 200, 200 quater B, 200-0 A, 224 (et sa version au 30/01/2026).
- Projet de loi de finances pour 2027 (texte n° 3210, site de l'Assemblée nationale, comme pour les recherches des points 4 et 5), parcouru en entier.

- Avec l'accord du propriétaire, quatre PDF d'impots.gouv.fr, lus en texte le même jour (§ 12) : brochure pratique IR 2026, chapitres « Réductions et crédits d'impôt » (BR26, p. 237 à 256) et « Calcul de l'impôt » (BR26C, p. 369 à 382) ; brochure IR 2025, « Réductions et crédits d'impôt » (BR25, p. 227 à 246, revenus 2024) ; document « Avis d'impôt sur le revenu, détail du calcul de votre impôt » (ALGO, 2021, revenus 2020 : sa structure vaut toujours, ses montants non).

Le BOFiP a refusé l'accès (HTTP 403, BOI-IR-LIQ-20-20-30) : aucune page BOI-IR-RICI n'a été lue. Les pages de Légifrance et de l'Assemblée ont été lues à travers un outil qui en résume le contenu : les numéros d'articles, les montants et les courtes citations sont rapportés, pas la lettre complète. Les PDF ont été lus directement (texte extrait) ; leurs pages sont celles imprimées dans la brochure.

## 1. Emploi d'un salarié à domicile (CGI art. 199 sexdecies)

**Nature** : crédit d'impôt de **50 %** des dépenses retenues, pour tous les foyers (actifs ou non), **remboursable** : « S'il excède l'impôt dû, l'excédent est restitué » (art. 199 sexdecies, 4). Il s'impute « après imputation des réductions d'impôt mentionnées aux articles 199 quater F à 200 » (même 4).

**Plafonds des dépenses** (art. 199 sexdecies, 3 ; F12 ; SIM25 et SIM26 ; BR26 p. 238 et 239 ; BR25 p. 228 et 230 ; fiche de calcul BR26C p. 381) — les mêmes pour les revenus 2024, 2025 et 2026 (montants fixés par la loi, non indexés) :

| Cas | Plafond des dépenses | Crédit maximal |
|---|---|---|
| Cas général | 12 000 € | 6 000 € |
| Majoration | + 1 500 € par enfant à charge, par membre du foyer âgé de plus de 65 ans, par ascendant de plus de 65 ans (éligible à l'APA, case 7DL) ; 750 € par enfant en résidence alternée | — |
| Plafond majoré, maximum | 15 000 € | 7 500 € |
| Première année d'emploi direct (case 7DQ) | 15 000 €, majorable jusqu'à 18 000 € | 9 000 € |
| Invalidité (carte d'invalidité d'au moins 80 % ou CMI-invalidité, pension d'invalidité de 3e catégorie, enfant ouvrant droit au complément d'AEEH) | 20 000 €, sans majoration | 10 000 € |

- **Enfant à charge** : la loi dit « par enfant à charge au sens des articles 196 et 196 B » (mineurs à charge et majeurs rattachés) ; BR26 p. 238 : « par enfant à charge ou rattaché ». SIM25 et SIM26 écrivent « par enfant mineur compté à charge », mais ajoutent plus loin « par enfant rattaché » : le mot « mineur » de l'aide est trompeur, **majeurs rattachés compris**.
- **Âge de plus de 65 ans** : « par membre du foyer âgé de plus de 65 ans **au 31 décembre** ou à la date du décès » (BR26 p. 238, revenus 2025 ; BR25 p. 228, revenus 2024). Pour l'abattement des personnes âgées, la même brochure traduit « plus de 65 ans au 31.12.2025 » par « né avant le 1.1.1961 » (BR26C p. 369 et 379) : par la même lecture, pour les revenus de l'année N, un membre né en N − 65 ou avant. L'année de naissance suffit.
- **Sous-plafonds inclus dans le plafond** (code du travail, D7233-5 ; F12) : petit bricolage (interventions de 2 h au plus) 500 €, assistance informatique 3 000 €, petits travaux de jardinage 5 000 €.
- **Aides à déduire** (BR26 p. 239 et 240 ; F12 ; SIM26 : dépenses « après déduction éventuelle des allocations, aides ou indemnités ») : « le montant des aides versées par des organismes publics ou privés pour aider à financer des services à la personne éligibles est exclu de la base de calcul », notamment l'APA et la **prestation de compensation du handicap (PCH)**, le complément de libre choix du mode de garde (CMG) de la PAJE, l'aide de l'employeur ou du comité d'entreprise (CESU préfinancé) ; case 7DR, déduite de 7DB (fiche de calcul : « 50 % du montant 7DB − 7DR », BR26C p. 381). La loi exclut aussi les aides des articles L7233-4 et L7233-5 du code du travail.
- **Exclusions** (BR26 p. 240) : pas d'avantage si le salarié est membre du foyer fiscal ; les indemnités de licenciement versées au salarié n'ouvrent pas droit. Cumulable avec la garde hors du domicile (§ 2).
- **Dernières modifications** : loi n° 2026-103 du 19 février 2026 (LF 2026) ; loi n° 2026-492 du 12 juin 2026, art. 12 (version en vigueur depuis le 14 juin 2026) : relayage des proches aidants d'enfants en résidence de vacances, en attente d'un décret selon F12. Aucun changement de taux ni de plafond.

**Versement** (F12 ; F35936 ; CGI art. 1665 bis ; BR26 p. 237 et 238 ; ALGO § 11 et 14) :

- **Pourquoi une avance** : le taux du prélèvement à la source se calcule sur l'impôt **avant** réductions et crédits (ALGO § 14) ; l'avance rend une partie des avantages récurrents dès janvier.
- **Avance de 60 % en janvier** de l'année N + 1, égale à 60 % des réductions et crédits récurrents accordés sur les revenus de l'**avant-dernière** année (revenus 2024 pour l'avance de janvier 2026), puis « régularisée la même année lors de la liquidation de l'impôt » des revenus N (BR26 p. 237) : elle s'ajoute au solde, et un trop-perçu se rembourse en septembre. Elle « n'est pas versée si son montant est inférieur à 8 € » (BR26 p. 237). Elle peut être réduite ou refusée. La première année, tout est versé à l'été. Avantages concernés : dons (art. 200), EHPAD (199 quindecies), investissements locatifs (Pinel, Duflot, Denormandie, Scellier, Loc'Avantages, meublé non professionnel, outre-mer), emploi à domicile (199 sexdecies), garde des jeunes enfants (200 quater B), cotisations syndicales (199 quater C) (BR26 p. 237). Cas particulier : un foyer dont le taux de prélèvement est remis à zéro reçoit 60 % de la différence entre ces avantages et l'impôt avant leur imputation.
- **Avance immédiate** (loi n° 2021-1754, art. 13) : le crédit est déduit chaque mois de ce que paie le foyer (par l'organisme prestataire, ou par Cesu+ en emploi direct avec l'accord du salarié) ; plafond de 6 000 € (10 000 € en situation de handicap). Le montant perçu est prérempli ligne 7HB de la 2042 K et « sera ajouté dans le calcul du solde » (BR26 p. 238). Pour la garde d'enfants de moins de 6 ans, l'APA et la PCH, elle est annoncée au plus tard le 1er septembre 2027.
- Ni l'une ni l'autre ne change le montant du crédit de l'année : seulement son calendrier.

## 2. Frais de garde des enfants de moins de 6 ans hors du domicile (CGI art. 200 quater B)

**Nature** : crédit d'impôt de **50 %** des dépenses, **remboursable** ; il s'impute « après imputation des réductions d'impôt mentionnées aux articles 199 quater F à 200 » (art. 200 quater B).

| Revenus | Plafond par enfant | Enfants concernés | Source |
|---|---|---|---|
| 2024 | 3 500 € (crédit 1 750 €) | moins de 6 ans au 1.1.2024 : nés à compter du 1.1.2018 | SIM25 ; BR25 p. 235 et 236 |
| 2025 | 3 500 € | nés après le 31.12.2018 | SIM26 ; F8 ; BR26 p. 247 ; BR26C p. 381 |
| 2026 | 3 500 € | nés à compter du 1.1.2020 | F8 ; art. 200 quater B en vigueur |

- **Âge** : « enfants à charge âgés de moins de 6 ans au 1er janvier de l'année des revenus » (BR26 p. 247 ; F8 ; SIM). Un enfant qui a 6 ans en cours d'année ouvre droit pour toute l'année ; un enfant né dans l'année aussi. La loi dit seulement « âgés de moins de six ans ». L'année de naissance suffit (née en N − 6 ou après).
- **Aucune condition d'activité** professionnelle des parents (BR26 p. 247). Des grands-parents qui ont à charge l'enfant de leur enfant majeur rattaché y ont droit aussi.
- **Garde alternée** (« réputé à charge égale de l'un et l'autre de ses parents ») : plafond divisé par deux, 1 750 € (crédit 875 €).
- **Modes de garde** (BR26 p. 247) : assistante maternelle agréée (« salaire net versé […] majoré des cotisations sociales que vous avez acquittées »), crèche, garderie, halte-garderie, centre de loisirs sans hébergement, garderie scolaire, et personnes ou établissements d'un autre État de l'Union ou de l'EEE, de Suisse ou de Monaco soumis à une réglementation équivalente. La garde **au domicile** relève de l'article 199 sexdecies (§ 1).
- **À déduire** (BR26 p. 247) : le CMG de la PAJE, l'aide du comité d'entreprise ou de l'entreprise (exonérée dans la limite de 2 540 €). **Exclus** : « les frais de nourriture et les suppléments exceptionnels liés notamment à des activités extérieures » ; l'indemnité d'entretien de l'assistante maternelle est en revanche retenue, pour 2,65 € par journée d'accueil (BR26 p. 247 ; même montant BR25 p. 236).
- **Version en vigueur** depuis le 16 février 2025 (loi n° 2025-127, art. 11) ; la page lue ne dit pas ce que cette modification a changé, peut-être l'ouverture aux gardes de l'EEE, de Suisse et de Monaco citées par BR26 : sans effet sur les montants. Le plafond de 3 500 € remplace 2 300 € depuis les revenus 2022 (historique des versions, hors des années simulées).
- **Avance de 60 % en janvier** et solde à l'été, comme au § 1 (F8, F35936).

## 3. Dons (CGI art. 200)

**Nature** : **réduction** d'impôt, **non remboursable** (art. 197, I, 5).

**Taux de 66 %** (art. 200, 1) : dons aux organismes d'intérêt général ou reconnus d'utilité publique, dans la limite de **20 % du revenu imposable** ; les mêmes les trois années.

**Taux de 75 %** (art. 200, 1 ter) : organismes qui fournissent gratuitement des repas, des soins ou une aide au logement aux personnes en difficulté (« loi Coluche »), et, depuis 2025, organismes qui accompagnent les victimes de violences domestiques. Ces dons ne comptent pas dans la limite de 20 % ; ce qui dépasse leur plafond passe au taux de 66 % (« automatiquement ajoutée », SIM26).

| Dons de | Plafond au taux de 75 % | Source |
|---|---|---|
| 2024 | 1 000 € (case 7UD) ; violences domestiques à 66 % seulement | SIM25 ; BR25 p. 230 et 231 |
| 2025, du 1.1 au 13.10 | 1 000 € (case 7UD) ; violences domestiques à 75 % à partir du 15.2.2025 (à 66 % du 1.1 au 14.2) | SIM26 ; F426 ; BR26 p. 241 |
| 2025, du 14.10 au 31.12 | 2 000 € pour l'année, « y compris les sommes versées du 1.1 au 13.10.2025 » (case 7UQ) | SIM26 ; F426 ; BR26 p. 241 ; BR26C p. 381 ; LF 2026, art. 28, II (dons à compter du 14 octobre 2025) |
| 2026 | 2 000 € | art. 200, 1 ter en vigueur (« Ces versements sont retenus dans la limite de 2 000 € ») ; F426 |

Le plafond est commun aux deux catégories (personnes en difficulté et violences domestiques) : F426.

**Taux de 75 % ponctuels**, chacun avec son propre plafond, puis 66 % au-delà :

- patrimoine religieux (Fondation du patrimoine, communes de moins de 10 000 habitants) : 1 000 €, dons du 15.9.2023 au 31.12.2025 (SIM25, SIM26 ; case 7UJ) ;
- Mayotte après le cyclone Chido : 2 000 €, dons du 14.12.2024 au 17.5.2025 (SIM25, SIM26 ; case 7UO) ;
- restauration du château de Chambord : 1 000 €, dons de 2026 (F426 seulement ; texte qui l'institue non lu, **à vérifier**).

**Report** (art. 200, 1 ; F426 ; SIM) : la part des dons au-delà de 20 % du revenu imposable se reporte sur les **cinq années suivantes**, dans les mêmes conditions ; les excédents les plus anciens s'imputent d'abord, avant les dons de l'année (cases 7XS à 7XY). Seul l'excédent sur la limite de 20 % se reporte : une réduction qui dépasse l'impôt est perdue.

**Dons aux partis politiques** (art. 200, 3 ; F427 ; SIM) : taux de 66 % dans la même limite de 20 % (case 7UH) ; dons et cotisations retenus dans la limite de **15 000 € par foyer et par an**, et 7 500 € par personne et par parti (loi n° 88-227, art. 11-4) ; la part au-delà de 15 000 € ne se reporte pas. Dons à un candidat : 4 600 € par élection (code électoral, L52-8), case 7UF.

**Revenu de la limite de 20 %** (BR26 p. 242, note 1 ; même note BR25) : « total des revenus catégoriels nets **imposables au barème progressif** et sommes à ajouter au revenu », diminué des déficits des années antérieures, de la CSG déductible et de toutes les charges (versements d'épargne retraite compris), **sans** déduction des abattements spéciaux (personnes âgées ou invalides, enfants mariés rattachés), majoré des revenus au quotient avant quotient. La fiche de calcul dit « 20 % du revenu net global » (BR26C p. 381). Donc : les **dividendes au prélèvement forfaitaire n'y entrent pas** ; au barème sur option, ils y entrent pour leur montant imposable (après l'abattement de 40 %). Les versements à 75 % retenus sous leur plafond ne comptent pas dans cette limite (BR26 p. 241).

**Avance de 60 % en janvier** sur les dons de l'année précédente (F35936, exemple : 450 € de dons en 2024 → 297 € de réduction → 178 € d'avance en janvier 2026).

## 4. Ordre de calcul de l'impôt

D'après l'article 197 (version en vigueur depuis le 21 février 2026), le « calcul schématique » d'ALGO (§ 14), la fiche de calcul de BR26C (p. 379 à 382), F34328 et la page d'impots.gouv.fr :

1. Barème par part (197, I, 1), puis **plafonnement du quotient familial** (197, I, 2) et ses réductions complémentaires, abattement outre-mer (197, I, 3), **décote** (197, I, 4 : 897 € ou 1 483 € moins 45,25 % de l'impôt, revenus 2025) : c'est l'« impôt avant réductions d'impôt », ligne C de la fiche (BR26C p. 381).
2. **Réductions d'impôt** (art. 199 quater F à 200, dons compris) : elles « s'imputent sur l'impôt résultant de l'application des dispositions précédentes avant imputation des crédits d'impôt […] ; elles ne peuvent pas donner lieu à remboursement » (197, I, 5). Fiche de calcul : « total des lignes a à h **limité au montant C** », puis « impôt après imputation des réductions d'impôt : C − D » (BR26C p. 381) ; ALGO § 7 : « L'impôt issu du barème progressif […] est diminué des réductions d'impôt ».
3. **Impôt au taux forfaitaire ajouté ensuite** : 12,8 % des revenus de capitaux mobiliers (ligne n), 7,5 % de l'assurance-vie, prélèvement sur les pensions en capital : « impôt après corrections : E + l + n + o » (BR26C p. 382) ; ALGO § 14 : « − Réductions d'impôt (§ 7) / + Revenus à taux forfaitaire (§ 8.1) ». **Les réductions ne s'imputent donc pas sur le prélèvement forfaitaire de 12,8 %** : seulement sur l'impôt au barème après décote.
4. **Crédits d'impôt** (emploi à domicile, garde) : « total des lignes p à v » retranché de l'impôt après corrections, PFU compris (BR26C p. 382 ; ALGO § 9 : retranchés de l'impôt « obtenu après application éventuelle des corrections » précédentes). Excédent restitué ; « lorsque le montant de la restitution est inférieur à 8 €, la restitution n'est pas remboursée » (ALGO § 9 ; même seuil pour l'avance de janvier, BR26 p. 237). La base légale n'est citée par aucun des documents lus.
5. **Plafonnement global** (§ 5) : l'excédent s'ajoute à l'impôt (ALGO § 14 : « + Plafonnement global des avantages fiscaux »).
6. **Seuil de recouvrement de 61 €** : « votre cotisation d'impôt sur le revenu est inférieure à 61 € (seuil de mise en recouvrement) et vous n'avez donc pas d'impôt à payer » (BR26C p. 371, avec les revenus correspondants au tableau 7) ; montant apprécié « après décote et réductions, mais avant crédits d'impôt » (F34328). D'après les résultats de recherche du BOFiP (BOI-IR-LIQ-20-20-40, page non lue), un impôt non mis en recouvrement ne rend un crédit que pour ce qui dépasse cet impôt (impôt de 50 € et crédit de 70 € : 20 € restitués ; crédit de 40 € : rien).
7. **Contributions sur les hauts revenus** (CEHR, CDHR), qui s'ajoutent ; puis, pour le solde, le prélèvement à la source et les acomptes payés sont retranchés et l'avance de janvier rajoutée (ALGO § 15).

**Conséquence pour les dividendes** : au prélèvement forfaitaire, une réduction (don) ne peut réduire que l'impôt au barème des autres revenus ; au barème sur option, elle réduit aussi l'impôt sur les dividendes. Un dirigeant payé surtout en dividendes au prélèvement forfaitaire perd ses réductions, et sa limite de 20 % est basse (§ 3). L'option des dividendes doit donc se choisir réductions et crédits compris.

**Le versement libératoire des micro-entrepreneurs** : aucun des documents lus n'en parle (ALGO et BR26C ne le citent pas dans l'ordre de calcul). Par analogie avec le taux forfaitaire, une réduction ne devrait pas s'imputer dessus ; un crédit s'imputerait sur l'impôt dû puis serait restitué. **À vérifier** ; en attendant, n'imputer les réductions que sur l'impôt au barème.

**Revenu fiscal de référence et CEHR** : les réductions et crédits n'y changent rien (ils portent sur l'impôt, pas sur le revenu).

**Contribution différentielle (CDHR, art. 224)** : l'impôt sur le revenu qu'elle compare à l'imposition minimale (IR1) est pris après les réductions et crédits, mais « majoré de l'avantage en impôt procuré » par une liste de réductions et crédits (art. 224, IV, A, 2°) :

- **revenus 2025** (version au 30/01/2026) : 199 quater B, 199 undecies B, 200 undecies, 238 bis, 244 quater B à W, crédits conventionnels… ; **ni l'article 200 (dons), ni 199 sexdecies, ni 200 quater B** ;
- **revenus 2026** (LF 2026, art. 2, version en vigueur depuis le 21 février 2026) : la même liste **plus l'article 200 (dons)** ; toujours ni 199 sexdecies ni 200 quater B.

Donc, pour un foyer qui paie la CDHR : les crédits d'emploi à domicile et de garde font monter la CDHR d'autant (aucun gain net), comme les dons des revenus 2025 ; les dons des revenus 2026 gardent tout leur effet. Concorde avec la recherche du 2026-11-30 (`hauts-revenus-et-prelevements-sociaux.md`, § 2, BOI-IR-CDHR-10 § 250 à 320).

## 5. Plafonnement global des avantages fiscaux (CGI art. 200-0 A)

- **10 000 €** par foyer et par an (art. 200-0 A, 1 ; SIM25 ; SIM26), les mêmes en 2024, 2025 et 2026 ; 18 000 € pour certains investissements outre-mer et les SOFICA, hors sujet ici.
- **Champ** : « les réductions, y compris, le cas échéant, pour leur montant acquis au titre d'une année antérieure et reporté, et crédits d'impôt sur le revenu, à l'exception de ceux mentionnés aux articles 199 quater C, … 200, … » et des « 2 à 4 du I de l'article 197 » (art. 200-0 A, 2, b).
  - **Emploi à domicile** (199 sexdecies) et **frais de garde** (200 quater B) : **dans** le plafonnement (absents de la liste d'exclusion ; cités par SIM25 et SIM26 parmi les avantages concernés).
  - **Dons** (200), partis politiques compris : **hors** plafonnement.
  - Plafonnement du quotient familial et décote : hors plafonnement.
- ALGO § 10 range l'emploi d'un salarié à domicile et les frais de garde des jeunes enfants parmi les crédits soumis au plafond de 10 000 €, et les dons parmi les réductions « expressément exclus[es] » (avec la dépendance, la scolarité, Malraux…).
- **Effet** : « l'excédent éventuel est ajouté à votre imposition » (SIM26). **Méthode** (ALGO § 10) : une « double liquidation » : l'impôt avec tous les avantages, et l'impôt « en écartant les charges ouvrant droit aux crédits et aux réductions d'impôt concernés par le plafonnement » ; si l'écart dépasse 10 000 €, l'excédent s'ajoute au premier. Un crédit restitué compte donc en entier, une réduction pour ce qu'elle a effacé d'impôt.
- Seuls l'emploi à domicile et la garde y entrent dans le simulateur : le plafond ne joue qu'au-delà de 10 000 € de ces deux crédits (première année d'emploi direct avec enfants, invalidité, ou emploi à domicile au maximum plus la garde).

## 6. Projet de loi de finances pour 2027

Texte initial n° 3210 (déposé le 1er octobre 2026), parcouru en six parties ; les tableaux en image n'ont pas pu être lus.

- **Aucun article** ne modifie les articles 199 sexdecies, 200 quater B, 200-0 A ou 1665 bis, ni les plafonds et taux des dons.
- **Article 2** : barème relevé de 2,1 % pour les revenus 2026, avec la décote et les plafonds du quotient familial (voir `regles-2027.md`). Les plafonds des trois dispositifs sont fixés en euros par la loi, sans indexation : ils ne bougent pas.
- **Article 4** : le versement à certains organismes qui ouvre droit au taux réduit des nouveaux droits sur les dons d'argent aux descendants (dons du 1er janvier au 30 juin 2027) « n'ouvre pas droit à la réduction d'impôt sur le revenu prévue à ce même article 200 ». Hors du simulateur.
- **Article 78** : option entre les aides au logement d'un étudiant et l'avantage fiscal de son rattachement (phase 15, pas ce point).
- L'exposé général annonce une « démarche de mise en cohérence » de certaines dépenses fiscales, sans mesure précise sur ces trois dispositifs.

## 7. Dans le simulateur aujourd'hui

- **`calculsIR.ts`**, `calculerIR` : barème par part, plafonnement du quotient familial, décote, arrondi à l'euro ; le commentaire dit « Les réductions et crédits d'impôt ne sont pas modélisés ». Pas de seuil de 61 €.
- **`impot-du-foyer.ts`**, `imposer` : `calculerIR` sur le revenu au barème, plus 12,8 % des dividendes au prélèvement forfaitaire, puis `avecLesHautsRevenus` (revenu fiscal de référence, CEHR, CDHR avec `impotSurLeRevenu` = cet impôt et le versement libératoire) ; l'option des dividendes se choisit sur le total, contributions comprises. `calculerFoyer` ajoute ensuite le versement libératoire et calcule le net (`encaisse − impôt − hauts revenus − prélèvements sociaux`) et l'impôt économisé par l'épargne retraite (même chemin, sans versement).
- **Où insérer** (ordre du § 4) : dans `imposer`, pour chacune des deux options des dividendes : les réductions (dons) sur le résultat de `calculerIR` (barème après décote) et dans sa limite, **avant** d'ajouter les 12,8 % des dividendes au prélèvement forfaitaire ; puis le seuil de 61 €, les crédits sur le total, le plafonnement global ; enfin `avecLesHautsRevenus`, la CDHR recevant cet impôt augmenté des dons à partir des revenus 2026 (`ReglesHautsRevenus` recevrait la liste ou un booléen par année). La limite de 20 % des dons se calcule sur le revenu au barème de chaque option (dividendes compris seulement au barème). Ainsi l'option des dividendes et l'impôt économisé par l'épargne retraite tiennent compte des réductions perdues. Le revenu fiscal de référence et la CEHR ne changent pas. Le versement libératoire, ajouté dans `calculerFoyer`, reste hors de l'imputation des réductions (§ 4).
- **Personnes** (`src/types.ts`, `PersonSchema`) : nom, parts, frais réels, plafond d'épargne retraite, déficits fonciers ; **pas de date de naissance** (phase 15, point 5, pas encore faite). Un enfant est une personne reliée par une relation « Enfant » (`foyer.enfantIds`) ; l'âge des déclarants n'est pas connu non plus (majoration des plus de 65 ans).
- **Flux d'une personne** (`flux-permis.ts`) : sept types (`are`, `salary`, `pension_retraite`, `autre_pension`, `other_taxable_income`, `expense`, `versement_per`), saisis par mois dans la grille ; `expense` est une dépense personnelle sans effet fiscal. Le Roadmap demande, en fin de phase, de relire la longueur de cette liste.
- L'impôt est rattaché à l'année des revenus, sans calendrier de paiement (ni prélèvement à la source, ni solde) : l'avance de janvier n'a pas de place naturelle.

## 8. Cas calculés à la main (règles de 2026)

Barème des revenus 2025, repris pour 2026 : 0 % jusqu'à 11 600 €, 11 % jusqu'à 29 579 €, 30 % jusqu'à 84 577 €, 41 % jusqu'à 181 917 €, 45 % au-delà ; plafond du quotient familial 1 807 € par demi-part ; décote 897 € ou 1 483 € moins 45,25 % de l'impôt.

1. **Emploi à domicile, personne seule** : 30 000 € imposables, 4 000 € de ménage payés, aucune aide. Impôt : 1 977,69 + (30 000 − 29 579) × 30 % = 2 103,99 € ; décote 897 − 952,06 < 0, nulle : 2 104 €. Crédit 50 % × 4 000 = 2 000 €. Impôt dû : 104 €.
2. **Crédits restitués à un foyer non imposable** : couple marié, deux enfants (3 parts), 40 000 € imposables ; crèche 4 200 € pour l'enfant de 3 ans (ramenés à 3 500 €), ménage 3 000 €. Impôt : 40 000 / 3 = 13 333,33 € par part, (13 333,33 − 11 600) × 11 % × 3 = 572 € ; sans les parts des enfants, 2 × (20 000 − 11 600) × 11 % = 1 848 €, avantage 1 276 € < 3 614 € : 572 €. Décote 1 483 − 258,83 = 1 224,17 € > 572 € : impôt nul. Crédits 1 750 + 1 500 = 3 250 €, **restitués en entier**.
3. **Dons à 75 % et 66 %, réduction en partie perdue** : personne seule, 25 000 € imposables ; dons 2026 : 2 500 € à une aide alimentaire, 1 000 € à une autre association. Impôt : (25 000 − 11 600) × 11 % = 1 474 € ; décote 897 − 666,99 = 230,02 € : 1 244 €. Réduction : 2 000 × 75 % = 1 500 €, puis (500 + 1 000) × 66 % = 990 € (sous la limite de 20 %, 5 000 €) : 2 490 €. Impôt dû : 0 € ; **1 246 € perdus**, ni restitués ni reportés.
4. **Report des dons** : personne seule, 60 000 € imposables, 15 000 € de dons à 66 %. Limite : 12 000 € ; réduction 7 920 € ; **3 000 € reportés**. Impôt : 1 977,69 + (60 000 − 29 579) × 30 % = 11 103,99 €, soit 11 104 € ; dû : 3 184 €. L'année suivante, mêmes revenus, aucun don : 3 000 × 66 % = 1 980 € ; dû : 9 124 €.
5. **Plafonnement global** : couple marié, deux enfants de 2 et 4 ans (3 parts), 150 000 € imposables ; première année d'emploi direct d'une garde à domicile : 20 000 € payés, 2 000 € de CMG, 18 000 € retenus (plafond 15 000 + 2 × 1 500 = 18 000 €), crédit 9 000 € ; centre de loisirs pour l'aîné : 3 000 €, crédit 1 500 € ; dons 1 000 € à 66 %. Impôt : 3 × [1 977,69 + (50 000 − 29 579) × 30 %] = 24 311,97 € ; sans les parts des enfants, 2 × [1 977,69 + (75 000 − 29 579) × 30 %] = 31 207,98 €, avantage 6 896,01 € > 3 614 € : 31 207,98 − 3 614 = 27 593,98 €, soit 27 594 €. Dons : − 660 € → 26 934 €. Crédits : 10 500 €, dont **500 € au-delà du plafond de 10 000 €** (les dons n'y entrent pas) : impôt dû 26 934 − 10 000 = 16 934 €.
6. **Contribution différentielle (revenus 2026)** : personne seule, 100 000 € imposables au barème et 300 000 € de dividendes au prélèvement forfaitaire ; revenu de référence 400 000 €. Impôt : 1 977,69 + 16 499,40 + (100 000 − 84 577) × 41 % = 24 800,52 € au barème, plus 38 400 € (12,8 %) : 63 200,52 € ; CEHR 3 % × 150 000 = 4 500 €. CDHR : 20 % × 400 000 − (63 200,52 + 4 500) = 12 299,48 €. Avec 12 000 € d'emploi à domicile (crédit 6 000 €, non réintégré) : impôt 57 200,52 €, CDHR 18 299,48 € : **le crédit ne rapporte rien**. Avec 2 000 € de dons à 66 % au lieu de l'emploi à domicile (réduction 1 320 €, réintégrée en 2026) : impôt 61 880,52 €, CDHR inchangée (12 299,48 €) : le foyer gagne 1 320 €. Pour des dons de 2025, la CDHR aurait monté de 1 320 €.

## 9. Pièges

- **Une réduction n'est jamais remboursée** : au-delà de l'impôt, elle est perdue (cas 3), et seul l'excédent sur la limite de 20 % se reporte. Une réduction perdue change aussi l'option des dividendes et ce que rapporte un versement d'épargne retraite.
- **La décote passe avant** : réductions et crédits s'imputent sur l'impôt après décote ; un foyer que la décote rend non imposable perd ses dons mais touche ses crédits (cas 2).
- **Pas de réduction sur le prélèvement forfaitaire** : les dons ne réduisent que l'impôt au barème ; l'impôt de 12,8 % sur les dividendes s'ajoute après eux. Les crédits, eux, s'imputent sur le tout. Et les dividendes au prélèvement forfaitaire ne comptent pas dans la limite de 20 %.
- **Ordre réductions puis crédits** : imputer un crédit d'abord ferait perdre moins de réduction, à tort.
- **Seuil de 61 €** : apprécié après réductions, avant crédits ; un impôt non recouvré ne fait pas restituer le crédit en entier. Une restitution de moins de 8 € n'est pas versée.
- **Plafond de l'emploi à domicile** : les majorations portent sur les **enfants à charge, majeurs rattachés compris** (malgré le mot « mineur » de l'aide du simulateur officiel), et le maximum de 15 000 € (18 000 € la première année) borne la somme ; 750 € pour un enfant en résidence alternée.
- **Âge des enfants pour la garde** : au 1er janvier de l'année ; un enfant qui fête ses 6 ans en mars ouvre droit toute l'année. Plafond par enfant, pas par foyer.
- **Aides à déduire** : la dépense retenue est le reste à charge, après CMG, APA, PCH et aides de l'employeur ; les repas de la crèche et les sorties sont exclus.
- **2025, dons à 75 %** : deux plafonds dans l'année (1 000 € jusqu'au 13 octobre, 2 000 € en tout).
- **Plafonnement global** : emploi à domicile et garde dedans, dons dehors.
- **CDHR** : les crédits d'emploi à domicile et de garde sont repris par la CDHR ; les dons aussi pour les revenus 2025, plus pour les revenus 2026 (cas 6).
- **Avance de janvier** : 60 % des avantages de l'avant-dernière année, régularisés avec l'impôt de l'année ; elle se rembourse en septembre si les dépenses ont baissé. Elle déplace de l'argent d'une année à l'autre sans changer l'impôt de chaque année.

## 10. Décisions à prendre

1. **Saisie des dépenses.** Options : (a) des types de flux sur la personne, par mois, comme le versement d'épargne retraite ; (b) des réglages annuels du foyer. **Recommandation : (a)**, des flux qui sortent de l'encaissé comme une dépense, au **reste à charge** (après CMG, APA, aides de l'employeur), l'aide sous le type le disant. Quatre types : « Emploi à domicile », « Frais de garde (enfant de moins de 6 ans) », « Don (66 %) », « Don (75 %, aide aux personnes en difficulté ou victimes de violences) ». Les dons aux partis politiques dans « Don (66 %) », le plafond de 15 000 € étant rappelé dans l'aide sans être contrôlé. Avec la relecture de fin de phase, regrouper ces types sous un intitulé « Réductions et crédits d'impôt » dans la liste.
2. **Frais de garde : sur l'enfant ou sur le parent ?** **Recommandation : sur l'enfant** (la personne reliée par « Enfant ») : le plafond est par enfant et l'âge est le sien ; un flux de garde sur un adulte ou sur un enfant trop âgé est refusé ou signalé.
3. **Âge des enfants et des membres de plus de 65 ans.** **Recommandation :** faire d'abord la date de naissance de la phase 15 (point 5, premier tiret), puis la garde. Les deux conditions ne demandent que l'**année** de naissance (enfant né en N − 6 ou après ; membre « âgé de plus de 65 ans au 31 décembre », né en N − 65 ou avant) : si la date complète tarde, une année de naissance suffit pour ce point. Sans elle : pas de crédit de garde ni de majoration des plus de 65 ans, avec un avertissement.
4. **Cas particuliers de l'emploi à domicile.** **Recommandation :** une case « première année d'emploi direct » (sur le flux ou la personne, pour l'année) ; l'invalidité (20 000 €) d'abord non modélisée, signalée dans les limites, ou une case sur la personne si le propriétaire la veut ; sous-plafonds (jardinage, bricolage, informatique) non modélisés, rappelés dans l'aide.
5. **Résidence alternée** (garde et majoration de 750 €) : dépend de la phase 15. **Recommandation :** plafonds entiers en attendant, dit dans les limites.
6. **Avance de janvier et avance immédiate.** **Recommandation : ne pas les modéliser** : le crédit est rattaché à l'année des dépenses, comme l'impôt l'est à l'année des revenus ; une phrase dans l'aide et dans les limites (« versé pour 60 % en janvier de l'année suivante et pour le solde l'été, ou chaque mois par l'avance immédiate ; le simulateur le compte dans l'année des dépenses »).
7. **Report des dons.** **Recommandation :** reporter dans la session l'excédent sur la limite de 20 % (cinq ans, les plus anciens d'abord, avant les dons de l'année), par le chemin des déficits fonciers ; un champ pour les reports d'avant la session (cases 7XS à 7XY) seulement si le besoin apparaît.
8. **2025, deux plafonds des dons à 75 %.** **Recommandation :** par mois de la grille : janvier à septembre au plafond de 1 000 €, octobre à décembre au plafond de 2 000 € (octobre compté après le 14), dit dans l'aide. Les taux de 75 % ponctuels (patrimoine religieux, Mayotte, Chambord) non modélisés : à saisir en « Don (66 %) », ce qui sous-estime la réduction, dit dans l'aide.
9. **Seuil de 61 € et de 8 €.** **Recommandation (changée) :** modéliser les deux avec ce point : le seuil de 61 € (il change la restitution des crédits) et le seuil de 8 €, sous lequel une restitution n'est pas versée, désormais documenté par la DGFiP (ALGO § 9), même si sa base légale n'est pas citée. Les deux sont de petites règles de la même étape.
10. **Imputation par option des dividendes (nouveau).** **Recommandation :** imputer les réductions sur l'impôt au barème seulement, avant les 12,8 %, et calculer la limite de 20 % sur le revenu au barème de chaque option ; comparer les deux options réductions et crédits compris. Avertir quand une réduction est perdue alors que l'option pour le barème l'aurait gardée (cas d'un dirigeant payé en dividendes).
11. **Plafonnement global.** **Recommandation :** le modéliser (10 000 € sur l'emploi à domicile et la garde, excédent ajouté à l'impôt), avec une ligne sur la carte du foyer quand il joue.
12. **Impôt négatif ou restitution à part ?** **Recommandation :** garder `impotSurLeRevenu` positif ou nul et ajouter des champs « réductions », « crédits », « restitué » au résultat du foyer, le net comptant la restitution comme un encaissement.
13. **CDHR.** **Recommandation :** passer à la CDHR l'impôt après réductions et crédits, augmenté des dons pour les revenus 2026 et suivants (règle de l'année dans `hautsRevenus`), et l'écrire dans le bloc « Hauts revenus » quand un crédit est repris.
14. **Ce qui n'est pas modélisé** (à écrire dans les limites) : les autres réductions et crédits (EHPAD, scolarité, cotisations syndicales, investissements locatifs, PME, Malraux…), les taux de 75 % ponctuels, l'invalidité si non retenue, l'imputation sur le versement libératoire tant qu'elle n'est pas vérifiée.

## 11. Incertitudes

Levées le 2026-12-02 par les PDF (§ 12) : l'âge de 65 ans (au 31 décembre), l'imputation des réductions sur le seul impôt au barème (pas sur les 12,8 %), le revenu de la limite de 20 % (au barème seulement), le seuil de 8 € (documenté, sans base légale citée), la PCH parmi les aides, l'ordre exact et la méthode du plafonnement global, l'avance de 60 % (avant-dernière année). Restent :

- **Versement libératoire des micro-entrepreneurs** : aucun document lu ne dit si une réduction peut s'imputer dessus (§ 4) ; hypothèse : non.
- **Seuil de 61 € et crédits** : la règle « un impôt non recouvré ne rend le crédit que pour ce qui le dépasse » ne vient que d'un résultat de recherche sur le BOFiP, page non lue. Le seuil de 61 € compte-t-il l'impôt au taux forfaitaire ? Probablement (« cotisation d'impôt sur le revenu »), non écrit.
- **Base légale du seuil de 8 €** : non citée (ALGO § 9 et BR26 p. 237 l'appliquent).
- **ALGO date de 2021** (revenus 2020) : son ordre de calcul concorde avec la fiche de calcul de BR26C (revenus 2025) ; ses montants sont périmés et n'ont pas été repris.
- **Fiche de calcul simplifiée** : BR26C la dit « hors plafonnement des avantages fiscaux et hors contribution exceptionnelle » ; l'ordre de ces deux étapes vient d'ALGO § 14 et de l'article 224.
- Chambord (75 %, 2026) : cité par F426 seulement ; texte qui l'institue non lu. Non modélisé.
- Ce qu'a changé la loi n° 2025-127, art. 11, dans l'article 200 quater B : sans effet sur les montants.
- BOFiP non lu (refus d'accès).
- Loi de finances pour 2027 : rien n'entre dans les règles avant le vote (guide du développeur, § 4.3).

## 12. PDF lus le 2026-12-02

Téléchargés avec l'accord du propriétaire et lus en texte extrait :

- BR26 : brochure pratique IR 2026 (revenus 2025), chapitre « Réductions et crédits d'impôt de la 2042 et de la 2042 RICI », p. 237 à 256 : https://www.impots.gouv.fr/www2/fichiers/documentation/brochure/ir_2026/pdf_som/13-RICI_2042_237a256.pdf
- BR25 : brochure pratique IR 2025 (revenus 2024), même chapitre, p. 227 à 246 : https://www.impots.gouv.fr/www2/fichiers/documentation/brochure/ir_2025/pdf_som/13-RICI_2042_227a246.pdf
- BR26C : brochure pratique IR 2026, chapitre « Calcul de l'impôt » et fiche de calcul (2041-FDC), p. 369 à 382 : https://www.impots.gouv.fr/www2/fichiers/documentation/brochure/ir_2026/pdf_som/21-calcul_impot_369a382.pdf
- ALGO : « Avis d'impôt sur le revenu, détail du calcul de votre impôt » (DGFiP, open data, 15/10/2021, revenus 2020), § 7 à 15 : https://www.impots.gouv.fr/sites/default/files/media/8_transverse/open_data/ir_ifi/20211015_algorithme_ir.pdf

## 13. Sources

- Service-public : https://www.service-public.gouv.fr/particuliers/vosdroits/F12, F8, F426, F427, F35936, F34328 (même adresse, autre numéro), lues le 2026-12-02.
- Simulateur officiel, aides « Réductions et crédits » : https://simulateur-ir-ifi.impots.gouv.fr/calcul_impot/2025/aides/reductions.htm (revenus 2024) et https://simulateur-ir-ifi.impots.gouv.fr/calcul_impot/2026/aides/reductions.htm (revenus 2025), lues le 2026-12-02.
- impots.gouv.fr : https://www.impots.gouv.fr/particulier/questions/quelle-est-la-difference-entre-une-reduction-et-un-credit-dimpot
- Légifrance (versions en vigueur au 2026-12-02) : art. 197 https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000042907517 ; art. 199 sexdecies https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000054251333 ; art. 200 https://www.legifrance.gouv.fr/codes/id/LEGISCTA000006191957 ; art. 200 quater B https://www.legifrance.gouv.fr/codes/id/LEGISCTA000021507967 ; art. 200-0 A https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000048844176 ; art. 224 https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000051200465 (et sa version au 30/01/2026, même adresse suivie de `/2026-01-30`).
- Projet de loi de finances pour 2027, n° 3210 : https://www.assemblee-nationale.fr/dyn/opendata/PRJLANR5L17B3210.html
