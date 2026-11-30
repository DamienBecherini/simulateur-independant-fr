// src/backend/logic/comparateur.test.ts

import { describe, expect, it } from "vitest"
import { raisonDeNonRetenue } from "./colonne-du-comparateur.js"
import { comparerStatuts, coutDesQuatreTrimestres, remunerationOptimale } from "./comparateur.js"
import { statutActuel } from "./conversion-de-statut.js"
import { BENEFICE_GARDE_NOTABLE, beneficeGarde, netCompare, perteDeLaSociete } from "./net-compare.js"
import { optimiserRemuneration } from "./optimisation-remuneration.js"
import { AUCUNE_CHARGE, defaultFraisFonctionnement, ECART_NEGLIGEABLE, SANS_CHIFFRE_D_AFFAIRES } from "./options-du-comparateur.js"
import { euros } from "./format.js"
import { runMetaSimulation } from "./simulation-engine.js"
import { reglesDeTest } from "./testing/regles-de-test.js"
import { micro, personne, relation, session, societe, type Flux } from "./testing/session-de-test.js"
import type { ComparaisonOptions, ComparaisonResult, Entity, PartageDuBenefice, Relationship, RepartitionBenefice, StatutCompare } from "../../types.js"

/*
 * Montants calculés à la main avec les règles de test : micro BNC à 25 % de cotisations et 30 % d'abattement,
 * versement libératoire BNC à 2 %, cotisations TNS des règles de test (voir cotisationsTNS.test.ts), IS à 15 % jusqu'à 40 000 €,
 * dividendes à 12 % d'IR forfaitaire ou au barème (abattement 40 %, CSG déductible 7 %) et 18 % de prélèvements sociaux.
 */

const options = (activityId: string, autres: Partial<ComparaisonOptions> = {}): ComparaisonOptions => ({ activityId, remunerationNette: 0, repartition: { mode: "dividendes", partDistribuee: 1 }, partBncPrestations: 1, ...autres })

const comparer = (entities: Entity[], relationships: Relationship[], flux: Flux[], opts: ComparaisonOptions) => comparerStatuts(session(entities, relationships, flux), opts, reglesDeTest)

function colonne(resultat: ComparaisonResult, statut: StatutCompare) {
  const trouvee = resultat.scenarios.find(s => s.statut === statut)
  if (!trouvee) throw new Error(`Colonne ${statut} absente`)
  return trouvee
}

describe("statutActuel", () => {
  it("distingue la micro-entreprise avec et sans versement libératoire", () => {
    expect(statutActuel(micro("m1"))).toBe("micro")
    expect(statutActuel(micro("m1", { opteVFL: true }))).toBe("micro-vfl")
    expect(statutActuel(societe("s1", "EURL"))).toBe("EURL")
  })
})

