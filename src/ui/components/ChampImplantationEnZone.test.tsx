// src/ui/components/ChampImplantationEnZone.test.tsx
// Fenêtre de réglages d'une activité : « Aides liées au lieu d'implantation » (ADR 017). Repliée et sans effet tant que
// la case n'est pas cochée ; cochée, elle dit le régime de la date de création, son calendrier et les hypothèses du calcul.

import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import type { Entity } from "@/types"
import { makeCompany, makeMicro, makePerson } from "@/ui/testing/fixtures"
import { delaiDesTestsDIntegration } from "@/ui/testing/delais"
import EditEntityModal from "./EditEntityModal"

delaiDesTestsDIntegration()

function ouvrir(entity: Entity) {
  const onSave = vi.fn()
  render(<EditEntityModal entity={entity} isOpen onClose={() => {}} onSave={onSave} allEntities={[entity]} relationships={[]} annee={2026} />)
  return { onSave, user: userEvent.setup() }
}

const TITRE = "Aides liées au lieu d'implantation"
const CASE = "Activité implantée en zone franche urbaine (ZFU-TE) ou en quartier prioritaire (QPV)"
const section = () => screen.getByText(TITRE).closest("details")!
const laCase = () => screen.getByRole("switch", { name: CASE })
/** Les montants et les pourcentages portent des espaces insécables : on compare en espaces simples. */
const texteDe = (element: HTMLElement) => element.textContent.replace(/\s/g, " ")

