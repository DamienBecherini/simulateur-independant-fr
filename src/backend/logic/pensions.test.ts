// src/backend/logic/pensions.test.ts
// L'abattement de 10 % des pensions : les cas calculés à la main de documentation/recherche/pensions-de-retraite.md
// (§ 5), avec les montants officiels de chaque année, puis dans le moteur : revenu imposable, revenu fiscal de
// référence, encaissé, résultat de chaque personne, couple, enfant rattaché, salaires à côté.

import { describe, expect, it } from "vitest"
import type { Entity, Relationship, SimulationReport } from "../../types.js"
import { enTexteBrut } from "./format.js"
import { abattementsDesPensions, precisionDeLAbattementDesPensions, type PensionsDuMembre } from "./pensions.js"
import { reglesPubliees } from "./regles.js"
import { runMetaSimulation } from "./simulation-engine.js"
import { reglesDeTest } from "./testing/regles-de-test.js"
import { personne, relation, session, type Flux } from "./testing/session-de-test.js"

const REGLES_2026 = reglesPubliees(2026).IR.abattementPensions
const montants = (membres: PensionsDuMembre[], regles = REGLES_2026) => Object.fromEntries([...abattementsDesPensions(membres, regles)].map(([id, a]) => [id, Math.round(a.montant)]))

describe("règles de chaque année (brochure IR 2026 et simulateur officiel)", () => {
  it.each([
    [2024, 450, 4399],
    [2025, 454, 4439],
    [2026, 454, 4439]
  ])("revenus %i : 10 %, au moins %i € par personne, au plus %i € pour le foyer", (annee, minimum, maximum) => {
    expect(reglesPubliees(annee).IR.abattementPensions).toMatchObject({ taux: 0.1, minimum, maximum })
  })
})

describe("abattement des pensions d'un foyer (cas de la recherche, règles 2026)", () => {
  it("cas 1 : 24 000 € de pension, 10 % entre le minimum et le plafond", () => {
    const a = abattementsDesPensions([{ id: "jean", pensions: 24000 }], REGLES_2026).get("jean")!
    expect(a).toMatchObject({ pensions: 24000, montant: 2400, retenu: "taux", titulaires: 1 })
    expect(enTexteBrut(precisionDeLAbattementDesPensions(a))).toBe("10 % de 24 000 €")
  })

  it("cas 2 : 3 000 € de pension, relevé au minimum de 454 €", () => {
    const a = abattementsDesPensions([{ id: "anne", pensions: 3000 }], REGLES_2026).get("anne")!
    expect(a).toMatchObject({ montant: 454, retenu: "minimum" })
    expect(enTexteBrut(precisionDeLAbattementDesPensions(a))).toBe("minimum de 454 € par personne")
  })

  it("cas 3 : 300 € de pension, le minimum limité au montant de la pension", () => {
    const a = abattementsDesPensions([{ id: "anne", pensions: 300 }], REGLES_2026).get("anne")!
    expect(a).toMatchObject({ montant: 300, retenu: "pension" })
    expect(enTexteBrut(precisionDeLAbattementDesPensions(a))).toBe("limité à la pension, sous le minimum de 454 €")
  })

  it("cas 4 : couple à 40 000 € et 12 000 €, 5 200 € ramenés au plafond du foyer, partagé au prorata", () => {
    const parts = abattementsDesPensions([{ id: "jean", pensions: 40000 }, { id: "claire", pensions: 12000 }], REGLES_2026)
    expect(montants([{ id: "jean", pensions: 40000 }, { id: "claire", pensions: 12000 }])).toEqual({ jean: 3415, claire: 1024 })
    expect([...parts.values()].reduce((somme, a) => somme + a.montant, 0)).toBeCloseTo(4439, 6)
    expect(enTexteBrut(precisionDeLAbattementDesPensions(parts.get("jean")!))).toBe("plafond de 4 439 € pour le foyer, partagé")
  })

  it("cas 5 : le minimum s'applique à chacun avant le plafond du foyer", () => {
    const parts = abattementsDesPensions([{ id: "jean", pensions: 40000 }, { id: "claire", pensions: 2000 }], REGLES_2026)
    // 4 000 € + 454 € = 4 454 €, ramenés à 4 439 € ; sans le minimum d'abord, 4 200 € resteraient sous le plafond.
    expect([...parts.values()].reduce((somme, a) => somme + a.montant, 0)).toBeCloseTo(4439, 6)
    expect(parts.get("claire")).toMatchObject({ retenu: "plafond" })
  })

  it("cas 7 : règles 2024, 2 400 € sur 24 000 € et plafond de 4 399 € pour le couple du cas 4", () => {
    const regles2024 = reglesPubliees(2024).IR.abattementPensions
    expect(montants([{ id: "jean", pensions: 24000 }], regles2024)).toEqual({ jean: 2400 })
    const couple = abattementsDesPensions([{ id: "jean", pensions: 40000 }, { id: "claire", pensions: 12000 }], regles2024)
    expect([...couple.values()].reduce((somme, a) => somme + a.montant, 0)).toBeCloseTo(4399, 6)
  })

  it("un seul titulaire au plafond : le plafond n'est pas dit partagé", () => {
    const a = abattementsDesPensions([{ id: "jean", pensions: 60000 }], REGLES_2026).get("jean")!
    expect(a).toMatchObject({ montant: 4439, retenu: "plafond", titulaires: 1 })
    expect(enTexteBrut(precisionDeLAbattementDesPensions(a))).toBe("plafond de 4 439 € pour le foyer")
  })

  it("les membres sans pension n'ont pas d'entrée", () => {
    expect([...abattementsDesPensions([{ id: "jean", pensions: 0 }, { id: "claire", pensions: 10000 }], REGLES_2026).keys()]).toEqual(["claire"])
  })
})