describe("comparerStatuts", () => {
  describe("micro-entreprise en prestations BNC", () => {
    const resultat = comparer([personne("alice"), micro("m1")], [relation("alice", "m1", "Titulaire")], [["m1", "ca_micro_services_bnc", 40000]], options("m1"))

    it("présente une colonne par statut, et repère le statut actuel", () => {
      expect(resultat.scenarios.map(s => s.statut)).toEqual(["SASU", "EURL", "EI", "micro", "micro-vfl", "portage"])
      expect(resultat.scenarios.filter(s => s.actuel).map(s => s.statut)).toEqual(["micro"])
    })

    it("calcule le net de chaque statut", () => {
      // Micro : 40 000 - 10 000 de cotisations - 80 de formation professionnelle (0,2 %) - 1 800 d'impôt (28 000 € imposables).
      expect(colonne(resultat, "micro")).toMatchObject({ netApresImpots: 28120, cotisationsSociales: 10080, impotSurLeRevenu: 1800 })
      // Versement libératoire : 2 % du chiffre d'affaires au lieu du barème.
      expect(colonne(resultat, "micro-vfl")).toMatchObject({ netApresImpots: 29120, impotSurLeRevenu: 800 })
      // EI au réel : 40 000 € de bénéfice, 12 700 € de cotisations, 27 300 € encaissés ; 28 200 € imposables
      // (CSG non déductible et CRDS réintégrées), 1 820 € d'impôt.
      expect(colonne(resultat, "EI")).toMatchObject({ netApresImpots: 25480, cotisationsSociales: 12700, impotSurLeRevenu: 1820 })
      // SASU sans rémunération : 6 000 € d'IS, 34 000 € de dividendes imposés au barème (403 €) et 6 120 € de prélèvements sociaux.
      expect(colonne(resultat, "SASU")).toMatchObject({ netApresImpots: 27477, impotSocietes: 6000, impotSurLeRevenu: 403, prelevementsSociaux: 6120, resultatConserve: 0 })
      // EURL, capital de 1 000 €, sans rémunération : la société paie les cotisations minimales du gérant, 1 653,66 €
      // (voir calculsSociete.test.ts) ; bénéfice 38 346,34 €, IS 5 751,95 €, dividendes 32 594,39 €.
      // Au-delà de 100 €, les dividendes entrent dans le revenu soumis à cotisations : 1 653,66 + 32 494,39 = 34 148,05 €,
      // assiette 25 611,04 € ; cotisations 287,41 (maladie) + 256,11 (IJ) + 5 122,21 (retraite de base) + 2 048,88
      // (complémentaire) + 256,11 (invalidité-décès) + 2 561,10 (CSG-CRDS) + 100 = 10 631,82 €, dont 8 978,17 € sur les dividendes.
      // Encaissé 32 594,39 - 8 978,17 = 23 616,23 €. Barème : 32 594,39 x 60 % - 100 x 7 % = 19 549,63 € ; impôt brut 954,96 €,
      // décote 800 - 477,48 = 322,52 €, impôt 632,44 €, contre 3 911,33 € au forfait. Net : 23 616,23 - 632,44 - 18 = 22 965,79 €.
      expect(colonne(resultat, "EURL")).toMatchObject({ netApresImpots: 22966, cotisationsSociales: 10632, impotSurLeRevenu: 632, prelevementsSociaux: 18 })
    })

    it("désigne le statut au meilleur net", () => {
      expect(resultat.meilleur).toBe("micro-vfl")
      // Aucune charge dans la grille : seule la note qui le rappelle.
      expect(resultat.warnings).toEqual([AUCUNE_CHARGE])
      expect(resultat.sousLaSituationSaisie).toBeUndefined()
    })

    it("avec une charge saisie dans la grille, pas de note sur les charges", () => {
      const avecCharge = comparer([personne("alice"), micro("m1")], [relation("alice", "m1", "Titulaire")], [["m1", "ca_micro_services_bnc", 40000], ["m1", "expense", 300]], options("m1"))

      expect(avecCharge.warnings).toEqual([])
    })
  })

  describe("conversion des flux", () => {
    it("répartit les prestations d'une société entre BNC et BIC selon la part choisie", () => {
      // 40 000 € de prestations, moitié BNC (25 %), moitié BIC (20 %) : 9 000 € de cotisations, plus 40 + 60 € de
      // formation professionnelle (0,2 % des BNC, 0,3 % des BIC).
      const resultat = comparer([personne("alice"), societe("s1", "SASU")], [relation("alice", "s1", "Président"), relation("alice", "s1", "Associé")], [["s1", "ca_services", 40000]], options("s1", { partBncPrestations: 0.5 }))

      expect(colonne(resultat, "micro").cotisationsSociales).toBe(9000 + 100)
      expect(colonne(resultat, "SASU").actuel).toBe(true)
    })

    it("garde la répartition d'une micro qui mêle vente, BIC et BNC", () => {
      const flux: Flux[] = [
        ["m1", "ca_micro_vente", 10000],
        ["m1", "ca_micro_services_bic", 10000],
        ["m1", "ca_micro_services_bnc", 10000]
      ]

      const resultat = comparer([personne("alice"), micro("m1")], [relation("alice", "m1", "Titulaire")], flux, options("m1", { partBncPrestations: 0 }))

      // 1 000 + 2 000 + 2 500 €, plus 10 + 30 + 20 € de formation professionnelle : la part BNC choisie ne s'applique pas à une micro existante.
      // En EI, 30 000 € de bénéfice, assiette 22 500 € : 112,50 (maladie à 0,5 %) + 225 + 4 500 + 1 800 + 225 + 2 250 + 100 = 9 212,50 €.
      expect(colonne(resultat, "micro").cotisationsSociales).toBe(5500 + 60)
      expect(colonne(resultat, "EI").cotisationsSociales).toBe(9213)
    })

    it("rend déductibles en société les dépenses d'une micro, et l'inverse", () => {
      const resultat = comparer([personne("alice"), micro("m1")], [relation("alice", "m1", "Titulaire")], [["m1", "ca_micro_services_bnc", 40000], ["m1", "expense", 10000]], options("m1"))

      // En EI, 30 000 € de bénéfice : 9 213 € de cotisations. En micro, les dépenses ne changent pas les cotisations.
      expect(colonne(resultat, "EI").cotisationsSociales).toBe(9213)
      expect(colonne(resultat, "micro").cotisationsSociales).toBe(10000 + 80)
    })

    it("selon la grille, l'autre société reprend la rémunération et les dividendes de la grille, pas une rémunération réglée ailleurs", () => {
      const flux: Flux[] = [
        ["s1", "ca_services", 100000],
        ["s1", "director_remuneration", 24300],
        ["s1", "dividends_payment", 20000]
      ]

      // L'activité est une EURL : la colonne SASU n'est pas la situation saisie ; la rémunération de 1 000 €, réglée dans
      // un autre mode, ne compte pas.
      const resultat = comparer([personne("alice"), societe("s1", "EURL")], [relation("alice", "s1", "Gérant")], flux, options("s1", { remunerationNette: 1000, repartition: { mode: "grille", partDistribuee: 1 } }))

      // Rémunération de 24 300 € (30 000 € bruts) et 15 900 € de cotisations : 59 800 € de bénéfice, 10 950 € d'IS ; 20 000 € de dividendes saisis, 28 850 € conservés.
      expect(colonne(resultat, "SASU")).toMatchObject({ telleQueSaisie: false, cotisationsSociales: 15900, impotSocietes: 10950, resultatConserve: 28850 })
      expect(colonne(resultat, "SASU").partage).toMatchObject({ remunerationNette: 24300, dividendesNets: 20000 })
    })

    it("selon la grille, une SASU convertie en EURL garde la rémunération et les dividendes de la grille", () => {
      const flux: Flux[] = [
        ["s1", "ca_services", 100000],
        ["s1", "director_remuneration", 24300],
        ["s1", "dividends_payment", 20000]
      ]
      const grille = { repartition: { mode: "grille", partDistribuee: 1 } } as const
      const reglee = comparer([personne("alice"), societe("s1", "SASU")], [relation("alice", "s1", "Président"), relation("alice", "s1", "Associé")], flux, options("s1", { ...grille, remunerationNette: 50000 }))
      const deLaGrille = comparer([personne("alice"), societe("s1", "SASU")], [relation("alice", "s1", "Président"), relation("alice", "s1", "Associé")], flux, options("s1", { ...grille, remunerationNette: 24300 }))

      expect(colonne(reglee, "EURL").partage?.remunerationNette).toBe(24300)
      expect(colonne(reglee, "EURL").netApresImpots).toBe(colonne(deLaGrille, "EURL").netApresImpots)
    })
  })

  it("garde les salariés de l'activité dans chaque statut", () => {
    // Bob : 24 300 € nets, 30 000 € bruts, 5 400 € de cotisations patronales après réduction générale (voir simulation-engine.test.ts).
    // La colonne compte aussi les 5 700 € de cotisations salariales. En micro BNC : 25 % de 100 000 € = 25 000 €, en plus,
    // et 200 € de formation professionnelle.
    const resultat = comparer(
      [personne("alice"), personne("bob"), societe("s1", "SASU")],
      [relation("alice", "s1", "Président"), relation("alice", "s1", "Associé"), relation("bob", "s1", "Salarié")],
      [
        ["s1", "ca_services", 100000],
        ["bob", "salary", 24300]
      ],
      options("s1")
    )

    expect(colonne(resultat, "micro").cotisationsSociales).toBe(25000 + 200 + 5400 + 5700)
    expect(colonne(resultat, "SASU").cotisationsSociales).toBe(5400 + 5700)
  })

  describe("frais de fonctionnement : seul l'écart avec le statut actuel", () => {
    // Les frais réels du statut actuel sont dans la grille : une colonne ne reçoit que ses frais supposés moins ceux du
    // statut actuel. Ici, micro 500 €, EI 1 500 €, SASU et EURL 2 500 € : écarts de +1 000 € et +2 000 € avec la micro.
    const frais = (montant: number) => ({ expertComptable: montant, banque: 0, logiciel: 0, assurance: 0, cfe: 0 })
    const fraisFonctionnement = { SASU: frais(2500), EURL: frais(2500), EI: frais(1500), micro: frais(500) }
    const resultat = comparer([personne("alice"), micro("m1")], [relation("alice", "m1", "Titulaire")], [["m1", "ca_micro_services_bnc", 40000]], options("m1", { fraisFonctionnement }))

    it("n'ajoute rien à la colonne du statut actuel, ni à l'autre variante de la micro-entreprise", () => {
      // Comme sans frais : 28 120 € et 29 120 € (voir « calcule le net de chaque statut »).
      expect(colonne(resultat, "micro")).toMatchObject({ telleQueSaisie: true, ecartDeFrais: { total: 0, postes: {} }, netApresImpots: 28120, cotisationsSociales: 10080, impotSurLeRevenu: 1800 })
      expect(colonne(resultat, "micro-vfl")).toMatchObject({ telleQueSaisie: false, ecartDeFrais: { total: 0, postes: {} }, netApresImpots: 29120 })
    })

    it("déduit l'écart, positif, du bénéfice d'une société", () => {
      // 2 000 € d'écart : 38 000 € de bénéfice, 5 700 € d'IS, 32 300 € de dividendes : barème 268 € (base 17 119 € après
      // abattement et CSG déductible, décote comprise), 5 814 € de prélèvements sociaux.
      expect(colonne(resultat, "SASU")).toMatchObject({ ecartDeFrais: { total: 2000, postes: { expertComptable: 2000 } }, impotSocietes: 5700, impotSurLeRevenu: 268, prelevementsSociaux: 5814, netApresImpots: 26218 })
      expect(colonne(resultat, "EI").ecartDeFrais).toEqual({ total: 1000, postes: { expertComptable: 1000 } })
    })

    it("rend à la poche l'écart négatif d'un statut qui coûte moins que le statut actuel", () => {
      // SASU actuelle (2 500 €), colonne micro (500 €) : 2 000 € de frais en moins, qui ne changent ni cotisations ni
      // impôt en micro. 40 000 € de prestations en BNC : 28 120 € sans frais, plus 2 000 €.
      const depuisLaSasu = comparer([personne("alice"), societe("s1", "SASU")], [relation("alice", "s1", "Président"), relation("alice", "s1", "Associé")], [["s1", "ca_services", 40000]], options("s1", { fraisFonctionnement }))

      expect(colonne(depuisLaSasu, "micro")).toMatchObject({ ecartDeFrais: { total: -2000, postes: { expertComptable: -2000 } }, cotisationsSociales: 10080, impotSurLeRevenu: 1800, netApresImpots: 30120 })
      expect(colonne(depuisLaSasu, "EURL").ecartDeFrais.total).toBe(0)
    })

    it("compte poste par poste, avec des écarts de signes contraires", () => {
      const parPoste = comparer([personne("alice"), micro("m1")], [relation("alice", "m1", "Titulaire")], [["m1", "ca_micro_services_bnc", 40000]], options("m1", { fraisFonctionnement: { ...fraisFonctionnement, EI: { expertComptable: 1200, banque: 150, logiciel: 150, assurance: 250, cfe: 300 }, micro: { expertComptable: 0, banque: 100, logiciel: 100, assurance: 350, cfe: 300 } } }))

      expect(colonne(parPoste, "EI").ecartDeFrais).toEqual({ total: 1200, postes: { expertComptable: 1200, banque: 50, logiciel: 50, assurance: -100 } })
    })
  })

  describe("la colonne du statut actuel est la situation saisie, au net des résultats", () => {
    // Les frais supposés par défaut : une colonne du statut actuel qui les compterait s'écarterait des résultats.
    const fraisSupposes = defaultFraisFonctionnement()
    const cas: [string, Entity, Relationship["type"], Flux[], Partial<ComparaisonOptions>][] = [
      ["micro-entreprise", micro("a"), "Titulaire", [["a", "ca_micro_services_bnc", 40000], ["a", "expense", 3000]], {}],
      ["micro + versement libératoire", micro("a", { opteVFL: true }), "Titulaire", [["a", "ca_micro_vente", 60000]], {}],
      ["EI au réel", societe("a", "EI"), "Titulaire", [["a", "ca_services", 50000], ["a", "deductible_expense", 4000]], {}],
      ["EURL selon la grille", societe("a", "EURL"), "Gérant", [["a", "ca_services", 90000], ["a", "director_remuneration", 30000], ["a", "dividends_payment", 10000]], { remunerationNette: 12345, repartition: { mode: "grille", partDistribuee: 1 } }],
      ["SASU selon la grille", societe("a", "SASU"), "Président", [["a", "ca_services", 90000], ["a", "director_remuneration", 24000], ["a", "dividends_payment", 15000]], { remunerationNette: 5000, repartition: { mode: "grille", partDistribuee: 1 } }]
    ]

    it.each(cas)("%s : même net que la simulation de l'année, sans frais supposés", (_, activite, lien, flux, reglages) => {
      const donnees = session([personne("alice"), activite], [relation("alice", "a", lien)], flux)
      const resultat = comparerStatuts(donnees, options("a", { fraisFonctionnement: fraisSupposes, ...reglages }), reglesDeTest)
      const resultats = runMetaSimulation(donnees, reglesDeTest)
      const actuelle = resultat.scenarios.filter(s => s.telleQueSaisie)

      expect(actuelle).toHaveLength(1)
      expect(actuelle[0]).toMatchObject({ actuel: true, ecartDeFrais: { total: 0, postes: {} }, netApresImpots: resultats.totalNetApresImpots })
      expect(resultat.situationSaisie).toMatchObject({ statut: actuelle[0].statut, libelle: actuelle[0].libelle, netApresImpots: resultats.totalNetApresImpots })
      // En société seulement, ce que la grille verse au dirigeant : une colonne du même statut s'y compare poste par poste.
      const partage = actuelle[0].partage
      expect(resultat.situationSaisie?.repartition).toEqual(
        partage ? { remunerationNette: partage.remunerationNette, dividendes: partage.dividendesNets, impotSurLeRevenu: actuelle[0].impotSurLeRevenu, contributionsHautsRevenus: 0, prelevementsSociaux: actuelle[0].prelevementsSociaux, resultatConserve: partage.resultatConserve } : undefined
      )
    })

    it("en société au meilleur net, la colonne du statut actuel dit son partage, et la situation saisie reste la référence", () => {
      const donnees = session([personne("alice"), societe("a", "SASU")], [relation("alice", "a", "Président"), relation("alice", "a", "Associé")], [["a", "ca_services", 90000], ["a", "director_remuneration", 24000]])
      const resultat = comparerStatuts(donnees, options("a", { repartition: { mode: "meilleurNet", partDistribuee: 1 } }), reglesDeTest)

      expect(colonne(resultat, "SASU")).toMatchObject({ actuel: true, telleQueSaisie: false, libelle: "SASU, rémunération optimisée", ecartDeFrais: { total: 0 } })
      expect(resultat.scenarios.some(s => s.telleQueSaisie)).toBe(false)
      expect(resultat.situationSaisie).toMatchObject({ statut: "SASU", libelle: "SASU", netApresImpots: runMetaSimulation(donnees, reglesDeTest).totalNetApresImpots, repartition: { remunerationNette: 24000, dividendes: 0 } })
    })

    describe(`au meilleur net, un arbitrage à moins de ${ECART_NEGLIGEABLE} € de la situation saisie ne la remplace pas`, () => {
      const acteurs: [Entity[], Relationship[]] = [[personne("alice"), societe("a", "SASU")], [relation("alice", "a", "Président"), relation("alice", "a", "Associé")]]
      const auMeilleurNet = (autres: Partial<RepartitionBenefice> = {}) => options("a", { repartition: { mode: "meilleurNet", partDistribuee: 1, ...autres } })
      // Le meilleur net de l'arbitrage, sans rien de saisi : sa rémunération et ses dividendes deviennent la grille.
      const arbitrage = optimiserRemuneration(session(...acteurs, [["a", "ca_services", 90000]]), auMeilleurNet(), "SASU", reglesDeTest)
      const optimum = arbitrage.meilleur!
      const grille = (remuneration: number, dividendes: number): Flux[] => [["a", "ca_services", 90000], ...(remuneration > 0 ? [["a", "director_remuneration", remuneration] as Flux] : []), ["a", "dividends_payment", dividendes]]

      it("la grille est déjà au meilleur net : la colonne reste la situation saisie, sans écart ni partage à annoncer", () => {
        const donnees = session(...acteurs, grille(optimum.remunerationNette, optimum.dividendes))
        const resultat = comparerStatuts(donnees, auMeilleurNet(), reglesDeTest)
        const net = runMetaSimulation(donnees, reglesDeTest).totalNetApresImpots

        expect(Math.abs(net - optimum.netApresImpots)).toBeLessThan(ECART_NEGLIGEABLE)
        expect(colonne(resultat, "SASU")).toMatchObject({ actuel: true, telleQueSaisie: true, saisieAuMeilleurNet: true, libelle: "SASU", netApresImpots: net, remunerationOptimale: { remunerationNette: optimum.remunerationNette } })
        // L'arbitrage reste disponible pour « Rémunération ou dividendes ? », et les autres sociétés gardent le leur.
        expect(resultat.optimisations?.SASU?.meilleur).toEqual(optimum)
        expect(colonne(resultat, "EURL")).toMatchObject({ telleQueSaisie: false, libelle: "EURL" })
        expect(colonne(resultat, "EURL").saisieAuMeilleurNet).toBeUndefined()
      })

      it("la grille s'en écarte de moins de 100 € de net : même chose, et le meilleur statut n'annonce aucun gain", () => {
        // Un cran de rémunération à côté du meilleur net : quelques euros de net d'écart.
        const voisin = arbitrage.points.filter(p => p !== optimum && Math.abs(p.netApresImpots - optimum.netApresImpots) < ECART_NEGLIGEABLE && p.netApresImpots !== optimum.netApresImpots)[0]
        expect(voisin).toBeDefined()
        const donnees = session(...acteurs, grille(voisin.remunerationNette, voisin.dividendes))
        const resultat = comparerStatuts(donnees, auMeilleurNet(), reglesDeTest)

        expect(colonne(resultat, "SASU")).toMatchObject({ telleQueSaisie: true, saisieAuMeilleurNet: true, netApresImpots: runMetaSimulation(donnees, reglesDeTest).totalNetApresImpots, remunerationOptimale: { remunerationNette: voisin.remunerationNette } })
        expect(resultat.sousLaSituationSaisie).toBeUndefined()
      })

      it("à 100 € ou plus, la colonne garde l'arbitrage et dit son partage", () => {
        const loin = arbitrage.points.filter(p => optimum.netApresImpots - p.netApresImpots >= ECART_NEGLIGEABLE).sort((a, b) => b.netApresImpots - a.netApresImpots)[0]
        const resultat = comparerStatuts(session(...acteurs, grille(loin.remunerationNette, loin.dividendes)), auMeilleurNet(), reglesDeTest)

        expect(colonne(resultat, "SASU")).toMatchObject({ telleQueSaisie: false, libelle: "SASU, rémunération optimisée", netApresImpots: optimum.netApresImpots, remunerationOptimale: { remunerationNette: optimum.remunerationNette } })
        expect(colonne(resultat, "SASU").saisieAuMeilleurNet).toBeUndefined()
      })

      it("4 trimestres demandés, que la situation saisie ne valide pas : la colonne garde l'arbitrage, même pour quelques euros", () => {
        // Un trimestre validé dès 50 € de rémunération : les quatre trimestres ne coûtent presque rien.
        const regles = { ...reglesDeTest, protectionSociale: { ...reglesDeTest.protectionSociale, revenuParTrimestre: 50 } }
        const donnees = session(...acteurs, grille(0, arbitrage.points[0].dividendes))
        const resultat = comparerStatuts(donnees, auMeilleurNet({ avecRetraite: true }), regles)
        const sasu = colonne(resultat, "SASU")

        expect(Math.abs(sasu.netApresImpots - runMetaSimulation(donnees, regles).totalNetApresImpots)).toBeLessThan(ECART_NEGLIGEABLE)
        expect(sasu).toMatchObject({ telleQueSaisie: false, libelle: "SASU, rémunération optimisée", remunerationOptimale: { avecRetraite: true }, protectionSociale: { trimestres: 4 } })
      })

      it("les autres partages choisis gardent leur écart, même infime : on a demandé à les voir", () => {
        const donnees = session(...acteurs, grille(optimum.remunerationNette, optimum.dividendes))
        const resultat = comparerStatuts(donnees, options("a", { remunerationNette: optimum.remunerationNette, repartition: { mode: "dividendes", partDistribuee: 1 } }), reglesDeTest)

        expect(colonne(resultat, "SASU")).toMatchObject({ telleQueSaisie: false, libelle: "SASU, rémunération choisie" })
      })
    })

    it.each([
      ["dividendes", "SASU, rémunération choisie"],
      ["remuneration", "SASU, tout en rémunération"],
      ["personnalisee", "SASU, répartition sur mesure"]
    ] as const)("partage « %s » : « %s »", (mode, libelle) => {
      const donnees = session([personne("alice"), societe("a", "SASU")], [relation("alice", "a", "Président"), relation("alice", "a", "Associé")], [["a", "ca_services", 90000]])
      const resultat = comparerStatuts(donnees, options("a", { remunerationNette: 20000, repartition: { mode, partDistribuee: 0.5 } }), reglesDeTest)

      expect(colonne(resultat, "SASU").libelle).toBe(libelle)
      expect(colonne(resultat, "EURL").libelle).toBe("EURL")
    })
  })

  describe("sans chiffre d'affaires", () => {
    it("ne désigne aucun statut et invite à saisir un chiffre d'affaires (P-13)", () => {
      const resultat = comparer([personne("alice"), micro("m1")], [relation("alice", "m1", "Titulaire")], [["m1", "expense", 500]], options("m1", { fraisFonctionnement: defaultFraisFonctionnement() }))

      expect(resultat.meilleur).toBeNull()
      expect(resultat.sansChiffreDAffaires).toBe(true)
      expect(resultat.warnings[0]).toBe(SANS_CHIFFRE_D_AFFAIRES)
      expect(resultat.scenarios).toHaveLength(6)
    })

    it("n'ajoute pas la note sur les charges : l'invitation à saisir un chiffre d'affaires suffit", () => {
      const resultat = comparer([personne("alice"), micro("m1")], [relation("alice", "m1", "Titulaire")], [], options("m1"))

      expect(resultat.warnings).not.toContain(AUCUNE_CHARGE)
    })

    it("compare dès le premier euro de chiffre d'affaires", () => {
      const resultat = comparer([personne("alice"), micro("m1")], [relation("alice", "m1", "Titulaire")], [["m1", "ca_micro_vente", 1]], options("m1"))

      expect(resultat.sansChiffreDAffaires).toBeUndefined()
      expect(resultat.meilleur).not.toBeNull()
    })
  })

    describe("personnes reliées", () => {
    it("signale une activité reliée à personne", () => {
      const resultat = comparer([personne("alice"), micro("m1")], [], [["m1", "ca_micro_vente", 10000]], options("m1"))

      expect(resultat.warnings).toEqual([expect.stringContaining("reliée à aucune personne"), AUCUNE_CHARGE])
      expect(colonne(resultat, "micro").netApresImpots).toBe(0)
    })

    it("prévient que les associés ne suivent pas en entreprise individuelle", () => {
      const resultat = comparer([personne("alice"), personne("bob"), societe("s1")], [relation("alice", "s1", "Président"), relation("alice", "s1", "Associé"), relation("bob", "s1", "Associé")], [["s1", "ca_services", 50000]], options("s1"))

      expect(resultat.warnings).toEqual([expect.stringContaining("autres associés"), AUCUNE_CHARGE])
    })
  })

  it("demande de choisir une activité quand l'identifiant ne correspond à aucune", () => {
    const resultat = comparer([personne("alice")], [], [], options("inconnue"))

    expect(resultat).toEqual({ scenarios: [], meilleur: null, couples: [], warnings: ["Choisissez une activité à comparer."] })
  })

  describe("couples en union libre", () => {
    it("compare l'impôt actuel avec une imposition commune", () => {
      const resultat = comparer(
        [personne("alice"), personne("bob")],
        [relation("alice", "bob", "En couple")],
        [
          ["alice", "salary", 50000],
          ["bob", "salary", 5000]
        ],
        options("aucune")
      )

      // Séparés : 45 000 € imposables pour Alice (6 500 €), 4 500 € pour Bob (0 €).
      // Mariés : 49 500 € pour 2 parts, soit 2 x 1 475 € = 2 950 € d'impôt brut, sans décote.
      expect(resultat.couples).toEqual([{ personIds: ["alice", "bob"], netApresImpotsActuel: 48500, impotSurLeRevenuActuel: 6500, netApresImpotsMaries: 52050, impotSurLeRevenuMaries: 2950 }])
    })
  })
})

