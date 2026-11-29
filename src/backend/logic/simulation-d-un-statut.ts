// src/backend/logic/simulation-d-un-statut.ts

import { estSocieteIS, type ComparaisonOptions, type DonneesDeLAnnee, type FinancialFlow, type ScenarioStatut, type SimulationReport, type StatutCompare, type StatutSociete } from "../../types.js"
import { scenarioDeLaColonne, type ColonneEtudiee, type SimulationDeLaColonne } from "./colonne-du-comparateur.js"
import { convertirLActivite, estMicro, statutActuel, type Activite } from "./conversion-de-statut.js"
import { avecLEpargneRetraiteDuReglage } from "./epargne-retraite-du-comparateur.js"
import { ecartDeFrais } from "./frais-de-fonctionnement.js"
import { montantBaremeKilometrique } from "./frais-kilometriques.js"
import { moisAvantLaCreation } from "./annee-de-creation.js"
import type { ReglesFiscales } from "./regles.js"
import { PRECISION_REMUNERATION, remunerationMaximale } from "./remuneration-maximale.js"
import { anneeDuContexte } from "./routage-des-flux.js"
import { runMetaSimulation } from "./simulation-engine.js"

/*
 * Simulation d'une activité dans un statut, avec les réglages de la colonne : l'activité est convertie, reçoit la
 * rémunération, les dividendes et l'écart de frais de fonctionnement entre ce statut et le statut actuel, puis toute
 * l'année est simulée par le moteur.
 * En SASU ou en EURL, les dividendes suivent la répartition choisie : part du bénéfice distribuable de l'année, ou
 * rémunération la plus haute que la société peut verser. Une rémunération choisie au-delà de ce que la société peut
 * verser sans déficit est ramenée à ce maximum : une société ne verse pas ce qu'elle ne gagne pas, et le net de la
 * colonne ne voudrait plus rien dire. Seuls les montants de la grille (partage « grille ») sont repris tels quels.
 * Le comparateur (une colonne par statut) et l'optimiseur
 * (une simulation par rémunération essayée) s'appuient tous deux sur ce module.
 */

export { PRECISION_REMUNERATION, remunerationMaximale }

/** La colonne avec d'autres réglages. */
export function avecLesReglages(colonne: ColonneEtudiee, reglages: Partial<ComparaisonOptions>): ColonneEtudiee {
  return { ...colonne, options: { ...colonne.options, ...reglages } }
}

/** Réglages d'une colonne de société qui verse cette rémunération, et tout le bénéfice distribuable en dividendes. */
export function toutEnDividendes(remunerationNette: number): Partial<ComparaisonOptions> {
  return { remunerationNette, repartition: { mode: "dividendes", partDistribuee: 1 } }
}

/**
 * Les flux que le comparateur ajoute à l'activité convertie : rémunération, dividendes, et l'écart de frais de
 * fonctionnement avec le statut actuel, dont les frais réels sont déjà dans la grille.
 */
function fluxAjoutes(source: Activite, statut: StatutCompare, options: ComparaisonOptions, dividendes: number | null): FinancialFlow[] {
  const sourceId = source.id
  const ajouts: FinancialFlow[] = []
  if (estSocieteIS(statut) && options.remunerationNette > 0) {
    ajouts.push({ id: `comparateur-${sourceId}-remuneration`, label: "Rémunération (comparateur)", amount: options.remunerationNette, entityId: sourceId, type: "director_remuneration" })
  }
  if (estSocieteIS(statut) && dividendes !== null && dividendes > 0) {
    ajouts.push({ id: `comparateur-${sourceId}-dividendes`, label: "Dividendes (comparateur)", amount: dividendes, entityId: sourceId, type: "dividends_payment" })
  }
  const frais = ecartDeFrais(statut, statutActuel(source), options).total
  if (frais !== 0) {
    // Déductibles en société et en EI ; en micro, une simple dépense qui ne réduit ni cotisations ni impôt ; en portage,
    // des frais professionnels remboursés. Négatif, l'écart diminue d'autant les charges saisies : le statut étudié
    // coûte moins que le statut actuel.
    ajouts.push({ id: `comparateur-${sourceId}-frais`, label: "Écart de frais de fonctionnement (comparateur)", amount: frais, entityId: sourceId, type: estMicro(statut) ? "expense" : "deductible_expense" })
  }
  return ajouts
}

