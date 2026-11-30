// src/backend/logic/hauts-revenus-en-clair.test.ts

import { describe, expect, it } from "vitest"
import type { FoyerFiscalResult, RevenusPrecedentsDuFoyer, SituationDuFoyer } from "../../types.js"
import { enTexteBrut } from "./format.js"
import { hautsRevenusArrondis, hautsRevenusDuFoyer } from "./hauts-revenus.js"
import { blocDesHautsRevenus, precisionsDesHautsRevenus } from "./hauts-revenus-en-clair.js"
import { reglesPubliees } from "./regles.js"

/** Un foyer de 2026 tout au prélèvement forfaitaire, réduit à ce que les textes lisent. */
function foyer(revenu: number, situation: SituationDuFoyer, revenusPrecedents: RevenusPrecedentsDuFoyer = null): FoyerFiscalResult {
  const hautsRevenus = hautsRevenusDuFoyer({ situation, personnesACharge: 0, revenuFiscalDeReference: revenu, abattementDesDividendes: 0, beneficesExoneres: 0, impotSurLeRevenu: revenu * 0.128, versementLiberatoire: 0, revenusPrecedents }, reglesPubliees(2026).hautsRevenus)!
  return { revenuFiscalDeReference: revenu, hautsRevenus: hautsRevenusArrondis(hautsRevenus) } as FoyerFiscalResult
}

const lignes = (f: FoyerFiscalResult) => blocDesHautsRevenus(f, 2026)!.lignes.map(l => enTexteBrut(`${l.libelle} : ${l.valeur}${l.precision ? ` (${l.precision})` : ""}`))

describe("textes des contributions sur les hauts revenus", () => {
  it("lissage : les deux années précédentes, la raison, le calcul sur le revenu lissé et la CEHR sans lissage dans la CDHR", () => {
    expect(lignes(foyer(600000, "seul", { n1: 100000, n2: 80000 }))).toEqual([
      "Revenu fiscal de référence : 600 000 € (2025 : 100 000 € ; 2024 : 80 000 € ; moyenne 90 000 €)",
      "Lissage : oui (600 000 € atteint 1,5 fois la moyenne, et les deux années sont sous 250 000 €)",
      "Contribution exceptionnelle : 5 700 € (2 × (3 % × 95 000 €) sur le revenu lissé de 345 000 €, au lieu de 11 500 €)",
      "Imposition minimale (20 %) : 120 000 € (20 % de 600 000 € de revenu de référence)",
      "Impôt sur le revenu et CEHR : − 88 300 € (impôt 76 800 € + CEHR 11 500 € (sans lissage : le texte le veut))",
      "Contribution différentielle : 31 700 € (acompte de 95 % à payer du 1er au 15 décembre 2026 : 30 115 €)"
    ])
    expect(precisionsDesHautsRevenus(foyer(600000, "seul", { n1: 100000, n2: 80000 }), 2026)?.exceptionnelle).toBe("lissée : revenu de 2026 bien au-dessus de celui de 2024 et 2025")
  })

  it("couple : entrée progressive, majoration du couple, rien à payer ; et la ligne de la CDHR manque à la carte", () => {
    const couple = foyer(600000, "couple", { n1: 600000, n2: 80000 })
    expect(lignes(couple).slice(1)).toEqual([
      "Lissage : non (2025 dépasse déjà 500 000 €)",
      "Contribution exceptionnelle : 3 000 € (3 % × 100 000 €)",
      "Imposition minimale (20 %) : 82 500 € (entrée progressive jusqu'à 660 000 € : 82,5 % × 100 000 €)",
      "Impôt, CEHR et majorations : − 92 300 € (impôt 76 800 € + CEHR 3 000 € + majoration du couple 12 500 €)",
      "Contribution différentielle : rien (l'imposition minimale est déjà atteinte)"
    ])
    const precisions = precisionsDesHautsRevenus(couple, 2026)!
    expect(enTexteBrut(precisions.exceptionnelle)).toBe("3 % du revenu fiscal de référence au-delà de 500 000 €")
    expect(precisions.differentielle).toBeNull()
  })

  it("sans les deux années précédentes : le lissage n'est pas vérifié, et la carte dit comment le vérifier", () => {
    expect(lignes(foyer(600000, "seul"))[1]).toBe("Lissage : non vérifié (2024 et 2025 ne sont pas tous deux dans la simulation : ajoutez-les pour qu'il soit vérifié)")
  })
})