describe("répartition du bénéfice des sociétés", () => {
  const avec = (repartition: RepartitionBenefice, remunerationNette = 0) => comparer([personne("alice"), micro("m1")], [relation("alice", "m1", "Titulaire")], [["m1", "ca_micro_services_bnc", 40000]], options("m1", { remunerationNette, repartition }))
  const sommeDesPostes = (p: PartageDuBenefice) => p.remunerationNette + p.cotisationsRemuneration + p.impotSocietes + p.dividendesNets + p.cotisationsSurDividendes + p.resultatConserve

  it("détaille le partage du bénéfice en société seulement, et la somme des postes redonne le bénéfice", () => {
    const resultat = avec({ mode: "dividendes", partDistribuee: 1 })
    // SASU sans rémunération : 40 000 € de bénéfice, 6 000 € d'IS, 34 000 € de dividendes.
    expect(colonne(resultat, "SASU").partage).toEqual({ beneficeAvantRemuneration: 40000, remunerationNette: 0, cotisationsRemuneration: 0, impotSocietes: 6000, dividendesNets: 34000, cotisationsSurDividendes: 0, resultatConserve: expect.closeTo(0, 0) })
    expect(colonne(resultat, "EI").partage).toBeUndefined()
    expect(colonne(resultat, "micro").partage).toBeUndefined()
  })

  it("verse la part choisie du bénéfice distribuable, le reste étant conservé", () => {
    const resultat = avec({ mode: "personnalisee", partDistribuee: 0.25 })
    expect(colonne(resultat, "SASU").partage).toMatchObject({ impotSocietes: 6000, dividendesNets: 8500, resultatConserve: 25500 })
    expect(colonne(resultat, "SASU").resultatConserveActivite).toBe(25500)
  })

  it("en EURL, verse la part choisie du bénéfice distribuable final, cotisations sur dividendes comprises", () => {
    // Bénéfice distribuable de 32 594,39 € (voir plus haut) : 16 297,20 € de dividendes, au-delà de 10 % du capital
    // (100 €) soumis aux cotisations du gérant, et autant de conservé.
    const { partage } = colonne(avec({ mode: "personnalisee", partDistribuee: 0.5 }), "EURL")
    expect(partage!.dividendesNets + partage!.cotisationsSurDividendes).toBeCloseTo(16297, 0)
    expect(partage!.cotisationsSurDividendes).toBeGreaterThan(0)
    expect(partage!.resultatConserve).toBeCloseTo(16297, 0)
    expect(sommeDesPostes(partage!)).toBeCloseTo(partage!.beneficeAvantRemuneration, 6)
  })

  it("à 0 %, ne verse aucun dividende ; à 100 %, distribue tout comme le mode « le reste en dividendes »", () => {
    const aucun = avec({ mode: "personnalisee", partDistribuee: 0 })
    expect(colonne(aucun, "SASU").partage).toMatchObject({ dividendesNets: 0, resultatConserve: 34000 })
    expect(colonne(aucun, "EURL").partage).toMatchObject({ dividendesNets: 0, cotisationsSurDividendes: 0 })

    const tout = avec({ mode: "personnalisee", partDistribuee: 1 })
    const reference = avec({ mode: "dividendes", partDistribuee: 1 })
    for (const statut of ["SASU", "EURL"] as const) expect(colonne(tout, statut).netApresImpots).toBe(colonne(reference, statut).netApresImpots)
    // Une part hors bornes est ramenée entre 0 et 100 %.
    expect(colonne(avec({ mode: "personnalisee", partDistribuee: 2 }), "SASU").netApresImpots).toBe(colonne(reference, "SASU").netApresImpots)
  })

  it("« tout en rémunération » verse la plus haute rémunération possible, sans dividendes", () => {
    const resultat = avec({ mode: "remuneration", partDistribuee: 1 }, 5000)
    const s = session([personne("alice"), micro("m1")], [relation("alice", "m1", "Titulaire")], [["m1", "ca_micro_services_bnc", 40000]])
    for (const statut of ["SASU", "EURL"] as const) {
      const { partage } = colonne(resultat, statut)
      expect(partage!.remunerationNette).toBe(optimiserRemuneration(s, options("m1"), statut, reglesDeTest).remunerationMaximale)
      expect(partage!.remunerationNette).toBeGreaterThan(15000)
      expect(partage!.dividendesNets).toBe(0)
      // Il ne reste qu'un reliquat, faute de rémunération à 100 € près.
      expect(partage!.resultatConserve).toBeGreaterThanOrEqual(0)
      expect(partage!.resultatConserve).toBeLessThan(200)
    }
  })

  it("sans bénéfice, « tout en rémunération » ne verse rien", () => {
    const resultat = comparer([personne("alice"), micro("m1")], [relation("alice", "m1", "Titulaire")], [["m1", "ca_micro_services_bnc", 0]], options("m1", { repartition: { mode: "remuneration", partDistribuee: 1 } }))
    expect(colonne(resultat, "SASU").partage).toMatchObject({ remunerationNette: 0, dividendesNets: 0 })
  })

  it.each([
    ["dividendes", 0.5, 12000],
    ["remuneration", 1, 0],
    ["personnalisee", 0.35, 8000],
    ["grille", 1, 3000]
  ] as const)("en mode « %s », la somme des postes redonne exactement le bénéfice avant rémunération", (mode, partDistribuee, remuneration) => {
    const resultat = avec({ mode, partDistribuee }, remuneration)
    for (const statut of ["SASU", "EURL"] as const) {
      const { partage } = colonne(resultat, statut)
      expect(partage!.beneficeAvantRemuneration).toBe(40000)
      expect(sommeDesPostes(partage!)).toBeCloseTo(40000, 6)
    }
  })
})