/**
 * En portage salarial, les déplacements professionnels de l'activité, que le moteur convertit ailleurs en charge au
 * barème kilométrique, sont remboursés par la société de portage au même barème : des frais professionnels, pris sur
 * l'enveloppe, ni cotisés ni imposés.
 */
function deplacementsRembourses(source: Activite, statut: StatutCompare, regles: ReglesFiscales): FinancialFlow[] {
  const deplacements = source.deplacementsProfessionnels
  if (statut !== "portage" || !deplacements) return []
  const montant = montantBaremeKilometrique(deplacements.kmParAn, deplacements, regles.baremeKilometrique)
  return montant > 0 ? [{ id: `comparateur-${source.id}-deplacements`, label: "Indemnités kilométriques remboursées (comparateur)", amount: montant, entityId: source.id, type: "deductible_expense" }] : []
}

/**
 * Données de l'année dans lesquelles l'activité a pris le statut demandé, avec ses flux convertis, sa rémunération, ses
 * dividendes et l'écart de frais avec son statut actuel ; `dividendes` à `null` garde ceux de la grille. En portage
 * salarial, l'activité prend les conditions de société de portage des réglages.
 */
export function sessionConvertie({ donnees, source, options, regles, contexte }: Pick<ColonneEtudiee, "donnees" | "source" | "options" | "regles"> & Partial<Pick<ColonneEtudiee, "contexte">>, statut: StatutCompare, dividendes: number | null): DonneesDeLAnnee {
  const convertie = convertirLActivite(donnees, source, statut, { partBncPrestations: options.partBncPrestations, garderLesDividendes: dividendes === null, conditionsPortage: options.portage })
  const monthlyData = [...convertie.monthlyData]
  // La rémunération et les dividendes calculés sont saisis sur un seul mois : seuls les totaux annuels comptent. C'est
  // janvier, ou le mois de création d'une activité créée dans l'année, pour ne rien saisir avant elle (ADR 020).
  const mois = moisAvantLaCreation(source.dateDeCreation, anneeDuContexte(contexte, regles)).length % 12
  monthlyData[mois] = { ...monthlyData[mois], flows: [...monthlyData[mois].flows, ...fluxAjoutes(source, statut, options, dividendes), ...deplacementsRembourses(source, statut, regles)] }
  return { ...convertie, monthlyData }
}

/** Bénéfice après impôt sur les sociétés que la société garde avec la rémunération de la colonne, avant tout dividende. */
export function beneficeAvantDividendes(colonne: ColonneEtudiee, statut: StatutSociete): number {
  const report = runMetaSimulation(sessionConvertie(colonne, statut, 0), colonne.regles, colonne.contexte)
  return report.activities.find(a => a.entityId === colonne.source.id)?.resultatConserve ?? 0
}

/** Bénéfice distribuable de l'année de l'activité dans un rapport : après IS et réserve légale, pertes antérieures déduites. */
function beneficeDistribuableDeLAnnee(report: SimulationReport, activiteId: string): number {
  return report.activities.find(a => a.entityId === activiteId)?.reserves?.beneficeDistribuableDeLAnnee ?? 0
}

/**
 * Rémunération et part du bénéfice distribuable versée en dividendes, selon la répartition choisie. Au meilleur net,
 * le comparateur fixe d'abord la rémunération de chaque statut ; appelée seule, la simulation verse alors celle saisie.
 */
function remunerationEtPart(colonne: ColonneEtudiee, statut: StatutSociete): { remunerationNette: number; part: number } {
  const { mode, partDistribuee } = colonne.options.repartition
  if (mode === "remuneration") {
    const benefice = (remunerationNette: number) => beneficeAvantDividendes(avecLesReglages(colonne, { remunerationNette }), statut)
    return { remunerationNette: benefice(0) > 0 ? remunerationMaximale(benefice) : 0, part: 0 }
  }
  return { remunerationNette: colonne.options.remunerationNette, part: mode === "personnalisee" ? Math.min(1, Math.max(0, partDistribuee)) : 1 }
}

