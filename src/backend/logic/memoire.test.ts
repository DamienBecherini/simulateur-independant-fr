// src/backend/logic/memoire.test.ts

import { describe, expect, it } from "vitest"
import { reglesDeLaPeriode, reglesDeLAnneeDeCreation } from "./annee-de-creation.js"
import { cleDeLaCaisse, type ParametresDeLaCaisse } from "./cotisations-liberales.js"
import { brutPourUnNet } from "./cotisationsSalarie.js"
import { revenuAvantCotisationsPourUnNet } from "./cotisationsTNS.js"
import { identifiant, memoire, sansMemoire } from "./memoire.js"
import { conditionsPortageParDefaut } from "./options-du-comparateur.js"
import { avecUnePartDuPlafond } from "./plafond-entre-mandats.js"
import { parametresDeLaCaisse } from "./professions.js"
import { reglesPubliees } from "./regles.js"
import { masseSalarialePourUneEnveloppe, parametresDuBulletinDuPorte } from "./simulation-portage.js"

/*
 * La mémoire des calculs refaits à l'identique (memoire.ts) ne doit changer aucun résultat : chaque clé doit dire tout
 * ce dont le résultat dépend. Les appels ci-dessous ne diffèrent chacun que d'un élément de la clé ; ils sont faits
 * deux fois avec la mémoire, à la suite, et doivent rendre ce qu'ils rendent sans elle. Le test des sessions entières
 * est dans src/lib/memoire-des-calculs.test.ts.
 */

const regles2026 = reglesPubliees(2026)
const regles2025 = reglesPubliees(2025)

/** Chaque appel rend, avec la mémoire, ce qu'il rend sans elle ; et tous rendent des valeurs différentes. */
function memesResultatsAvecEtSansMemoire(appels: (() => number)[]) {
  const sans = appels.map(appel => sansMemoire(appel))
  expect(new Set(sans).size).toBe(appels.length)
  expect(appels.map(appel => appel())).toEqual(sans)
  expect(appels.map(appel => appel())).toEqual(sans)
  expect([...appels].reverse().map(appel => appel())).toEqual([...sans].reverse())
}

describe("memoire", () => {
  it("ne calcule qu'une fois la valeur d'une clé, et la rend ensuite telle quelle", () => {
    const valeurs = memoire<number[]>(10)
    let calculs = 0
    const calcul = () => {
      calculs += 1
      return [calculs]
    }
    const premiere = valeurs.valeur("a", calcul)
    expect(valeurs.valeur("a", calcul)).toBe(premiere)
    expect(calculs).toBe(1)
    expect(valeurs.valeur("b", calcul)).toEqual([2])
    expect(valeurs.taille).toBe(2)
  })

  it("garde aussi une valeur nulle ou fausse", () => {
    const valeurs = memoire<number | boolean | string>(10)
    let calculs = 0
    for (const [cle, valeur] of [["zero", 0], ["faux", false], ["vide", ""]] as const) {
      valeurs.valeur(cle, () => {
        calculs += 1
        return valeur
      })
      expect(
        valeurs.valeur(cle, () => {
          calculs += 1
          return "autre"
        })
      ).toBe(valeur)
    }
    expect(calculs).toBe(3)
  })

  it("pleine, se vide avant de garder la valeur suivante", () => {
    const valeurs = memoire<string>(2)
    valeurs.valeur("a", () => "A")
    valeurs.valeur("b", () => "B")
    expect(valeurs.taille).toBe(2)
    valeurs.valeur("c", () => "C")
    expect(valeurs.taille).toBe(1)
    expect(valeurs.valeur("a", () => "A recalculé")).toBe("A recalculé")
    expect(valeurs.valeur("c", () => "C recalculé")).toBe("C")
  })

  it("sans mémoire, calcule à chaque appel et ne garde rien, puis la mémoire reprend", () => {
    const valeurs = memoire<number>(10)
    let calculs = 0
    const calcul = () => ++calculs
    sansMemoire(() => {
      valeurs.valeur("a", calcul)
      valeurs.valeur("a", calcul)
      // Imbriqué : la mémoire reste coupée jusqu'à la fin de l'appel le plus extérieur.
      sansMemoire(() => valeurs.valeur("a", calcul))
      valeurs.valeur("a", calcul)
    })
    expect(calculs).toBe(4)
    expect(valeurs.taille).toBe(0)
    valeurs.valeur("a", calcul)
    valeurs.valeur("a", calcul)
    expect(calculs).toBe(5)
  })

  it("rend la valeur du calcul fait sans mémoire, et reprend la mémoire même après une erreur", () => {
    const valeurs = memoire<number>(10)
    expect(sansMemoire(() => 42)).toBe(42)
    expect(() =>
      sansMemoire(() => {
        throw new Error("échec")
      })
    ).toThrow("échec")
    valeurs.valeur("a", () => 1)
    expect(valeurs.valeur("a", () => 2)).toBe(1)
  })
})