describe("micro-entreprise au-delà des plafonds", () => {
  // Règles de test : plafond de 80 000 € pour les prestations de services.
  const titulaire = [relation("alice", "m1", "Titulaire")]

  it("signale les colonnes micro hors plafond, et ne les désigne jamais meilleur net", () => {
    const resultat = comparer([personne("alice"), micro("m1")], titulaire, [["m1", "ca_micro_services_bnc", 150000]], options("m1"))

    expect(resultat.scenarios.filter(s => s.horsPlafond).map(s => s.statut)).toEqual(["micro", "micro-vfl"])
    expect(["micro", "micro-vfl"]).not.toContain(resultat.meilleur)
    const meilleurTenable = Math.max(...resultat.scenarios.filter(s => !s.horsPlafond).map(s => s.netApresImpots))
    expect(colonne(resultat, resultat.meilleur!).netApresImpots).toBe(meilleurTenable)
    // La situation saisie, hors plafond, fait mieux : le verdict dit que le statut actuel n'est pas retenu, et pourquoi.
    expect(colonne(resultat, "micro").netApresImpots).toBeGreaterThan(meilleurTenable)
    expect(resultat.sousLaSituationSaisie).toMatchObject({ ecart: Math.round(colonne(resultat, "micro").netApresImpots - meilleurTenable), raison: "statutActuelNonRetenu", explication: expect.stringContaining("(plafond de la micro-entreprise dépassé)") })
  })

  it("sous le plafond, aucune colonne n'est hors plafond", () => {
    const resultat = comparer([personne("alice"), micro("m1")], titulaire, [["m1", "ca_micro_services_bnc", 80000]], options("m1"))
    expect(resultat.scenarios.some(s => s.horsPlafond)).toBe(false)
  })

  it("juge le plafond sur toutes les micro-entreprises du titulaire, qui ne forment qu'une entreprise", () => {
    // 50 000 € et 40 000 € de prestations : chacune sous le plafond de 80 000 €, leur total au-delà.
    const flux: Flux[] = [["m1", "ca_micro_services_bnc", 50000], ["m2", "ca_micro_services_bic", 40000]]
    const memeTitulaire = comparer([personne("alice"), micro("m1"), micro("m2")], [...titulaire, relation("alice", "m2", "Titulaire")], flux, options("m1"))
    expect(memeTitulaire.scenarios.filter(s => s.horsPlafond).map(s => s.statut)).toEqual(["micro", "micro-vfl"])
    expect(["micro", "micro-vfl"]).not.toContain(memeTitulaire.meilleur)

    // La micro-entreprise d'une autre personne ne compte pas.
    const deuxTitulaires = comparer([personne("alice"), personne("bob"), micro("m1"), micro("m2")], [...titulaire, relation("bob", "m2", "Titulaire")], flux, options("m1"))
    expect(deuxTitulaires.scenarios.some(s => s.horsPlafond)).toBe(false)

    // Une société comparée dont le président a aussi une micro-entreprise : sa colonne micro les réunit.
    const liens = [relation("alice", "s1", "Président"), relation("alice", "s1", "Associé"), relation("alice", "m2", "Titulaire")]
    const societeEtMicro = comparer([personne("alice"), societe("s1", "SASU"), micro("m2")], liens, [["s1", "ca_services", 50000], ["m2", "ca_micro_services_bic", 40000]], options("s1"))
    expect(societeEtMicro.scenarios.filter(s => s.horsPlafond).map(s => s.statut)).toEqual(["micro", "micro-vfl"])
  })

  it("à un euro au-delà du plafond, la micro au meilleur net cède la place au meilleur statut tenable", () => {
    // 80 000 € de BNC : plafond atteint, pas dépassé ; la micro avec versement libératoire donne le meilleur net.
    // 80 001 € : les deux colonnes micro sont hors plafond, leur net reste le meilleur mais n'est plus retenu.
    const auPlafond = comparer([personne("alice"), micro("m1")], titulaire, [["m1", "ca_micro_services_bnc", 80000]], options("m1"))
    const auDela = comparer([personne("alice"), micro("m1")], titulaire, [["m1", "ca_micro_services_bnc", 80001]], options("m1"))

    expect(auPlafond.meilleur).toBe("micro-vfl")
    expect(auDela.scenarios.filter(s => s.horsPlafond).map(s => s.statut)).toEqual(["micro", "micro-vfl"])
    expect(Math.max(...auDela.scenarios.map(s => s.netApresImpots))).toBe(colonne(auDela, "micro-vfl").netApresImpots)
    expect(["SASU", "EURL", "EI"]).toContain(auDela.meilleur)
    expect(colonne(auDela, auDela.meilleur!).netApresImpots).toBe(Math.max(...auDela.scenarios.filter(s => !s.horsPlafond).map(s => s.netApresImpots)))
  })

  it("une société convertie en micro est aussi comparée au plafond", () => {
    const resultat = comparer([personne("alice"), societe("s1", "SASU")], [relation("alice", "s1", "Président"), relation("alice", "s1", "Associé")], [["s1", "ca_services", 90000]], options("s1"))
    expect(colonne(resultat, "micro").horsPlafond).toBe(true)
    expect(colonne(resultat, "SASU").horsPlafond).toBe(false)
  })
})

