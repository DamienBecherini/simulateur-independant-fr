// src/backend/logic/total-de-la-grille.ts
// La somme des flux d'une entité dans la grille, pour un ou plusieurs types. Le calcul d'une année en tire tous ses
// totaux d'un coup (`aggregateAnnualFlowsByEntity`, routage-des-flux.ts) ; ceci sert à qui n'a que la grille : le
// comparateur, ses réglages, les dispositifs de la micro-entreprise, le portage mois par mois.

import type { FinancialFlow, MonthlyGridData } from "../../types.js"

/** Total des flux de l'entité de ces types, sur les mois de la grille donnée (pour quelques mois, la grille filtrée). */
export function totalDeLaGrille(grille: MonthlyGridData, entiteId: string, ...types: FinancialFlow["type"][]): number {
  let somme = 0
  for (const mois of grille) for (const flux of mois.flows) if (flux.entityId === entiteId && types.includes(flux.type)) somme += flux.amount
  return somme
}
