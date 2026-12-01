// src/backend/logic/bilan-de-la-simulation.ts
// Bilan d'une année : ce que produisent les activités et les revenus directs, et ce qui part en prélèvements, additionné
// sur les résultats déjà arrondis des activités, des personnes et des foyers.

import type { ActivityResult, BienLoueResult, FoyerFiscalResult, PersonResult, SimulationBilan } from "../../types.js"
import { somme, type Contexte } from "./routage-des-flux.js"

/**
 * Vue d'ensemble : ce que produisent les activités, les revenus directs et les biens loués, et ce qui part en
 * prélèvements. Un bien sans propriétaire n'entre dans aucun foyer : ce qu'il laisse est compté comme non rattaché.
 */
export function calculerBilan(ctx: Contexte, activities: ActivityResult[], persons: PersonResult[], foyers: FoyerFiscalResult[], biens: BienLoueResult[] = []): SimulationBilan {
  const chiffreAffaires = somme(activities, a => a.chiffreAffaires)
  const charges = somme(activities, a => a.charges)
  const revenusDirects = somme(persons, p => p.revenusDirects)
  const cotisationsSalariales = somme(persons, p => p.cotisationsSalariales)
  const revenusFonciers = somme(biens, b => b.resultatAuReel)
  const fonciersSansProprietaire = somme(biens, b => (b.proprietaireIds.length === 0 ? b.resultatAuReel : 0))
  const cotisationsSociales = somme(activities, a => a.cotisationsSociales)
  const impotSocietes = somme(activities, a => a.impotSocietes)
  const impotSurLeRevenu = somme(foyers, f => f.impotSurLeRevenu)
  const contributionExceptionnelle = somme(foyers, f => f.contributionExceptionnelle ?? 0)
  const contributionDifferentielle = somme(foyers, f => f.contributionDifferentielle ?? 0)
  const prelevementsSociaux = somme(foyers, f => f.prelevementsSociaux)

  return {
    chiffreAffaires,
    charges,
    revenusDirects,
    cotisationsSalariales,
    revenusFonciers,
    revenusAvantPrelevements: chiffreAffaires - charges + revenusDirects + cotisationsSalariales + revenusFonciers,
    cotisationsSociales,
    impotSocietes,
    impotSurLeRevenu,
    contributionExceptionnelle,
    contributionDifferentielle,
    prelevementsSociaux,
    totalPrelevements: cotisationsSociales + cotisationsSalariales + impotSocietes + impotSurLeRevenu + contributionExceptionnelle + contributionDifferentielle + prelevementsSociaux,
    resultatConserve: somme(activities, a => a.resultatConserve),
    nonRattache: Math.round(ctx.nonRattache) + fonciersSansProprietaire
  }
}