describe("au meilleur net", () => {
  /** Alice, présidente d'une SASU qui facture 100 000 € de prestations. */
  const sessionDAlice = (chiffreAffaires = 100000) => session([personne("alice"), societe("s1", "SASU")], [relation("alice", "s1", "Président"), relation("alice", "s1", "Associé")], [["s1", "ca_services", chiffreAffaires]])
  const auMeilleurNet = (avecRetraite?: boolean) => options("s1", { remunerationNette: 30000, repartition: { mode: "meilleurNet", partDistribuee: 1, ...(avecRetraite === undefined ? {} : { avecRetraite }) } })
  const s = sessionDAlice()
  const resultat = comparerStatuts(s, auMeilleurNet(), reglesDeTest)

  it.each(["SASU", "EURL"] as const)("en %s, verse la rémunération au meilleur net de l'arbitrage de ce statut, et tout le reste en dividendes", statut => {
    const optimisation = optimiserRemuneration(s, options("s1"), statut, reglesDeTest)
    const { meilleur } = optimisation
    const c = colonne(resultat, statut)

    expect(c.remunerationOptimale).toMatchObject({ remunerationNette: meilleur!.remunerationNette, avecRetraite: false, retraiteHorsDAtteinte: false })
    expect(c.remunerationOptimale!.coutDesQuatreTrimestres ?? 0).toBe(coutDesQuatreTrimestres(optimisation))
    expect(c.partage!.remunerationNette).toBeCloseTo(meilleur!.remunerationNette, 6)
    expect(Math.round(c.netApresImpots)).toBe(meilleur!.netApresImpots)
    expect(c.partage!.resultatConserve).toBeCloseTo(0, 0)
  })

  it("chaque statut de société a sa propre rémunération, qu'aucune rémunération saisie ne remplace", () => {
    const sasu = colonne(resultat, "SASU").remunerationOptimale!.remunerationNette
    const eurl = colonne(resultat, "EURL").remunerationOptimale!.remunerationNette

    expect(sasu).not.toBe(eurl)
    expect(comparerStatuts(s, { ...auMeilleurNet(), remunerationNette: 0 }, reglesDeTest).scenarios).toEqual(resultat.scenarios)
  })

  it("fait au moins aussi bien que toute rémunération saisie avec le reste en dividendes", () => {
    for (const remunerationNette of [0, 10000, 30000, 50000]) {
      const saisie = comparerStatuts(s, options("s1", { remunerationNette }), reglesDeTest)
      for (const statut of ["SASU", "EURL"] as const) expect(colonne(resultat, statut).netApresImpots).toBeGreaterThanOrEqual(colonne(saisie, statut).netApresImpots - 0.5)
    }
  })

  it("rend l'arbitrage de chaque statut de société, tel que l'optimisation le calcule", () => {
    expect(resultat.optimisations).toEqual({ SASU: optimiserRemuneration(s, options("s1"), "SASU", reglesDeTest), EURL: optimiserRemuneration(s, options("s1"), "EURL", reglesDeTest) })
    expect(comparerStatuts(s, options("s1"), reglesDeTest).optimisations).toBeUndefined()
  })

  it("ne change rien aux colonnes EI et micro-entreprise, ni au choix du meilleur statut parmi les colonnes tenables", () => {
    const saisie = comparerStatuts(s, options("s1"), reglesDeTest)
    for (const statut of ["EI", "micro", "micro-vfl"] as const) {
      expect(colonne(resultat, statut)).toEqual(colonne(saisie, statut))
      expect(colonne(resultat, statut).remunerationOptimale).toBeUndefined()
    }
    const tenables = resultat.scenarios.filter(c => !c.horsPlafond)
    expect(resultat.meilleur).toBe(tenables.reduce((a, b) => (b.netApresImpots > a.netApresImpots ? b : a)).statut)
  })

  it.each(["SASU", "EURL"] as const)("avec 4 trimestres de retraite, en %s, retient le meilleur net parmi les rémunérations qui les valident", statut => {
    const { meilleurAvecRetraite } = optimiserRemuneration(s, options("s1"), statut, reglesDeTest)
    const c = colonne(comparerStatuts(s, auMeilleurNet(true), reglesDeTest), statut)

    expect(c.remunerationOptimale).toMatchObject({ remunerationNette: meilleurAvecRetraite!.remunerationNette, avecRetraite: true, retraiteHorsDAtteinte: false })
    expect(Math.round(c.netApresImpots)).toBe(meilleurAvecRetraite!.netApresImpots)
    expect(c.protectionSociale.trimestres).toBe(4)
  })

  it("quand aucune rémunération ne valide 4 trimestres, retient le meilleur net et le signale dans la colonne", () => {
    const petite = sessionDAlice(4000)
    expect(optimiserRemuneration(petite, options("s1"), "SASU", reglesDeTest).meilleurAvecRetraite).toBeNull()
    const { meilleur } = optimiserRemuneration(petite, options("s1"), "SASU", reglesDeTest)

    const c = colonne(comparerStatuts(petite, auMeilleurNet(true), reglesDeTest), "SASU")

    expect(c.remunerationOptimale).toEqual({ remunerationNette: meilleur!.remunerationNette, avecRetraite: false, retraiteHorsDAtteinte: true })
    expect(c.warnings).toContain("Aucune rémunération possible en SASU ne valide 4 trimestres de retraite : la colonne retient le meilleur net, sans cette condition.")
    expect(colonne(comparerStatuts(petite, auMeilleurNet(false), reglesDeTest), "SASU").warnings).not.toContainEqual(expect.stringContaining("4 trimestres"))
  })

  it("situation saisie au meilleur net sans trimestre : la colonne avec 4 trimestres reste désignée, leur coût explique l'écart", () => {
    const { meilleur } = optimiserRemuneration(s, options("s1"), "SASU", reglesDeTest)
    const saisie = session([personne("alice"), societe("s1", "SASU")], [relation("alice", "s1", "Président"), relation("alice", "s1", "Associé")], [["s1", "ca_services", 100000], ["s1", "director_remuneration", meilleur!.remunerationNette], ["s1", "dividends_payment", meilleur!.dividendes]])
    const avec = comparerStatuts(saisie, auMeilleurNet(true), reglesDeTest)
    const ecart = Math.round(avec.situationSaisie!.netApresImpots - colonne(avec, "SASU").netApresImpots)

    expect(avec.meilleur).toBe("SASU")
    expect(ecart).toBeGreaterThan(0)
    expect(avec.sousLaSituationSaisie).toEqual({ ecart, raison: "trimestres", explication: `Valider 4 trimestres de retraite vous coûterait environ ${euros(ecart)} par rapport à votre situation telle que saisie.` })
    // Sans exiger les trimestres, la colonne retrouve la situation saisie : rien à expliquer.
    expect(comparerStatuts(saisie, auMeilleurNet(false), reglesDeTest).sousLaSituationSaisie).toBeUndefined()
  })

  it("donne ce que coûtent les 4 trimestres en net, que la case soit cochée ou non", () => {
    const optimisation = optimiserRemuneration(s, options("s1"), "SASU", reglesDeTest)
    const cout = Math.round(optimisation.meilleur!.netApresImpots - optimisation.meilleurAvecRetraite!.netApresImpots)
    expect(cout).toBeGreaterThan(0)
    expect(colonne(comparerStatuts(s, auMeilleurNet(true), reglesDeTest), "SASU").remunerationOptimale!.coutDesQuatreTrimestres).toBe(cout)
    expect(colonne(comparerStatuts(s, auMeilleurNet(false), reglesDeTest), "SASU").remunerationOptimale!.coutDesQuatreTrimestres).toBe(cout)
  })

  it("ne donne aucun coût quand le meilleur net valide déjà 4 trimestres, ou qu'aucune rémunération ne les valide", () => {
    const point = (remunerationNette: number, netApresImpots: number, trimestres: number) => ({ remunerationNette, dividendes: 0, netApresImpots, cotisationsSociales: 0, impotSocietes: 0, impotSurLeRevenu: 0, contributionsHautsRevenus: 0, prelevementsSociaux: 0, trimestres })
    const optimisation = (meilleur: ReturnType<typeof point> | null, meilleurAvecRetraite: ReturnType<typeof point> | null) => ({ statut: "SASU" as const, remunerationMaximale: 30000, points: [], meilleur, meilleurAvecRetraite, warnings: [] })
    const valide = point(20000, 40000, 4)

    expect(remunerationOptimale(optimisation(valide, valide), true)).toEqual({ remunerationNette: 20000, avecRetraite: true, retraiteHorsDAtteinte: false })
    expect(remunerationOptimale(optimisation(point(0, 41000, 0), null), true)).toEqual({ remunerationNette: 0, avecRetraite: false, retraiteHorsDAtteinte: true })
    expect(coutDesQuatreTrimestres(optimisation(point(0, 41234.4, 0), valide))).toBe(1234)
    expect(remunerationOptimale(optimisation(point(0, 41234.4, 0), valide), false)).toEqual({ remunerationNette: 0, avecRetraite: false, retraiteHorsDAtteinte: false, coutDesQuatreTrimestres: 1234 })
  })

  it("sans bénéfice, ne verse ni rémunération ni dividendes", () => {
    const resultatSansBenefice = comparerStatuts(sessionDAlice(0), auMeilleurNet(), reglesDeTest)
    for (const statut of ["SASU", "EURL"] as const) {
      const c = colonne(resultatSansBenefice, statut)
      expect(c.remunerationOptimale).toEqual({ remunerationNette: 0, avecRetraite: false, retraiteHorsDAtteinte: false })
      expect(c.partage).toMatchObject({ remunerationNette: 0, dividendesNets: 0 })
      expect(resultatSansBenefice.optimisations?.[statut]?.meilleur).toBeNull()
    }
  })
})

