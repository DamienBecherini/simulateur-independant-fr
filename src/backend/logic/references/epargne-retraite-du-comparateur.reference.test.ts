// src/backend/logic/references/epargne-retraite-du-comparateur.reference.test.ts

import { expect, it } from "vitest"
import type { ComparaisonOptions, ComparaisonResult, EpargneRetraiteDuComparateur, StatutCompare } from "../../../types.js"
import { comparerStatuts } from "../comparateur.js"
import { casDeReference, REGLES_DES_CAS } from "../testing/cas-de-reference.js"
import * as exacts from "../testing/revenus-exacts.js"
import { exercant, personne, relation, session, societe, type Flux } from "../testing/session-de-test.js"

/*
 * Cas de référence de l'épargne retraite dans le comparateur (ADR 021, livraison 3), dérivés à la main avec les règles
 * réelles de 2026 (voir l'en-tête de epargne-retraite-du-benefice.reference.test.ts pour le détail des règles) :
 * - revenu global : 10 % du plafond de la sécurité sociale de 2025 (47 100 €), le minimum légal faute de plafond saisi,
 *   4 710 € ;
 * - bénéfice d'un entrepreneur individuel : 10 % du bénéfice, plus 15 % de sa part entre 1 et 8 plafonds de la sécurité
 *   sociale de 2026 (48 060 €) ; sur 60 000 € : 6 000 + 15 % x 11 940 = 7 791 € (cas 1 de la livraison 2) ;
 * - barème par part : 1 977,69 € pour la tranche à 11 % entière (jusqu'à 29 579 €), puis 30 %.
 *
 * Le réglage ne touche que les versements du dirigeant de l'activité comparée ; « maximum » verse ce que le statut de
 * chaque colonne permet de déduire : le plafond du revenu global (et ce qui reste à un conjoint marié), plus, en
 * entreprise individuelle, la limite du bénéfice ; rien sans revenu au barème.
 */

const conseil = { ...societe("ei", "EI"), name: "Conseil de Sophie" }
const fluxDeLEI: Flux[] = [["ei", "ca_services", exacts.chiffreDAffairesPour(60000, REGLES_DES_CAS)]]

const comparer = (epargneRetraite: EpargneRetraiteDuComparateur, acteurs = [personne("sophie"), conseil], relations = exercant("sophie", "ei", "EI"), flux: Flux[] = [...fluxDeLEI, ["sophie", "versement_per", 6000]]): ComparaisonResult => {
  const options: ComparaisonOptions = { activityId: "ei", remunerationNette: 0, repartition: { mode: "dividendes", partDistribuee: 1 }, partBncPrestations: 1, epargneRetraite }
  return comparerStatuts(session(acteurs, relations, flux), options, REGLES_DES_CAS, { annee: 2026 })
}

function colonne(resultat: ComparaisonResult, statut: StatutCompare) {
  const trouvee = resultat.scenarios.find(s => s.statut === statut)
  if (!trouvee) throw new Error(`Colonne ${statut} absente`)
  return trouvee
}

casDeReference("épargne retraite dans le comparateur : entrepreneur individuel au réel, 60 000 € de bénéfice, 6 000 € versés", () => {
  it("comme dans la simulation : 4 710 € du revenu global, 1 290 € du bénéfice, 1 800 € d'impôt économisé (cas 1 de la livraison 2)", () => {
    const ei = colonne(comparer("simulation"), "EI")
    expect(ei).toMatchObject({ telleQueSaisie: true, libelle: "EI au réel" })
    expect(ei.epargneRetraite).toEqual({ verse: 6000, surSesPlafonds: 4710, surLePlafondDuConjoint: 0, duRevenuProfessionnel: { montant: 1290, cadre: "benefice" }, impotEconomise: 1800 })
  })

  it("aucun versement : 11 104 € d'impôt comme sans épargne, et le titre de la colonne le dit", () => {
    const resultat = comparer("aucun")
    const ei = colonne(resultat, "EI")
    expect(ei).toMatchObject({ telleQueSaisie: false, libelle: "EI au réel, sans épargne retraite", impotSurLeRevenu: 11104 })
    expect(ei).not.toHaveProperty("epargneRetraite")
    // La situation saisie, versement compris, reste la référence des écarts : 1 800 € de moins d'impôt, donc de plus de net.
    expect(resultat.situationSaisie?.netApresImpots).toBe(ei.netApresImpots + 1800)
  })

  it("maximum : 4 710 + 7 791 = 12 501 € versés ; 47 499 € imposables, 1 977,69 + 17 920 x 30 % = 7 354 € d'impôt, 3 750 € économisés", () => {
    const ei = colonne(comparer("maximum"), "EI")
    expect(ei).toMatchObject({ libelle: "EI au réel, épargne retraite au maximum", impotSurLeRevenu: 7354 })
    expect(ei.epargneRetraite).toEqual({ verse: 12501, surSesPlafonds: 4710, surLePlafondDuConjoint: 0, duRevenuProfessionnel: { montant: 7791, cadre: "benefice" }, impotEconomise: 3750 })
  })

  it("maximum : le président de SASU et la micro-entreprise sans versement libératoire n'ont que le plafond du revenu global", () => {
    const resultat = comparer("maximum")
    for (const statut of ["SASU", "micro"] as const) expect(colonne(resultat, statut).epargneRetraite).toMatchObject({ verse: 4710, surSesPlafonds: 4710 })
    expect(colonne(resultat, "SASU").epargneRetraite).not.toHaveProperty("duRevenuProfessionnel")
  })

  it("maximum : rien au versement libératoire, où le foyer n'a aucun revenu au barème", () => {
    expect(colonne(comparer("maximum"), "micro-vfl")).not.toHaveProperty("epargneRetraite")
  })
})

casDeReference("épargne retraite dans le comparateur : couple marié, le maximum prend aussi ce qui reste au conjoint", () => {
  // Paul : 30 000 € de salaire imposable, 1 000 € versés sur son plafond de 4 710 € : il en reste 3 710 € à Sophie.
  const acteurs = [personne("sophie"), personne("paul"), conseil]
  const relations = [...exercant("sophie", "ei", "EI"), relation("sophie", "paul", "Marié(e)")]
  const flux: Flux[] = [...fluxDeLEI, ["sophie", "versement_per", 6000], ["paul", "salary", 30000], ["paul", "versement_per", 1000]]

  it("4 710 € sur ses plafonds, 3 710 € sur ceux de Paul, 7 791 € du bénéfice : 16 211 € versés", () => {
    expect(colonne(comparer("maximum", acteurs, relations, flux), "EI").epargneRetraite).toMatchObject({ verse: 16211, surSesPlafonds: 4710, surLePlafondDuConjoint: 3710, duRevenuProfessionnel: { montant: 7791, cadre: "benefice" } })
  })

  it("aucun versement ne retire que ceux de Sophie : ceux de Paul font encore économiser de l'impôt au foyer", () => {
    const ei = colonne(comparer("aucun", acteurs, relations, flux), "EI")
    expect(ei).not.toHaveProperty("epargneRetraite")
    const sansPaul = colonne(comparer("aucun", acteurs, relations, flux.filter(([id, type]) => !(id === "paul" && type === "versement_per"))), "EI")
    expect(ei.impotSurLeRevenu).toBeLessThan(sansPaul.impotSurLeRevenu)
  })
})
