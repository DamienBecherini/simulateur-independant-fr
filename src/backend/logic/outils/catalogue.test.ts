// src/backend/logic/outils/catalogue.test.ts
// Le catalogue des outils pour les clients d'IA : noms stables, descriptions en français, schémas JSON valides.
// Les outils eux-mêmes sont testés sur la simulation d'exemple (src/web/outils-ia-*.test.ts).

import { describe, expect, it } from "vitest"
import { z } from "zod"
import { catalogueDesOutils, OUTILS } from "./catalogue.js"
import { echantillon } from "./comparaison.js"
import { empreinte, enumerer, SENS_DES_TYPES, TYPES_DE_FLUX } from "./commun.js"
import { texteSansControle } from "./limites.js"
import { libelleDesMois } from "./propositions.js"

describe("catalogue des outils", () => {
  it("garde des noms stables, que les clients d'IA et les conversations enregistrées reprennent", () => {
    expect(catalogueDesOutils().map(o => o.nom)).toEqual([
      "decrire_simulation",
      "lister_flux",
      "simuler",
      "synthese_des_annees",
      "expliquer_resultat",
      "comparer_statuts",
      "chiffre_affaires_pour_net_vise",
      "optimiser_remuneration",
      "regles_de_l_annee",
      "proposer_flux",
      "proposer_acteur",
      "proposer_relation",
      "proposer_modification",
      "proposer_suppression",
      "proposer_reglages_comparateur",
      "rafraichir_proposition",
      "appliquer_proposition"
    ])
  })

  it("décrit chaque outil en français, avec un titre, et dit lesquels ne modifient rien", () => {
    for (const outil of catalogueDesOutils()) {
      expect(outil.nom).toMatch(/^[a-z_]{1,64}$/)
      expect(outil.titre.length).toBeGreaterThan(5)
      expect(outil.description.length).toBeGreaterThan(150)
      expect(outil.description).toMatch(/[éèàêç]/)
      expect(outil.description).not.toMatch(/\b(the|returns|this tool)\b/i)
    }
    expect(catalogueDesOutils().filter(o => o.lecture).map(o => o.nom)).toHaveLength(9)
    expect(catalogueDesOutils().filter(o => !o.lecture).every(o => o.nom.startsWith("proposer_") || o.nom === "rafraichir_proposition" || o.nom === "appliquer_proposition")).toBe(true)
  })

  it("génère depuis Zod des schémas JSON d'objets, sérialisables, de taille raisonnable", () => {
    const catalogue = catalogueDesOutils()
    for (const outil of catalogue) {
      expect(outil.inputSchema).toMatchObject({ type: "object", additionalProperties: false })
      expect(outil).not.toHaveProperty("outputSchema")
      expect(outil.inputSchema).not.toHaveProperty("$schema")
      expect(JSON.parse(JSON.stringify(outil.inputSchema))).toEqual(outil.inputSchema)
    }
    // Le catalogue entier est envoyé au modèle à chaque échange : il doit rester léger (55 Ko avec les schémas de
    // sortie, 31 Ko sans eux ; 30,1 Ko à la 0.14.0 après un resserrement ; 29,7 Ko le 28 novembre 2026 sans les bornes
    // internes, environ 1 300 caractères de marge : toute description allongée doit être compensée, voir l'ADR 010).
    // Relevé à 31 500 le 1er décembre 2026 pour le bien loué (ADR 024) : ses quatre types de flux reviennent dans les
    // schémas de quatre outils ; les explications des types ont été raccourcies d'autant qu'on pouvait.
    expect(JSON.stringify(catalogue.map(({ nom, description, inputSchema }) => ({ nom, description, inputSchema }))).length).toBeLessThan(31_500)
  })

  it("ne publie pas les bornes internes, que Zod vérifie toujours à l'exécution", () => {
    const publie = JSON.stringify(catalogueDesOutils().map(o => o.inputSchema))
    expect(publie).not.toContain('"minLength"')
    expect(publie).not.toContain('"maxLength":120')
    expect(publie).not.toContain('"maxLength":64')
    expect(publie).not.toContain('"minimum":1900')
    expect(publie).not.toContain('"maximum":2200')
    // Les longueurs d'un libellé et d'un nom restent publiées : le modèle les écrit d'après un document.
    expect(publie).toContain('"maxLength":80')
    expect(publie).toContain('"maxLength":60')

    const supprimer = OUTILS.find(o => o.nom === "proposer_suppression")!.parametres
    const annee = (valeur: number) => supprimer.safeParse({ suppressions: [{ cible: "annee", annee: valeur }] }).success
    expect(annee(2026)).toBe(true)
    expect(annee(1899)).toBe(false)
    expect(annee(2201)).toBe(false)
    const acteur = (acteurId: string) => supprimer.safeParse({ suppressions: [{ cible: "acteur", acteurId }] }).success
    expect(acteur("person-1")).toBe(true)
    expect(acteur("")).toBe(false)
    expect(acteur("a".repeat(121))).toBe(false)
    const empreinteSession = (valeur: string) => OUTILS.find(o => o.nom === "proposer_relation")!.parametres.safeParse({ deId: "a", versId: "b", typeRelation: "Associé", suiteDe: { empreinteSession: valeur, operations: [] } }).success
    expect(empreinteSession("a".repeat(64))).toBe(true)
    expect(empreinteSession("a".repeat(65))).toBe(false)
  })

  it("garde dans les schémas compacts les contraintes que le modèle doit connaître", () => {
    const reglages = (catalogueDesOutils().find(o => o.nom === "proposer_reglages_comparateur")!.inputSchema as { properties: { reglages: { properties: { fraisFonctionnement: unknown } } } }).properties.reglages.properties.fraisFonctionnement
    expect(reglages).toMatchObject({ propertyNames: { enum: ["SASU", "EURL", "EI", "micro"] }, required: ["SASU", "EURL", "EI", "micro"], additionalProperties: { propertyNames: { enum: ["expertComptable", "banque", "logiciel", "assurance", "cfe"] }, required: ["expertComptable", "banque", "logiciel", "assurance", "cfe"] } })
    const outil = OUTILS.find(o => o.nom === "proposer_reglages_comparateur")!
    const frais = { SASU: { expertComptable: 1, banque: 1, logiciel: 1, assurance: 1, cfe: 1 } }
    expect(outil.parametres.safeParse({ activiteId: "a", reglages: { fraisFonctionnement: frais } }).success).toBe(false)
    const tous = Object.fromEntries(["SASU", "EURL", "EI", "micro"].map(statut => [statut, frais.SASU]))
    expect(outil.parametres.safeParse({ activiteId: "a", reglages: { fraisFonctionnement: tous } }).success).toBe(true)
  })

  it("décrit les paramètres : unités, mois de 1 à 12, valeurs possibles", () => {
    const schemaDe = (nom: string) => JSON.stringify(catalogueDesOutils().find(o => o.nom === nom)!.inputSchema)
    expect(schemaDe("proposer_flux")).toContain("de 1 (janvier) à 12 (décembre)")
    expect(schemaDe("proposer_flux")).toContain('"maxItems":200')
    expect(schemaDe("proposer_flux")).toContain('"maxLength":80')
    expect(schemaDe("proposer_flux")).toContain('"maximum":10000000')
    expect(schemaDe("optimiser_remuneration")).toContain('"enum":["SASU","EURL"]')
  })

  it("explique chaque type de flux une seule fois dans proposer_flux, avec les acteurs qui le portent", () => {
    const description = catalogueDesOutils().find(o => o.nom === "proposer_flux")!.description
    for (const type of TYPES_DE_FLUX) expect(description.split(`${type} (${SENS_DES_TYPES[type]})`)).toHaveLength(2)
    expect(description).toContain("SASU, EURL : ca_services (")
    expect(description).toContain("EI : ca_services, ca_vente, deductible_expense.")
    expect(description).toContain("micro-entreprise : ca_micro_services_bnc (")
  })

  it("valide les paramètres avec les mêmes schémas que ceux publiés", () => {
    for (const outil of OUTILS) expect(outil.parametres).toBeInstanceOf(z.ZodType)
  })
})

