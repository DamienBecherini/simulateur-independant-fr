// src/lib/lignes-du-bilan.ts
// Les lignes du bilan d'une année, dans l'ordre : une seule table pour le CSV, le Markdown et la ligne de commande, où
// l'écran prend aussi ses libellés. Chaque ligne dit les champs de `SimulationBilan` qu'elle montre : un champ ajouté au
// bilan ne compile pas tant qu'aucune ligne ne le montre. Avant elle, le CSV et le Markdown tenaient chacun leur liste,
// et cinq libellés sur treize avaient dérivé (audit du 26 novembre 2026, constat C2).

import type { SimulationBilan, SimulationReport } from "@/types"

/** Les sorties qui dressent la liste des lignes du bilan. L'écran a sa mise en page à lui. */
export type SortieDuBilan = "csv" | "markdown" | "ligneDeCommande"

export interface LigneDuBilan {
  libelle: string
  /** Les champs du bilan dont la ligne donne le montant ; aucun pour le taux, calculé, et pour le net, qui vient du rapport. */
  champs: readonly (keyof SimulationBilan)[]
  /** Un montant en euros, ou un taux (0,25 pour 25 %) ; `null` pour un taux sans revenus. */
  valeur: (report: SimulationReport) => number | null
  sorties: readonly SortieDuBilan[]
  taux?: true
  /** Le montant à retenir : en gras dans le Markdown. */
  fort?: true
  /** Les sorties où la ligne n'est montrée que si son montant n'est pas nul. */
  siNonNulle?: readonly SortieDuBilan[]
}

/** Part des revenus avant prélèvements prise par les prélèvements ; `null` sans revenus. Le bilan et le comparateur la donnent. */
export const tauxGlobalDePrelevement = (totalPrelevements: number, revenusAvantPrelevements: number): number | null => (revenusAvantPrelevements > 0 ? totalPrelevements / revenusAvantPrelevements : null)

const PARTOUT = ["csv", "markdown", "ligneDeCommande"] as const
const EXPORTS = ["csv", "markdown"] as const

const LIGNES = [
  { libelle: "Chiffre d'affaires", champs: ["chiffreAffaires"], valeur: r => r.bilan.chiffreAffaires, sorties: PARTOUT },
  { libelle: "Charges", champs: ["charges"], valeur: r => r.bilan.charges, sorties: EXPORTS },
  // Les salaires au brut quand il est saisi : les cotisations salariales y sont rajoutées, pour que les trois premières
  // lignes fassent les revenus avant prélèvements, puis comptées dans les prélèvements.
  { libelle: "Salaires et autres revenus des personnes", champs: ["revenusDirects", "cotisationsSalariales"], valeur: r => r.bilan.revenusDirects + r.bilan.cotisationsSalariales, sorties: EXPORTS },
  // Ce que laissent les biens loués nus (ADR 024) : seulement quand la simulation en a.
  { libelle: "Revenus fonciers (loyers moins charges)", champs: ["revenusFonciers"], valeur: r => r.bilan.revenusFonciers, sorties: EXPORTS, siNonNulle: EXPORTS },
  { libelle: "Revenus avant prélèvements", champs: ["revenusAvantPrelevements"], valeur: r => r.bilan.revenusAvantPrelevements, sorties: PARTOUT },
  { libelle: "Cotisations sociales des activités", champs: ["cotisationsSociales"], valeur: r => r.bilan.cotisationsSociales, sorties: EXPORTS },
  { libelle: "Cotisations salariales", champs: ["cotisationsSalariales"], valeur: r => r.bilan.cotisationsSalariales, sorties: EXPORTS },
  { libelle: "Impôt sur les sociétés", champs: ["impotSocietes"], valeur: r => r.bilan.impotSocietes, sorties: EXPORTS },
  { libelle: "Impôt sur le revenu", champs: ["impotSurLeRevenu"], valeur: r => r.bilan.impotSurLeRevenu, sorties: EXPORTS },
  // Les contributions sur les hauts revenus (ADR 022) : à part dans les exports, réunies en une ligne à l'écran.
  { libelle: "Contribution exceptionnelle sur les hauts revenus", champs: ["contributionExceptionnelle"], valeur: r => r.bilan.contributionExceptionnelle, sorties: EXPORTS, siNonNulle: EXPORTS },
  { libelle: "Contribution différentielle sur les hauts revenus", champs: ["contributionDifferentielle"], valeur: r => r.bilan.contributionDifferentielle, sorties: EXPORTS, siNonNulle: EXPORTS },
  { libelle: "Prélèvements sociaux", champs: ["prelevementsSociaux"], valeur: r => r.bilan.prelevementsSociaux, sorties: EXPORTS },
  { libelle: "Total des prélèvements", champs: ["totalPrelevements"], valeur: r => r.bilan.totalPrelevements, sorties: PARTOUT },
  { libelle: "Taux global de prélèvement", champs: [], valeur: r => tauxGlobalDePrelevement(r.bilan.totalPrelevements, r.bilan.revenusAvantPrelevements), sorties: EXPORTS, taux: true },
  { libelle: "Conservé dans les sociétés", champs: ["resultatConserve"], valeur: r => r.bilan.resultatConserve, sorties: PARTOUT },
  { libelle: "Non rattaché à une personne", champs: ["nonRattache"], valeur: r => r.bilan.nonRattache, sorties: PARTOUT, siNonNulle: ["ligneDeCommande"] },
  { libelle: "Net dans la poche (tous les foyers)", champs: [], valeur: r => r.totalNetApresImpots, sorties: PARTOUT, fort: true }
] as const satisfies readonly LigneDuBilan[]

/** Les champs du bilan qu'aucune ligne ne montre : aucun, sinon `LIGNES_DU_BILAN` ne compile pas et l'erreur les nomme. */
type ChampsSansLigne = Exclude<keyof SimulationBilan, (typeof LIGNES)[number]["champs"][number]>

/** Les lignes du bilan, dans l'ordre où les sorties les montrent. */
export const LIGNES_DU_BILAN: readonly LigneDuBilan[] = LIGNES satisfies [ChampsSansLigne] extends [never] ? unknown : { champsSansLigne: ChampsSansLigne }

/** Les lignes qu'une sortie montre pour ce rapport, avec leur valeur. */
export function lignesDuBilanMontrees(sortie: SortieDuBilan, report: SimulationReport): { ligne: LigneDuBilan; valeur: number | null }[] {
  return LIGNES_DU_BILAN.filter(ligne => ligne.sorties.includes(sortie))
    .map(ligne => ({ ligne, valeur: ligne.valeur(report) }))
    .filter(({ ligne, valeur }) => !ligne.siNonNulle?.includes(sortie) || (valeur ?? 0) !== 0)
}

/** Le libellé de la ligne qui montre ce seul champ, pour l'écran. */
export function libelleDuBilan(champ: keyof SimulationBilan): string {
  const ligne = LIGNES_DU_BILAN.find(l => l.champs.length === 1 && l.champs[0] === champ)
  if (!ligne) throw new Error(`Aucune ligne du bilan ne montre seulement « ${champ} »`)
  return ligne.libelle
}