describe("une société ne verse pas ce qu'elle ne gagne pas", () => {
  const sasu = [personne("alice"), societe("s1", "SASU")]
  const liens = [relation("alice", "s1", "Président"), relation("alice", "s1", "Associé")]
  const auMaximum = { repartition: { mode: "remuneration", partDistribuee: 1 } } as const
  const grille = { repartition: { mode: "grille", partDistribuee: 1 } } as const

  it("ramène une rémunération choisie hors de portée à la plus haute que la société peut verser, statut par statut, et le dit", () => {
    const flux: Flux[] = [["s1", "ca_services", 60000]]
    const demesuree = comparer(sasu, liens, flux, options("s1", { remunerationNette: 80_000_000 }))
    const maximale = comparer(sasu, liens, flux, options("s1", auMaximum))

    for (const statut of ["SASU", "EURL"] as const) {
      const c = colonne(demesuree, statut)
      const retenue = colonne(maximale, statut).partage!.remunerationNette
      expect(retenue).toBeGreaterThan(0)
      expect(c.remunerationPlafonnee).toEqual({ demandee: 80_000_000, retenue })
      expect(c.partage!.remunerationNette).toBe(retenue)
      // La société n'est plus déficitaire, et la colonne n'annonce pas un net qu'elle n'a pas : c'est celle du maximum,
      // au reliquat près (le maximum est arrondi à 100 €, et ce reliquat part ici en dividendes).
      expect(c.partage!.resultatConserve).toBeGreaterThanOrEqual(0)
      expect(Math.abs(c.netApresImpots - colonne(maximale, statut).netApresImpots)).toBeLessThan(100)
      expect(c.netApresImpots).toBeLessThan(60000)
      expect(c.warnings).toContain(`Rémunération limitée à ${euros(retenue)} nets, au lieu des ${euros(80_000_000)} choisis : en ${statut}, la société ne peut pas verser davantage sans déficit.`)
      expect(c.warnings.some(w => w.includes("déficitaire"))).toBe(false)
      expect(c.remunerationNonCouverte).toBeUndefined()
    }
    // Chaque statut a son maximum : les cotisations d'un président coûtent plus que celles d'un gérant.
    expect(colonne(demesuree, "SASU").remunerationPlafonnee!.retenue).toBeLessThan(colonne(demesuree, "EURL").remunerationPlafonnee!.retenue)
    // Le meilleur statut, quel qu'il soit, n'affiche plus des millions.
    expect(colonne(demesuree, demesuree.meilleur!).netApresImpots).toBeLessThan(60000)
  })

  it("laisse telle quelle une rémunération que la société peut verser", () => {
    const resultat = comparer(sasu, liens, [["s1", "ca_services", 60000]], options("s1", { remunerationNette: 20000 }))
    for (const statut of ["SASU", "EURL"] as const) {
      expect(colonne(resultat, statut).remunerationPlafonnee).toBeUndefined()
      expect(colonne(resultat, statut).partage!.remunerationNette).toBe(20000)
    }
  })

  it("ne plafonne que le statut qui ne peut pas la verser", () => {
    const flux: Flux[] = [["s1", "ca_services", 60000]]
    const maximale = comparer(sasu, liens, flux, options("s1", auMaximum))
    const entreLesDeux = Math.round((colonne(maximale, "SASU").partage!.remunerationNette + colonne(maximale, "EURL").partage!.remunerationNette) / 2)
    const resultat = comparer(sasu, liens, flux, options("s1", { remunerationNette: entreLesDeux }))
    expect(colonne(resultat, "SASU").remunerationPlafonnee).toEqual({ demandee: entreLesDeux, retenue: colonne(maximale, "SASU").partage!.remunerationNette })
    expect(colonne(resultat, "EURL").remunerationPlafonnee).toBeUndefined()
    expect(colonne(resultat, "EURL").partage!.remunerationNette).toBe(entreLesDeux)
  })

  it("une année de perte, ne retient aucune rémunération : la société reste retenue, déficitaire sans rien verser", () => {
    const perte: Flux[] = [["s1", "ca_services", 10000], ["s1", "deductible_expense", 30000]]
    const resultat = comparer(sasu, liens, perte, options("s1", { remunerationNette: 20000 }))
    const c = colonne(resultat, "SASU")
    expect(c.remunerationPlafonnee).toEqual({ demandee: 20000, retenue: 0 })
    expect(c.partage!.remunerationNette).toBe(0)
    expect(c.netApresImpots).toBe(0)
    expect(c.warnings).toContain(`Aucune rémunération retenue, au lieu des ${euros(20000)} choisis : en SASU, l'activité ne dégage pas de bénéfice à verser.`)
    // Déficitaire sans rien verser à personne : la colonne reste candidate, comme l'entreprise individuelle qui porte la même perte.
    expect(c.remunerationNonCouverte).toBeUndefined()
    expect(c.resultatConserveActivite).toBeLessThan(0)
  })

  it("le partage sur mesure est plafonné de même", () => {
    const resultat = comparer(sasu, liens, [["s1", "ca_services", 60000]], options("s1", { remunerationNette: 500000, repartition: { mode: "personnalisee", partDistribuee: 0.5 } }))
    expect(colonne(resultat, "SASU").remunerationPlafonnee?.demandee).toBe(500000)
    expect(colonne(resultat, "SASU").partage!.resultatConserve).toBeGreaterThanOrEqual(0)
  })

  it("selon la grille, garde la rémunération saisie, mais n'en fait pas le meilleur statut quand elle dépasse le bénéfice", () => {
    const flux: Flux[] = [["s1", "ca_services", 60000], ["s1", "director_remuneration", 200000]]
    const resultat = comparer(sasu, liens, flux, options("s1", grille))
    const actuelle = colonne(resultat, "SASU")
    // La situation saisie n'est pas réécrite : c'est celle des résultats de l'année, avec son avertissement.
    expect(actuelle).toMatchObject({ telleQueSaisie: true, remunerationNonCouverte: true })
    expect(actuelle.remunerationPlafonnee).toBeUndefined()
    expect(actuelle.partage!.remunerationNette).toBe(200000)
    expect(actuelle.warnings.some(w => w.includes("déficitaire"))).toBe(true)
    // L'EURL reprend la même grille : même défaut. Le meilleur statut se choisit parmi les autres, bien que leur net soit moindre.
    expect(colonne(resultat, "EURL").remunerationNonCouverte).toBe(true)
    expect(["SASU", "EURL"]).not.toContain(resultat.meilleur)
    expect(colonne(resultat, resultat.meilleur!).netApresImpots).toBeLessThan(actuelle.netApresImpots)
    // La situation saisie laisse dans la société une perte que son net ne montre pas : une fois déduite, le meilleur
    // des autres statuts fait mieux qu'elle, et n'est donc pas présenté comme un recul.
    expect(resultat.situationSaisie?.perteConservee).toBe(actuelle.perteConservee)
    expect(actuelle.perteConservee).toBeGreaterThan(200000)
    expect(netCompare(colonne(resultat, resultat.meilleur!))).toBeGreaterThan(netCompare(actuelle))
    expect(resultat.sousLaSituationSaisie).toBeUndefined()
  })

  it("selon la grille, une rémunération que le bénéfice couvre reste retenue", () => {
    const flux: Flux[] = [["s1", "ca_services", 60000], ["s1", "director_remuneration", 20000]]
    const resultat = comparer(sasu, liens, flux, options("s1", grille))
    expect(colonne(resultat, "SASU").remunerationNonCouverte).toBeUndefined()
    expect(colonne(resultat, "EURL").remunerationNonCouverte).toBeUndefined()
  })
})

