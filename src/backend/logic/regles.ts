// src/backend/logic/regles.ts

import type { CaisseLiberale, CotisationSalarie, EffectifPortage, PuissanceFiscale, SituationDuFoyer, StatutJuridique } from "../../types.js"
import { ANNEE_COURANTE, FICHIERS_DE_REGLES } from "../regles/index.js"

export { ANNEE_COURANTE }

/** Une tranche du barème de l'impôt sur le revenu. `trancheJusqua` vaut `null` pour la dernière tranche. */
export interface TrancheIR {
  trancheJusqua: number | null
  taux: number
}

/** Taux applicables au chiffre d'affaires d'une micro-entreprise, par nature d'activité. */
export interface TauxMicro {
  venteBic: number
  servicesBic: number
  servicesBnc: number
}

/** Une tranche d'un barème de cotisation à taux marginal, bornée en part du plafond de la sécurité sociale. `jusquA` vaut `null` pour une tranche sans limite. */
export interface TrancheCotisation {
  jusquA: number | null
  taux: number
}

/**
 * Barème à taux progressif : le taux, appliqué à toute l'assiette, varie linéairement entre deux points
 * (seuils en part du plafond de la sécurité sociale). Sous le premier point, le taux est celui du premier point ;
 * au-delà du dernier, le taux du dernier point s'applique jusqu'à son seuil, et `tauxAuDela` sur le surplus.
 */
export interface BaremeProgressif {
  points: { partDuPlafond: number; taux: number }[]
  tauxAuDela: number
}

/** Règles des cotisations et contributions sociales d'un travailleur non salarié. */
export interface ReglesTNS {
  /** Plafond annuel de la sécurité sociale (PASS), auquel se rapportent les seuils exprimés en part du plafond. */
  plafondSecuriteSociale: number
  /** Abattement forfaitaire sur le revenu avant cotisations, borné en part du plafond. */
  abattement: { taux: number; minimumPartDuPlafond: number; maximumPartDuPlafond: number }
  maladieMaternite: BaremeProgressif
  allocationsFamiliales: BaremeProgressif
  indemnitesJournalieres: { tranches: TrancheCotisation[] }
  retraiteDeBase: { tranches: TrancheCotisation[] }
  retraiteComplementaire: { tranches: TrancheCotisation[] }
  invaliditeDeces: { tranches: TrancheCotisation[] }
  /** Taux de CSG et de CRDS, appliqués à la même assiette que les cotisations. */
  csgCrds: { csgDeductible: number; csgNonDeductible: number; crds: number }
  /**
   * Contribution à la formation professionnelle : forfait égal à un taux du plafond de l'année entière, même l'année de
   * création, où les cotisations se calculent sur un plafond réduit (voir l'ADR 020 et `reglesDeLAnneeEntiere`).
   */
  formationProfessionnelle: { tauxSurPlafond: number }
  /**
   * Assiettes minimales (en euros) des risques qui en ont une : la cotisation est due au moins sur ce montant. Celle de
   * la retraite de base n'est due qu'après `joursDAffiliationMinimumRetraiteDeBase` jours d'affiliation dans l'année.
   */
  cotisationsMinimales: { indemnitesJournalieres: number; retraiteDeBase: number; invaliditeDeces: number; joursDAffiliationMinimumRetraiteDeBase: number }
}

/**
 * Une profession libérale réglementée proposée sur une activité BNC, et ses particularités. `caisse` vaut `null` pour
 * « autre profession réglementée », calculée comme une profession non réglementée.
 */
export interface ProfessionReglementee {
  id: string
  libelle: string
  /**
   * Une caisse de `CAISSES_LIBERALES` (src/types.ts), ou `null`. Lue telle quelle dans le fichier JSON, d'où le type
   * `string` : `caisseDe` (professions.ts) la ramène à une `CaisseLiberale`, et un test vérifie que chaque fichier de
   * règles ne nomme que des caisses de la liste.
   */
  caisse: string | null
  /** La micro-entreprise lui est ouverte. */
  microEntreprise: boolean
  /** Elle peut être conventionnée avec l'Assurance maladie : part conventionnée, prise en charge, ASV. */
  conventionnable: boolean
  /** Elle doit la contribution aux unions régionales des professionnels de santé. */
  curps: boolean
  /** Avertissement en SASU ou en EURL : elle exerce en principe en société d'exercice libéral. */
  societeExerciceLiberal: boolean
  /**
   * Ses soins sont exonérés de TVA (article 261, 4, 1° du code général des impôts ; BOI-TVA-CHAMP-30-10-20-10) :
   * professions médicales et paramédicales réglementées, ostéopathes, chiropracteurs, psychologues, psychothérapeutes.
   * Ils ne comptent pas pour la franchise en base (BOI-TVA-DECLA-40-10-10, § 230).
   */
  soinsExoneresDeTVA: boolean
  source: string
}

