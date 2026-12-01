# Pensions de retraite (phase 17, point 4)

Recherche du 2026-12-01, pour l'[ADR 023](../adr/023-pensions-de-retraite.md). Les montants viennent de la brochure pratique de l'impôt sur le revenu 2026 (lue en entier, chapitre « Pensions, retraites et rentes ») et de l'aide du simulateur officiel d'impots.gouv.fr pour les revenus 2024 et 2025. Le projet de loi de finances pour 2027 a été lu sur le site de l'Assemblée nationale (texte n° 3210, articles 2 et 3). L'article 158 du CGI n'a pas pu être lu en texte intégral sur Légifrance : sa lettre n'est rapportée qu'à travers la brochure et le projet de loi qui le modifie.

## 1. L'abattement de 10 % des pensions

Article 158, 5, a, deuxième alinéa du CGI ; BOI-RSA-PENS ; brochure IR 2026, p. 115 à 120.

**À quoi il s'applique** (brochure, « Abattement de 10 % ») : au total des sommes déclarées lignes 1AS à 1DS (pensions, retraites et rentes, dont les rentes de PER et les rentes viagères à titre gratuit), 1AZ à 1DZ (pensions d'invalidité), 1AO à 1DO (pensions alimentaires reçues), 1AL à 1DL et 1AM à 1DM (pensions de source étrangère). Il est appliqué automatiquement.

**Son minimum et son plafond** :

| Revenus de | Minimum, par titulaire de pensions | Plafond, pour le foyer | Source |
|---|---|---|---|
| 2024 | 450 € | 4 399 € | Aide du simulateur officiel, revenus 2024 |
| 2025 | 454 € | 4 439 € | Brochure IR 2026 ; aide du simulateur officiel, revenus 2025 |
| 2026 | 454 € et 4 439 € repris (ADR 007) | — | Loi de finances pour 2027 pas encore votée : voir le § 3 |

- Le minimum vaut **pour chacun des titulaires** de pensions ; quand la pension est plus petite, l'abattement est limité à son montant (brochure).
- Le plafond vaut **pour l'ensemble du foyer** : les pensions de tous ses membres le partagent.
- Le minimum et le plafond sont révisés chaque année comme la limite de la première tranche du barème (+ 0,9 % de 2024 à 2025, comme la déduction de 10 % des salaires : 504 € et 14 426 € devenus 509 € et 14 555 €).

**Distinct de la déduction de 10 % des salaires** : chacune a son minimum et son plafond. Un retraité qui travaille encore comme salarié a les deux. Les frais réels ne s'appliquent pas aux pensions.

**Ce qui n'en bénéficie pas** (brochure) : la part d'un retrait de PER en capital qui correspond à des versements déduits (ligne 1AI, au barème sans abattement), les prestations de retraite en capital imposées au taux forfaitaire de 7,5 % (lignes 1AT, avec un abattement spécifique de 10 % non plafonné), les rentes viagères à titre onéreux (rentes d'assurance-vie, imposées sur une fraction selon l'âge).

## 2. Ce que la personne connaît : le montant à saisir