describe("les colonnes se comparent sur le net, perte restée dans la société déduite", () => {
  const sasu = [personne("alice"), societe("s1", "SASU")]
  const liens = [relation("alice", "s1", "Président"), relation("alice", "s1", "Associé")]
  const perte: Flux[] = [["s1", "ca_services", 10000], ["s1", "deductible_expense", 30000]]

  it("la perte d'une société est ce que ses charges, sa rémunération et ses cotisations dépassent de son chiffre d'affaires", () => {
    const partage = { beneficeAvantRemuneration: -20000, remunerationNette: 0, cotisationsRemuneration: 1654, impotSocietes: 0, dividendesNets: 0, cotisationsSurDividendes: 0, resultatConserve: -21654 }
    expect(perteDeLaSociete(partage)).toBe(21654)
    expect(perteDeLaSociete(undefined)).toBe(0)
    // Des dividendes pris sur les réserves des années précédentes : ce qui reste baisse, sans perte.
    expect(perteDeLaSociete({ beneficeAvantRemuneration: 30000, remunerationNette: 10000, cotisationsRemuneration: 8000, impotSocietes: 1800, dividendesNets: 40000, cotisationsSurDividendes: 0, resultatConserve: -29800 })).toBe(0)
    // Un bénéfice gardé dans la société n'est pas ajouté au net.
    expect(netCompare({ netApresImpots: 30000 })).toBe(30000)
    expect(netCompare({ netApresImpots: 0, perteConservee: 20000 })).toBe(-20000)
  })

  it("une année de perte, une société n'est pas meilleure parce que sa perte ne se voit pas dans le net du foyer", () => {
    const resultat = comparer(sasu, liens, perte, options("s1"))
    const [laSasu, lEurl, lEi] = (["SASU", "EURL", "EI"] as const).map(statut => colonne(resultat, statut))

    // En société, le foyer ne reçoit rien et ne perd rien : la perte reste dans la société.
    expect(laSasu).toMatchObject({ netApresImpots: 0, perteConservee: 20000, resultatConserveActivite: -20000 })
    expect(netCompare(laSasu)).toBe(-20000)
    // En entreprise individuelle, la même perte est dans le net du foyer : aucune perte conservée.
    expect(lEi.perteConservee).toBeUndefined()
    expect(lEi.netApresImpots).toBeLessThan(-20000)
    // L'EURL affiche un net de 0 €, meilleur que celui de l'EI ; perte déduite (cotisations minimales du gérant
    // comprises), elle fait moins bien qu'elle.
    expect(lEurl.netApresImpots).toBeGreaterThan(lEi.netApresImpots)
    expect(netCompare(lEurl)).toBeLessThan(netCompare(lEi))

    // Le meilleur statut est celui du meilleur net comparé parmi les colonnes retenues ; le portage, à découvert, n'en est pas.
    const retenues = resultat.scenarios.filter(s => !s.horsPlafond && !s.portageNonRetenu)
    expect(colonne(resultat, "portage").portageNonRetenu).toBe("aDecouvert")
    expect(netCompare(colonne(resultat, resultat.meilleur!))).toBe(Math.max(...retenues.map(netCompare)))
    expect(resultat.situationSaisie).toMatchObject({ netApresImpots: 0, perteConservee: 20000 })
  })

  it("sans perte, rien ne change : le net comparé est le net du foyer", () => {
    const resultat = comparer(sasu, liens, [["s1", "ca_services", 60000]], options("s1", { remunerationNette: 20000 }))
    for (const s of resultat.scenarios) {
      expect(s.perteConservee).toBeUndefined()
      expect(netCompare(s)).toBe(s.netApresImpots)
    }
    expect(resultat.situationSaisie?.perteConservee).toBeUndefined()
  })

  it("un bénéfice gardé dans la société est dit, sans entrer dans la comparaison", () => {
    // Selon la grille : 20 000 € de rémunération, aucun dividende, le reste du bénéfice est gardé.
    const flux: Flux[] = [["s1", "ca_services", 60000], ["s1", "director_remuneration", 20000]]
    const resultat = comparer(sasu, liens, flux, options("s1", { repartition: { mode: "grille", partDistribuee: 1 } }))
    const laSasu = colonne(resultat, "SASU")

    expect(laSasu.beneficeGarde).toBe(laSasu.resultatConserveActivite)
    expect(laSasu.beneficeGarde).toBeGreaterThan(BENEFICE_GARDE_NOTABLE)
    expect(netCompare(laSasu)).toBe(laSasu.netApresImpots)
    expect(resultat.situationSaisie?.beneficeGarde).toBe(laSasu.beneficeGarde)
    // L'entreprise individuelle ne garde rien : tout son bénéfice est au foyer.
    expect(colonne(resultat, "EI").beneficeGarde).toBeUndefined()
  })

  it("un reste négligeable, une perte ou des dividendes pris sur les réserves ne sont pas un bénéfice gardé", () => {
    expect(beneficeGarde(BENEFICE_GARDE_NOTABLE)).toBe(BENEFICE_GARDE_NOTABLE)
    expect(beneficeGarde(BENEFICE_GARDE_NOTABLE - 1)).toBeUndefined()
    expect(beneficeGarde(-20000)).toBeUndefined()
    // Tout en dividendes : la société ne garde que sa dotation à la réserve légale.
    const resultat = comparer(sasu, liens, [["s1", "ca_services", 60000]], options("s1", { remunerationNette: 20000 }))
    expect(colonne(resultat, "SASU").beneficeGarde).toBeUndefined()
  })
})

