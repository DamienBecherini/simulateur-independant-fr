# Revenus fonciers, location nue (phase 17, point 5)

Recherche du 2026-12-01, pour l'[ADR 024](../adr/024-revenus-fonciers.md). Sources officielles lues ce jour-là : brochures pratiques de l'impôt sur le revenu 2025 et 2026 (revenus 2024 et 2025 ; texte extrait des PDF d'impots.gouv.fr), notice et formulaire 2044 de 2026, aides du simulateur officiel, Légifrance (CGI art. 32, 156, 1417 ; code de la sécurité sociale L136-6 et L136-8 ; loi de finances pour 2026, art. 47 ; loi de financement de la sécurité sociale pour 2026, art. 12), service-public.gouv.fr (F1991, F2329), et le projet de loi de finances pour 2027 (n° 3210). Le BOFiP a refusé l'accès (HTTP 403) : aucune page BOI-RFPI n'a été lue.

Abréviations : BR = https://www.impots.gouv.fr/www2/fichiers/documentation/brochure/ir_2026/pdf_som/ ; BR25 = la même adresse avec `ir_2025`.

## 1. Micro-foncier (mêmes règles en 2024, 2025 et 2026)

- **Seuil** : 15 000 € de loyers bruts, charges non comprises, perçus par l'ensemble du foyer fiscal (CGI art. 32 ; BR `10-rev_fonciers_157a160.pdf`, p. 158 ; BR25 p. 154). Pas de prorata pour une location commencée en cours d'année.
- **Abattement** de 30 %, représentatif de toutes les charges, appliqué automatiquement ; les loyers bruts se déclarent case 4BE.
- **Exclusions** (art. 32, 2) : monuments historiques, nue-propriété, dispositifs d'amortissement ou de déduction (dont le nouveau dispositif de la loi de finances pour 2026), Loc'Avantages, seulement des parts de sociétés immobilières, etc.
- **Option pour le régime réel** : irrévocable trois ans, puis renouvelée chaque année par le dépôt d'une 2044 (BR p. 158 ; F1991).

## 2. Régime réel (déclaration 2044), mêmes règles les trois années

Revenu foncier = loyers − charges (BR `19-decla_rev_fonciers_341a364.pdf`). Charges déductibles : frais de gestion réels, forfait de 20 € par local (couvre les autres frais de gestion), assurances, travaux de réparation, d'entretien et d'amélioration (payés dans l'année), rénovation énergétique (ligne 224 bis), taxe foncière (sans la taxe d'ordures ménagères), provisions de copropriété (régularisées l'année suivante), intérêts d'emprunt et frais d'emprunt, sans limite. Non déductibles : construction, reconstruction, agrandissement, changement de destination ; le remboursement du capital emprunté.

## 3. Déficit foncier

- **Imputation sur le revenu global** dans la limite de 10 700 € par an (CGI art. 156, I, 3° ; BR p. 363 ; notice 2044, p. 7), automatique. 15 300 € pour certains dispositifs (Cosse) : non retenus ici.
- **Intérêts d'emprunt** : la part du déficit qui vient d'eux ne s'impute que sur les revenus fonciers. Ils s'imputent d'abord sur les loyers.
- **Report** : la part au-delà du plafond et celle des intérêts se reportent sur les revenus fonciers des 10 années suivantes, les plus anciennes d'abord (cases 4BB et 4BD). Au micro-foncier, les déficits antérieurs restent imputables.
- **Plafond majoré à 21 400 €** : 10 700 € augmentés des dépenses de rénovation énergétique qui font passer le bien d'une classe E, F ou G à A, B, C ou D, sans dépasser 21 400 €. Dépenses payées du 1er janvier 2023 au 31 décembre 2027 : la loi de finances pour 2026 (art. 47, I, 4°) a prolongé la date de 2025 à 2027 (Légifrance JORFARTI000053508409 ; nouveautés de la brochure 2026, p. 46 ; notice 2044 de 2026). Le chapitre 19 de la brochure 2026 dit encore 2025 : il n'a pas été mis à jour.
- **Obligation de louer** jusqu'au 31 décembre de la troisième année qui suit l'imputation, sinon reprise.
- **Déficit global** : si le revenu global ne suffit pas, l'excédent se reporte sur le revenu global des 6 années suivantes (F1991).

## 4. Prélèvements sociaux

- **17,2 %** en 2024, 2025 et 2026 : CSG 9,2 %, CRDS 0,5 %, prélèvement de solidarité 7,5 % (impots.gouv.fr, « je donne un bien en location », modifiée le 17/07/2026). La loi de financement de la sécurité sociale pour 2026 porte la CSG à 10,6 % sur les revenus du patrimoine, mais garde 9,2 % pour les revenus fonciers (L136-8, IV, 1° renvoyant au a du I de L136-6 ; nouveautés de la brochure 2026, p. 45). La location meublée est à 18,6 % (point 8).
- **CSG déductible** : 6,8 points, déduits du revenu global de l'année du paiement, donc l'année suivante pour des revenus fonciers (BR `12-charges_ded_rev_225a236.pdf`, p. 225 ; F2329 ; case 6DE, préremplie).

## 5. Revenu fiscal de référence

Les revenus fonciers nets y entrent (CGI art. 1417, IV ; BR `17-divers_321a336.pdf`, p. 335). Ni l'abattement de 30 % ni le déficit ne sont rajoutés : un déficit imputé sur le revenu global le diminue (déduction tirée des textes, qui ne le disent pas en toutes lettres).

## 6. Projet de loi de finances pour 2027

Rien sur la location nue (micro-foncier, plafonds du déficit, art. 156, I, 3°). Son article 7 plafonne l'amortissement de la location meublée non professionnelle à partir de 2027 : hors de ce point.

## 7. Ce que le simulateur fait déjà

- Des loyers se saisissent aujourd'hui en « Autre revenu imposable », au montant net déjà calculé, sans prélèvements sociaux : le net est trop haut de 17,2 % des revenus fonciers, et le simulateur ne sait ni l'abattement de 30 %, ni le déficit.
- Le foyer additionne les prélèvements sociaux des dividendes ; le revenu fiscal de référence, la CEHR et la CDHR partent du revenu imposable ; une année reçoit déjà de la précédente (revenu fiscal de référence, plafonds d'épargne retraite, réserves des sociétés) : le report d'un déficit et la CSG déductible peuvent suivre ce chemin.

## 8. Cas calculés à la main (règles de 2026)

1. **Micro-foncier** : 9 600 € de loyers. Imposables : 9 600 × 70 % = 6 720 €. Prélèvements sociaux : 17,2 % × 6 720 = 1 155,84 €. CSG déductible l'année suivante : 6,8 % × 6 720 = 456,96 €.
2. **Réel obligatoire** : 18 000 € de loyers (au-delà de 15 000 €), 3 000 € de charges, 4 000 € d'intérêts. Revenu foncier : 11 000 € ; prélèvements sociaux : 1 892 €.
3. **Déficit, plafond** : 8 000 € de loyers, 5 000 € d'intérêts, 20 000 € de travaux. Intérêts imputés d'abord sur les loyers (reste 3 000 €), puis les travaux : déficit de 17 000 €, hors intérêts. Revenu global : − 10 700 € ; report : 6 300 €.
4. **Déficit dû aux intérêts** : 4 000 € de loyers, 6 000 € d'intérêts, 2 000 € de charges. Part des intérêts : 2 000 € (report seulement) ; part des charges : 2 000 € (revenu global).
5. **Report** : l'année suivante, 10 000 € de loyers et 1 000 € de charges au réel : 9 000 € − 6 300 € reportés = 2 700 € imposables.
6. **Rénovation énergétique** : 6 000 € de loyers, 25 000 € de travaux qui font passer le bien de F à C. Déficit : 19 000 €, sous le plafond majoré (10 700 + 25 000, ramenés à 21 400 €) : tout sur le revenu global.
7. **Micro-foncier et déficit antérieur** : 9 600 € de loyers au micro, 2 000 € de déficit reporté : 6 720 − 2 000 = 4 720 € imposables.

## 9. Pièges

- Le seuil et le régime sont ceux du **foyer** : deux biens d'un couple marié s'additionnent pour le seuil, et l'option pour le réel vaut pour tous les biens.
- Les **intérêts s'imputent en premier** sur les loyers : l'ordre change la part imputable sur le revenu global.
- Le **remboursement du capital** n'est pas une charge, mais il sort du compte : le net encaissé et le revenu imposable divergent.
- Le **déficit diminue le revenu fiscal de référence**, donc peut ouvrir le versement libératoire deux ans plus tard.
- La **CSG déductible** porte sur l'année suivante : sans l'année précédente dans la simulation, la première année n'en a pas.

## 10. Incertitudes

- BOFiP non lu (refus d'accès) : les règles viennent des brochures, de la notice 2044, du CGI et de service-public, concordants.
- Le déficit qui diminue le revenu fiscal de référence est déduit des textes, pas écrit en toutes lettres.
- La loi de finances pour 2027 peut encore changer : rien n'entre dans les règles avant le vote.
