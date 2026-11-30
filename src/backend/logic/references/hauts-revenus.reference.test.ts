// src/backend/logic/references/hauts-revenus.reference.test.ts

import { describe, expect, it } from "vitest"
import { grilleVide, type Company, type Entity, type FoyerFiscalResult, type MonthlyGridData, type Relationship, type SessionState } from "../../../types.js"
import { simulerLesAnnees } from "../simulation-pluriannuelle.js"
import { personne, relation, societe, type Flux } from "../testing/session-de-test.js"

/*
 * Contributions sur les hauts revenus (ADR 022), avec les règles réelles. Alice préside une SASU qui a 600 000 € de
 * réserves (ou plus) et les lui verse en dividendes en 2026 : la société ne paie pas d'impôt, le foyer reçoit tout. Les
 * montants attendus sont ceux de la recherche (documentation/recherche/hauts-revenus-et-prelevements-sociaux.md, § 5).
 */

const alice = personne("alice")

function grille(flux: Flux[]): MonthlyGridData {
  const donnees = grilleVide()
  flux.forEach(([entityId, type, amount], i) => donnees[0].flows.push({ id: `f${i}`, label: type, amount, entityId, type }))
  return donnees
}

/** Une SASU avec ces réserves au début de la session, présidée et détenue par Alice. */
function sasuDAlice(reserves: number): { entites: Entity[]; relations: Relationship[] } {
  const sasu: Company = { ...societe("sasu"), reservesInitiales: reserves }
  return { entites: [alice, sasu], relations: [relation("alice", "sasu", "Président"), relation("alice", "sasu", "Associé")] }
}

function simuler(entites: Entity[], relations: Relationship[], annees: Record<number, Flux[]>): Record<number, FoyerFiscalResult[]> {
  const session: SessionState = { name: "Hauts revenus", entities: entites, relationships: relations, annees: Object.entries(annees).map(([annee, flux]) => ({ annee: Number(annee), monthlyData: grille(flux) })) }
  return Object.fromEntries(simulerLesAnnees(session).annees.map(({ annee, report }) => [annee, report!.foyers]))
}

describe("personne seule, 600 000 € de dividendes en 2026", () => {
  const { entites, relations } = sasuDAlice(600000)
  const [foyer] = simuler(entites, relations, { 2026: [["sasu", "dividends_payment", 600000]] })[2026]

  it("prélèvement forfaitaire : impôt 76 800 €, CEHR 11 500 €, CDHR 31 700 € (acompte 30 115 €), prélèvements sociaux 111 600 €", () => {
    expect(foyer).toMatchObject({ optionDividendes: "pfu", revenuFiscalDeReference: 600000, impotSurLeRevenu: 76800, contributionExceptionnelle: 11500, contributionDifferentielle: 31700, prelevementsSociaux: 111600 })
    expect(foyer.hautsRevenus?.contributionDifferentielle).toMatchObject({ revenuDeReference: 600000, impositionMinimale: 120000, acompte: 30115 })
  })

  it("les deux contributions viennent en moins du net et s'ajoutent aux prélèvements", () => {
    expect(foyer.netApresImpots).toBe(600000 - 76800 - 11500 - 31700 - 111600)
    expect(foyer.totalPrelevements).toBe(76800 + 11500 + 31700 + 111600)
  })

  it("sans 2024 et 2025 dans la session, le lissage n'est pas vérifié", () => {
    expect(foyer.hautsRevenus?.contributionExceptionnelle).toMatchObject({ revenusPrecedents: null, sansLissage: 11500 })
    expect(foyer.hautsRevenus?.contributionExceptionnelle.baseLissee).toBeUndefined()
  })
})

describe("lissage : la même, après 80 000 € en 2024 et 100 000 € en 2025", () => {
  const { entites, relations } = sasuDAlice(600000)
  const foyers = simuler(entites, relations, {
    2024: [["alice", "other_taxable_income", 80000]],
    2025: [["alice", "other_taxable_income", 100000]],
    2026: [["sasu", "dividends_payment", 600000]]
  })

  it("les années d'avant restent sous le seuil, sans contribution", () => {
    expect(foyers[2024][0]).toMatchObject({ revenuFiscalDeReference: 80000 })
    expect(foyers[2025][0]).toMatchObject({ revenuFiscalDeReference: 100000 })
    expect(foyers[2025][0].hautsRevenus).toBeUndefined()
    expect(foyers[2025][0].contributionExceptionnelle).toBeUndefined()
  })

  it("2026 : CEHR lissée de 5 700 € ; la CDHR, calculée sur la CEHR sans lissage, reste de 31 700 €", () => {
    const [foyer] = foyers[2026]
    expect(foyer).toMatchObject({ contributionExceptionnelle: 5700, contributionDifferentielle: 31700 })
    expect(foyer.hautsRevenus?.contributionExceptionnelle).toMatchObject({ revenusPrecedents: { n1: 100000, n2: 80000 }, baseLissee: 345000, sansLissage: 11500 })
  })
})