/**
 * Invalidité-décès d'une caisse : un forfait, plus un taux appliqué à l'assiette ramenée entre une assiette minimale et
 * un plafond, en part du plafond de la sécurité sociale (forfait seul : taux nul).
 */
export interface BaremeInvaliditeDecesLiberal {
  forfait: number
  taux: number
  assietteMinimalePartDuPlafond: number
  plafondPartDuPlafond: number
}

/** Répartition du taux global de la micro-entreprise entre les risques, en part du taux (la somme vaut 1). */
interface RepartitionMicroLiberale {
  csgCrds: number
  maladie: number
  indemnitesJournalieres: number
  retraiteDeBase: number
  retraiteComplementaire: number
  invaliditeDeces: number
}

/** Taux global d'une caisse qui a le sien en micro-entreprise, et sa répartition entre les risques. */
export interface MicroEntrepriseLiberale {
  cotisations: number
  tauxRetraiteDeBase: number
  repartition: RepartitionMicroLiberale
}

/**
 * Règles des professions libérales réglementées d'une année (voir l'ADR 015) : un bloc par caisse de
 * `CAISSES_LIBERALES`. Les calculs lisent le bloc d'une caisse par `ReglesLiberauxReglementes[caisse]` : une caisse de
 * la liste sans bloc ici ne compile pas.
 */
export interface ReglesLiberauxReglementes extends Record<CaisseLiberale, object> {
  professions: { liste: ProfessionReglementee[] }
  /** Règles communes aux caisses de la CNAVPL ; maladie, allocations familiales, CSG-CRDS et formation : bloc TNS. */
  commun: {
    maladieMaternite: BaremeProgressif
    indemnitesJournalieres: { tranches: TrancheCotisation[] }
    retraiteDeBase: { tranches: TrancheCotisation[] }
    /** Assiettes minimales, en euros ; celle de la retraite de base après un nombre de jours d'affiliation dans l'année. */
    cotisationsMinimales: { indemnitesJournalieres: number; retraiteDeBase: number; joursDAffiliationMinimumRetraiteDeBase: number }
    curps: { taux: number; plafondPartDuPlafond: number }
  }
  CIPAV: {
    retraiteComplementaire: { tranches: TrancheCotisation[] }
    invaliditeDeces: BaremeInvaliditeDecesLiberal
    microEntreprise: MicroEntrepriseLiberale
  }
  CARPIMKO: {
    /** forfait + taux x (assiette ramenée entre `assietteMinimale` et `plafond`, moins `seuil`), en euros. */
    retraiteComplementaire: { forfait: number; taux: number; seuil: number; plafond: number; assietteMinimale: number }
    invaliditeDeces: BaremeInvaliditeDecesLiberal
    /** Avantage social vieillesse : part du praticien et part de l'Assurance maladie, sur les revenus conventionnés. */
    asv: { forfaitPraticien: number; tauxPraticien: number; forfaitAssuranceMaladie: number; tauxAssuranceMaladie: number; plafondPartDuPlafond: number }
    /** Maladie : ce qui reste au praticien sur ses revenus conventionnés, et la majoration de ses autres revenus. */
    priseEnChargeMaladie: { resteALaChargeDuPraticien: number; majorationHorsConvention: number }
  }
}

/** Les cotisations du régime général qui ont un barème propre : toutes sauf la CSG et la CRDS. */
type LigneRegimeGeneral = Exclude<CotisationSalarie, "csgDeductible" | "csgNonDeductibleEtCrds">

