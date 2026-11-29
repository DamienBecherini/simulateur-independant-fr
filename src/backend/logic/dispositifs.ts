// src/backend/logic/dispositifs.ts

/*
 * Dispositifs de la micro-entreprise et de la CFE limités dans le temps, d'après le mois de création d'une activité
 * (« AAAA-MM », mois-civil.ts) (phase 13, point 6) :
 * - plafonds du régime micro au prorata des jours d'activité l'année de création (service-public.fr, F32353), et chiffre
 *   d'affaires des micro-entreprises d'un même titulaire, réuni pour ces plafonds ;
 * - ACRE d'une micro-entreprise, du mois de création à la fin du 3e trimestre civil suivant (F11677), avec la réduction
 *   de sa date de création (50 %, ou 25 % pour une création depuis le 1er juillet 2026) ;
 * - CFE non due l'année de création, base réduite de moitié l'année suivante (article 1478 II du CGI).
 * Les valeurs (trimestres, réductions, parts dues) sont dans les règles de chaque année. Sans date de création, rien ne
 * change : l'ACRE réduit les cotisations de toute l'année, les plafonds ne sont pas proratisés, la CFE est comptée.
 * La sortie du régime micro sur plusieurs années est dans sortie-du-regime-micro.ts, l'exonération en zone dans
 * exoneration-de-zone.ts.
 */

import type { FinancialFlow, MicroEntreprise, MonthlyGridData } from "../../types.js"
import { appliquerTaux, type ChiffreAffairesMicro } from "./calculsAE.js"
import { euros, pourcentDeNombre } from "./format.js"
import { ecrireMois, joursDActivite, libelleDuMois, lireMois, moisDuRang, rangDuMois, type MoisCivil } from "./mois-civil.js"
import type { ReglesFiscales } from "./regles.js"
import { entreprisesDuTitulaire, type Relations } from "./regles-de-structure.js"
import { totalDeLaGrille } from "./total-de-la-grille.js"

/** Le prorata des plafonds se calcule sur 365 jours (service-public.fr, F32353 : plafond x jours d'existence / 365). */
const JOURS_DU_PRORATA = 365

/**
 * Part des plafonds du régime micro qui s'applique cette année : au prorata des jours d'activité l'année de la création
 * (sauf création en janvier : année entière), l'année entière sinon ou sans date de création.
 */
export function prorataDesPlafonds(creation: MoisCivil | null, annee: number): number {
  if (creation?.annee !== annee) return 1
  return Math.min(1, joursDActivite(creation) / JOURS_DU_PRORATA)
}

/** Chiffre d'affaires d'une micro-entreprise par nature, sur les mois choisis de la grille (tous par défaut). */
export function chiffreAffairesDeLaMicro(monthlyData: MonthlyGridData, microId: string, mois?: number[]): ChiffreAffairesMicro {
  const grille = mois === undefined ? monthlyData : monthlyData.filter(m => mois.includes(m.month))
  const total = (type: FinancialFlow["type"]) => totalDeLaGrille(grille, microId, type)
  return { caVente: total("ca_micro_vente"), caServicesBic: total("ca_micro_services_bic"), caServicesBnc: total("ca_micro_services_bnc") }
}

/**
 * Les micro-entreprises du titulaire de celle-ci, elle comprise. Une personne n'a qu'une entreprise individuelle : les
 * plafonds du régime micro et de la franchise de TVA s'apprécient sur leur chiffre d'affaires réuni (voir
 * `entreprisesDuTitulaire`, regles-de-structure.ts). Une seule, presque toujours.
 */
export function microsReunies<M extends { id: string; type: string; legalStatus?: string }>(session: { entities: M[]; relationships?: Relations }, microId: string): M[] {
  return entreprisesDuTitulaire(session, microId).filter(e => e.type === "micro-entreprise")
}

/**
 * Chiffre d'affaires réuni de plusieurs micro-entreprises, par nature. Les prestations BNC de celles de `sansLesBnc`
 * n'y sont pas : ce sont des soins exonérés de TVA, qui ne comptent pas pour la franchise (calculsAE.ts).
 */
export function chiffreAffairesReuni(monthlyData: MonthlyGridData, microIds: string[], sansLesBnc: ReadonlySet<string> = new Set()): ChiffreAffairesMicro {
  return microIds
    .map(id => (sansLesBnc.has(id) ? { ...chiffreAffairesDeLaMicro(monthlyData, id), caServicesBnc: 0 } : chiffreAffairesDeLaMicro(monthlyData, id)))
    .reduce((somme, ca) => ({ caVente: somme.caVente + ca.caVente, caServicesBic: somme.caServicesBic + ca.caServicesBic, caServicesBnc: somme.caServicesBnc + ca.caServicesBnc }), { caVente: 0, caServicesBic: 0, caServicesBnc: 0 })
}

/**
 * Part des plafonds qui s'applique à l'entreprise que forment ces micro-entreprises : celle de la plus ancienne. Une
 * activité ajoutée en cours d'année à une entreprise qui existait déjà ne réduit pas ses plafonds.
 */
export function prorataDeLEntreprise(micros: Pick<MicroEntreprise, "dateDeCreation">[], annee: number): number {
  return Math.max(...micros.map(micro => prorataDesPlafonds(lireMois(micro.dateDeCreation), annee)))
}

// --- ACRE d'une micro-entreprise ---

/** Période de l'ACRE d'une micro-entreprise et sa réduction, d'après sa date de création. */
export interface PeriodeACRE {
  debut: MoisCivil
  fin: MoisCivil
  reduction: number
}

