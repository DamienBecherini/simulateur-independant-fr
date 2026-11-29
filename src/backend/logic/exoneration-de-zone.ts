// src/backend/logic/exoneration-de-zone.ts
// Exonération d'impôt sur les bénéfices d'une activité implantée en zone (ZFU-TE, QPV : voir l'ADR 017). L'activité porte
// une case cochée (`implantationEnZone`) ; le régime, le taux de l'année et le plafond se déduisent du mois de son début
// d'activité dans la zone, sa création ou son installation dans la zone quand elle suit la création (addendum du
// 2026-11-29), et des règles de l'année. Ce module tient le calendrier de l'exonération et son plafond, dit ce que la
// zone donne à une activité une année donnée, calcule son bénéfice exonéré et rédige ce que l'activité en montre : sa
// note, ses avertissements.

import type { ActivityResult, Company, ExonerationDeZoneDeLActivite, MicroEntreprise } from "../../types.js"
import { euros, pourcentDeNombre } from "./format.js"
import { ecrireMois, libelleDuMois, lireMois, moisDuRang, rangDuMois, type MoisCivil } from "./mois-civil.js"
import type { RegimeDeZone, ReglesFiscales, StatutDActivite } from "./regles.js"

/** Ce que la zone lit d'une activité : sa case, sa date de création, et son statut (certaines hypothèses en dépendent). */
type ActiviteEnZone = Pick<Company, "type" | "legalStatus" | "implantationEnZone" | "dateDeCreation"> | Pick<MicroEntreprise, "type" | "implantationEnZone" | "dateDeCreation">
type ReglesDeZone = Pick<ReglesFiscales, "exonerationsDeZone">

// --- Calendrier et plafond de l'exonération ---

/**
 * Le régime de zone d'une activité d'après le mois de son début d'activité dans la zone (sa création, ou son installation
 * dans la zone quand elle suit la création) : celui dont la fenêtre le contient ; `null` s'il n'y en a pas.
 */
export function regimeDeZone(debutDansLaZone: MoisCivil, regles: ReglesDeZone): RegimeDeZone | null {
  const debut = ecrireMois(debutDansLaZone)
  return regles.exonerationsDeZone.regimes.find(regime => regime.creationDepuis <= debut && debut <= regime.creationJusquA) ?? null
}

/** Part du bénéfice exonérée un mois donné, d'après son rang depuis le début d'activité dans la zone (0 pour celui-ci) ; 0 avant. */
function partExonereeDuMois(rang: number, regime: RegimeDeZone): number {
  if (rang < 0) return 0
  if (rang < regime.moisExonerationTotale) return 1
  return regime.partsExonereesEnsuite[Math.floor((rang - regime.moisExonerationTotale) / 12)] ?? 0
}

/** Moyenne de taux mensuels ; des mois au même taux donnent ce taux, sans erreur d'arrondi (douze fois 0,6 font 0,6). */
function moyenne(taux: number[]): number {
  if (taux.length === 0) return 0
  if (taux.every(t => t === taux[0])) return taux[0]
  return taux.reduce((somme, t) => somme + t, 0) / taux.length
}

/** L'exonération de zone d'une activité sur une année. */
export interface ExonerationDeZone {
  regime: RegimeDeZone
  /** Mois d'activité de l'année : douze, ou moins l'année de création. */
  moisDActivite: number
  /** Mois d'activité de l'année dans la zone : moins que `moisDActivite` l'année d'une installation après la création. */
  moisDansLaZone: number
  /**
   * Part du bénéfice de l'année exonérée (0 à 1) : la moyenne des taux de ses mois d'activité, ceux d'avant l'installation
   * dans la zone comptant pour 0.
   */
  partExoneree: number
  /** Bénéfice exonéré maximal de l'année, au prorata des mois d'activité dans la zone ; `null` : aucun plafond. */
  plafond: number | null
  /** Dernier mois exonéré en totalité, et dernier mois exonéré en partie. */
  finExonerationTotale: MoisCivil
  fin: MoisCivil
}

