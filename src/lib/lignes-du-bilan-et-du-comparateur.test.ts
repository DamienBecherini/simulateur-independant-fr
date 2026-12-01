// src/lib/lignes-du-bilan-et-du-comparateur.test.ts
// Les tables du bilan et du comparateur, communes à l'écran et aux exports : chaque montant du bilan et chaque champ
// numérique d'une colonne du comparateur se lit dans le CSV et dans le Markdown (audit du 26 novembre 2026, constat C2).
// Le compilateur exige déjà qu'une ligne décrive chaque champ ; ces tests vérifient que les exports l'écrivent vraiment.

import { describe, expect, it } from "vitest"
import type { ComparaisonResult, ScenarioStatut, SimulationBilan, SimulationReport } from "@/types"
import { csvComparaison, csvResultats } from "./export-csv"
import { rapportMarkdown } from "./export-markdown"
import { LIGNES_DU_BILAN, libelleDuBilan, lignesDuBilanMontrees } from "./lignes-du-bilan"
import { LIGNES_DU_COMPARATEUR, lignesDuComparateurMontrees } from "./lignes-du-comparateur"
import { comparaisonExemple, optionsExemple, rapportExemple, sessionExemple } from "./testing/exports-fixtures"

const DATE = new Date(2026, 10, 28)

/** Le tableau du bilan du CSV : jusqu'à la première ligne vide. */
const bilanCsv = (report: SimulationReport) => csvResultats(sessionExemple(), report).split("\r\n\r\n")[0]

/** Le tableau du bilan du Markdown : de son titre au titre suivant. */
function bilanMarkdown(report: SimulationReport): string {
  const texte = rapportMarkdown({ session: sessionExemple(), report, comparaison: null, date: DATE })
  const debut = texte.indexOf("### Bilan")
  return texte.slice(debut, texte.indexOf("\n###", debut + 1))
}

/** Le tableau du comparateur du CSV : jusqu'à la première ligne vide. */
const tableauCsv = (resultat: ComparaisonResult) => csvComparaison(resultat, optionsExemple(), "Ma SASU").split("\r\n\r\n")[0]

/** Le tableau du comparateur du Markdown : de son en-tête à la ligne vide qui le suit. */
function tableauMarkdown(resultat: ComparaisonResult): string {
  const texte = rapportMarkdown({ session: sessionExemple(), report: rapportExemple(), comparaison: { nomActivite: "Ma SASU", options: optionsExemple(), resultat }, date: DATE })
  const debut = texte.indexOf("| Indicateur | SASU")
  return texte.slice(debut, texte.indexOf("\n\n", debut))
}

describe("lignes du bilan", () => {
  // Avec des contributions sur les hauts revenus et des revenus fonciers : leurs lignes ne sont écrites que quand elles ne
  // sont pas nulles.
  const exemple = rapportExemple()
  const report: SimulationReport = { ...exemple, bilan: { ...exemple.bilan, contributionExceptionnelle: 1500, contributionDifferentielle: 1350, revenusFonciers: 4200 } }
  const champs = Object.keys(report.bilan) as (keyof SimulationBilan)[]

  it.each(champs)("%s : le changer change le bilan du CSV et celui du Markdown", champ => {
    const change: SimulationReport = { ...report, bilan: { ...report.bilan, [champ]: report.bilan[champ] + 1234 } }
    expect(bilanCsv(change)).not.toBe(bilanCsv(report))
    expect(bilanMarkdown(change)).not.toBe(bilanMarkdown(report))
  })

  // Le test précédent ne suffit pas seul : les revenus avant prélèvements changent aussi le taux.
  it.each(champs)("%s : une ligne du CSV et une ligne du Markdown le montrent", champ => {
    for (const sortie of ["csv", "markdown"] as const) expect(lignesDuBilanMontrees(sortie, report).some(({ ligne }) => ligne.champs.includes(champ))).toBe(true)
  })

  it("le CSV et le Markdown montrent les mêmes lignes, dans le même ordre", () => {
    expect(lignesDuBilanMontrees("markdown", report).map(({ ligne }) => ligne.libelle)).toEqual(lignesDuBilanMontrees("csv", report).map(({ ligne }) => ligne.libelle))
  })

  it("la ligne de commande ne montre un montant non rattaché que s'il existe", () => {
    const libelle = libelleDuBilan("nonRattache")
    const montrees = (nonRattache: number) => lignesDuBilanMontrees("ligneDeCommande", { ...report, bilan: { ...report.bilan, nonRattache } }).map(({ ligne }) => ligne.libelle)
    expect(montrees(0)).not.toContain(libelle)
    expect(montrees(250)).toContain(libelle)
    // Les exports le montrent toujours, à 0 € compris.
    expect(bilanCsv(report)).toContain(`${libelle};0,00`)
  })

  it("le taux est vide sans revenus, et donné à une décimale sinon", () => {
    const sansRevenus: SimulationReport = { ...report, bilan: { ...report.bilan, revenusAvantPrelevements: 0 } }
    expect(bilanCsv(sansRevenus)).toContain("Taux global de prélèvement (%);\r\n")
    expect(bilanMarkdown(sansRevenus)).toContain("| Taux global de prélèvement | — |")
  })

  it("l'écran trouve le libellé de chaque champ qu'il montre seul, et pas celui d'un champ additionné à un autre", () => {
    expect(libelleDuBilan("prelevementsSociaux")).toBe("Prélèvements sociaux")
    expect(() => libelleDuBilan("revenusDirects")).toThrow("revenusDirects")
    expect(LIGNES_DU_BILAN.filter(ligne => ligne.fort)).toHaveLength(1)
  })
})