/** Une cotisation du régime général : parts salariale et patronale, chacune par tranches en part du plafond. */
export interface CotisationRegimeGeneral {
  salariale: TrancheCotisation[]
  patronale: TrancheCotisation[]
  /** Due seulement si le brut dépasse le plafond, et alors sur tout le brut dans la limite de la dernière tranche (CET). */
  auDelaDuPlafondSeulement?: boolean
  /** Due pour un salarié, pas pour un président assimilé salarié sans contrat de travail (assurance chômage, AGS…). */
  salariesSeulement?: boolean
}

/** Règles des cotisations du régime général : président de SASU (assimilé salarié) et salariés. */
export interface ReglesRegimeGeneral {
  /** Plafond annuel de la sécurité sociale (PASS), auquel se rapportent les tranches. */
  plafondSecuriteSociale: number
  cotisations: Record<LigneRegimeGeneral, CotisationRegimeGeneral>
  /** CSG et CRDS du salarié : assiette par tranches (part du brut retenue), taux. */
  csgCrds: { assiette: TrancheCotisation[]; csgDeductible: number; csgNonDeductible: number; crds: number }
  /** Réduction générale dégressive unique des cotisations patronales, pour les salariés. */
  reductionGenerale: { smicAnnuel: number; tMin: number; tDelta: number; puissance: number; plafondEnSmic: number }
}

/** Ce qui change, selon l'effectif de la société de portage, au bulletin d'un salarié porté (voir l'ADR 016). */
interface CotisationsSelonLEffectif {
  /** Remplace la ligne `fnal` du régime général. */
  fnal: CotisationRegimeGeneral
  /** Remplace la ligne `formationProfessionnelle` du régime général (contribution légale). */
  formationProfessionnelle: CotisationRegimeGeneral
  /** Contribution conventionnelle à la formation professionnelle de la branche, en plus de la légale. */
  formationConventionnelle: CotisationRegimeGeneral
  /** Participation des employeurs à l'effort de construction. */
  effortConstruction: CotisationRegimeGeneral
  /** Paramètre de la réduction générale qui dépend du taux du FNAL, à la place de celui du régime général. */
  tDeltaReductionGenerale: number
  /** Le versement mobilité est dû (à partir de 11 salariés). */
  versementMobiliteDu: boolean
  /** Le forfait social est dû sur la prévoyance patronale (à partir de 11 salariés). */
  forfaitSocialSurLaPrevoyanceDu: boolean
}

/**
 * Le portage salarial (voir l'ADR 016) : ce que la loi et la convention de branche fixent, identique dans toutes les
 * sociétés de portage. Les conditions propres à chaque société (frais de gestion, contrat, effectif…) sont des réglages
 * de l'activité, jamais des règles.
 */
export interface ReglesPortageSalarial {
  /** Indemnité d'apport d'affaires, en part du salaire de base. */
  indemniteApportDAffaires: { taux: number }
  /** Réserve financière (CDI) ou indemnité de précarité (CDD), en part du salaire de base. */
  reserveFinanciere: { taux: number }
  /** Revenu mensuel minimal d'un temps plein, en euros : le plancher de la convention, et le salaire du niveau le plus haut (expert). */
  minimumConventionnel: { mensuel: number; expert: number }
  /** Cotisations du cadre, ajoutées au bulletin d'un salarié. */
  cotisationsDuCadre: { apec: CotisationRegimeGeneral; prevoyanceCadres: CotisationRegimeGeneral }
  /**
   * Prélèvements sur la prévoyance patronale des cadres : la CSG et la CRDS du salarié, aux taux du régime général, sur
   * toute la contribution, sans abattement ; le forfait social de l'employeur, à ce taux, là où il est dû.
   */
  prelevementsSurLaPrevoyance: { forfaitSocial: number }
  /** Ce qui dépend de l'effectif de la société de portage. */
  selonLEffectif: Record<EffectifPortage, CotisationsSelonLEffectif>
}

/**
 * Une tranche du barème kilométrique : pour une distance annuelle `d` jusqu'à `jusquA` kilomètres (`null` : sans limite),
 * le montant est `d x taux + forfait`.
 */
interface TrancheKilometrique {
  jusquA: number | null
  taux: number
  forfait: number
}

