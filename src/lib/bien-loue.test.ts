// src/lib/bien-loue.test.ts
// Le bien loué nu dans la saisie et les exports (ADR 024) : la relation proposée entre une personne et un bien, l'ajout
// depuis la grille, les tableaux « Biens loués » du rapport Markdown et du CSV.

import { describe, expect, it } from "vitest"
import type { BienLoue, Person, SimulationAnnuelle } from "@/types"
import { runMetaSimulation } from "@/backend/logic/simulation-engine"
import { reglesPubliees } from "@/backend/logic/regles"
import { ajoutDUnBienLoue, createPerson } from "@/lib/entity-factory"
import { aidesDesRelations, getAvailableRelationships } from "@/lib/graph-logic"
import { csvResultats } from "./export-csv"
import { rapportMarkdown } from "./export-markdown"

const STUDIO: BienLoue = { id: "studio", type: "bien-loue", name: "Studio", avatar: { type: "icon", value: "House", color: "#4338ca" }, locked: false }
const PAUL: Person = { id: "paul", type: "person", name: "Paul", fiscalParts: 1, avatar: { type: "initials", value: "PA", color: "#3b82f6" }, locked: false }

/** Paul et son studio, loué 800 € par mois avec 200 € de charges, au micro-foncier, en 2026. */
function session(): SimulationAnnuelle {
  return {
    name: "Studio de Paul",
    annee: 2026,
    entities: [PAUL, STUDIO],
    relationships: [{ id: "r", fromId: "paul", toId: "studio", type: "Propriétaire" }],
    monthlyData: Array.from({ length: 12 }, (_, month) => ({
      month,
      flows: [
        { id: `l${month}`, label: "Loyer", amount: 800, entityId: "studio", type: "loyers" },
        { id: `c${month}`, label: "Charges", amount: 200, entityId: "studio", type: "charges_foncieres" }
      ]
    }))
  }
}

describe("bien loué dans la saisie", () => {
  it("une personne et un bien : la seule relation est « Propriétaire », une fois, avec son aide", () => {
    expect(getAvailableRelationships(PAUL, STUDIO, [])).toEqual(["Propriétaire"])
    expect(getAvailableRelationships(STUDIO, PAUL, [])).toEqual(["Propriétaire"])
    expect(getAvailableRelationships(PAUL, STUDIO, [{ id: "r", fromId: "paul", toId: "studio", type: "Propriétaire" }])).toEqual([])
    expect(aidesDesRelations(["Propriétaire"])[0]).toMatch(/^Propriétaire : les loyers du bien font un revenu foncier dans son foyer/)
  })

  it("ajouté depuis la grille, le bien a pour propriétaire la seule personne de la simulation", () => {
    const seul = ajoutDUnBienLoue({ entities: [PAUL], relationships: [] })
    const bien = seul.entities[1]
    expect(bien).toMatchObject({ type: "bien-loue", name: "Mon bien loué" })
    expect(seul.relationships).toEqual([expect.objectContaining({ fromId: "paul", toId: bien.id, type: "Propriétaire" })])
    // À plusieurs, personne n'est désigné d'office : la carte du bien le rappellera.
    expect(ajoutDUnBienLoue({ entities: [PAUL, createPerson()], relationships: [] }).relationships).toEqual([])
  })
})

describe("bien loué dans les exports", () => {
  const donnees = session()
  const report = runMetaSimulation(donnees, reglesPubliees(2026))

  it("le rapport Markdown a ses tableaux « Biens loués » : le bien, puis les revenus fonciers du foyer", () => {
    const texte = rapportMarkdown({ session: donnees, report, comparaison: null, date: new Date(2026, 11, 1) })
    expect(texte).toContain("### Biens loués")
    expect(texte).toContain("| Studio | Paul | micro-foncier | 9 600 € | 2 400 € | 0 € | 0 € | 7 200 € |")
    expect(texte).toMatch(/\| Paul \| micro-foncier, loyers du foyer sous 15 000 € \| 6 720 € \| 0 € \| 0 € \| 0 € \| 0 € \| 1 156 € \|/)
  })

  it("le CSV a les mêmes deux tableaux, et le bilan une ligne de revenus fonciers", () => {
    const csv = csvResultats(donnees, report)
    expect(csv).toContain("Bien loué;Propriétaires;Régime;Loyers;Charges;Intérêts d'emprunt;Travaux de rénovation énergétique;Résultat au réel\r\nStudio;Paul;micro-foncier;9600,00;2400,00;0,00;0,00;7200,00")
    expect(csv).toContain("Revenus fonciers du foyer;Régime;Revenu foncier imposable;Déficits antérieurs imputés;Déficit imputé sur le revenu global;Déficits à reporter;CSG déductible de l'année précédente;Prélèvements sociaux\r\nPaul;micro-foncier;6720,00;0,00;0,00;0,00;0,00;1156,00")
    expect(csv).toContain("Revenus fonciers (loyers moins charges);7200,00")
    expect(csv).toContain("Prélèvements sociaux;1156,00")
  })
})