describe("lignes du comparateur", () => {
  /** Une comparaison où chaque colonne a tous ses champs, perte et bénéfice gardés et contributions sur les hauts revenus compris. */
  function complete(): ComparaisonResult {
    const resultat = comparaisonExemple()
    resultat.scenarios = resultat.scenarios.map((s, i) => ({ ...s, perteConservee: 300 + i, beneficeGarde: 2000 + i, resultatConserve: 500 + i, contributionsHautsRevenus: 1500 + i }))
    return resultat
  }
  const champsNumeriques = Object.entries(complete().scenarios[0])
    .filter(([, valeur]) => typeof valeur === "number")
    .map(([champ]) => champ as keyof ScenarioStatut)

  it.each(champsNumeriques.filter(champ => champ !== "resultatConserve"))("%s : le changer dans une colonne change le tableau du CSV et celui du Markdown", champ => {
    const resultat = complete()
    const change = complete()
    change.scenarios[1] = { ...change.scenarios[1], [champ]: (change.scenarios[1][champ] as number) + 1234 }
    expect(tableauCsv(change)).not.toBe(tableauCsv(resultat))
    expect(tableauMarkdown(change)).not.toBe(tableauMarkdown(resultat))
  })

  // Le test précédent ne suffit pas seul : les revenus avant prélèvements changent aussi le taux.
  it.each(champsNumeriques.filter(champ => champ !== "resultatConserve"))("%s : une ligne du CSV et une ligne du Markdown le montrent", champ => {
    for (const sortie of ["csv", "markdown"] as const) expect(lignesDuComparateurMontrees(sortie, complete()).some(ligne => (ligne.champs as readonly string[]).includes(champ))).toBe(true)
  })

  it("le bénéfice conservé de toute la simulation est écarté : le tableau montre celui de l'activité comparée", () => {
    const change = complete()
    change.scenarios[1] = { ...change.scenarios[1], resultatConserve: 99999 }
    expect(tableauCsv(change)).toBe(tableauCsv(complete()))
    expect(tableauMarkdown(change)).toBe(tableauMarkdown(complete()))
  })

  it("écrit la perte et le bénéfice gardés de chaque colonne, que l'écran écrit sous le net, seulement quand une colonne en a", () => {
    expect(tableauCsv(complete())).toContain("Perte restée dans l'activité;300,00;301,00")
    expect(tableauCsv(complete())).toContain("Bénéfice gardé dans l'activité, non compté dans le net;2000,00;2001,00")
    expect(tableauMarkdown(complete())).toContain("| Perte restée dans l'activité | 300 € | 301 € |")
    expect(tableauCsv(comparaisonExemple())).not.toContain("Perte restée dans l'activité;")
    expect(tableauMarkdown(comparaisonExemple())).not.toContain("Bénéfice gardé")
  })

  it("l'écran ne montre aucune ligne que les deux exports n'ont pas, et ses lignes gardent leur ordre", () => {
    const ecran = lignesDuComparateurMontrees("ecran", complete())
    for (const ligne of ecran) expect(ligne.sorties).toEqual(expect.arrayContaining(["csv", "markdown"]))
    const exports = lignesDuComparateurMontrees("csv", complete()).filter(ligne => ecran.includes(ligne))
    expect(exports).toEqual(ecran)
    expect(lignesDuComparateurMontrees("markdown", complete())).toEqual(lignesDuComparateurMontrees("csv", complete()))
    expect(LIGNES_DU_COMPARATEUR.filter(ligne => ligne.fort).map(ligne => ligne.id)).toEqual(["net"])
  })
})