Le montant de la pension imposable est **prérempli** au-dessus des cases 1AS et 1BS (1AZ et 1BZ pour l'invalidité) : la caisse le déclare. Il figure aussi sur le relevé annuel de la caisse (« montant net imposable »). C'est le montant **avant** l'abattement de 10 %, mais **après** la CSG déductible.

La CSG sur les pensions dépend du revenu fiscal de référence (taux de 0 %, 3,8 %, 6,6 % ou 8,3 %, dont 0, 3,8, 4,2 ou 5,9 points déductibles), avec aussi la CRDS (0,5 %) et la CASA (0,3 %) pour les taux de 6,6 % et 8,3 %. Ce que la personne reçoit sur son compte est donc un peu plus bas que le net imposable : la CSG non déductible (jusqu'à 2,4 points), la CRDS et la CASA, au plus 3,2 % de la pension brute.

## 3. Le projet de loi de finances pour 2027

Déposé le 1er octobre 2026 (texte n° 3210), renvoyé à la commission des finances ; pas voté au 1er décembre 2026.

- **Article 2** : relève de 2,1 % le barème et « les seuils et limites qui lui sont associés », donc le minimum et le plafond de l'abattement des pensions pour les revenus 2026 (454 € et 4 439 € deviendraient environ 464 € et 4 532 €, à l'arrondi que fixera la loi).
- **Article 3** : ajoute au plafond du foyer un **sous-plafond de 3 000 € « au titre des pensions de retraites »**. L'exposé des motifs précise que l'abattement des pensions alimentaires et d'invalidité n'est « aucunement » modifié. Le sous-plafond serait lui aussi révisé chaque année.
- **Précédent** : l'exposé des motifs rappelle que le Sénat avait voté un « recentrage de l'abattement sur les retraités modestes » pendant l'examen du projet de loi de finances pour 2026 (texte de ce projet non relu ici). La loi de finances pour 2026 ne l'a pas retenu : la brochure IR 2026 et le simulateur officiel des revenus 2025 décrivent toujours l'abattement de 10 % avec 454 € et 4 439 €.

Si l'article 3 est voté, les pensions de retraite devront être distinguées des autres pensions dans le calcul : c'est la raison de la décision 2 de l'ADR 023.

## 4. Ce que le simulateur fait déjà

- Une pension se saisit aujourd'hui en « Autre revenu imposable » sur la personne : ajoutée telle quelle au revenu imposable au barème, sans abattement, et au total encaissé.
- Le revenu fiscal de référence, la CEHR et la CDHR partent du revenu imposable : ils suivront l'abattement sans autre changement.
- Le plafond d'épargne retraite part des revenus d'activité professionnelle (ADR 021) : les pensions n'en sont pas, et les « autres revenus » n'y entrent déjà pas.

## 5. Cas calculés à la main (cas de référence des tests)

Règles 2026 (454 € et 4 439 €).

1. **Retraité seul, 24 000 € de pension** : 10 % = 2 400 €, entre le minimum et le plafond. Pension imposable : 21 600 €.
2. **Petite pension de 3 000 €** : 10 % = 300 €, relevé au minimum de 454 €. Pension imposable : 2 546 €.
3. **Pension de 300 €** : le minimum est limité au montant de la pension : abattement de 300 €, pension imposable nulle.
4. **Couple, 40 000 € et 12 000 €** : 4 000 € + 1 200 € = 5 200 €, ramenés au plafond du foyer : 4 439 €. Pensions imposables : 47 561 €.
5. **Couple, 40 000 € et 2 000 €** : 4 000 € + 454 € (minimum du second) = 4 454 €, ramenés au plafond : 4 439 €.
6. **Retraité qui est aussi salarié, 20 000 € de pension et 30 000 € de salaire** : 2 000 € d'abattement sur la pension et 3 000 € de déduction sur le salaire, chacun avec ses limites : 45 000 € imposables.
7. **Règles 2024** : 24 000 € de pension, 2 400 € ; couple du cas 4 : plafond de 4 399 €.

## 6. Pièges

- **Le plafond est celui du foyer, le minimum celui de chaque titulaire** : appliquer le minimum après le plafond, ou le plafond par personne, donne un autre résultat (cas 5).
- **Un enfant rattaché** qui perçoit une pension (d'invalidité, par exemple) partage le plafond du foyer.
- **Montant saisi** : le net imposable, pas le net versé (plus bas) ni le brut (plus haut, CSG déductible comprise).
- **Une pension n'est pas un revenu professionnel** : elle n'ouvre aucun plafond d'épargne retraite.

## 7. Incertitudes

- **Répartition du plafond entre les membres** quand il s'applique : sans effet sur l'impôt du foyer ; les textes lus ne la décrivent pas. Elle ne sert qu'à l'affichage par personne (ADR 023, décision 5).
- **Article 158 lu à travers la brochure** : les montants et le champ (lignes concernées) viennent de la brochure officielle et du simulateur officiel, concordants.
- **Projet de loi de finances pour 2027** : le texte voté peut différer ; rien n'entre dans les règles avant le vote (guide du développeur, § 4.3).

## 8. Sources

- Brochure pratique IR 2026, chapitre « Pensions, retraites et rentes » (p. 115 à 120) : https://www.impots.gouv.fr/www2/fichiers/documentation/brochure/ir_2026/pdf_som/07-pensions_115a120.pdf (lue le 2026-12-01).
- Aide du simulateur officiel, revenus 2024 : https://simulateur-ir-ifi.impots.gouv.fr/calcul_impot/2025/aides/pensions.htm ; revenus 2025 : https://simulateur-ir-ifi.impots.gouv.fr/calcul_impot/2026/aides/pensions.htm (lues le 2026-12-01).
- Projet de loi de finances pour 2027, n° 3210, articles 2 et 3 et leurs exposés des motifs : https://www.assemblee-nationale.fr/dyn/opendata/PRJLANR5L17B3210.html (lu le 2026-12-01).
- Article 158 du CGI (non lu en texte intégral) : https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000006069577/LEGISCTA000006191588/