/**
 * L'exonération de zone d'une activité pour une année, d'après le mois de son début d'activité dans la zone ; `null` si
 * aucun régime ne le couvre. `creation`, quand il précède ce mois, est celui de la création de l'activité, installée dans
 * la zone plus tard : ses mois d'activité d'avant l'installation ne sont pas exonérés. Chaque mois d'activité de l'année a
 * son taux, d'après son rang depuis le début d'activité dans la zone ; le bénéfice de l'année est réputé réparti également
 * entre eux (choix de modélisation : aucun texte ne fixe la répartition d'une année à cheval sur deux taux). Avant le
 * début d'activité dans la zone ou après la dernière période, la part exonérée est nulle.
 */
export function exonerationDeZoneDeLAnnee(debutDansLaZone: MoisCivil, annee: number, regles: ReglesDeZone, creation: MoisCivil = debutDansLaZone): ExonerationDeZone | null {
  const regime = regimeDeZone(debutDansLaZone, regles)
  if (!regime) return null
  const debut = rangDuMois(debutDansLaZone)
  const premierMois = Math.min(debut, rangDuMois(creation))
  const rangs = Array.from({ length: 12 }, (_, mois) => annee * 12 + mois).filter(rang => rang >= premierMois)
  const taux = rangs.map(rang => partExonereeDuMois(rang - debut, regime))
  const moisDansLaZone = rangs.filter(rang => rang >= debut).length
  return {
    regime,
    moisDActivite: taux.length,
    moisDansLaZone,
    partExoneree: moyenne(taux),
    plafond: regime.plafondAnnuel === null ? null : (regime.plafondAnnuel * moisDansLaZone) / 12,
    finExonerationTotale: moisDuRang(debut + regime.moisExonerationTotale - 1),
    fin: moisDuRang(debut + regime.moisExonerationTotale + regime.partsExonereesEnsuite.length * 12 - 1)
  }
}

/**
 * Bénéfice exonéré d'impôt de l'année : la part du bénéfice imposable réalisée dans la zone, multipliée par la part
 * exonérée, dans la limite du plafond (BOI-BIC-CHAMP-80-10-20-40, § 260 : le plafond s'applique après le taux dégressif).
 * Le bénéfice imposable s'entend après imputation des déficits antérieurs (§ 100) ; une perte n'exonère rien.
 */
export function beneficeExonereEnZone(beneficeImposable: number, partDansLaZone: number, exoneration: Pick<ExonerationDeZone, "partExoneree" | "plafond">): number {
  const exonere = Math.max(0, beneficeImposable) * Math.min(1, Math.max(0, partDansLaZone)) * exoneration.partExoneree
  return exoneration.plafond === null ? exonere : Math.min(exonere, exoneration.plafond)
}

// --- Ce que la zone donne à une activité ---

/**
 * Le début d'activité dans la zone : la création, ou l'installation dans la zone quand elle la suit. `installation` est
 * renseigné seulement dans ce second cas, ou quand la date de création manque.
 */
export interface DebutDansLaZone {
  debut: MoisCivil
  creation: MoisCivil | null
  installation: MoisCivil | null
}

/**
 * Ce que l'implantation en zone donne à une activité une année : un régime et son taux, ou la raison pour laquelle
 * aucun ne s'applique (sans date de création ni d'installation, le régime ne peut pas être déduit ; hors de toute
 * fenêtre, il n'y en a pas).
 */
export type ZoneDeLActivite =
  | { etat: "sansDateDeCreation" }
  | { etat: "sansRegime"; dates: DebutDansLaZone }
  | { etat: "applicable"; exoneration: ExonerationDeZone; dates: DebutDansLaZone; partDansLaZone: number; /** Hypothèses du régime qui concernent le statut de l'activité, et son installation. */ hypotheses: string[] }

/**
 * Les hypothèses d'un régime qui concernent un statut : une hypothèse propre à l'entreprise individuelle n'est pas
 * montrée à une société ni à une micro-entreprise. Celle de l'installation dans la zone après la création ne l'est qu'à
 * une activité installée ainsi.
 */
