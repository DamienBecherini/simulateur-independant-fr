// src/ui/components/FlowTypeSelect.test.tsx
// Le sélecteur du type d'un flux : les types de la personne dans leur ordre, et l'aide des types où le choix hésite
// (une pension ou un « autre revenu », ADR 023), lue dans la liste ouverte mais pas dans le champ fermé.

import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { getFlowTypesForEntity } from "@/lib/flow-constants"
import { makePerson } from "@/ui/testing/fixtures"
import { FlowTypeSelect } from "./FlowTypeSelect"

describe("FlowTypeSelect", () => {
  it("propose les deux pensions après le salaire, chacune avec son aide, comme « Autre revenu imposable »", async () => {
    const user = userEvent.setup()
    render(<FlowTypeSelect value="pension_retraite" options={getFlowTypesForEntity(makePerson())} onChange={vi.fn()} typeActeur="person" forme="simple" />)

    const champ = screen.getByRole("combobox", { name: "Type de flux" })
    await user.click(champ)
    const options = screen.getAllByRole("option").map(option => option.textContent)

    expect(options).toEqual([
      "Allocation chômage (ARE)",
      "Salaire (emploi tiers)",
      "Pension de retraiteLe montant net imposable, celui de la déclaration ou du relevé annuel de la caisse",
      "Autre pension (invalidité, pension alimentaire reçue)Même abattement de 10 % que les retraites, même plafond",
      "Autre revenu imposablePour une pension, choisissez « Pension de retraite » ou « Autre pension » : elles ont leur abattement de 10 %. Pour des loyers, ajoutez un bien loué",
      "Dépense personnelle",
      "Versement PER (épargne retraite)"
    ])
  })
})