/** Barème kilométrique des voitures, par puissance fiscale, et règles des trajets domicile-travail. */
export interface BaremeKilometrique {
  /** Majoration du montant pour un véhicule 100 % électrique (0,2 pour 20 %). */
  majorationElectrique: number
  voitures: Record<PuissanceFiscale, TrancheKilometrique[]>
  /** Distance retenue par trajet domicile-travail, sauf distance plus longue justifiée. */
  domicileTravail: { distanceMaxParTrajet: number }
}

/** Statut d'une activité, pour ce qui ne vaut que pour certains : un statut au réel, ou la micro-entreprise. */
export type StatutDActivite = StatutJuridique | "micro-entreprise"

/** Ce que le calcul d'un régime de zone suppose sans texte officiel pour le confirmer. */
interface HypotheseDeZone {
  texte: string
  /**
   * Statuts que l'hypothèse concerne (des `StatutDActivite`) : elle n'est montrée que pour eux. Absent : tous les statuts.
   * Des chaînes, parce qu'un fichier JSON importé ne garde pas ses valeurs littérales : regles.test.ts vérifie chacune.
   */
  statuts?: string[]
}

/**
 * Un régime d'exonération d'impôt sur les bénéfices en zone (ZFU-TE, QPV : voir l'ADR 017). Il s'applique aux activités
 * dont le début d'activité dans la zone tombe dans sa fenêtre : la création, ou l'installation dans la zone quand elle
 * suit la création (addendum du 2026-11-29). Exonération totale les premiers mois, comptés depuis ce mois, puis une part
 * exonérée par période de douze mois.
 */
export interface RegimeDeZone {
  id: string
  /** Sigle montré à l'utilisateur : « ZFU-TE », « QPV ». */
  nom: string
  /** Texte officiel du régime : la carte de l'activité y renvoie, sous ses conditions. */
  source: string
  /**
   * Premier et dernier mois de début d'activité dans la zone ouvrant droit au régime, « AAAA-MM ». Le nom date d'avant
   * l'installation après la création ; il est gardé, les outils pour l'IA le rendent tel quel.
   */
  creationDepuis: string
  creationJusquA: string
  moisExonerationTotale: number
  /** Part du bénéfice exonérée pendant chacune des périodes de douze mois qui suivent l'exonération totale. */
  partsExonereesEnsuite: number[]
  /** Bénéfice exonéré maximal par période de douze mois, en euros ; `null` : aucun plafond. */
  plafondAnnuel: number | null
  /** Conditions du régime que le simulateur ne vérifie pas, pour l'avertissement de l'activité (une suite de groupes nominaux). */
  conditionsNonVerifiees: string
  /** Parmi les professions libérales, seules celles de santé ont droit au régime. */
  liberauxHorsSanteExclus: boolean
  /** Ce que le calcul suppose sans texte officiel pour le confirmer : montré à l'utilisateur qui active le dispositif. */
  hypotheses: HypotheseDeZone[]
  /**
   * Hypothèse de plus, montrée seulement pour une activité installée dans la zone après sa création : les exclusions des
   * transferts que le simulateur ne vérifie pas, et, en QPV, ce que le texte ne dit pas en toutes lettres.
   */
  hypotheseDeLInstallation: string
}

/**
 * Versements sur un plan d'épargne retraite déduits du revenu global (article 163 quatervicies du CGI, ADR 021). Le
 * plafond des versements d'une année se calcule sur les revenus d'activité professionnelle de l'année précédente : les
 * règles d'une année servent donc deux fois, pour le plafond minimal de ses propres versements et pour le plafond
 * qu'elle prépare à l'année suivante.
 */
export interface ReglesEpargneRetraite {
  /** Part des revenus d'activité professionnelle d'une année qui fait le plafond des versements de la suivante (taux entre 0 et 1). */
  partDesRevenus: number
  /** Limite de ces revenus, en nombre de plafonds de la sécurité sociale de leur année. */
  revenusRetenusEnPlafonds: number
  /** Plafond minimal, en part du plafond de la sécurité sociale de l'année des revenus (taux entre 0 et 1). */
  minimumPartDuPlafond: number
  /**
   * Plafond de la sécurité sociale de l'année précédente, en euros : il donne le plafond minimal des versements de
   * l'année quand les revenus de l'année précédente ne sont pas dans la session.
   */
  plafondSecuriteSocialeAnneePrecedente: number
  /** Nombre d'années, après celle-ci, où la part inutilisée du plafond de l'année reste utilisable. */
  anneesDeReport: number
  deductionDuRevenuProfessionnel: ReglesDeductionDuRevenuProfessionnel
}