describe("aides liées au lieu d'implantation", () => {
  it("la section est repliée, la case décochée, et rien n'est enregistré tant qu'on n'y touche pas", async () => {
    const { onSave, user } = ouvrir(makeCompany({ dateDeCreation: "2024-01" }))
    expect(section()).not.toHaveAttribute("open")
    await user.click(screen.getByRole("button", { name: "Enregistrer" }))
    expect(onSave.mock.calls[0][0]).not.toHaveProperty("implantationEnZone")
  })

  it("n'est proposée ni à une personne ni à une activité en portage", () => {
    ouvrir(makePerson())
    expect(screen.queryByText(TITRE)).not.toBeInTheDocument()
  })

  it("cochée pour une société créée en 2024 : régime ZFU-TE, calendrier, plafond et hypothèses du calcul", async () => {
    const { onSave, user } = ouvrir(makeCompany({ dateDeCreation: "2024-03" }))
    await user.click(screen.getByText(TITRE))
    expect(laCase()).not.toBeChecked()
    expect(laCase()).toHaveAccessibleDescription(/Le régime et le taux de chaque année se déduisent de la date de son installation dans la zone/)
    expect(screen.queryByRole("status")).not.toBeInTheDocument()

    await user.click(laCase())
    expect(texteDe(within(section()).getByRole("status"))).toBe(
      "Créée en mars 2024 : régime ZFU-TE. Bénéfice exonéré d'impôt en totalité jusqu'à fin février 2029, puis à 60 %, 40 % et 20 % par périodes de douze mois, jusqu'à fin février 2032. Bénéfice exonéré plafonné à 50 000 € par an."
    )
    const hypotheses = within(screen.getByRole("list", { name: "Ce que ce calcul suppose" })).getAllByRole("listitem")
    // Une seule : celle qui ne concerne que l'entreprise individuelle n'est pas montrée à une SASU.
    expect(hypotheses).toHaveLength(1)
    expect(hypotheses[0]).toHaveTextContent("Une année à cheval sur deux taux d'exonération est répartie également entre ses mois")
    expect(section()).not.toHaveTextContent("Entreprise individuelle au réel")
    expect(screen.getByRole("link", { name: "Vérifier une adresse sur la carte officielle" })).toHaveAttribute("href", "https://sig.ville.gouv.fr/")

    await user.click(screen.getByRole("button", { name: "Enregistrer" }))
    // À 100 % du chiffre d'affaires dans la zone, seule la case est enregistrée.
    expect(onSave.mock.calls[0][0].implantationEnZone).toEqual({})
  })

  it("une entreprise individuelle au réel en QPV lit en plus l'hypothèse sur ses cotisations sociales", async () => {
    const { user } = ouvrir(makeCompany({ legalStatus: "EI", dateDeCreation: "2026-03" }))
    await user.click(screen.getByText(TITRE))
    await user.click(laCase())
    const hypotheses = within(screen.getByRole("list", { name: "Ce que ce calcul suppose" })).getAllByRole("listitem")
    expect(hypotheses).toHaveLength(3)
    expect(hypotheses[1]).toHaveTextContent("Entreprise individuelle au réel : les cotisations sociales sont calculées sur le bénéfice entier, exonération comprise, comme pour la ZFU-TE")
  })

  it("en ZFU-TE, les cotisations sur le bénéfice entier ne sont plus une hypothèse : l'Urssaf le confirme", async () => {
    const { user } = ouvrir(makeCompany({ legalStatus: "EI", dateDeCreation: "2024-03" }))
    await user.click(screen.getByText(TITRE))
    await user.click(laCase())
    const hypotheses = within(screen.getByRole("list", { name: "Ce que ce calcul suppose" })).getAllByRole("listitem")
    expect(hypotheses).toHaveLength(1)
    expect(section()).not.toHaveTextContent("Entreprise individuelle au réel")
  })

  it("une création depuis 2026 relève du régime QPV, sans plafond, avec une hypothèse de plus", async () => {
    const { user } = ouvrir(makeMicro({ dateDeCreation: "2026-07" }))
    await user.click(screen.getByText(TITRE))
    await user.click(laCase())
    expect(texteDe(within(section()).getByRole("status"))).toMatch(/^Créée en juillet 2026 : régime QPV\. .*jusqu'à fin juin 2031, .*jusqu'à fin juin 2034\. Aucun plafond annuel\.$/)
    const hypotheses = within(screen.getByRole("list", { name: "Ce que ce calcul suppose" })).getAllByRole("listitem")
    expect(hypotheses).toHaveLength(2)
    expect(hypotheses[1]).toHaveTextContent("L'administration n'a pas encore publié son commentaire de ce régime")
  })

  it("sans date de création, la section la demande et n'annonce aucun régime", async () => {
    const { user } = ouvrir(makeCompany())
    await user.click(screen.getByText(TITRE))
    await user.click(laCase())
    expect(within(section()).getByRole("status")).toHaveTextContent("Indiquez la date de création de l'activité, plus haut : le régime (ZFU-TE ou QPV) et le taux d'exonération en dépendent. Rien n'est exonéré en attendant.")
    expect(screen.queryByRole("list", { name: "Ce que ce calcul suppose" })).not.toBeInTheDocument()
  })

  it("la part du chiffre d'affaires réalisée dans la zone s'enregistre quand elle n'est pas de 100 %", async () => {
    const { onSave, user } = ouvrir(makeCompany({ dateDeCreation: "2024-01", implantationEnZone: {} }))
    // Déjà déclarée en zone : la section s'ouvre d'elle-même.
    expect(section()).toHaveAttribute("open")
    const part = screen.getByRole("spinbutton", { name: "Part du chiffre d'affaires réalisée dans la zone (%)" })
    expect(part).toHaveValue(100)
    expect(part).toHaveAccessibleDescription("Seul le bénéfice réalisé dans la zone est exonéré.")
    await user.clear(part)
    // Aucun pas imposé : 62 % s'enregistre comme 60 %, le navigateur ne refuse pas le formulaire.
    await user.type(part, "62")
    expect((part as HTMLInputElement).validity.valid).toBe(true)
    await user.click(screen.getByRole("button", { name: "Enregistrer" }))
    expect(onSave.mock.calls[0][0].implantationEnZone).toEqual({ partDuChiffreDAffaires: 0.62 })
  })

  it("décocher retire le champ, la phrase et les hypothèses, sans refermer la section", async () => {
    const { onSave, user } = ouvrir(makeCompany({ dateDeCreation: "2024-01", implantationEnZone: { partDuChiffreDAffaires: 0.6 } }))
    await user.click(laCase())
    expect(section()).toHaveAttribute("open")
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
    expect(screen.queryByRole("spinbutton", { name: /Part du chiffre d'affaires/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Enregistrer" }))
    expect(onSave.mock.calls[0][0].implantationEnZone).toBeUndefined()
  })

  it("une micro-entreprise au versement libératoire est prévenue que l'exonération ne s'applique pas", () => {
    ouvrir(makeMicro({ dateDeCreation: "2026-01", opteVFL: true, implantationEnZone: {} }))
    expect(section()).toHaveTextContent("Avec le versement libératoire, l'exonération ne s'applique pas")
  })

  it("une activité créée avant 2015 n'a aucun régime : la section le dit", () => {
    ouvrir(makeCompany({ dateDeCreation: "2012-05", implantationEnZone: {} }))
    expect(texteDe(within(section()).getByRole("status"))).toBe("Aucun régime d'exonération pour une activité créée en mai 2012 (ZFU-TE : créations ou installations dans la zone de janvier 2015 à décembre 2025 ; QPV : de janvier 2026 à décembre 2030). Rien n'est exonéré.")
  })
})

describe("installation dans la zone après la création", () => {
  const mois = () => screen.getByRole("combobox", { name: "Mois d'installation dans la zone" })
  const annee = () => screen.getByRole("combobox", { name: "Année d'installation dans la zone" })
  const choisir = async (user: ReturnType<typeof userEvent.setup>, liste: HTMLElement, option: string) => {
    await user.click(liste)
    await user.click(screen.getByRole("option", { name: option }))
  }

  it("est réglée par défaut sur « Dès la création », et rien ne s'enregistre tant qu'on n'y touche pas", async () => {
    const { onSave, user } = ouvrir(makeCompany({ dateDeCreation: "2024-03", implantationEnZone: {} }))
    expect(mois()).toHaveTextContent("Dès la création")
    expect(annee()).toHaveTextContent("Dès la création")
    expect(screen.getByRole("group", { name: "Installée dans la zone" })).toHaveAccessibleDescription(/l'exonération court à partir de son installation/)
    await user.click(screen.getByRole("button", { name: "Enregistrer" }))
    expect(onSave.mock.calls[0][0].implantationEnZone).toEqual({})
  })

  it("une société créée en 2019 et installée en ZFU-TE en septembre 2023 : calendrier depuis l'installation, et hypothèse des transferts", async () => {
    const { onSave, user } = ouvrir(makeCompany({ dateDeCreation: "2019-03", implantationEnZone: { partDuChiffreDAffaires: 0.8 } }))
    // Sans installation, le calendrier part de la création : exonération totale jusqu'en février 2024.
    expect(texteDe(within(section()).getByRole("status"))).toMatch(/^Créée en mars 2019 : régime ZFU-TE\. .*jusqu'à fin février 2024,/)
    // Les années proposées commencent à celle de la création.
    await user.click(annee())
    expect(screen.queryByRole("option", { name: "2018" })).not.toBeInTheDocument()
    await user.click(screen.getByRole("option", { name: "2023" }))
    // Choisir l'année seule prend janvier ; on choisit ensuite le mois.
    expect(mois()).toHaveTextContent("janvier")
    await choisir(user, mois(), "septembre")
    expect(texteDe(within(section()).getByRole("status"))).toBe(
      "Créée en mars 2019, installée dans la zone en septembre 2023 : régime ZFU-TE. Bénéfice exonéré d'impôt en totalité jusqu'à fin août 2028, puis à 60 %, 40 % et 20 % par périodes de douze mois, jusqu'à fin août 2031. Bénéfice exonéré plafonné à 50 000 € par an."
    )
    const hypotheses = within(screen.getByRole("list", { name: "Ce que ce calcul suppose" })).getAllByRole("listitem")
    expect(hypotheses).toHaveLength(2)
    expect(hypotheses[1]).toHaveTextContent(/^Installation dans la zone après la création : traitée comme une création dans la zone \(article 44 octies A/)
    await user.click(screen.getByRole("button", { name: "Enregistrer" }))
    // La part du chiffre d'affaires reste.
    expect(onSave.mock.calls[0][0].implantationEnZone).toEqual({ partDuChiffreDAffaires: 0.8, installation: "2023-09" })
  })

  it("une installation en 2026 relève du régime QPV, avec son hypothèse des transferts ; « Dès la création » la retire", async () => {
    const { onSave, user } = ouvrir(makeCompany({ dateDeCreation: "2018-06", implantationEnZone: { installation: "2026-04" } }))
    expect(texteDe(within(section()).getByRole("status"))).toMatch(/^Créée en juin 2018, installée dans la zone en avril 2026 : régime QPV\. .*jusqu'à fin mars 2031, .*jusqu'à fin mars 2034\. Aucun plafond annuel\.$/)
    expect(section()).toHaveTextContent("Quitter le quartier moins de cinq ans après la dernière exonération oblige à reverser l'impôt exonéré.")
    // Dès la création, juin 2018 : le régime de la ZFU-TE, terminé fin mai 2026.
    await choisir(user, mois(), "Dès la création")
    expect(texteDe(within(section()).getByRole("status"))).toMatch(/^Créée en juin 2018 : régime ZFU-TE\. .*jusqu'à fin mai 2026\./)
    await user.click(screen.getByRole("button", { name: "Enregistrer" }))
    expect(onSave.mock.calls[0][0].implantationEnZone).toEqual({})
  })

  it("sans date de création, l'installation suffit à dater l'exonération, sans hypothèse des transferts", () => {
    ouvrir(makeMicro({ implantationEnZone: { installation: "2024-02" } }))
    expect(texteDe(within(section()).getByRole("status"))).toMatch(/^Installée dans la zone en février 2024 : régime ZFU-TE\./)
    expect(section()).not.toHaveTextContent("Installation dans la zone après la création")
  })

  it("une installation antérieure à la création est ignorée : la création l'emporte", () => {
    ouvrir(makeCompany({ dateDeCreation: "2024-03", implantationEnZone: { installation: "2023-01" } }))
    expect(texteDe(within(section()).getByRole("status"))).toMatch(/^Créée en mars 2024 : régime ZFU-TE\. .*jusqu'à fin février 2029/)
  })

  it("la part du chiffre d'affaires modifiée garde l'installation", async () => {
    const { onSave, user } = ouvrir(makeCompany({ dateDeCreation: "2019-03", implantationEnZone: { installation: "2023-09" } }))
    const part = screen.getByRole("spinbutton", { name: "Part du chiffre d'affaires réalisée dans la zone (%)" })
    await user.clear(part)
    await user.type(part, "50")
    await user.click(screen.getByRole("button", { name: "Enregistrer" }))
    expect(onSave.mock.calls[0][0].implantationEnZone).toEqual({ installation: "2023-09", partDuChiffreDAffaires: 0.5 })
  })
})