describe("utilitaires des outils", () => {
  it("refuse les caractères de contrôle et de mise en forme, accepte les accents et les espaces insécables", () => {
    expect(texteSansControle("Loyer de l'été 2026 – n° 3")).toBe(true)
    expect(texteSansControle("1 000 €")).toBe(true)
    // Saut de ligne, tabulation, caractère nul, NEL, séparateur de ligne, inversions de sens d'écriture.
    for (const code of [0x0a, 0x09, 0x00, 0x85, 0x2028, 0x202e, 0x2066]) expect(texteSansControle(`a${String.fromCodePoint(code)}b`)).toBe(false)
  })

  it("prend quelques points régulièrement espacés d'une courbe", () => {
    expect(echantillon([1, 2, 3], 11)).toEqual([1, 2, 3])
    expect(echantillon([...Array(101).keys()], 11)).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100])
  })

  it("calcule une empreinte stable, sensible au contenu et pas à l'ordre des clés", () => {
    expect(empreinte({ a: 1, b: [1, 2] })).toBe(empreinte({ b: [1, 2], a: 1 }))
    expect(empreinte({ a: 1, b: undefined })).toBe(empreinte({ a: 1 }))
    expect(empreinte({ a: 1 })).not.toBe(empreinte({ a: 2 }))
    expect(empreinte([1, 2])).not.toBe(empreinte([2, 1]))
    expect(empreinte(null)).toMatch(/^[0-9a-f]{16}$/)
  })

  it("énumère et nomme les mois en français", () => {
    expect(enumerer([])).toBe("")
    expect(enumerer(["Président", "Gérant"], "ou")).toBe("Président ou Gérant")
    expect(libelleDesMois([3, 1])).toBe("janvier et mars")
    expect(libelleDesMois(undefined)).toBe("toute l'année")
  })
})