describe("couple marié, 600 000 € de dividendes", () => {
  const { entites, relations } = sasuDAlice(600000)
  const [foyer] = simuler([...entites, personne("marc")], [...relations, relation("alice", "marc", "Marié(e)")], { 2026: [["sasu", "dividends_payment", 600000]] })[2026]

  it("CEHR de 3 000 € ; imposition minimale de 82 500 €, déjà atteinte avec l'impôt, la CEHR et les 12 500 € du couple", () => {
    expect(foyer).toMatchObject({ optionDividendes: "pfu", impotSurLeRevenu: 76800, contributionExceptionnelle: 3000, contributionDifferentielle: 0 })
    expect(foyer.hautsRevenus?.contributionDifferentielle).toMatchObject({ impositionMinimale: 82500, majorations: 12500, montant: 0 })
  })
})

describe("revenus 2024 : la CEHR seule", () => {
  it("600 000 € de dividendes : CEHR de 11 500 €, pas de CDHR", () => {
    const { entites, relations } = sasuDAlice(600000)
    const [foyer] = simuler(entites, relations, { 2024: [["sasu", "dividends_payment", 600000]] })[2024]
    expect(foyer).toMatchObject({ optionDividendes: "pfu", impotSurLeRevenu: 76800, contributionExceptionnelle: 11500, prelevementsSociaux: 103200 })
    expect(foyer.contributionDifferentielle).toBeUndefined()
    expect(foyer.hautsRevenus?.contributionDifferentielle).toBeNull()
  })
})

describe("option pour le barème choisie sur le total (ADR 022, décision 2)", () => {
  it("couple avec quatre enfants, 700 000 € de dividendes : le barème coûte plus d'impôt sur le revenu, mais pas de CDHR", () => {
    // Au prélèvement forfaitaire : impôt 89 600 €, CEHR 3 % x 200 000 = 6 000 €, CDHR 140 000 - 89 600 - 6 000 - 12 500
    // - 4 x 1 500 = 25 900 € ; total 121 500 €. Au barème, le revenu de référence de la CDHR (60 % - 6,8 % des
    // dividendes, 372 400 €) est sous le seuil du couple : plus d'impôt sur le revenu, mais moins au total.
    const { entites, relations } = sasuDAlice(700000)
    const enfants = ["e1", "e2", "e3", "e4"].map(id => personne(id))
    const [foyer] = simuler([...entites, personne("marc"), ...enfants], [...relations, relation("alice", "marc", "Marié(e)"), ...enfants.map(e => relation("alice", e.id, "Enfant"))], { 2026: [["sasu", "dividends_payment", 700000]] })[2026]

    expect(foyer.optionDividendes).toBe("bareme")
    expect(foyer.impotSurLeRevenu).toBeGreaterThan(89600)
    expect(foyer.contributionDifferentielle).toBe(0)
    expect(foyer.hautsRevenus?.contributionDifferentielle?.revenuDeReference).toBe(372400)
    expect(foyer.impotSurLeRevenu + (foyer.contributionExceptionnelle ?? 0)).toBeLessThan(121500)
  })
})

describe("épargne retraite au-dessus du seuil (ADR 022, décision 5)", () => {
  it("la CDHR reprend toute la baisse de l'impôt sur le revenu : rien d'économisé, et l'avertissement le dit", () => {
    // 600 000 € de dividendes et 100 000 € d'autres revenus au barème : la CDHR est due, et chaque euro d'impôt sur le
    // revenu en moins l'augmente d'autant.
    const { entites, relations } = sasuDAlice(600000)
    const flux: Flux[] = [
      ["sasu", "dividends_payment", 600000],
      ["alice", "other_taxable_income", 100000]
    ]
    const [sans] = simuler(entites, relations, { 2026: flux })[2026]
    const [avec] = simuler(entites, relations, { 2026: [...flux, ["alice", "versement_per", 4000]] })[2026]

    expect(sans.contributionDifferentielle).toBeGreaterThan(0)
    expect(avec.impotSurLeRevenu).toBeLessThan(sans.impotSurLeRevenu)
    expect(avec.impotEconomiseEpargneRetraite).toBe(0)
    expect(avec.epargneRetraite.contributionDifferentielleEnPlus).toBe(sans.impotSurLeRevenu - avec.impotSurLeRevenu)
    expect(avec.netApresImpots).toBe(sans.netApresImpots)
    expect(avec.warnings.some(w => w.includes("contribution différentielle"))).toBe(true)
  })
})