/**
 * Simule la colonne avec ces dividendes, et le réglage d'épargne retraite du comparateur appliqué au dirigeant. Les
 * recherches de rémunération d'une société (`beneficeAvantDividendes`) n'en tiennent pas compte : le versement ne
 * change ni les cotisations ni le bénéfice de la société (ADR 021).
 */
function simulerAvec(colonne: ColonneEtudiee, statut: StatutCompare, dividendes: number | null): SimulationDeLaColonne {
  const { donnees: session, contexte } = avecLEpargneRetraiteDuReglage(sessionConvertie(colonne, statut, dividendes), colonne.contexte, colonne.source.id, colonne.options.epargneRetraite)
  return { report: runMetaSimulation(session, colonne.regles, contexte), session, dividendes }
}

/**
 * Société dont les dividendes suivent la répartition choisie : on verse la part choisie du bénéfice distribuable de
 * l'année (les réserves des années précédentes restent dans la société), et on recommence tant que les dividendes
 * changent, par prudence : ce bénéfice n'en dépend pas aujourd'hui.
 */
function simulerLaSociete(colonne: ColonneEtudiee, statut: StatutSociete): SimulationDeLaColonne {
  const { remunerationNette: demandee, part } = remunerationEtPart(colonne, statut)
  const sansPlafond = simulerAvec(avecLesReglages(colonne, { remunerationNette: demandee }), statut, 0)
  // Sans dividendes, ce que la société garde est son bénéfice de l'année : négatif, la rémunération demandée la met en déficit.
  const plafonnee = demandee > 0 && (sansPlafond.report.activities.find(a => a.entityId === colonne.source.id)?.resultatConserve ?? 0) < 0
  if (!plafonnee) return avecLesDividendes(colonne, statut, demandee, part, sansPlafond)
  const benefice = (remunerationNette: number) => beneficeAvantDividendes(avecLesReglages(colonne, { remunerationNette }), statut)
  const retenue = benefice(0) > 0 ? remunerationMaximale(benefice) : 0
  const simulation = avecLesDividendes(colonne, statut, retenue, part, simulerAvec(avecLesReglages(colonne, { remunerationNette: retenue }), statut, 0))
  return { ...simulation, remunerationPlafonnee: { demandee, retenue } }
}

/** La société à cette rémunération, d'abord simulée sans dividendes, puis avec la part choisie de son bénéfice distribuable. */
function avecLesDividendes(colonne: ColonneEtudiee, statut: StatutSociete, remunerationNette: number, part: number, sansDividendes: SimulationDeLaColonne): SimulationDeLaColonne {
  const reglee = avecLesReglages(colonne, { remunerationNette })
  let simulation = sansDividendes
  for (let tour = 0; tour < 5; tour++) {
    const suivants = Math.max(0, part * beneficeDistribuableDeLAnnee(simulation.report, colonne.source.id))
    if (Math.abs(suivants - (simulation.dividendes ?? 0)) < 1) break
    simulation = simulerAvec(reglee, statut, suivants)
  }
  return simulation
}

function simulerStatut(colonne: ColonneEtudiee, statut: StatutCompare): SimulationDeLaColonne {
  if (!estSocieteIS(statut) || colonne.options.repartition.mode === "grille") return simulerAvec(colonne, statut, null)
  return simulerLaSociete(colonne, statut)
}

/** Simule l'activité dans un statut, avec les réglages de la colonne : la colonne du comparateur et les dividendes versés. */
export function simulerScenario(colonne: ColonneEtudiee, statut: StatutCompare): { scenario: ScenarioStatut; dividendes: number | null } {
  const simulation = simulerStatut(colonne, statut)
  return { scenario: scenarioDeLaColonne(colonne, statut, simulation), dividendes: simulation.dividendes }
}