/**
 * Versements d'épargne retraite déduits du bénéfice d'un entrepreneur individuel au réel ou de la rémunération d'un
 * gérant majoritaire (article 154 bis du CGI, voir l'ADR 021) : la limite de l'année, calculée sur ce bénéfice ou cette
 * rémunération et sur le plafond de la sécurité sociale de la période d'activité.
 */
export interface ReglesDeductionDuRevenuProfessionnel {
  /** Part du revenu professionnel qui fait la limite (taux entre 0 et 1). */
  partDuRevenu: number
  /** Limite de ce revenu, en nombre de plafonds de la sécurité sociale. */
  revenuRetenuEnPlafonds: number
  /** Part ajoutée sur la fraction du revenu comprise entre un plafond et cette limite (taux entre 0 et 1). */
  partAuDelaDUnPlafond: number
  /** Limite minimale, en part du plafond de la sécurité sociale (taux entre 0 et 1). */
  minimumPartDuPlafond: number
}

/** Une tranche du barème de la contribution exceptionnelle : le taux de ce qui dépasse `aPartirDe`, jusqu'à la tranche suivante. */
export interface TrancheDeContribution {
  aPartirDe: number
  taux: number
}

/** Contributions sur les hauts revenus (ADR 022). */
export interface ReglesHautsRevenus {
  /** Contribution exceptionnelle (article 223 sexies du CGI). Le premier seuil du barème est celui du lissage. */
  contributionExceptionnelle: {
    bareme: Record<SituationDuFoyer, TrancheDeContribution[]>
    /** Lissage : le revenu fiscal de référence atteint `bond` fois la moyenne de ceux des deux années précédentes. */
    lissage: { bond: number }
  }
  /** Contribution différentielle (article 224 du CGI), revenus 2025 et suivants. */
  contributionDifferentielle: {
    /** `false` pour une année où elle n'existe pas (2024). */
    enVigueur: boolean
    tauxMinimal: number
    seuil: Record<SituationDuFoyer, number>
    /** Entrée progressive : jusqu'à `jusquA`, l'imposition minimale vaut `taux` de ce qui dépasse le seuil. */
    decote: { jusquA: Record<SituationDuFoyer, number>; taux: number }
    majorations: { couple: number; parPersonneACharge: number }
    /** La contribution exceptionnelle retenue est diminuée de la part des éléments retirés du revenu de référence (depuis 2026). */
    contributionExceptionnelleAuProrata: boolean
    acompte: { part: number }
  }
}

/** Marque des règles d'une période (`ReglesDeLaPeriode`). Elle n'existe qu'à la compilation : aucun objet ne porte cette clé. */
declare const PERIODE: unique symbol

/**
 * Les règles fiscales et sociales d'une année, lues par le moteur. Elles vivent dans `src/backend/regles/<année>.json`
 * (liste dans `src/backend/regles/index.ts`) : ajouter une année ne demande qu'un fichier et une ligne de cette liste.
 */
