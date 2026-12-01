// src/backend/logic/pensions.ts
// L'abattement de 10 % des pensions d'un foyer (article 158, 5, a du CGI ; ADR 023, documentation/recherche/pensions-de-retraite.md) :
// 10 % des pensions de chaque titulaire, au moins le minimum sans dépasser ses pensions, puis, pour le foyer, au plus le
// plafond. Distinct de la déduction de 10 % des salaires, qui a ses propres limites. Le module ne connaît que des montants.

import type { AbattementPensionsResult } from "../../types.js"
import { euros, pourcent } from "./format.js"
import type { ReglesFiscales } from "./regles.js"

/** Libellé de la ligne, sur la carte, dans les exports et pour les IA. */
export const LIBELLE_ABATTEMENT_PENSIONS = "Abattement de 10 % sur les pensions"

/** Hypothèse dite quand le foyer a des pensions (ADR 023, décision 3). */
export const HYPOTHESE_DES_PENSIONS = "Pensions comptées à leur montant net imposable : le versement réel est un peu plus bas (CSG non déductible, CRDS et CASA)."

/** Ce qui fixe l'abattement d'une personne, en quelques mots : « 10 % de 24 000 € », « minimum de 454 € par personne »… */
export function precisionDeLAbattementDesPensions(a: AbattementPensionsResult): string {
  switch (a.retenu) {
    case "taux":
      return `${pourcent(a.taux)} de ${euros(a.pensions)}`
    case "minimum":
      return `minimum de ${euros(a.minimum)} par personne`
    case "pension":
      return `limité à la pension, sous le minimum de ${euros(a.minimum)}`
    case "plafond":
      return a.titulaires > 1 ? `plafond de ${euros(a.plafond)} pour le foyer, partagé` : `plafond de ${euros(a.plafond)} pour le foyer`
  }
}

/** Un membre du foyer et ses pensions de l'année (de retraite et autres, au montant net imposable). */
export interface PensionsDuMembre {
  id: string
  pensions: number
}

/** Abattement d'un titulaire avant le plafond du foyer, et ce qui le fixe. */
function avantPlafond(pensions: number, regles: ReglesFiscales["IR"]["abattementPensions"]): Pick<AbattementPensionsResult, "montant" | "retenu"> {
  if (pensions <= regles.minimum) return { montant: pensions, retenu: "pension" }
  const auTaux = pensions * regles.taux
  return auTaux < regles.minimum ? { montant: regles.minimum, retenu: "minimum" } : { montant: auTaux, retenu: "taux" }
}

/**
 * La part de chaque titulaire de pensions dans l'abattement du foyer. Quand le plafond s'applique, il est partagé au
 * prorata de l'abattement de chacun avant plafond (ADR 023, décision 5) : l'impôt ne dépend que du total, la part sert
 * à l'affichage. Les membres sans pension n'ont pas d'entrée.
 */
export function abattementsDesPensions(membres: readonly PensionsDuMembre[], regles: ReglesFiscales["IR"]["abattementPensions"]): Map<string, AbattementPensionsResult> {
  const titulaires = membres.filter(membre => membre.pensions > 0).map(membre => ({ ...membre, ...avantPlafond(membre.pensions, regles) }))
  const total = titulaires.reduce((somme, titulaire) => somme + titulaire.montant, 0)
  const plafonne = total > regles.maximum
  const limites = { titulaires: titulaires.length, taux: regles.taux, minimum: regles.minimum, plafond: regles.maximum }
  return new Map(
    titulaires.map(({ id, pensions, montant, retenu }) => [
      id,
      plafonne ? { pensions, montant: (montant * regles.maximum) / total, retenu: "plafond", ...limites } : { pensions, montant, retenu, ...limites }
    ])
  )
}