/**
 * L'ACRE d'une micro-entreprise court du mois de création jusqu'à la fin du 3e trimestre civil qui suit celui du
 * début d'activité (F11677 : début le 3 septembre 2026, fin le 30 juin 2027). Sa réduction est celle de la date de
 * création : la dernière entrée des règles dont le mois ne dépasse pas celui de la création.
 */
export function periodeACRE(creation: MoisCivil, regles: ReglesFiscales): PeriodeACRE {
  const { trimestresCivilsApresLeDebut, reductionsParDateDeCreation } = regles.microEntreprise.ACRE
  const trimestre = Math.floor(rangDuMois(creation) / 3)
  const fin = moisDuRang((trimestre + trimestresCivilsApresLeDebut) * 3 + 2)
  const creee = ecrireMois(creation)
  const applicables = reductionsParDateDeCreation.filter(r => r.aPartirDe <= creee)
  return { debut: creation, fin, reduction: applicables[applicables.length - 1]?.reduction ?? regles.microEntreprise.reductionACRE }
}

/** Mois de l'année (0 pour janvier) couverts par une période. */
export function moisCouverts(periode: Pick<PeriodeACRE, "debut" | "fin">, annee: number): number[] {
  return Array.from({ length: 12 }, (_, mois) => mois).filter(mois => {
    const rang = annee * 12 + mois
    return rang >= rangDuMois(periode.debut) && rang <= rangDuMois(periode.fin)
  })
}

/** L'ACRE d'une micro-entreprise sur une année : sa période, les mois couverts et le chiffre d'affaires de ces mois. */
export interface ACREDuneAnnee extends PeriodeACRE {
  mois: number[]
  chiffreAffaires: ChiffreAffairesMicro
}

/**
 * L'ACRE de l'année, mois par mois, pour une micro-entreprise qui en bénéficie et dont la date de création est connue ;
 * `null` sinon (sans date de création, l'ACRE s'applique à toute l'année, comme avant).
 */
export function acreDeLAnnee(micro: Pick<MicroEntreprise, "id" | "beneficieACRE" | "dateDeCreation">, annee: number, monthlyData: MonthlyGridData, regles: ReglesFiscales): ACREDuneAnnee | null {
  const creation = lireMois(micro.dateDeCreation)
  if (!micro.beneficieACRE || !creation) return null
  const periode = periodeACRE(creation, regles)
  const mois = moisCouverts(periode, annee)
  return { ...periode, mois, chiffreAffaires: chiffreAffairesDeLaMicro(monthlyData, micro.id, mois) }
}

/** Cotisations économisées sur l'année : celles du chiffre d'affaires des mois couverts, multipliées par la réduction. */
export function economieACRE(acre: ACREDuneAnnee, regles: ReglesFiscales): number {
  return appliquerTaux(acre.chiffreAffaires, regles.microEntreprise.cotisations) * acre.reduction
}

/** « de septembre à décembre 2026 », « en mars 2027 ». */
function moisDeLAnnee(mois: number[], annee: number): string {
  const premier = { annee, mois: mois[0] + 1 }
  if (mois.length === 1) return `en ${libelleDuMois(premier)}`
  return `de ${libelleDuMois(premier, false)} à ${libelleDuMois({ annee, mois: mois[mois.length - 1] + 1 })}`
}

/** Ce que l'ACRE change cette année, pour les résultats et les exports ; `null` si l'aide ne couvre aucun mois de l'année. */
export function noteACRE(acre: ACREDuneAnnee, annee: number, economie: number): string | null {
  if (acre.mois.length === 0) return null
  const pourcentage = pourcentDeNombre(Math.round(acre.reduction * 100))
  return `ACRE : cotisations réduites de ${pourcentage} sur le chiffre d'affaires ${moisDeLAnnee(acre.mois, annee)}, soit ${euros(economie)} de moins ; l'aide court de ${libelleDuMois(acre.debut)} à fin ${libelleDuMois(acre.fin)}. Pendant l'aide, les droits (trimestres de retraite, indemnités journalières) sont calculés sur les cotisations réduites.`
}

/** Plafonds réduits au prorata l'année de création : ce qu'il faut savoir, pour les résultats et les exports. */
export function noteProrata(creation: MoisCivil, plafonds: ReglesFiscales["microEntreprise"]["plafonds"], prorata: number): string {
  return `Année de création (${libelleDuMois(creation)}) : plafonds du régime micro réduits au prorata de ${joursDActivite(creation)} jours d'activité, soit ${euros(plafonds.services * prorata)} de prestations de services et ${euros(plafonds.vente * prorata)} de chiffre d'affaires total.`
}

// --- CFE ---

/** Part de la CFE d'une année pleine due cette année : rien l'année de création (ni avant), la moitié l'année suivante. */
export function partDeCFEDue(creation: MoisCivil | null, annee: number, regles: ReglesFiscales): number {
  if (!creation || annee > creation.annee + 1) return 1
  return annee <= creation.annee ? regles.CFE.partDueAnneeDeCreation : regles.CFE.partDueAnneeSuivante
}

/** Ce qui est retenu pour la CFE cette année, quand elle n'est pas due en entier ; `null` sinon. */
export function noteCFE(creation: MoisCivil | null, annee: number, regles: ReglesFiscales): string | null {
  const part = partDeCFEDue(creation, annee, regles)
  if (!creation || part >= 1) return null
  if (annee < creation.annee) return `CFE non comptée en ${annee} : l'activité n'est créée qu'en ${libelleDuMois(creation)}.`
  if (annee === creation.annee) return `CFE exonérée l'année de création (${annee}) : le poste CFE des frais de fonctionnement n'est pas compté.`
  return `CFE de ${annee}, l'année qui suit la création : base d'imposition réduite de moitié, le poste CFE des frais de fonctionnement est compté pour ${pourcentDeNombre(Math.round(part * 100))}.`
}
