// src/backend/logic/hauts-revenus.test.ts

import { describe, expect, it } from "vitest"
import type { RevenusPrecedentsDuFoyer, SituationDuFoyer } from "../../types.js"
import { hautsRevenusDuFoyer, totalDesHautsRevenus, type RevenusDesHautsRevenus } from "./hauts-revenus.js"
import { reglesPubliees } from "./regles.js"

/*
 * Les cas calculés à la main de la recherche (documentation/recherche/hauts-revenus-et-prelevements-sociaux.md, § 5),
 * avec les règles réelles : tout au prélèvement forfaitaire, le revenu de référence de la CDHR est le revenu fiscal de
 * référence, et l'impôt sur le revenu en vaut 12,8 %.
 */

const regles2026 = reglesPubliees(2026).hautsRevenus
const regles2025 = reglesPubliees(2025).hautsRevenus
const regles2024 = reglesPubliees(2024).hautsRevenus

/** Un foyer dont tout le revenu est au prélèvement forfaitaire. */
function auForfait(revenu: number, situation: SituationDuFoyer = "seul", autres: Partial<RevenusDesHautsRevenus> = {}): RevenusDesHautsRevenus {
  return { situation, personnesACharge: 0, revenuFiscalDeReference: revenu, abattementDesDividendes: 0, beneficesExoneres: 0, impotSurLeRevenu: revenu * 0.128, versementLiberatoire: 0, revenusPrecedents: null, ...autres }
}

const cehr = (revenu: number, situation: SituationDuFoyer = "seul", revenusPrecedents: RevenusPrecedentsDuFoyer = null) => hautsRevenusDuFoyer(auForfait(revenu, situation, { revenusPrecedents }), regles2026)?.contributionExceptionnelle.montant ?? 0
const cdhr = (revenu: number, situation: SituationDuFoyer = "seul", autres: Partial<RevenusDesHautsRevenus> = {}) => hautsRevenusDuFoyer(auForfait(revenu, situation, autres), regles2026)?.contributionDifferentielle

describe("contribution exceptionnelle sur les hauts revenus (article 223 sexies)", () => {
  it("rien jusqu'au seuil : 250 000 € pour une personne seule, 500 000 € pour un couple", () => {
    expect(hautsRevenusDuFoyer(auForfait(250000), regles2026)).toBeNull()
    expect(hautsRevenusDuFoyer(auForfait(500000, "couple"), regles2026)).toBeNull()
    expect(cehr(250100)).toBe(3)
  })

  it("personne seule : 1 500 € à 300 000 €, 11 500 € à 600 000 €, 35 500 € à 1 200 000 € (exemple officiel)", () => {
    expect([cehr(300000), cehr(600000), cehr(1200000)]).toEqual([1500, 11500, 35500])
  })

  it("couple : 3 000 € à 600 000 €, 23 000 € à 1 200 000 €, 23 000 € à 1 200 010 € (exemple officiel, arrondi)", () => {
    expect([cehr(600000, "couple"), cehr(1200000, "couple"), Math.round(cehr(1200010, "couple"))]).toEqual([3000, 23000, 23000])
  })

  it("donne le barème tranche par tranche", () => {
    expect(hautsRevenusDuFoyer(auForfait(600000), regles2026)?.contributionExceptionnelle.tranches).toEqual([
      { aPartirDe: 250000, taux: 0.03, base: 250000, montant: 7500 },
      { aPartirDe: 500000, taux: 0.04, base: 100000, montant: 4000 }
    ])
  })

  it("lissage : 600 000 € après 100 000 € et 80 000 €, revenu lissé de 345 000 €, 5 700 € au lieu de 11 500 €", () => {
    const resultat = hautsRevenusDuFoyer(auForfait(600000, "seul", { revenusPrecedents: { n1: 100000, n2: 80000 } }), regles2026)!.contributionExceptionnelle
    expect(resultat).toMatchObject({ montant: 5700, sansLissage: 11500, baseLissee: 345000, bond: 1.5 })
  })

  it("lissage : l'exemple officiel, 400 000 € après 60 000 € et 40 000 €, revenu lissé de 225 000 €, rien à payer", () => {
    expect(cehr(400000, "seul", { n1: 60000, n2: 40000 })).toBe(0)
  })

  it("pas de lissage quand une des deux années dépasse le seuil, ou sans un bond de 50 % sur la moyenne", () => {
    expect(cehr(600000, "seul", { n1: 260000, n2: 80000 })).toBe(11500)
    // Moyenne 210 000 € : 1,5 fois, c'est 315 000 €.
    expect(cehr(310000, "seul", { n1: 220000, n2: 200000 })).toBe(1800)
    expect(cehr(315000, "seul", { n1: 220000, n2: 200000 })).toBeLessThan(1950)
  })

  it("sans les deux années précédentes, sans lissage", () => {
    expect(hautsRevenusDuFoyer(auForfait(600000), regles2026)!.contributionExceptionnelle).toMatchObject({ montant: 11500, revenusPrecedents: null })
  })
})

