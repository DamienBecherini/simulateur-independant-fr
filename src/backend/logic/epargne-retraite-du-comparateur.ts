// src/backend/logic/epargne-retraite-du-comparateur.ts
// L'épargne retraite dans le comparateur (ADR 021, livraison 3) : le réglage remplace les versements de l'année du
// dirigeant de l'activité comparée par aucun versement, ou par le maximum que le statut de la colonne permet de déduire.
// Ceux des autres membres du foyer restent comme saisis. Le maximum, le moteur le calcule lui-même pendant la
// simulation de la colonne (`versementMaximal` du contexte, simulation-engine.ts) : une seule simulation.

import type { DonneesDeLAnnee, EpargneRetraiteDeLaColonne, EpargneRetraiteDuComparateur, SimulationReport } from "../../types.js"
import { personnesDeLActivite } from "./conversion-de-statut.js"
import type { ContexteDeLAnnee } from "./simulation-engine.js"

/** La personne dont le réglage remplace les versements : celle qui dirige l'activité, ou en est titulaire. */
function dirigeantDeLActivite(donnees: DonneesDeLAnnee, activiteId: string): string | undefined {
  return personnesDeLActivite(donnees, activiteId).principale
}

/** Les données de l'année sans les versements d'épargne retraite de cette personne. */
function sansLesVersementsDe(donnees: DonneesDeLAnnee, personId: string): DonneesDeLAnnee {
  return { ...donnees, monthlyData: donnees.monthlyData.map(mois => ({ ...mois, flows: mois.flows.filter(flux => !(flux.entityId === personId && flux.type === "versement_per")) })) }
}

/**
 * Les données et le contexte de la simulation d'une colonne, réglage d'épargne retraite appliqué au dirigeant de
 * l'activité : « aucun » retire ses versements de l'année ; « maximum » les retire aussi, et demande au moteur de lui
 * faire verser le plus qu'il peut déduire. « simulation », ou une activité que personne ne dirige, ne change rien.
 */
export function avecLEpargneRetraiteDuReglage(donnees: DonneesDeLAnnee, contexte: ContexteDeLAnnee, activiteId: string, reglage: EpargneRetraiteDuComparateur | undefined): { donnees: DonneesDeLAnnee; contexte: ContexteDeLAnnee } {
  const dirigeant = reglage === undefined || reglage === "simulation" ? undefined : dirigeantDeLActivite(donnees, activiteId)
  if (!dirigeant) return { donnees, contexte }
  return { donnees: sansLesVersementsDe(donnees, dirigeant), contexte: reglage === "maximum" ? { ...contexte, versementMaximal: dirigeant } : contexte }
}

/** L'épargne retraite du dirigeant dans le rapport de la colonne ; rien quand il ne verse rien. */
export function epargneRetraiteDeLaColonne(report: SimulationReport, donnees: DonneesDeLAnnee, activiteId: string): EpargneRetraiteDeLaColonne | undefined {
  const dirigeant = dirigeantDeLActivite(donnees, activiteId)
  const foyer = dirigeant ? report.foyers.find(f => f.personIds.includes(dirigeant)) : undefined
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