export function hypothesesDuRegime(regime: Pick<RegimeDeZone, "hypotheses" | "hypotheseDeLInstallation">, statut: StatutDActivite, installeeApresLaCreation = false): string[] {
  const duStatut = regime.hypotheses.filter(hypothese => !hypothese.statuts || hypothese.statuts.includes(statut)).map(hypothese => hypothese.texte)
  return installeeApresLaCreation ? [...duStatut, regime.hypotheseDeLInstallation] : duStatut
}

const statutDeLActivite = (activite: ActiviteEnZone): StatutDActivite => (activite.type === "micro-entreprise" ? activite.type : activite.legalStatus)

/**
 * Le début d'activité dans la zone : l'installation si elle suit la création, sinon la création. Une installation
 * antérieure à la création est impossible : la création l'emporte. `null` sans aucune des deux dates.
 */
export function debutDansLaZone(activite: ActiviteEnZone): DebutDansLaZone | null {
  const creation = lireMois(activite.dateDeCreation)
  const installation = lireMois(activite.implantationEnZone?.installation)
  if (installation && (!creation || ecrireMois(installation) > ecrireMois(creation))) return { debut: installation, creation, installation }
  return creation ? { debut: creation, creation, installation: null } : null
}

/** L'implantation en zone de l'activité pour l'année ; `null` si la case n'est pas cochée. */
export function zoneDeLActivite(activite: ActiviteEnZone, annee: number, regles: ReglesDeZone): ZoneDeLActivite | null {
  if (!activite.implantationEnZone) return null
  const dates = debutDansLaZone(activite)
  if (!dates) return { etat: "sansDateDeCreation" }
  const exoneration = exonerationDeZoneDeLAnnee(dates.debut, annee, regles, dates.creation ?? dates.debut)
  if (!exoneration) return { etat: "sansRegime", dates }
  const installeeApres = dates.installation !== null && dates.creation !== null
  return { etat: "applicable", exoneration, dates, partDansLaZone: activite.implantationEnZone.partDuChiffreDAffaires ?? 1, hypotheses: hypothesesDuRegime(exoneration.regime, statutDeLActivite(activite), installeeApres) }
}

/** « Créée en mars 2019, installée dans la zone en septembre 2023 », « Installée dans la zone en avril 2026 », « Créée en mars 2024 ». */
function datesDeLActivite({ creation, installation }: DebutDansLaZone): string {
  if (installation && creation) return `Créée en ${libelleDuMois(creation)}, installée dans la zone en ${libelleDuMois(installation)}`
  if (installation) return `Installée dans la zone en ${libelleDuMois(installation)}`
  return `Créée en ${libelleDuMois(creation!)}`
}

/** « une activité créée en mars 2014 », « une activité installée dans la zone en avril 2031 ». */
function activiteDatee({ debut, installation }: DebutDansLaZone): string {
  return installation ? `une activité installée dans la zone en ${libelleDuMois(debut)}` : `une activité créée en ${libelleDuMois(debut)}`
}

/**
 * Ce que dit la colonne du portage salarial d'une activité qui serait exonérée cette année : rien à exonérer, le salarié
 * porté touchant un salaire, sans bénéfice (ADR 016, addendum du 2026-11-22). `null` sans exonération à perdre.
 */
export function noteDuPortageEnZone(activite: ActiviteEnZone, annee: number, regles: ReglesDeZone): string | null {
  const zone = zoneDeLActivite(activite, annee, regles)
  if (zone?.etat !== "applicable" || zone.exoneration.partExoneree <= 0) return null
  return `${zone.exoneration.regime.nom} : aucune exonération d'impôt en portage salarial, qui verse un salaire et n'a pas de bénéfice à exonérer.`
}

/** Ce qu'un calcul de bénéfice doit connaître de l'exonération : la part réalisée dans la zone, le taux de l'année, le plafond. */
export interface ParametresDExoneration {
  partDansLaZone: number
  partExoneree: number
  plafond: number | null
}

/** Les paramètres de l'exonération de l'année, pour le calcul de l'activité ; `undefined` quand rien n'est exonérable. */
export function parametresDExoneration(zone: ZoneDeLActivite | null): ParametresDExoneration | undefined {
  if (zone?.etat !== "applicable" || zone.exoneration.partExoneree <= 0) return undefined
  return { partDansLaZone: zone.partDansLaZone, partExoneree: zone.exoneration.partExoneree, plafond: zone.exoneration.plafond }
}

