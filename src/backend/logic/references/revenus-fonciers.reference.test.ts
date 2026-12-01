// src/backend/logic/references/revenus-fonciers.reference.test.ts

import { expect, it } from "vitest"
import type { BienLoue } from "../../../types.js"
import { casDeReference, foyerDe, simuler, verifierIdentiteDuBilan } from "../testing/cas-de-reference.js"
import { exercant, micro, personne, relation } from "../testing/session-de-test.js"

/*
 * Cas de référence 2026 : revenus fonciers en location nue (ADR 024, documentation/recherche/revenus-fonciers.md), ceux
 * de la maquette validée le 2026-12-01.
 *
 * Démarche : le moteur tourne avec les règles réelles de 2026, et chaque attendu est dérivé à la main.
 * Micro-foncier : sous 15 000 € de loyers, abattement de 30 % ; déficit imputable jusqu'à 10 700 € ; prélèvements
 * sociaux de 17,2 %. Micro-entreprise BNC : abattement de 34 %. Barème de l'impôt (loi de finances pour 2026) : 0 %
 * jusqu'à 11 600 €, 11 % jusqu'à 29 579 €, 30 % au-delà ; décote d'une personne seule : 897 € - 45,25 % de l'impôt.
 */

const studio = (optionReel?: true): BienLoue => ({ id: "studio", type: "bien-loue", name: "Studio rue Victor-Hugo", ...(optionReel ? { optionReel } : {}), avatar: { type: "icon", value: "House", color: "#4338ca" }, locked: false })
const paul = [personne("paul"), micro("cabinet")]
const relations = [...exercant("paul", "cabinet", "micro"), relation("paul", "studio", "Propriétaire")]

casDeReference("Cas de référence 2026 : revenus fonciers", () => {
  it("studio au micro-foncier, 9 600 € de loyers, à côté de 39 000 € de BNC : 2 842 € d'impôt et 1 156 € de prélèvements sociaux", () => {
    // BNC : 39 000 x 66 % = 25 740 € ; loyers : 9 600 x 70 % = 6 720 € ; 32 460 € imposables.
    // Impôt : (29 579 - 11 600) x 11 % + (32 460 - 29 579) x 30 % = 1 977,69 + 864,30 = 2 841,99 €, sans décote.
    // Prélèvements sociaux : 17,2 % x 6 720 = 1 155,84 €.
    const report = simuler([...paul, studio()], relations, [["cabinet", "ca_micro_services_bnc", 39000], ["studio", "loyers", 9600], ["studio", "charges_foncieres", 2400]])
    expect(foyerDe(report, "paul")).toMatchObject({ revenuImposableGlobal: 32460, revenuFiscalDeReference: 32460, impotSurLeRevenu: 2842, prelevementsSociaux: 1156, revenusFonciers: { regime: "micro", abattement: 2880, revenuImposable: 6720, resultatAuReel: 7200 } })
    verifierIdentiteDuBilan(report)
  })

  it("travaux au réel : 17 000 € de déficit, 10 700 € imputés, l'impôt tombe de 1 362 € à 0 €", () => {
    // Loyers 8 000 € ; intérêts 5 000 € (imputés d'abord sur les loyers) ; travaux 20 000 € : déficit de 17 000 €.
    // Imputé : 10 700 € ; 25 740 - 10 700 = 15 040 € imposables ; impôt (15 040 - 11 600) x 11 % = 378,40 €, effacé
    // par la décote (897 - 45,25 % x 378,40 = 725,77 €). Sans le bien : (25 740 - 11 600) x 11 % = 1 555,40 € ; décote
    // 897 - 703,82 = 193,18 € ; 1 362,22 €.
    const report = simuler([...paul, studio(true)], relations, [["cabinet", "ca_micro_services_bnc", 39000], ["studio", "loyers", 8000], ["studio", "interets_emprunt", 5000], ["studio", "charges_foncieres", 20000]])
    expect(foyerDe(report, "paul")).toMatchObject({ revenuImposableGlobal: 15040, impotSurLeRevenu: 0, prelevementsSociaux: 0, revenusFonciers: { regime: "reel", raisonDuReel: "option", deficitImpute: 10700, deficitReportable: 6300 } })
    verifierIdentiteDuBilan(report)

    const sansLeBien = simuler(paul, exercant("paul", "cabinet", "micro"), [["cabinet", "ca_micro_services_bnc", 39000]])
    expect(foyerDe(sansLeBien, "paul")).toMatchObject({ revenuImposableGlobal: 25740, impotSurLeRevenu: 1362 })
  })
})