describe("contribution différentielle sur les hauts revenus (article 224)", () => {
  it("personne seule, 300 000 € : entrée progressive, 82,5 % de 50 000 € moins 38 400 + 1 500 €, soit 1 350 € ; acompte de 1 282,50 €", () => {
    expect(cdhr(300000)).toMatchObject({ impositionMinimale: 41250, decote: { jusquA: 330000, taux: 0.825 }, impotSurLeRevenu: 38400, contributionExceptionnelle: 1500, montant: 1350, acompte: 1282.5, partDeLAcompte: 0.95 })
  })

  it("personne seule, 600 000 € : 120 000 € moins 76 800 + 11 500 €, soit 31 700 € ; acompte de 30 115 €", () => {
    expect(cdhr(600000)).toMatchObject({ impositionMinimale: 120000, decote: null, montant: 31700, acompte: 30115 })
  })

  it("couple sans enfant, 600 000 € : 82 500 € d'imposition minimale, sous 76 800 + 3 000 + 12 500 € : rien", () => {
    expect(cdhr(600000, "couple")).toMatchObject({ impositionMinimale: 82500, majorations: 12500, montant: 0, acompte: 0 })
  })

  it("couple sans enfant, 1 000 000 € : 200 000 € moins 128 000 + 15 000 + 12 500 €, soit 44 500 € ; acompte de 42 275 €", () => {
    expect(cdhr(1000000, "couple")).toMatchObject({ montant: 44500, acompte: 42275 })
  })

  it("1 500 € de moins par personne à charge", () => {
    expect(cdhr(600000, "seul", { personnesACharge: 2 })?.montant).toBe(28700)
  })

  it("la CEHR retenue est toujours sans lissage : le lissage ne réduit pas le total", () => {
    const lisse = hautsRevenusDuFoyer(auForfait(600000, "seul", { revenusPrecedents: { n1: 100000, n2: 80000 } }), regles2026)!
    expect(lisse.contributionDifferentielle).toMatchObject({ contributionExceptionnelle: 11500, montant: 31700 })
    expect(totalDesHautsRevenus(lisse)).toBe(5700 + 31700)
  })

  it("compte le versement libératoire dans l'impôt comparé (décision 4 de l'ADR 022)", () => {
    expect(cdhr(600000, "seul", { versementLiberatoire: 1700 })).toMatchObject({ impotSurLeRevenu: 78500, dontVersementLiberatoire: 1700, montant: 30000 })
  })

  it("retire du revenu de référence l'abattement de 40 % et les bénéfices exonérés ; en 2026, la CEHR retenue baisse d'autant", () => {
    // RFR 600 000 €, dont 100 000 € d'abattement : revenu de référence 500 000 €, CEHR retenue 11 500 x 5/6.
    const revenus = auForfait(600000, "seul", { abattementDesDividendes: 100000, impotSurLeRevenu: 60000 })
    expect(hautsRevenusDuFoyer(revenus, regles2026)?.contributionDifferentielle).toMatchObject({ revenuDeReference: 500000, contributionExceptionnelle: (11500 * 5) / 6 })
    // En 2025, la CEHR retenue est entière : 100 000 - 60 000 - 11 500 = 28 500 €.
    expect(hautsRevenusDuFoyer(revenus, regles2025)?.contributionDifferentielle).toMatchObject({ revenuDeReference: 500000, contributionExceptionnelle: 11500, montant: 28500 })
  })

  it("exemple officiel (BOI-IR-CDHR-10 § 380) : couple, un enfant, RFR 800 000 €, 60 000 € retirés, CEHR retenue 8 325 €, CDHR 31 074 €", () => {
    // Les 60 000 € retirés sont, dans l'exemple, des produits de brevets à 10 % (II, 5°) ; le simulateur ne les connaît
    // pas, mais les bénéfices exonérés en zone (II, 2°) se retirent de la même façon. IR1 est celui de l'exemple.
    const revenus = auForfait(800000, "couple", { personnesACharge: 1, beneficesExoneres: 60000, impotSurLeRevenu: 94601 })
    expect(hautsRevenusDuFoyer(revenus, regles2026)?.contributionDifferentielle).toMatchObject({
      revenuDeReference: 740000,
      decote: null,
      impositionMinimale: 148000,
      contributionExceptionnelle: 8325,
      majorations: 14000,
      montant: 31074
    })
  })

  it("sous son seuil après retraitement, rien ; et rien du tout en 2024, où elle n'existe pas", () => {
    expect(cdhr(300000, "seul", { beneficesExoneres: 60000 })).toMatchObject({ revenuDeReference: 240000, impositionMinimale: 0, montant: 0 })
    expect(hautsRevenusDuFoyer(auForfait(600000), regles2024)).toMatchObject({ contributionExceptionnelle: { montant: 11500 }, contributionDifferentielle: null })
  })
})