/** Bénéfice exonéré d'impôt de l'activité cette année, d'après son bénéfice imposable ; 0 sans exonération. */
export function beneficeExonereDeLActivite(zone: ZoneDeLActivite | null, beneficeImposable: number): number {
  const parametres = parametresDExoneration(zone)
  return parametres ? beneficeExonereEnZone(beneficeImposable, parametres.partDansLaZone, parametres) : 0
}

/** Ce que le calcul de l'activité a donné, et ce qui change le discours : versement libératoire, recettes libérales. */
export interface CalculEnZone {
  beneficeExonere: number
  /** Micro-entreprise au versement libératoire cette année : l'exonération, calculée sur un bénéfice, ne joue pas. */
  versementLiberatoire?: boolean
  /** Recettes d'une profession libérale qui n'est pas, à coup sûr, une profession de santé. */
  recettesLiberales?: boolean
}

const pourcentage = (part: number) => pourcentDeNombre(part * 100, 1)

/** « Exonération totale jusqu'à fin décembre 2028, puis dégressive (60 %, 40 %, 20 %) jusqu'à fin décembre 2031. » */
function calendrier({ regime, finExonerationTotale, fin }: ExonerationDeZone, annee: number): string {
  const parts = regime.partsExonereesEnsuite.map(pourcentage).join(", ")
  const totaleEnCours = finExonerationTotale.annee > annee || (finExonerationTotale.annee === annee && finExonerationTotale.mois === 12)
  if (totaleEnCours) return `Exonération totale jusqu'à fin ${libelleDuMois(finExonerationTotale)}, puis dégressive (${parts}) jusqu'à fin ${libelleDuMois(fin)}.`
  return `Exonération dégressive (${parts} par périodes de douze mois) jusqu'à fin ${libelleDuMois(fin)}.`
}

/** « ZFU-TE : créations ou installations dans la zone de janvier 2015 à décembre 2025 ; QPV : de janvier 2026 à décembre 2030 ». */
function fenetresDesRegimes(regles: ReglesDeZone): string {
  return regles.exonerationsDeZone.regimes
    .map((regime, i) => `${regime.nom} : ${i === 0 ? "créations ou installations dans la zone " : ""}de ${libelleDuMois(lireMois(regime.creationDepuis)!)} à ${libelleDuMois(lireMois(regime.creationJusquA)!)}`)
    .join(" ; ")
}

/**
 * Ce que la fiche de l'activité dit de la case cochée, d'après sa date de création et celle de son installation dans la
 * zone : le régime et son calendrier, ou la raison pour laquelle rien n'est exonéré, et les hypothèses du calcul à
 * montrer (ADR 017, décision 5). `null` si la case n'est pas cochée.
 */
export function descriptionDeLaZone(activite: ActiviteEnZone, annee: number, regles: ReglesDeZone): { texte: string; hypotheses: string[] } | null {
  const zone = zoneDeLActivite(activite, annee, regles)
  if (!zone) return null
  if (zone.etat === "sansDateDeCreation") {
    const sigles = regles.exonerationsDeZone.regimes.map(regime => regime.nom).join(" ou ")
    return { texte: `Indiquez la date de création de l'activité, plus haut : le régime (${sigles}) et le taux d'exonération en dépendent. Rien n'est exonéré en attendant.`, hypotheses: [] }
  }
  if (zone.etat === "sansRegime") {
    return { texte: `Aucun régime d'exonération pour ${activiteDatee(zone.dates)} (${fenetresDesRegimes(regles)}). Rien n'est exonéré.`, hypotheses: [] }
  }
  const { regime, finExonerationTotale, fin } = zone.exoneration
  const dates = datesDeLActivite(zone.dates)
  if (fin.annee < annee) return { texte: `${dates} : régime ${regime.nom}, dont l'exonération est terminée depuis fin ${libelleDuMois(fin)}.`, hypotheses: [] }
  const parts = regime.partsExonereesEnsuite.map(pourcentage)
  const degressif = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} et ${parts[parts.length - 1]}` : parts.join("")
  const plafond = regime.plafondAnnuel === null ? "Aucun plafond annuel." : `Bénéfice exonéré plafonné à ${euros(regime.plafondAnnuel)} par an.`
  return {
    texte: `${dates} : régime ${regime.nom}. Bénéfice exonéré d'impôt en totalité jusqu'à fin ${libelleDuMois(finExonerationTotale)}, puis à ${degressif} par périodes de douze mois, jusqu'à fin ${libelleDuMois(fin)}. ${plafond}`,
    hypotheses: zone.hypotheses
  }
}