export interface ReglesFiscales {
  annee: number
  IR: {
    bareme: TrancheIR[]
    plafonnementQuotientFamilial: { avantageMaxParDemiPart: number }
    decote: { taux: number; forfaitSeul: number; forfaitCouple: number }
    abattementSalaires: { taux: number; minimum: number; maximum: number }
    /** Abattement de 10 % des pensions (ADR 023) : `minimum` par titulaire de pensions, `maximum` pour le foyer. */
    abattementPensions: { taux: number; minimum: number; maximum: number }
    partsParEnfant: { deuxPremiers: number; suivants: number }
    epargneRetraite: ReglesEpargneRetraite
  }
  baremeKilometrique: BaremeKilometrique
  IS: {
    tauxReduit: number
    plafondTauxReduit: number
    tauxNormal: number
    /** Imputation d'un déficit sur les bénéfices suivants : au plus le plafond fixe, plus une part du bénéfice qui le dépasse. */
    reportEnAvantDesDeficits: { plafondFixe: number; partAuDela: number }
  }
  dividendes: { tauxIrForfaitaire: number; prelevementsSociaux: number; abattementBareme: number; csgDeductible: number }
  /** Revenus fonciers de la location nue (ADR 024). */
  revenusFonciers: {
    microFoncier: { seuil: number; abattement: number }
    deficit: { plafond: number; plafondMajore: number; derniereAnneeDesTravauxEnergetiques: number; dureeDuReport: number }
    prelevementsSociaux: { taux: number; csgDeductible: number }
  }
  /** Contributions sur les hauts revenus, par foyer fiscal (ADR 022). */
  hautsRevenus: ReglesHautsRevenus
  regimeGeneral: ReglesRegimeGeneral
  /** Portage salarial : convention de branche et cotisations propres au salarié porté (voir l'ADR 016). */
  portageSalarial: ReglesPortageSalarial
  TNS: ReglesTNS
  /** Professions libérales réglementées : professions proposées, caisses et leurs barèmes (voir l'ADR 015). */
  liberauxReglementes: ReglesLiberauxReglementes
  protectionSociale: {
    /** Revenu soumis à cotisations qui valide un trimestre de retraite. */
    revenuParTrimestre: number
    tauxRetraiteDeBase: number
    partRetraiteDeBaseMicro: TauxMicro
  }
  EURL: { seuilDividendesPartDuCapital: number }
  /** Réserve légale des sociétés à l'IS : une part du bénéfice y est affectée tant qu'elle n'atteint pas une part du capital. */
  reserveLegale: { partDuBenefice: number; plafondPartDuCapital: number }
  /** Seuils de la franchise en base de TVA : au-delà du seuil de base l'année suivante, au-delà du seuil majoré immédiatement. */
  TVA: Record<"services" | "vente", { franchiseBase: number; seuilMajore: number }>
  /** Cotisation foncière des entreprises d'une activité créée récemment : part due l'année de création et la suivante. */
  CFE: { partDueAnneeDeCreation: number; partDueAnneeSuivante: number }
  /** Exonération d'impôt sur les bénéfices d'une activité implantée en zone : un régime par fenêtre de création (voir l'ADR 017). */
  exonerationsDeZone: { regimes: RegimeDeZone[] }
  microEntreprise: {
    plafonds: { services: number; vente: number }
    cotisations: TauxMicro
    /**
     * Contribution à la formation professionnelle, en part du chiffre d'affaires : elle s'ajoute aux cotisations, l'ACRE
     * ne la réduit pas et elle n'ouvre aucun droit à la retraite.
     */
    formationProfessionnelle: TauxMicro
    /** Réduction de l'ACRE sur toute l'année, quand la date de création de la micro-entreprise n'est pas connue. */
    reductionACRE: number
    /**
     * ACRE quand la date de création est connue : du mois de création à la fin du n-ième trimestre civil suivant, avec
     * la réduction de la dernière entrée dont le mois « AAAA-MM » ne dépasse pas celui de la création.
     */
    ACRE: { trimestresCivilsApresLeDebut: number; reductionsParDateDeCreation: { aPartirDe: string; reduction: number }[] }
    abattement: TauxMicro & { minimum: number }
    versementLiberatoire: { plafondRfrParPart: number; taux: TauxMicro }
  }
  /** Jamais présente : les règles d'une année entière ne portent pas la marque de celles d'une période (ci-dessous). */
  readonly [PERIODE]?: never
}

/**
 * Les règles qu'une activité applique pour sa période d'activité dans l'année : celles de l'année, avec, l'année de sa
 * création, des plafonds et des limites réduits aux mois d'activité, et avant sa création, ni minimum ni forfait
 * (annee-de-creation.ts, ADR 020). Elles ont la forme des règles de l'année, mais le compilateur les en distingue :
 *   - un calcul de cotisations ou de société les accepte (`ReglesApplicables`) ;
 *   - une fonction qui veut les montants de l'année entière (épargne retraite, notes, profession, zone) demande des
 *     `ReglesFiscales` et les refuse : lui passer un plafond de la sécurité sociale réduit ne compile pas.
 * Qui tient des règles de période et veut l'année entière passe par `reglesDeLAnneeEntiere`.
 */