describe("identifiant", () => {
  it("le même pour le même objet, différent pour deux objets de même contenu", () => {
    const objet = { a: 1 }
    expect(identifiant(objet)).toBe(identifiant(objet))
    expect(identifiant({ a: 1 })).not.toBe(identifiant(objet))
    expect(identifiant({ a: 1 })).not.toBe(identifiant({ a: 1 }))
  })
})

describe("clés des recherches", () => {
  const regimeGeneral = regles2026.regimeGeneral

  it("brut pour un net : le net, le statut et les règles", () => {
    // Au-dessus du plafond, que les règles de 2025 et de 2026 n'ont pas au même montant.
    memesResultatsAvecEtSansMemoire([
      () => brutPourUnNet(60000, "president", regimeGeneral),
      () => brutPourUnNet(60000.5, "president", regimeGeneral),
      () => brutPourUnNet(60000, "president", regles2025.regimeGeneral),
      () => brutPourUnNet(60000, "president", avecUnePartDuPlafond(regimeGeneral, 0.5))
    ])
    // Le président et le salarié ont aujourd'hui les mêmes cotisations salariales (pas d'assurance chômage salariale),
    // donc le même brut pour un net : le statut reste dans la clé pour le jour où elles différeront.
    expect(brutPourUnNet(60000, "salarie", regimeGeneral)).toBe(sansMemoire(() => brutPourUnNet(60000, "salarie", regimeGeneral)))
  })

  it("revenu avant cotisations pour un net : le net, les règles et chaque champ de la caisse", () => {
    const caisse = parametresDeLaCaisse({ profession: "masseur-kinesitherapeute" }, regles2026, 2026, 30000)
    if (!caisse) throw new Error("Caisse du kinésithérapeute absente")
    memesResultatsAvecEtSansMemoire([
      () => revenuAvantCotisationsPourUnNet(30000, regles2026),
      () => revenuAvantCotisationsPourUnNet(30001, regles2026),
      () => revenuAvantCotisationsPourUnNet(30000, regles2025),
      () => revenuAvantCotisationsPourUnNet(30000, reglesDeLaPeriode(regles2026, { cas: "avant", creation: { annee: 2027, mois: 3 } })),
      () => revenuAvantCotisationsPourUnNet(30000, regles2026, caisse),
      () => revenuAvantCotisationsPourUnNet(30000, regles2026, { ...caisse, partConventionnee: 0.5 }),
      () => revenuAvantCotisationsPourUnNet(30000, regles2026, { ...caisse, anneePrecedente: { annee: 2025, assiette: 60000 } })
    ])
  })

  it("la clé de la caisse change avec chacun de ses champs", () => {
    const caisse = parametresDeLaCaisse({ profession: "masseur-kinesitherapeute" }, regles2026, 2026, 30000)
    const autre = parametresDeLaCaisse({ profession: "psychologue" }, regles2026, 2026)
    if (!caisse || !autre) throw new Error("Caisses absentes")
    const variantes: ParametresDeLaCaisse[] = [
      caisse,
      { ...caisse, caisse: autre.caisse },
      { ...caisse, profession: autre.profession },
      { ...caisse, regles: regles2025.liberauxReglementes },
      { ...caisse, partConventionnee: 0.5 },
      { ...caisse, annee: 2025 },
      { ...caisse, anneePrecedente: undefined },
      { ...caisse, anneePrecedente: { annee: 2024, assiette: 30000 } },
      { ...caisse, anneePrecedente: { annee: 2025, assiette: 30001 } }
    ]
    const cles = [...variantes.map(cleDeLaCaisse), cleDeLaCaisse(undefined)]
    expect(new Set(cles).size).toBe(cles.length)
    // Le même contenu donne la même clé, même dans un autre objet : la caisse est recréée à chaque calcul d'activité.
    expect(cleDeLaCaisse({ ...caisse })).toBe(cleDeLaCaisse(caisse))
  })

  it("masse salariale du salarié porté : l'enveloppe et le bulletin", () => {
    const conditions = conditionsPortageParDefaut()
    memesResultatsAvecEtSansMemoire([
      () => masseSalarialePourUneEnveloppe(50000, parametresDuBulletinDuPorte(regles2026, conditions)),
      () => masseSalarialePourUneEnveloppe(50001, parametresDuBulletinDuPorte(regles2026, conditions)),
      () => masseSalarialePourUneEnveloppe(50000, parametresDuBulletinDuPorte(regles2025, conditions)),
      () => masseSalarialePourUneEnveloppe(50000, parametresDuBulletinDuPorte(regles2026, { ...conditions, effectif: "moinsDe11" })),
      () => masseSalarialePourUneEnveloppe(50000, parametresDuBulletinDuPorte(regles2026, { ...conditions, reductionGeneraleReversee: !conditions.reductionGeneraleReversee }))
    ])
  })
})

