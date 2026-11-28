// src/ui/components/CalculEnCours.test.tsx

import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { PastilleDuCalcul, ResultatDuCalcul } from "./CalculEnCours"

describe("indicateur d'un calcul lent", () => {
  it("montre la pastille « Calcul en cours… » seulement pendant un calcul lent", () => {
    const { rerender } = render(<PastilleDuCalcul lent={false} />)
    expect(screen.queryByText("Calcul en cours…")).not.toBeInTheDocument()
    rerender(<PastilleDuCalcul lent />)
    expect(screen.getByText("Calcul en cours…")).toBeVisible()
  })

  it("grise le résultat précédent et le dit occupé, sans le retirer ; inert seulement si on le demande", () => {
    const { rerender } = render(
      <ResultatDuCalcul lent={false}>
        <p>Net : 41 870 €</p>
      </ResultatDuCalcul>
    )
    const zone = screen.getByText("Net : 41 870 €").parentElement
    expect(zone).toHaveAttribute("aria-busy", "false")
    expect(zone).not.toHaveClass("opacity-40")

    rerender(
      <ResultatDuCalcul lent>
        <p>Net : 41 870 €</p>
      </ResultatDuCalcul>
    )
    expect(zone).toHaveAttribute("aria-busy", "true")
    expect(zone).toHaveClass("opacity-40")
    expect(zone).not.toHaveAttribute("inert")

    rerender(
      <ResultatDuCalcul lent inert>
        <p>Net : 41 870 €</p>
      </ResultatDuCalcul>
    )
    expect(zone).toHaveAttribute("inert")
  })
})
