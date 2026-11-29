// src/backend/logic/strategies-de-distribution.test.ts

import { describe, expect, it } from "vitest"
import { grilleVide, type Company, type FraisFonctionnement, type SessionState, type SimulationReport } from "../../types.js"
import { ANNEE_COURANTE } from "./regles.js"
import { comparerStrategiesDeDistribution, dividendesNonVerses } from "./strategies-de-distribution.js"
import { micro, personne, relation, societe } from "./testing/session-de-test.js"

const sansFrais = Object.fromEntries(["SASU", "EURL", "EI", "micro"].map(statut => [statut, { expertComptable: 0, banque: 0, logiciel: 0, assurance: 0, cfe: 0 }])) as FraisFonctionnement

function grilleCA(entityId: string, montant: number, type: "ca_services" | "ca_micro_services_bnc" = "ca_services") {
  const grille = grilleVide()
  if (montant > 0) grille[0].flows.push({ id: `ca-${montant}`, label: "CA", amount: montant, entityId, type })
  return grille
}

function sessionSASU(chiffres: Record<number, number>, entreprise: Company = societe("s1")): SessionState {
  return {
    name: "Stratégies",
    entities: [personne("alice"), entreprise],
    relationships: [relation("alice", entreprise.id, "Président")],
    annees: Object.entries(chiffres).map(([annee, ca]) => ({ annee: Number(annee), monthlyData: grilleCA(entreprise.id, ca) }))
  }
}

const strategieDe = (resultat: ReturnType<typeof comparerStrategiesDeDistribution>, statut: "SASU" | "EURL", nom: string) => resultat.statuts.find(s => s.statut === statut)!.strategies.find(s => s.strategie === nom)!