/*
 * Dans le moteur, avec les règles de test : barème à 0 / 10 / 30 / 40 % (seuils 10 000, 30 000, 80 000 €), décote
 * 800 € - 50 % de l'impôt (1 400 € pour un couple), déduction de 10 % sur les salaires (500 € au moins), abattement des
 * pensions de 10 %, au moins 450 € par personne, au plus 4 400 € pour le foyer.
 */
const simuler = (entities: Entity[], relationships: Relationship[] = [], flux: Flux[] = []) => runMetaSimulation(session(entities, relationships, flux), reglesDeTest)
const foyerDe = (report: SimulationReport, personId: string) => report.foyers.find(f => f.personIds.includes(personId))!
const personneDe = (report: SimulationReport, personId: string) => report.persons.find(p => p.entityId === personId)!

describe("pensions dans le moteur", () => {
  it("une pension de retraite est imposée après son abattement, et comptée en entier dans l'encaissé", () => {
    // 40 000 € de pension : 4 000 € d'abattement, 36 000 € imposables. Impôt : 20 000 x 10 % + 6 000 x 30 % = 3 800 €.
    const report = simuler([personne("jean")], [], [["jean", "pension_retraite", 40000]])
    expect(foyerDe(report, "jean")).toMatchObject({ revenuImposableGlobal: 36000, revenuFiscalDeReference: 36000, impotSurLeRevenu: 3800, revenusEncaisses: 40000, netApresImpots: 36200 })
    expect(personneDe(report, "jean")).toMatchObject({ revenusDirects: 40000, detail: { pensionsDeRetraite: 40000 }, abattementPensions: { pensions: 40000, montant: 4000, retenu: "taux" } })
    expect(personneDe(report, "jean").detail.autresPensions).toBeUndefined()
  })

  it("« Autre revenu imposable » garde l'ancien calcul, sans abattement", () => {
    const report = simuler([personne("jean")], [], [["jean", "other_taxable_income", 40000]])
    expect(foyerDe(report, "jean")).toMatchObject({ revenuImposableGlobal: 40000, impotSurLeRevenu: 5000 })
    expect(personneDe(report, "jean").abattementPensions).toBeUndefined()
  })

  it("une autre pension a le même abattement et partage le même plafond que la retraite", () => {
    // 30 000 € + 20 000 € : 5 000 € avant plafond, ramenés à 4 400 €. 45 600 € imposables.
    const report = simuler([personne("jean")], [], [["jean", "pension_retraite", 30000], ["jean", "autre_pension", 20000]])
    expect(foyerDe(report, "jean").revenuImposableGlobal).toBe(45600)
    expect(personneDe(report, "jean")).toMatchObject({ detail: { pensionsDeRetraite: 30000, autresPensions: 20000 }, abattementPensions: { pensions: 50000, montant: 4400, retenu: "plafond", titulaires: 1 } })
  })

  it("un couple marié partage le plafond, au prorata de l'abattement de chacun", () => {
    // 40 000 € et 12 000 € : 4 000 € + 1 200 € = 5 200 €, ramenés à 4 400 € (3 385 € et 1 015 €). 47 600 € imposables.
    const report = simuler([personne("jean"), personne("claire")], [relation("jean", "claire", "Marié(e)")], [["jean", "pension_retraite", 40000], ["claire", "pension_retraite", 12000]])
    expect(foyerDe(report, "jean").revenuImposableGlobal).toBe(47600)
    expect(personneDe(report, "jean").abattementPensions).toMatchObject({ montant: 3385, retenu: "plafond", titulaires: 2 })
    expect(personneDe(report, "claire").abattementPensions).toMatchObject({ montant: 1015, retenu: "plafond", titulaires: 2 })
  })

  it("en union libre, chacun a son foyer et son plafond", () => {
    const report = simuler([personne("jean"), personne("claire")], [relation("jean", "claire", "En couple")], [["jean", "pension_retraite", 40000], ["claire", "pension_retraite", 12000]])
    expect(personneDe(report, "jean").abattementPensions).toMatchObject({ montant: 4000, retenu: "taux", titulaires: 1 })
    expect(personneDe(report, "claire").abattementPensions).toMatchObject({ montant: 1200, retenu: "taux", titulaires: 1 })
  })

  it("un enfant rattaché qui touche une pension d'invalidité partage le plafond du foyer", () => {
    const report = simuler([personne("parent"), personne("enfant")], [relation("parent", "enfant", "Enfant")], [["parent", "pension_retraite", 40000], ["enfant", "autre_pension", 6000]])
    // 4 000 € + 600 € = 4 600 €, ramenés à 4 400 €.
    expect(personneDe(report, "enfant").abattementPensions).toMatchObject({ retenu: "plafond", titulaires: 2 })
    expect(personneDe(report, "parent").abattementPensions!.montant + personneDe(report, "enfant").abattementPensions!.montant).toBe(4400)
  })

  it("un retraité aussi salarié a les deux abattements, chacun avec ses limites", () => {
    // 20 000 € de pension (2 000 € d'abattement) et 30 000 € de salaire (3 000 € de déduction) : 45 000 € imposables.
    const report = simuler([personne("jean")], [], [["jean", "pension_retraite", 20000], ["jean", "salary", 30000]])
    expect(foyerDe(report, "jean").revenuImposableGlobal).toBe(45000)
  })

  it("une pension n'ouvre aucun plafond d'épargne retraite pour l'année suivante", () => {
    const report = simuler([personne("jean")], [], [["jean", "pension_retraite", 40000]])
    const epargne = foyerDe(report, "jean").epargneRetraite.personnes.find(p => p.personId === "jean")
    expect(epargne?.revenusProfessionnels ?? 0).toBe(0)
  })
})
