// src/backend/logic/references/revenus-fonciers-annees.reference.test.ts

import { describe, expect, it } from "vitest"
import { grilleVide, type BienLoue, type FinancialFlow, type Person, type SessionState } from "../../../types.js"
import { simulerLesAnnees } from "../simulation-pluriannuelle.js"
import { personne, relation } from "../testing/session-de-test.js"

/*
 * Cas de référence sur deux années (2025 puis 2026, règles réelles) : revenus fonciers d'un foyer (ADR 024, seconde
 * livraison). Paul, seul, 40 000 € de salaire chaque année : 36 000 € imposables après la déduction de 10 %. Son
 * studio, loué nu.
 *
 * - Déficit puis report : en 2025, au réel, 8 000 € de loyers, 5 000 € d'intérêts, 20 000 € de travaux : déficit de
 *   17 000 €, 10 700 € imputés sur le revenu global (36 000 - 10 700 = 25 300 €), 6 300 € reportés. En 2026, 10 000 € de
 *   loyers et 1 000 € de charges : 9 000 - 6 300 = 2 700 € imposables (38 700 €).
 * - CSG déductible : en 2025, au micro-foncier, 9 600 € de loyers, 6 720 € imposables (42 720 €), dont 6,8 % de CSG
 *   déductible payée en 2026 : 456,96 €, arrondis à 457 €. En 2026, mêmes loyers : 36 000 + 6 720 - 457 = 42 263 €.
 * - Fiche : 2 000 € de déficit à reporter saisis pour 2025 (case 4BD). En 2025, au micro-foncier : 6 720 - 2 000 =
 *   4 720 € (40 720 €). En 2026, rien ne reste à reporter ; la CSG déductible de 2025 : 6,8 % x 4 720 = 320,96 €, 321 € :
 *   36 000 + 6 720 - 321 = 42 399 €.
 */

const studio = (optionReel?: true): BienLoue => ({ id: "studio", type: "bien-loue", name: "Studio", ...(optionReel ? { optionReel } : {}), avatar: { type: "icon", value: "House", color: "#4338ca" }, locked: false })

type Montants = Partial<Record<"loyers" | "charges_foncieres" | "interets_emprunt", number>>

/** La grille d'une année : 40 000 € de salaire et les montants du studio, en janvier. */
function grille(montants: Montants) {
  const mois = grilleVide()
  const flux = (type: FinancialFlow["type"], entityId: string, amount: number): FinancialFlow => ({ id: `${type}-${amount}`, label: type, amount, entityId, type })
  mois[0].flows.push(flux("salary", "paul", 40000), ...Object.entries(montants).map(([type, montant]) => flux(type as FinancialFlow["type"], "studio", montant)))
  return mois
}

function deuxAnnees(en2025: Montants, en2026: Montants, options: { reel?: true; paul?: Person } = {}): SessionState {
  return {
    name: "Paul et son studio",
    entities: [options.paul ?? personne("paul"), studio(options.reel)],
    relationships: [relation("paul", "studio", "Propriétaire")],
    annees: [
      { annee: 2025, monthlyData: grille(en2025) },
      { annee: 2026, monthlyData: grille(en2026) }
    ]
  }
}

const foyers = (session: SessionState) => simulerLesAnnees(session).annees.map(a => a.report!.foyers[0])

describe("revenus fonciers sur deux années (règles réelles)", () => {
  it("un déficit de 2025 au-delà du plafond s'impute sur les revenus fonciers de 2026", () => {
    const [en2025, en2026] = foyers(deuxAnnees({ loyers: 8000, interets_emprunt: 5000, charges_foncieres: 20000 }, { loyers: 10000, charges_foncieres: 1000 }, { reel: true }))
    expect(en2025).toMatchObject({ revenuImposableGlobal: 25300, revenusFonciers: { deficitImpute: 10700, deficitsRestants: [{ annee: 2025, montant: 6300 }] } })
    expect(en2026).toMatchObject({ revenuImposableGlobal: 38700, revenusFonciers: { revenuImposable: 2700, deficitsAnterieursImputes: 6300, deficitsRestants: [], csgDeductible: 0 } })
  })

  it("la CSG déductible des revenus fonciers de 2025 se déduit du revenu global de 2026", () => {
    const [en2025, en2026] = foyers(deuxAnnees({ loyers: 9600 }, { loyers: 9600 }))
    expect(en2025).toMatchObject({ revenuImposableGlobal: 42720, revenusFonciers: { csgDeductible: 0, csgDeductibleAnneeSuivante: 457 } })
    expect(en2026).toMatchObject({ revenuImposableGlobal: 42263, revenusFonciers: { csgDeductible: 457 } })
  })

  it("les déficits de la fiche valent pour leur année, puis le simulateur prend le relais", () => {
    const paul: Person = { ...personne("paul"), deficitsFonciers: { montant: 2000, annee: 2025 } }
    const [en2025, en2026] = foyers(deuxAnnees({ loyers: 9600 }, { loyers: 9600 }, { paul }))
    expect(en2025).toMatchObject({ revenuImposableGlobal: 40720, revenusFonciers: { revenuImposable: 4720, deficitsAnterieursImputes: 2000 } })
    expect(en2026).toMatchObject({ revenuImposableGlobal: 42399, revenusFonciers: { revenuImposable: 6720, deficitsAnterieursImputes: 0, csgDeductible: 321 } })
  })
})
