// src/ui/components/ChampDeficitsFonciers.test.tsx
// La fiche d'une personne et ses déficits fonciers à reporter (ADR 024) : le champ ne paraît que pour une personne
// propriétaire d'un bien loué, ou qui en a déjà saisi ; il s'enregistre avec la première année simulée.

import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import type { Person } from "@/types"
import { makePerson } from "@/ui/testing/fixtures"
import { ChampsDeLActeur } from "./ChampsDeLActeur"

const ANNEES = [2025, 2026]

describe("déficits fonciers à reporter dans la fiche d'une personne", () => {
  it("n'est pas proposé à une personne sans bien loué", () => {
    render(<ChampsDeLActeur entity={makePerson()} onChange={vi.fn()} anneesSimulees={ANNEES} annee={2026} />)
    expect(screen.queryByLabelText(/^Déficits fonciers à reporter/)).not.toBeInTheDocument()
  })

  it("propriétaire : le champ nomme la première année simulée et enregistre le montant avec elle", () => {
    const onChange = vi.fn()
    render(<ChampsDeLActeur entity={makePerson()} onChange={onChange} anneesSimulees={ANNEES} annee={2026} estProprietaire />)
    const champ = screen.getByLabelText("Déficits fonciers à reporter 2025")
    expect(champ).toHaveAccessibleDescription(/Les déficits fonciers des années avant 2025 pas encore imputés : la case 4BD de la déclaration des revenus de 2025\./)
    fireEvent.change(champ, { target: { value: "2000" } })
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ deficitsFonciers: { montant: 2000, annee: 2025 } }))
  })

  it("vidé, le champ retire les déficits", () => {
    const onChange = vi.fn()
    const personne: Person = { ...makePerson(), deficitsFonciers: { montant: 2000, annee: 2025 } }
    render(<ChampsDeLActeur entity={personne} onChange={onChange} anneesSimulees={ANNEES} annee={2026} />)
    fireEvent.change(screen.getByLabelText("Déficits fonciers à reporter 2025"), { target: { value: "" } })
    expect(onChange.mock.lastCall?.[0]).not.toHaveProperty("deficitsFonciers")
  })
})