describe("règles dérivées : le même objet, gelé, pour la même dérivation", () => {
  it("règles d'une période", () => {
    const entiere = reglesDeLaPeriode(regles2026, { cas: "entiere" })
    const avant = reglesDeLaPeriode(regles2026, { cas: "avant", creation: { annee: 2027, mois: 3 } })
    expect(reglesDeLaPeriode(regles2026, { cas: "entiere" })).toBe(entiere)
    expect(reglesDeLaPeriode(regles2026, { cas: "avant", creation: { annee: 2028, mois: 1 } })).toBe(avant)
    expect(avant).not.toBe(entiere)
    expect(reglesDeLaPeriode(regles2025, { cas: "entiere" })).not.toBe(entiere)
    expect(avant.TNS.formationProfessionnelle.tauxSurPlafond).toBe(0)
    expect(entiere.TNS).toBe(regles2026.TNS)
    expect(Object.isFrozen(entiere)).toBe(true)
    expect(Object.isFrozen(avant)).toBe(true)
  })

  it("règles de l'année de création : selon les mois et les jours d'activité", () => {
    const creation = { creation: { annee: 2026, mois: 11 }, mois: 2, jours: 61 }
    const novembre = reglesDeLAnneeDeCreation(regles2026, creation)
    expect(reglesDeLAnneeDeCreation(regles2026, { ...creation })).toBe(novembre)
    expect(reglesDeLaPeriode(regles2026, { cas: "creation", ...creation })).toBe(novembre)
    expect(Object.isFrozen(novembre)).toBe(true)
    const unMoisDePlus = reglesDeLAnneeDeCreation(regles2026, { ...creation, mois: 3 })
    expect(unMoisDePlus.TNS.plafondSecuriteSociale).toBeGreaterThan(novembre.TNS.plafondSecuriteSociale)
    // Mêmes mois, plus de 90 jours : le minimum de retraite de base revient.
    const plusDeJours = reglesDeLAnneeDeCreation(regles2026, { ...creation, jours: 91 })
    expect(novembre.TNS.cotisationsMinimales.retraiteDeBase).toBe(0)
    expect(plusDeJours.TNS.cotisationsMinimales.retraiteDeBase).toBeGreaterThan(0)
    expect(reglesDeLAnneeDeCreation(regles2025, creation)).not.toBe(novembre)
  })

  it("règles d'une part du plafond", () => {
    const regimeGeneral = regles2026.regimeGeneral
    const moitie = avecUnePartDuPlafond(regimeGeneral, 0.5)
    expect(avecUnePartDuPlafond(regimeGeneral, 0.5)).toBe(moitie)
    expect(avecUnePartDuPlafond(regimeGeneral, 1)).toBe(regimeGeneral)
    expect(avecUnePartDuPlafond(regimeGeneral, 0.25).plafondSecuriteSociale).toBe(regimeGeneral.plafondSecuriteSociale * 0.25)
    expect(avecUnePartDuPlafond(regles2025.regimeGeneral, 0.5)).not.toBe(moitie)
    expect(Object.isFrozen(moitie)).toBe(true)
  })

  it("bulletin du salarié porté : selon les trois conditions qu'il lit, et elles seules", () => {
    const conditions = conditionsPortageParDefaut()
    const bulletin = parametresDuBulletinDuPorte(regles2026, conditions)
    expect(parametresDuBulletinDuPorte(regles2026, { ...conditions })).toBe(bulletin)
    // La mutuelle et les frais de gestion ne changent pas le bulletin.
    const autreMutuelle = { ...conditions, mutuelleMensuelle: 99, tauxFraisDeGestion: 0.2 }
    expect(parametresDuBulletinDuPorte(regles2026, autreMutuelle)).toBe(bulletin)
    expect(Object.isFrozen(bulletin)).toBe(true)
    const autres = [
      parametresDuBulletinDuPorte(regles2025, conditions),
      parametresDuBulletinDuPorte(regles2026, { ...conditions, effectif: "de11a49" }),
      parametresDuBulletinDuPorte(regles2026, { ...conditions, effectif: "de11a49", tauxVersementMobilite: 0.02 }),
      parametresDuBulletinDuPorte(regles2026, { ...conditions, reductionGeneraleReversee: !conditions.reductionGeneraleReversee })
    ]
    expect(new Set([bulletin, ...autres]).size).toBe(5)
    expect(autres[2].cotisationsDuPortage.versementMobilite.patronale).toEqual([{ jusquA: null, taux: 0.02 }])
  })
})