/** Ce que l'activité montre de son implantation en zone : le détail chiffré, la note de l'année, les avertissements. */
export interface DetailDeLaZone {
  exonerationDeZone?: ExonerationDeZoneDeLActivite
  dispositifs: string[]
  warnings: string[]
}

const SANS_ZONE: DetailDeLaZone = { dispositifs: [], warnings: [] }

/** Case cochée sans régime applicable : rien n'est exonéré, et la note dit pourquoi. */
function detailSansRegime(sansExoneration: "sansDateDeCreation" | "sansRegime", note: string): DetailDeLaZone {
  return { exonerationDeZone: { partExoneree: 0, partDansLaZone: 1, beneficeExonere: 0, plafondAtteint: false, sansExoneration, hypotheses: [] }, dispositifs: [note], warnings: [] }
}

/** Ce que tout détail d'un régime applicable porte : le régime, la part dans la zone, le calendrier, le plafond, les hypothèses. */
function communAuRegime({ exoneration, partDansLaZone, hypotheses }: Extract<ZoneDeLActivite, { etat: "applicable" }>) {
  const { regime } = exoneration
  return {
    regime: regime.id,
    nom: regime.nom,
    partDansLaZone,
    finExonerationTotale: ecrireMois(exoneration.finExonerationTotale),
    fin: ecrireMois(exoneration.fin),
    ...(exoneration.plafond === null ? {} : { plafond: exoneration.plafond }),
    hypotheses
  }
}

/** La note d'une exonération appliquée : son taux, son montant, le plafond s'il est atteint, puis le calendrier. */
function noteDeLExoneration(exoneration: ExonerationDeZone, partDansLaZone: number, beneficeExonere: number, plafondAtteint: boolean, annee: number): string {
  const taux = `à ${pourcentage(exoneration.partExoneree)} en ${annee}`
  const dansLaZone = partDansLaZone < 1 ? ` (${pourcentage(partDansLaZone)} du chiffre d'affaires réalisé dans la zone)` : ""
  const plafond = plafondAtteint ? ` : plafond de ${euros(exoneration.plafond ?? 0)} atteint` : ""
  const chiffre = beneficeExonere > 0 ? `bénéfice exonéré d'impôt ${taux}${dansLaZone}, soit ${euros(beneficeExonere)}${plafond}` : `exonération d'impôt ${taux}, sans bénéfice imposable à exonérer cette année`
  return `${exoneration.regime.nom} : ${chiffre}. ${calendrier(exoneration, annee)}`
}

/**
 * L'avertissement des conditions non vérifiées : sa phrase d'annonce, puis le texte entier, celui des avertissements de
 * l'activité (exports, outils pour l'IA, comparateur). La carte de l'activité n'en montre que l'annonce et déplie le reste.
 */
function conditionsNonVerifiees(regime: RegimeDeZone): NonNullable<ExonerationDeZoneDeLActivite["conditionsNonVerifiees"]> {
  const resume = `Exonération ${regime.nom} appliquée sans vérifier ses conditions`
  return { resume, avertissement: `${resume} : ${regime.conditionsNonVerifiees}. Hypothèses du calcul dans la fiche de l'activité.`, source: regime.source }
}

