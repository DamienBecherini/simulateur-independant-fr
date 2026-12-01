// src/backend/logic/references/pensions.reference.test.ts

import { expect, it } from "vitest"
import { casDeReference, foyerDe, simuler, verifierIdentiteDuBilan } from "../testing/cas-de-reference.js"
import { exercant, micro, personne, relation } from "../testing/session-de-test.js"

/*
 * Cas de référence 2026 : pensions de retraite (ADR 023, documentation/recherche/pensions-de-retraite.md).
 *
 * Démarche : le moteur tourne avec les règles réelles de 2026, et chaque attendu est dérivé à la main.
 * Abattement des pensions : 10 %, au moins 454 € par personne, au plus 4 439 € pour le foyer (revenus 2025, repris).
 * Barème de l'impôt (loi de finances pour 2026) : 0 % jusqu'à 11 600 €, 11 % jusqu'à 29 579 €, 30 % jusqu'à 84 577 € ;
 * décote : 897 € (1 483 € pour un couple) - 45,25 % de l'impôt. Micro-entreprise BNC : abattement de 34 %.
 */

casDeReference("Cas de référence 2026 : pensions de retraite", () => {
  it("retraité en micro-entreprise BNC, 24 000 € de pension et 30 000 € de chiffre d'affaires : 5 524 € d'impôt, 720 € de moins qu'en « autre revenu »", () => {
    // Pension : 24 000 - 2 400 = 21 600 € ; micro : 30 000 x 66 % = 19 800 € ; 41 400 € imposables.
    // Impôt : (29 579 - 11 600) x 11 % + (41 400 - 29 579) x 30 % = 1 977,69 + 3 546,30 = 5 523,99 €, sans décote.
    const report = simuler([personne("jean"), micro("cabinet")], exercant("jean", "cabinet", "micro"), [["jean", "pension_retraite", 24000], ["cabinet", "ca_micro_services_bnc", 30000]])
    expect(foyerDe(report, "jean")).toMatchObject({ revenuImposableGlobal: 41400, revenuFiscalDeReference: 41400, impotSurLeRevenu: 5524 })
    expect(report.persons.find(p => p.entityId === "jean")?.abattementPensions).toMatchObject({ montant: 2400, retenu: "taux" })
    verifierIdentiteDuBilan(report)

    // La même pension en « autre revenu imposable » : 43 800 € imposables, impôt 1 977,69 + 14 221 x 30 % = 6 243,99 €.
    const avant = simuler([personne("jean"), micro("cabinet")], exercant("jean", "cabinet", "micro"), [["jean", "other_taxable_income", 24000], ["cabinet", "ca_micro_services_bnc", 30000]])
    expect(foyerDe(avant, "jean")).toMatchObject({ revenuImposableGlobal: 43800, impotSurLeRevenu: 6244 })
  })

  it("couple marié de retraités, 40 000 € et 12 000 € : plafond de 4 439 € partagé, 2 409 € d'impôt après décote", () => {
    // 5 200 € d'abattement avant plafond, ramenés à 4 439 € : 47 561 € imposables, 23 780,50 € par part.
    // Impôt : (23 780,50 - 11 600) x 11 % x 2 = 2 679,71 € ; décote 1 483 - 45,25 % x 2 679,71 = 270,43 € ; 2 409,28 €.
    const report = simuler([personne("jean"), personne("claire")], [relation("jean", "claire", "Marié(e)")], [["jean", "pension_retraite", 40000], ["claire", "pension_retraite", 12000]])
    expect(foyerDe(report, "jean")).toMatchObject({ revenuImposableGlobal: 47561, impotSurLeRevenu: 2409, netApresImpots: 52000 - 2409 })
    const parts = report.persons.map(p => p.abattementPensions?.montant)
    expect(parts).toEqual([3415, 1024])
    verifierIdentiteDuBilan(report)
  })
})