describe("comparerStrategiesDeDistribution", () => {
  it("compare les trois stratégies en SASU et en EURL", () => {
    const resultat = comparerStrategiesDeDistribution(sessionSASU({ 2025: 60000, 2026: 60000 }), "s1", undefined)

    expect(resultat.statuts.map(s => s.statut)).toEqual(["SASU", "EURL"])
    resultat.statuts.forEach(s => expect(s.strategies.map(x => x.strategie)).toEqual(["toutDistribuer", "garderPuisDistribuer", "lisser"]))
  })

  it("garde la part choisie chaque année, puis distribue toutes les réserves la dernière", () => {
    const resultat = comparerStrategiesDeDistribution(sessionSASU({ 2025: 60000, 2026: 60000, 2027: 60000 }), "s1", { partMiseEnReserve: 0.3, fraisFonctionnement: sansFrais })
    const garder = strategieDe(resultat, "SASU", "garderPuisDistribuer")
    const tout = strategieDe(resultat, "SASU", "toutDistribuer")

    expect(garder.libelle).toBe("Garder 30\u00A0% et distribuer la dernière année")
    // Bénéfice distribuable de 49 250 € par an : 70 % distribués en 2025 et 2026, le reste avec 2027.
    expect(garder.annees.map(a => a.dividendes)).toEqual([34475, 34475, 49250 + 2 * 14775])
    expect(garder.reservesALaFin).toBe(0)
    expect(tout.annees.map(a => a.dividendes)).toEqual([49250, 49250, 49250])
  })

  it("lisse dans la limite de ce qui est disponible, et rattrape la dernière année", () => {
    // Rien en 2025 : les 24 625 € visés (49 250 / 2) ne sont pas disponibles ; 2026 verse tout.
    const resultat = comparerStrategiesDeDistribution(sessionSASU({ 2025: 0, 2026: 60000 }), "s1", { fraisFonctionnement: sansFrais })

    expect(strategieDe(resultat, "SASU", "lisser").annees.map(a => a.dividendes)).toEqual([0, 49250])
    expect(strategieDe(resultat, "SASU", "lisser").warnings).toEqual([])
  })

  it("distribue les réserves de départ dans « Garder » et « Lisser », pas dans « Tout distribuer »", () => {
    const resultat = comparerStrategiesDeDistribution(sessionSASU({ 2025: 0, 2026: 0 }, { ...societe("s1"), reservesInitiales: 10000 }), "s1", { fraisFonctionnement: sansFrais })

    expect(strategieDe(resultat, "SASU", "toutDistribuer")).toMatchObject({ reservesALaFin: 10000, annees: [{ dividendes: 0 }, { dividendes: 0 }] })
    expect(strategieDe(resultat, "SASU", "garderPuisDistribuer").annees.map(a => a.dividendes)).toEqual([0, 10000])
    expect(strategieDe(resultat, "SASU", "lisser").annees.map(a => a.dividendes)).toEqual([5000, 5000])
    // Les réserves suivent l'activité en EURL, entamées par les cotisations minimales du gérant (deux années déficitaires).
    const eurl = strategieDe(resultat, "EURL", "toutDistribuer").reservesALaFin
    expect(eurl).toBeGreaterThan(5000)
    expect(eurl).toBeLessThan(10000)
  })

  it("une année en perte diminue ce qui reste à distribuer, sans dividende refusé", () => {
    // L'activité est une EURL : la SASU étudiée reçoit l'écart de frais de fonctionnement avec elle, 3 000 € par an ;
    // 2026, sans chiffre d'affaires, est en perte de 3 000 €.
    const frais = { ...sansFrais, SASU: { ...sansFrais.SASU, expertComptable: 3000 } }
    const resultat = comparerStrategiesDeDistribution(sessionSASU({ 2025: 60000, 2026: 0 }, societe("s1", "EURL")), "s1", { fraisFonctionnement: frais })
    const garder = strategieDe(resultat, "SASU", "garderPuisDistribuer")
    const lisser = strategieDe(resultat, "SASU", "lisser")

    // 2025 : 57 000 € de bénéfice, IS 6 375 + 14 500 x 25 % = 10 000 €, 47 000 € après IS.
    expect(garder.annees.map(a => a.dividendes)).toEqual([23500, 20500])
    expect(lisser.annees.map(a => a.dividendes)).toEqual([22000, 22000])
    for (const s of [garder, lisser]) expect(s).toMatchObject({ reservesALaFin: 0, warnings: [] })
  })

  it("signale, aux montants, une année où la société ne peut pas verser les dividendes du plan", () => {
    const rapport = (annee: number, distribuable: number) => ({ annee, activities: [{ entityId: "s1", reserves: { distribuable } }] }) as unknown as SimulationReport
    const plan = new Map([
      [2025, 20000],
      [2026, 20000.4]
    ])
    // 2025 : 12 000 € distribuables seulement ; 2026 : 40 centimes au-delà, sous la tolérance d'un demi-euro.
    const signalees = dividendesNonVerses(plan, [rapport(2025, 12000), rapport(2026, 20000)], "s1")
    expect(signalees).toHaveLength(1)
    expect(signalees[0]).toMatch(/^2025 : dividendes prévus \(20\s000\s€\) supérieurs à ce que la société peut distribuer \(12\s000\s€\)/)
    // Sans réserves (activité absente ou qui n'est pas une société), rien à signaler.
    expect(dividendesNonVerses(plan, [{ annee: 2025, activities: [] }], "s1")).toEqual([])
  })

  it("ne désigne aucune stratégie quand elles se valent", () => {
    const resultat = comparerStrategiesDeDistribution(sessionSASU({ 2025: 0, 2026: 0 }), "s1", { fraisFonctionnement: sansFrais })

    expect(resultat.statuts.map(s => s.meilleure)).toEqual([null, null])
  })

  it("convertit une micro-entreprise en société pour chaque année", () => {
    const session: SessionState = {
      name: "Micro",
      entities: [personne("alice"), micro("m1")],
      relationships: [relation("alice", "m1", "Titulaire")],
      annees: [
        { annee: 2025, monthlyData: grilleCA("m1", 60000, "ca_micro_services_bnc") },
        { annee: 2026, monthlyData: grilleCA("m1", 60000, "ca_micro_services_bnc") }
      ]
    }
    const resultat = comparerStrategiesDeDistribution(session, "m1", { fraisFonctionnement: sansFrais })

    expect(strategieDe(resultat, "SASU", "toutDistribuer").annees.map(a => a.dividendes)).toEqual([49250, 49250])
  })

  it("signale les années non simulées et celles qui reprennent les dernières règles connues", () => {
    const future = ANNEE_COURANTE + 1
    const resultat = comparerStrategiesDeDistribution(sessionSASU({ 2023: 60000, [ANNEE_COURANTE]: 60000, [future]: 60000 }), "s1", undefined)

    expect(resultat.annees).toEqual([ANNEE_COURANTE, future])
    expect(resultat.notes).toEqual([expect.stringMatching(/^2023 n'est pas comptée : /), `À partir de ${future}, les années reprennent les règles de ${ANNEE_COURANTE}, les dernières connues : le résultat n'est qu'une projection.`])
  })
})
