// src/backend/logic/total-de-la-grille.test.ts

import { describe, expect, it } from "vitest"
import { grilleVide } from "../../types.js"
import { totalDeLaGrille } from "./total-de-la-grille.js"

describe("total des flux d'une entité dans la grille", () => {
  const grille = grilleVide()
  grille[0].flows.push({ id: "a", label: "Vente", amount: 1000, entityId: "e1", type: "ca_vente" })
  grille[0].flows.push({ id: "b", label: "Services", amount: 400, entityId: "e1", type: "ca_services" })
  grille[5].flows.push({ id: "c", label: "Services", amount: 600, entityId: "e1", type: "ca_services" })
  grille[5].flows.push({ id: "d", label: "Services d'un autre", amount: 9000, entityId: "e2", type: "ca_services" })

  it("additionne les flux de l'entité des types demandés, sur tous les mois de la grille", () => {
    expect(totalDeLaGrille(grille, "e1", "ca_services")).toBe(1000)
    expect(totalDeLaGrille(grille, "e1", "ca_services", "ca_vente")).toBe(2000)
    expect(totalDeLaGrille(grille, "e2", "ca_services")).toBe(9000)
  })

  it("0 sans type, sans flux de ces types, ou pour une entité absente", () => {
    expect(totalDeLaGrille(grille, "e1")).toBe(0)
    expect(totalDeLaGrille(grille, "e1", "expense")).toBe(0)
    expect(totalDeLaGrille(grille, "inconnue", "ca_services")).toBe(0)
  })

  it("sur quelques mois : la grille filtrée", () => {
    expect(totalDeLaGrille([grille[5]], "e1", "ca_services")).toBe(600)
  })
})