export type ReglesDeLaPeriode = Omit<ReglesFiscales, typeof PERIODE> & {
  readonly [PERIODE]: true
  /** Les règles de l'année entière, dont celles-ci sont tirées. */
  readonly anneeEntiere: ReglesFiscales
}

/** Les règles que reçoit un calcul qui vaut pour une année entière comme pour une période : il les applique sans les juger. */
export type ReglesApplicables = ReglesFiscales | ReglesDeLaPeriode

/** Les règles de l'année entière : celles dont des règles de période sont tirées, ou les règles elles-mêmes. */
export function reglesDeLAnneeEntiere(regles: ReglesApplicables): ReglesFiscales {
  return "anneeEntiere" in regles ? regles.anneeEntiere : regles
}

/*
 * Règles par année (convention : ADR 007, l'année N d'un fichier est celle de l'activité et des revenus).
 * Une année après la dernière connue reprend les dernières règles, avec un avertissement : l'écart vient surtout de
 * la revalorisation annuelle des seuils, que l'on ne peut pas deviner. Une année avant la première connue n'est pas
 * simulée : les règles ont changé de structure (assiette des indépendants avant 2025, taux micro de 2024, etc.) et
 * reprendre celles de 2024 donnerait des résultats faux sans qu'on puisse le chiffrer.
 */
const REGLES_PAR_ANNEE: ReadonlyMap<number, ReglesFiscales> = new Map(FICHIERS_DE_REGLES.map(regles => [regles.annee, regles]))

/** Les règles de chaque année connue, de la plus ancienne à la plus récente. */
export function reglesDesAnneesConnues(): ReglesFiscales[] {
  return [...REGLES_PAR_ANNEE.values()]
}

/** Première année dont le simulateur connaît les règles ; la dernière est `ANNEE_COURANTE`. */
export const PREMIERE_ANNEE_DES_REGLES = Math.min(...REGLES_PAR_ANNEE.keys())

/**
 * Les règles publiées pour une année, sans reprise des dernières connues : pour un calcul figé sur une année précise
 * (cas de référence, montages types), qui ne doit pas changer quand une année plus récente est ajoutée. Une année
 * sans fichier de règles est une erreur de programmation, pas une situation de l'utilisateur.
 */
export function reglesPubliees(annee: number): ReglesFiscales {
  const regles = REGLES_PAR_ANNEE.get(annee)
  if (!regles) throw new Error(`Aucun fichier de règles pour l'année ${annee}.`)
  return regles
}

/**
 * La plus ancienne des années données que le simulateur sait simuler : une année d'avant les premières règles connues
 * ne l'est pas. `undefined` quand aucune ne l'est.
 */
export function premiereAnneeSimulable(annees: number[]): number | undefined {
  const simulables = annees.filter(annee => annee >= PREMIERE_ANNEE_DES_REGLES)
  return simulables.length > 0 ? Math.min(...simulables) : undefined
}

/** Les règles qui s'appliquent à une année, ou la raison pour laquelle l'année ne peut pas être simulée. */
export type ReglesDeLAnnee = { regles: ReglesFiscales; avertissement: string | null } | { regles: null; erreur: string }

/*
 * Il n'y a pas de « règles en vigueur » par défaut : chaque fonction du moteur reçoit les règles de l'année qu'elle
 * calcule. Un appel qui oublierait l'année est une erreur de compilation, au lieu d'un calcul silencieux avec les
 * règles de l'année en cours.
 */
export function reglesDeLAnnee(annee: number): ReglesDeLAnnee {
  const connues = REGLES_PAR_ANNEE.get(annee)
  if (connues) return { regles: connues, avertissement: null }
  if (annee > ANNEE_COURANTE) {
    return {
      regles: reglesPubliees(ANNEE_COURANTE),
      avertissement: `Les règles de ${annee} ne sont pas encore connues : ${annee} est simulée avec celles de ${ANNEE_COURANTE}, les dernières connues. Les seuils et barèmes revalorisés chaque année (plafond de la sécurité sociale, SMIC, barème de l'impôt) n'en tiennent pas compte.`
    }
  }
  return { regles: null, erreur: `Le simulateur ne connaît pas les règles d'avant ${PREMIERE_ANNEE_DES_REGLES} : l'année ${annee} n'est pas simulée.` }
}
