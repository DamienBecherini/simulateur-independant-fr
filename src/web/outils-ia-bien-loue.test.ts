// src/web/outils-ia-bien-loue.test.ts
// Outils pour les clients d'IA et bien loué nu (ADR 024) : expliquer_resultat d'un bien, la relation « Propriétaire »
// et ses limites, regles_de_l_annee. Chaque résultat est vérifié par le schéma de son outil (voir outils-ia.testing.ts).

import { describe, expect, it } from "vitest"
import type { BienLoue, SessionState } from "@/types"
import { appeler, erreurDe, geler } from "./outils-ia.testing"
import { sessionExemple } from "./session-exemple"

interface Explication {
  lignes: { libelle: string; montant: number }[]
  informations: string[]
  avertissements: string[]
}

const STUDIO: BienLoue = { id: "bien-studio", type: "bien-loue", name: "Studio", avatar: { type: "icon", value: "House", color: "#4338ca" }, locked: false }

/** L'exemple, avec un studio à Camille loué 800 € par mois, au micro-foncier. */
function exempleAvecUnStudio(proprietaire = true): SessionState {
  const session = sessionExemple()
  const camille = session.entities.find(e => e.type === "person")!
  session.entities = [...session.entities, STUDIO]
  if (proprietaire) session.relationships = [...session.relationships, { id: "rel-studio", fromId: camille.id, toId: STUDIO.id, type: "Propriétaire" }]
  session.annees = session.annees.map(annee => ({ ...annee, monthlyData: annee.monthlyData.map(mois => ({ ...mois, flows: [...mois.flows, { id: `loyer-${annee.annee}-${mois.month}`, label: "Loyer", amount: 800, entityId: STUDIO.id, type: "loyers" as const }] })) }))
  return geler(session)
}

describe("outils des IA et bien loué", () => {
  it("expliquer_resultat détaille un bien au micro-foncier", () => {
    const { lignes, informations, avertissements } = appeler<Explication>("expliquer_resultat", exempleAvecUnStudio(), { acteurId: STUDIO.id })
    expect(lignes.map(l => [l.libelle, l.montant])).toEqual([
      ["Loyers, charges non comprises", 9600],
      ["Charges déductibles", 0],
      ["Intérêts d'emprunt", 0],
      ["Travaux de rénovation énergétique", 0],
      ["Résultat au réel (loyers moins charges, intérêts et travaux)", 9600]
    ])
    const texte = informations.join("\n")
    expect(texte).toContain("Loyers : 9 600 € (charges non comprises).")
    expect(texte).toContain("Abattement du micro-foncier (30 %) : − 2 880 € (représente toutes les charges).")
    expect(texte).toContain("Revenus fonciers, Revenus fonciers imposables : 6 720 €")
    expect(texte).toContain("Le remboursement du capital d'un emprunt n'est pas compté")
    expect(avertissements).toEqual([])
  })

  it("comparer_statuts refuse un bien loué, en disant pourquoi", () => {
    expect(erreurDe("comparer_statuts", exempleAvecUnStudio(), { activiteId: STUDIO.id })).toMatch(/est un bien loué : le comparateur porte sur une activité/)
  })

  it("un bien sans propriétaire le dit", () => {
    const { avertissements } = appeler<Explication>("expliquer_resultat", exempleAvecUnStudio(false), { acteurId: STUDIO.id })
    expect(avertissements[0]).toMatch(/^Aucun propriétaire/)
  })

  it("« Propriétaire » relie une personne à un bien loué, pas à une activité ; un bien loué n'a pas d'autre relation", () => {
    const session = exempleAvecUnStudio(false)
    const camille = session.entities.find(e => e.type === "person")!
    const activite = session.entities.find(e => e.type !== "person" && e.type !== "bien-loue")!
    expect(erreurDe("proposer_relation", session, { deId: camille.id, versId: activite.id, typeRelation: "Propriétaire" })).toMatch(/relie une personne à un bien loué, pas à une activité/)
    expect(erreurDe("proposer_relation", session, { deId: camille.id, versId: STUDIO.id, typeRelation: "Associé" })).toMatch(/par « Propriétaire » seulement/)
  })

  it("regles_de_l_annee donne le micro-foncier et le plafond du déficit", () => {
    const resultat = appeler<{ regles: { sujet: string; valeurs: Record<string, unknown> }[] }>("regles_de_l_annee", exempleAvecUnStudio(), {})
    expect(resultat.regles.find(r => r.sujet.startsWith("Revenus fonciers : micro-foncier"))?.valeurs).toMatchObject({ seuil: 15000, abattement: 0.3 })
    expect(resultat.regles.find(r => r.sujet.startsWith("Revenus fonciers : déficit"))?.valeurs).toMatchObject({ plafond: 10700, plafondMajore: 21400, prelevementsSociaux: 0.172 })
  })
})