/** Les avertissements d'une exonération appliquée : les conditions non vérifiées, et le rappel sur les recettes libérales. */
function avertissementsDeLExoneration({ regime }: ExonerationDeZone, recettesLiberales: boolean | undefined): string[] {
  const conditions = conditionsNonVerifiees(regime).avertissement
  const liberales = `Recettes libérales en ${regime.nom} : parmi les professions libérales, seules les professions de santé ont droit à cette exonération.`
  return regime.liberauxHorsSanteExclus && recettesLiberales ? [conditions, liberales] : [conditions]
}

/**
 * Le détail de l'implantation en zone d'une activité pour l'année. Rien si la case n'est pas cochée, ni avant la création
 * de l'activité. Les avertissements (conditions non vérifiées, recettes libérales) n'accompagnent qu'une exonération
 * effectivement appliquée : une exonération terminée, ou écartée par le versement libératoire, n'en a pas besoin.
 */
export function detailDeLaZone(zone: ZoneDeLActivite | null, annee: number, regles: ReglesDeZone, calcul: CalculEnZone): DetailDeLaZone {
  if (!zone) return SANS_ZONE
  if (zone.etat === "sansDateDeCreation") {
    return detailSansRegime("sansDateDeCreation", "Implantation en zone : indiquez le mois de création de l'activité dans sa fiche. Le régime et le taux d'exonération en dépendent ; rien n'est exonéré en attendant.")
  }
  if (zone.etat === "sansRegime") {
    return detailSansRegime("sansRegime", `Implantation en zone : aucun régime d'exonération d'impôt pour ${activiteDatee(zone.dates)} (${fenetresDesRegimes(regles)}).`)
  }

  const { exoneration, partDansLaZone } = zone
  const { regime } = exoneration
  // Avant la création, ou avant l'installation dans la zone : rien à dire cette année.
  if (exoneration.moisDansLaZone === 0) return SANS_ZONE
  const commun = communAuRegime(zone)
  if (exoneration.partExoneree <= 0) {
    return {
      exonerationDeZone: { ...commun, partExoneree: 0, beneficeExonere: 0, plafondAtteint: false, sansExoneration: "terminee" },
      dispositifs: [`${regime.nom} : exonération d'impôt terminée depuis fin ${libelleDuMois(exoneration.fin)}.`],
      warnings: []
    }
  }
  if (calcul.versementLiberatoire) {
    const note = `${regime.nom} : aucune exonération d'impôt avec le versement libératoire, qui porte sur le chiffre d'affaires et non sur un bénéfice. Pour en bénéficier, renoncez au versement libératoire jusqu'à fin ${libelleDuMois(exoneration.fin)}.`
    return { exonerationDeZone: { ...commun, partExoneree: exoneration.partExoneree, beneficeExonere: 0, plafondAtteint: false, sansExoneration: "versementLiberatoire" }, dispositifs: [], warnings: [note] }
  }

  const plafondAtteint = exoneration.plafond !== null && calcul.beneficeExonere > 0 && calcul.beneficeExonere >= exoneration.plafond - 0.5
  return {
    exonerationDeZone: { ...commun, partExoneree: exoneration.partExoneree, beneficeExonere: Math.round(calcul.beneficeExonere), plafondAtteint, conditionsNonVerifiees: conditionsNonVerifiees(regime) },
    dispositifs: [noteDeLExoneration(exoneration, partDansLaZone, calcul.beneficeExonere, plafondAtteint, annee)],
    warnings: avertissementsDeLExoneration(exoneration, calcul.recettesLiberales)
  }
}

/** Le résultat de l'activité, complété de son implantation en zone : la note rejoint ses dispositifs, les avertissements les siens. */
export function avecLaZone(resultat: ActivityResult, detail: DetailDeLaZone): ActivityResult {
  if (!detail.exonerationDeZone && detail.dispositifs.length === 0 && detail.warnings.length === 0) return resultat
  const dispositifs = [...(resultat.dispositifs ?? []), ...detail.dispositifs]
  return {
    ...resultat,
    ...(detail.exonerationDeZone ? { exonerationDeZone: detail.exonerationDeZone } : {}),
    ...(dispositifs.length > 0 ? { dispositifs } : {}),
    warnings: [...resultat.warnings, ...detail.warnings]
  }
}