describe("raison de non-retenue d'une colonne", () => {
  const titulaire = [relation("alice", "m1", "Titulaire")]
  const raisons = (resultat: ComparaisonResult) => Object.fromEntries(resultat.scenarios.map(s => [s.statut, s.nonRetenue]))

  it("chaque colonne porte sa raison, ou aucune ; le meilleur statut se choisit parmi celles qui n'en ont pas", () => {
    const resultat = comparer([personne("alice"), micro("m1")], titulaire, [["m1", "ca_micro_services_bnc", 150000]], options("m1"))
    expect(raisons(resultat)).toEqual({ SASU: null, EURL: null, EI: null, micro: "plafondDepasse", "micro-vfl": "plafondDepasse", portage: null })
    expect(colonne(resultat, resultat.meilleur!).nonRetenue).toBeNull()
  })

  it("profession exercée en société d'exercice libéral : la SASU et l'EURL classiques ne sont pas retenues, les autres le restent", () => {
    const osteopathe = { ...micro("m1"), profession: "osteopathe" }
    const resultat = comparer([personne("alice"), osteopathe], titulaire, [["m1", "ca_micro_services_bnc", 48000]], options("m1"))
    expect(raisons(resultat)).toMatchObject({ SASU: "societeExerciceLiberal", EURL: "societeExerciceLiberal", EI: null, micro: null, "micro-vfl": null })
    expect(["SASU", "EURL"]).not.toContain(resultat.meilleur)
    expect(resultat.warnings).toContainEqual(expect.stringContaining("ne sont pas désignées comme meilleur statut"))
  })

  it("une seule raison par colonne, dans un ordre fixe : portage, régime fermé, plafond, rémunération non couverte, société d'exercice libéral", () => {
    const osteopathe = reglesDeTest.liberauxReglementes.professions.liste.find(p => p.id === "osteopathe")!
    const sortie = { depuis: 2028, depassements: [2026, 2027] as [number, number] }
    expect(raisonDeNonRetenue({ statut: "SASU", horsPlafond: false }, null)).toBeNull()
    expect(raisonDeNonRetenue({ statut: "SASU", horsPlafond: false }, osteopathe)).toBe("societeExerciceLiberal")
    expect(raisonDeNonRetenue({ statut: "EI", horsPlafond: false }, osteopathe)).toBeNull()
    expect(raisonDeNonRetenue({ statut: "EURL", horsPlafond: false, remunerationNonCouverte: true }, osteopathe)).toBe("remunerationNonCouverte")
    expect(raisonDeNonRetenue({ statut: "micro", horsPlafond: true }, osteopathe)).toBe("plafondDepasse")
    expect(raisonDeNonRetenue({ statut: "micro", horsPlafond: true, regimeMicroFerme: sortie }, null)).toBe("regimeMicroFerme")
    expect(raisonDeNonRetenue({ statut: "portage", horsPlafond: false, portageNonRetenu: "aDecouvert" }, null)).toBe("portageADecouvert")
  })
})
