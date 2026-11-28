// src/backend/logic/epargne-retraite-du-comparateur.ts
// L'épargne retraite dans le comparateur (ADR 021, livraison 3) : le réglage remplace les versements de l'année du
// dirigeant de l'activité comparée par aucun versement, ou par le maximum que le statut de la colonne permet de déduire.
// Ceux des autres membres du foyer restent comme saisis.

import type { DonneesDeLAnnee, EpargneRetraiteDeLaColonne, EpargneRetraiteDuComparateur, FoyerFiscalResult, SimulationReport } from "../../types.js"
import { personnesDeLActivite } from "./conversion-de-statut.js"
import type { ReglesFiscales } from "./regles.js"
import { runMetaSimulation, type ContexteDeLAnnee } from "./simulation-engine.js"

/**
 * Un versement qui dépasse tout plafond et toute limite de l'article 154 bis : simulé une fois, il fait dire au moteur
 * ce qu'il déduirait au plus. Dix millions d'euros, comme le plus grand montant qu'un outil accepte.
 */
const VERSEMENT_SANS_LIMITE = 10_000_000

/** Ce qu'il faut pour simuler l'année d'une colonne. */
interface SimulationDeLAnnee {
  regles: ReglesFiscales
  contexte: ContexteDeLAnnee
}

/** La personne dont le réglage remplace les versements : celle qui dirige l'activité, ou en est titulaire. */
function dirigeantDeLActivite(donnees: DonneesDeLAnnee, activiteId: string): string | undefined {
  return personnesDeLActivite(donnees, activiteId).principale
}

/**
 * Les données de l'année avec, pour cette personne, ce versement annuel à la place des siens : aucun s'il est nul. Il
 * est saisi en janvier, seul le total de l'année comptant.
 */
function avecLeVersementDe(donnees: DonneesDeLAnnee, personId: string, montant: number): DonneesDeLAnnee {
  const monthlyData = donnees.monthlyData.map(mois => ({ ...mois, flows: mois.flows.filter(flux => !(flux.entityId === personId && flux.type === "versement_per")) }))
  if (montant > 0) {
    monthlyData[0] = { ...monthlyData[0], flows: [...monthlyData[0].flows, { id: `comparateur-${personId}-epargne-retraite`, label: "Épargne retraite (comparateur)", amount: montant, entityId: personId, type: "versement_per" }] }
  }
  return { ...donnees, monthlyData }
}

const foyerDe = (report: SimulationReport, personId: string): FoyerFiscalResult | undefined => report.foyers.find(foyer => foyer.personIds.includes(personId))

/**
 * Ce que le moteur déduit des versements de cette personne : sur ses plafonds, sur le reste de ceux de son conjoint, et
 * de son bénéfice ou de sa rémunération. Rien quand le foyer n'a aucun revenu au barème : un versement n'y réduirait
 * aucun impôt (micro-entreprise au versement libératoire sans autre revenu, par exemple).
 */
function deduitDesVersementsDe(report: SimulationReport, personId: string): number {
  const foyer = foyerDe(report, personId)
  const personne = foyer?.epargneRetraite?.personnes.find(p => p.personId === personId)
  if (!foyer || !personne) return 0
  const duRevenuProfessionnel = foyer.epargneRetraite?.personnes.reduce((somme, p) => somme + (p.deduitDuRevenuProfessionnel?.montant ?? 0), 0) ?? 0
  const revenuAuBareme = foyer.revenuImposableGlobal + (foyer.deductionEpargneRetraite ?? 0) + duRevenuProfessionnel
  return revenuAuBareme > 0 ? personne.verse - personne.nonDeduit : 0
}

/** Le versement le plus grand que le statut de la colonne permet de déduire au dirigeant, d'après une simulation d'essai. */
function versementMaximalDeductible(donnees: DonneesDeLAnnee, personId: string, { regles, contexte }: SimulationDeLAnnee): number {
  const essai = runMetaSimulation(avecLeVersementDe(donnees, personId, VERSEMENT_SANS_LIMITE), regles, contexte)
  return Math.round(deduitDesVersementsDe(essai, personId))
}

/**
 * Les données de l'année d'une colonne, réglage d'épargne retraite appliqué au dirigeant de l'activité. « simulation »,
 * ou une activité que personne ne dirige, les laisse telles quelles.
 */
export function avecLEpargneRetraiteDuReglage(donnees: DonneesDeLAnnee, activiteId: string, reglage: EpargneRetraiteDuComparateur | undefined, simulation: SimulationDeLAnnee): DonneesDeLAnnee {
  if (reglage === undefined || reglage === "simulation") return donnees
  const dirigeant = dirigeantDeLActivite(donnees, activiteId)
  if (!dirigeant) return donnees
  return avecLeVersementDe(donnees, dirigeant, reglage === "aucun" ? 0 : versementMaximalDeductible(donnees, dirigeant, simulation))
}

/** L'épargne retraite du dirigeant dans le rapport de la colonne ; rien quand il ne verse rien. */
export function epargneRetraiteDeLaColonne(report: SimulationReport, donnees: DonneesDeLAnnee, activiteId: string): EpargneRetraiteDeLaColonne | undefined {
  const dirigeant = dirigeantDeLActivite(donnees, activiteId)
  const foyer = dirigeant ? foyerDe(report, dirigeant) : undefined
  const personne = foyer?.epargneRetraite?.personnes.find(p => p.personId === dirigeant)
  if (!foyer || !personne || personne.verse <= 0) return undefined
  const professionnel = personne.deduitDuRevenuProfessionnel
  return {
    verse: personne.verse,
    surSesPlafonds: personne.imputeSurSesPlafonds,
    surLePlafondDuConjoint: personne.imputeSurLeConjoint,
    ...(professionnel && professionnel.montant > 0 ? { duRevenuProfessionnel: { montant: professionnel.montant, cadre: professionnel.cadre } } : {}),
    impotEconomise: foyer.impotEconomiseEpargneRetraite ?? 0
  }
}
