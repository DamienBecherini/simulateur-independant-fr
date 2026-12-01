// src/lib/export-csv.test.ts

import { describe, expect, it } from "vitest"
import type { SimulationAnnuelle } from "@/types"
import { avecSaRaison } from "@/backend/logic/testing/colonne-de-test"
import { BOM } from "./csv"
import { nomDuFoyer } from "./export-commun"
import { csvComparaison, csvCourbeRemuneration, csvGrilleMensuelle, csvResultats, csvSyntheseDesAnnees, reglagesDuComparateur } from "./export-csv"
import { comparaisonExemple, optimisationExemple, optionsExemple, pluriannuelleExemple, rapportAvecFrais, rapportAvecReserves, rapportExemple, sessionAvecFrais, sessionExemple } from "./testing/exports-fixtures"

/** Lignes d'un CSV, sans le BOM ni la dernière fin de ligne. */
const lignes = (csv: string) => csv.slice(1).replace(/\r\n$/, "").split("\r\n")

describe("csvGrilleMensuelle", () => {
  it("écrit une ligne par acteur et par type de flux, les douze mois puis le total", () => {
    const csv = csvGrilleMensuelle(sessionExemple())

    expect(csv.startsWith("\uFEFF")).toBe(true)
    expect(csv.endsWith("\r\n")).toBe(true)
    expect(lignes(csv)).toEqual([
      "Acteur;Nature;Flux;Sens;Janvier;Février;Mars;Avril;Mai;Juin;Juillet;Août;Septembre;Octobre;Novembre;Décembre;Total",
      "Ma SASU;SASU;CA - Prestation de services;Entrée;3000,00;3000,00;3000,00;3000,00;3000,00;3000,00;3000,00;3000,00;3000,00;3000,00;3000,00;3000,00;36000,00",
      "Ma SASU;SASU;Charge déductible;Sortie;0,00;0,00;100,50;0,00;0,00;0,00;0,00;0,00;0,00;0,00;0,00;0,00;100,50"
    ])
  })

  it("protège un nom d'acteur qui contient un point-virgule", () => {
    const session = sessionExemple()
    session.entities[2] = { ...session.entities[2], name: "Martin; Fils" }
    expect(lignes(csvGrilleMensuelle(session))[1].startsWith('"Martin; Fils";SASU;')).toBe(true)
  })

  it("se limite à l'en-tête pour une grille vide", () => {
    const session: SimulationAnnuelle = { ...sessionExemple(), monthlyData: Array.from({ length: 12 }, (_, month) => ({ month, flows: [] })) }
    expect(lignes(csvGrilleMensuelle(session))).toHaveLength(1)
  })
})

describe("csvResultats", () => {
  it("écrit le bilan, les activités, les personnes et les foyers, séparés par une ligne vide", () => {
    expect(lignes(csvResultats(sessionExemple(), rapportExemple()))).toEqual([
      "Bilan;Montant",
      "Année simulée;2026",
      "Année des règles fiscales;2026",
      "Chiffre d'affaires;36000,00",
      "Charges;100,50",
      "Salaires et autres revenus des personnes;0,00",
      "Revenus avant prélèvements;35899,50",
      "Cotisations sociales des activités;8000,00",
      "Cotisations salariales;0,00",
      "Impôt sur les sociétés;1000,00",
      "Impôt sur le revenu;1500,00",
      "Prélèvements sociaux sur dividendes;0,00",
      "Total des prélèvements;10500,00",
      "Taux global de prélèvement (%);29,2",
      "Conservé dans les sociétés;400,00",
      "Non rattaché à une personne;0,00",
      "Net dans la poche (tous les foyers);24999,50",
      "",
      "Activité;Statut;Chiffre d'affaires;Charges;Cotisations sociales;Impôt sur les sociétés;Revenu versé aux personnes;Résultat conservé;Bénéficiaires;Dispositifs de l'année",
      "Ma SASU;SASU;36000,00;100,50;8000,00;1000,00;26499,50;400,00;Alice;",
      "",
      "Personne;Revenus directs;Revenus des activités;Salaires;Allocations chômage;Autres revenus;Rémunérations de dirigeant;Dividendes;Bénéfices;Cotisations salariales;Dépenses",
      "Alice;0,00;26499,50;0,00;0,00;0,00;20000,00;6499,50;0,00;0,00;0,00",
      "Bob;0,00;0,00;0,00;0,00;0,00;0,00;0,00;0,00;0,00;0,00",
      "",
      "Foyer fiscal;Parts;Revenus encaissés;Revenu imposable;Revenu fiscal de référence;Impôt sur le revenu;Prélèvements sociaux;Imposition des dividendes;Net après impôts;Revenus avant prélèvements;Total des prélèvements;Résultat conservé;Dépenses",
      "Alice, Bob;2,5;26499,50;18000,00;19500,00;1500,00;0,00;Prélèvement forfaitaire unique;24999,50;35899,50;10500,00;400,00;0,00"
    ])
  })

  it("écrit les dispositifs de l'année d'une activité dans leur colonne", () => {
    const rapport = rapportExemple()
    rapport.activities = rapport.activities.map(a => ({ ...a, dispositifs: ["ACRE : cotisations réduites de 25 %.", "Plafonds au prorata."] }))
    expect(lignes(csvResultats(sessionExemple(), rapport))).toContain("Ma SASU;SASU;36000,00;100,50;8000,00;1000,00;26499,50;400,00;Alice;ACRE : cotisations réduites de 25 %. Plafonds au prorata.")
  })

  it("ajoute les bénéfices exonérés en zone : régime, parts en pourcents, montant et plafond", () => {
    const avecZone = (exoneration: Partial<NonNullable<ReturnType<typeof rapportExemple>["activities"][number]["exonerationDeZone"]>>) => {
      const rapport = rapportExemple()
      rapport.activities = rapport.activities.map(a => ({ ...a, exonerationDeZone: { regime: "zfuTe", nom: "ZFU-TE", partExoneree: 2 / 3, partDansLaZone: 1, beneficeExonere: 50000, plafond: 50000, plafondAtteint: true, hypotheses: [], ...exoneration } }))
      return lignes(csvResultats(sessionExemple(), rapport))
    }
    const plafonnee = avecZone({})
    expect(plafonnee).toContain("Exonération d'impôt en zone;Régime;Part du bénéfice exonérée (%);Part du chiffre d'affaires dans la zone (%);Bénéfice exonéré d'impôt;Plafond de l'année;Plafond atteint")
    expect(plafonnee).toContain("Ma SASU;ZFU-TE;66,7;100;50000,00;50000,00;oui")
    // Régime sans plafond : la case reste vide.
    expect(avecZone({ regime: "qpv", nom: "QPV", partExoneree: 1, partDansLaZone: 0.6, beneficeExonere: 18000, plafond: undefined, plafondAtteint: false })).toContain("Ma SASU;QPV;100;60;18000,00;;non")
    // Rien d'exonéré : pas de tableau.
    expect(avecZone({ beneficeExonere: 0, sansExoneration: "terminee" }).join("\n")).not.toContain("Exonération d'impôt en zone;")
  })

  it("nomme l'imposition au barème, et laisse la case vide sans dividendes", () => {
    const rapport = rapportExemple()
    rapport.foyers = [{ ...rapport.foyers[0], optionDividendes: "bareme" }, { ...rapport.foyers[0], optionDividendes: null }]
    const foyers = lignes(csvResultats(sessionExemple(), rapport)).slice(-2)
    expect(foyers[0]).toContain(";Barème progressif;")
    expect(foyers[1]).toContain(";0,00;;24999,50;")
  })

  it("ajoute la part de l'impôt payée au versement libératoire et le bénéfice exonéré en zone, quand un foyer en a, après le montant qui les contient", () => {
    const rapport = rapportExemple()
    rapport.foyers = [{ ...rapport.foyers[0], versementLiberatoire: 792, beneficesExoneres: 12400 }, rapport.foyers[0]]
    const [entete, avec, sans] = lignes(csvResultats(sessionExemple(), rapport)).slice(-3)
    expect(entete).toBe("Foyer fiscal;Parts;Revenus encaissés;Revenu imposable;Revenu fiscal de référence;dont bénéfice exonéré en zone;Impôt sur le revenu;dont versement libératoire;Prélèvements sociaux;Imposition des dividendes;Net après impôts;Revenus avant prélèvements;Total des prélèvements;Résultat conservé;Dépenses")
    expect(avec).toContain(";19500,00;12400,00;1500,00;792,00;0,00;")
    // Le foyer qui n'en a pas y lit 0.
    expect(sans).toContain(";19500,00;0,00;1500,00;0,00;0,00;")
  })
})

describe("csvResultats avec des frais au barème kilométrique et le versement libératoire", () => {
  it("ajoute le versement libératoire, les déplacements professionnels et les frais réels, voiture par voiture", () => {
    const fin = lignes(csvResultats(sessionAvecFrais(), rapportAvecFrais())).slice(-14)
    expect(fin).toEqual([
      "",
      "Versement libératoire;Année du revenu fiscal de référence;Revenu fiscal de référence retenu;Origine;Parts;Seuil;Issue",
      "Atelier;2024;25000,00;saisi dans la fiche;1;28797,00;sous le seuil, versement libératoire appliqué",
      "",
      "Déplacements professionnels;Statut;Kilomètres;Montant au barème;Déductible",
      "Ma SASU;SASU;5000;3180,00;oui",
      "Atelier;Micro-entreprise;1000;606,00;non",
      "",
      "Frais professionnels;Revenus imposés comme des salaires;Déduction de 10\u00A0%;Frais réels;Retenue;Montant déduit;Trajets domicile-travail;Distance retenue (km);Frais de trajet;Autres frais",
      "Alice;20000,00;2000,00;4880,00;Frais réels;4880,00;2;7300;4380,00;500,00",
      "",
      "Voiture des trajets;Puissance;Distance retenue (km);Montant au barème",
      "Alice;5 CV;4800;2880,00",
      "Alice;3 CV et moins, électrique;2500;1500,00"
    ])
  })

  it("écrit un revenu fiscal de référence inconnu en case vide, et la déduction de 10 % quand elle l'emporte", () => {
    const rapport = rapportAvecFrais()
    rapport.activities = rapport.activities.map(a => (a.versementLiberatoire ? { ...a, versementLiberatoire: { ...a.versementLiberatoire, rfrN2: null, origineRfr: null, eligible: null, applique: false } } : a))
    rapport.persons = rapport.persons.map(p => (p.fraisProfessionnels ? { ...p, fraisProfessionnels: { ...p.fraisProfessionnels, retenue: "forfait", deduction: 2000 } } : p))
    const csv = lignes(csvResultats(sessionAvecFrais(), rapport))
    expect(csv).toContain("Atelier;2024;;inconnu;1;28797,00;revenu fiscal de référence inconnu")
    expect(csv).toContain("Alice;20000,00;2000,00;4880,00;Déduction de 10\u00A0%;2000,00;2;7300;4380,00;500,00")
  })

  it("nomme la déduction au taux du résultat, tiré des règles de son année", () => {
    const rapport = rapportAvecFrais()
    rapport.persons = rapport.persons.map(p => (p.fraisProfessionnels ? { ...p, fraisProfessionnels: { ...p.fraisProfessionnels, tauxDeductionForfaitaire: 0.12, retenue: "forfait", deduction: 2000 } } : p))
    const csv = lignes(csvResultats(sessionAvecFrais(), rapport))
    expect(csv).toContain("Frais professionnels;Revenus imposés comme des salaires;Déduction de 12\u00A0%;Frais réels;Retenue;Montant déduit;Trajets domicile-travail;Distance retenue (km);Frais de trajet;Autres frais")
    expect(csv).toContain("Alice;20000,00;2000,00;4880,00;Déduction de 12\u00A0%;2000,00;2;7300;4380,00;500,00")
  })

  it("omet ces tableaux quand la simulation n'a ni frais réels, ni déplacements, ni versement libératoire", () => {
    const csv = csvResultats(sessionExemple(), rapportExemple())
    for (const entete of ["Versement libératoire;", "Exonération d'impôt en zone;", "Déplacements professionnels;", "Frais professionnels;", "Voiture des trajets;"]) expect(csv).not.toContain(entete)
  })
})

describe("csvSyntheseDesAnnees", () => {
  it("écrit une ligne par année, l'erreur d'une année non calculée, puis le revenu fiscal de référence et les dispositifs", () => {
    expect(lignes(csvSyntheseDesAnnees(sessionExemple(), pluriannuelleExemple()))).toEqual([
      "Année;Année des règles fiscales;Net après impôts;Total des prélèvements;Revenus avant prélèvements;Cotisations sociales des activités;Impôt sur les sociétés;Impôt sur le revenu;Résultat conservé dans les sociétés;Erreur",
      "2026;2026;24999,50;10500,00;35899,50;8000,00;1000,00;1500,00;400,00;",
      "2027;2027;26000,00;10500,00;35899,50;8000,00;1000,00;1500,00;400,00;",
      "2028;;;;;;;;;Grille invalide.",
      "",
      "Année;Foyer fiscal;Revenu fiscal de référence",
      "2026;Alice, Bob;19500,00",
      "2027;Alice, Bob;21000,00",
      "",
      "Année;Activité;Dispositif",
      "2027;Ma SASU;Plafonds au prorata."
    ])
  })

  it("dit « Non calculée » sans message d'erreur, et omet les tableaux vides", () => {
    const csv = lignes(csvSyntheseDesAnnees(sessionExemple(), { annees: [{ annee: 2026, report: null, erreur: null }] }))
    expect(csv).toEqual([expect.stringMatching(/^Année;/), "2026;;;;;;;;;Non calculée"])
  })
})

describe("nomDuFoyer", () => {
  it("liste ses membres, même supprimés depuis", () => {
    expect(nomDuFoyer(sessionExemple(), { ...rapportExemple().foyers[0], personIds: ["p2", "x"] })).toBe("Bob, x")
  })
})

/**
 * Relit un CSV comme le ferait un tableur : cellules séparées par des points-virgules, entre guillemets si besoin
 * (guillemets doublés), lignes terminées par CRLF, retours à la ligne permis dans une cellule entre guillemets.
 */
function relire(csv: string): string[][] {
  const lignesLues: string[][] = []
  let ligne: string[] = []
  let cellule = ""
  let entreGuillemets = false
  const texte = csv.slice(BOM.length)
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i]
    if (entreGuillemets) {
      if (c === '"' && texte[i + 1] === '"') {
        cellule += '"'
        i++
      } else if (c === '"') entreGuillemets = false
      else cellule += c
    } else if (c === '"') entreGuillemets = true
    else if (c === ";") {
      ligne.push(cellule)
      cellule = ""
    } else if (c === "\r" && texte[i + 1] === "\n") {
      lignesLues.push([...ligne, cellule])
      ligne = []
      cellule = ""
      i++
    } else cellule += c
  }
  return lignesLues
}

describe("noms saisis hostiles : séparateurs, guillemets, retours à la ligne et formules", () => {
  // Noms qu'un utilisateur peut saisir, ou trouver dans un fichier importé.
  const NOMS = {
    p1: 'Alice "la grande"\nMartin',
    p2: "+33 6 12 34 56 78",
    c1: '=HYPERLINK("http://exemple.invalid";"Cliquez")'
  }

  function sessionHostile(): SimulationAnnuelle {
    const session = sessionExemple()
    session.name = "-Famille; Martin"
    session.entities = session.entities.map(e => ({ ...e, name: NOMS[e.id as keyof typeof NOMS] }))
    return session
  }

  it("garde chaque nom dans une seule cellule de la grille, neutralisé s'il commence comme une formule", () => {
    const cellules = relire(csvGrilleMensuelle(sessionHostile()))

    expect(cellules.every(ligne => ligne.length === 17)).toBe(true)
    expect(cellules.slice(1).map(ligne => ligne[0])).toEqual([`'${NOMS.c1}`, `'${NOMS.c1}`])
  })

  it("protège de même les résultats : activités, bénéficiaires, personnes et foyers", () => {
    const rapport = rapportExemple()
    rapport.activities = rapport.activities.map(a => ({ ...a, name: NOMS.c1 }))
    rapport.persons = rapport.persons.map(p => ({ ...p, name: NOMS[p.entityId as keyof typeof NOMS] }))
    const cellules = relire(csvResultats(sessionHostile(), rapport))
    const ligneQuiCommencePar = (debut: string) => cellules.find(ligne => ligne[0] === debut)

    // Toutes les lignes d'un même tableau ont autant de cellules que son en-tête.
    expect(ligneQuiCommencePar(`'${NOMS.c1}`)).toHaveLength(10)
    expect(ligneQuiCommencePar(`'${NOMS.c1}`)?.[8]).toBe(NOMS.p1)
    expect(ligneQuiCommencePar(NOMS.p1)).toHaveLength(11)
    expect(ligneQuiCommencePar(`'${NOMS.p2}`)).toHaveLength(11)
    expect(ligneQuiCommencePar(`${NOMS.p1}, ${NOMS.p2}`)).toHaveLength(13)
  })

  it("protège les noms des frais réels, des déplacements, du versement libératoire et de la synthèse des années", () => {
    const session = sessionAvecFrais()
    session.entities = session.entities.map(e => ({ ...e, name: NOMS[e.id as keyof typeof NOMS] ?? NOMS.c1 }))
    const rapport = rapportAvecFrais()
    rapport.activities = rapport.activities.map(a => ({ ...a, name: NOMS.c1 }))
    rapport.persons = rapport.persons.map(p => ({ ...p, name: NOMS[p.entityId as keyof typeof NOMS] }))
    const cellules = relire(csvResultats(session, rapport))
    const tableauSous = (entete: string) => {
      const debut = cellules.findIndex(ligne => ligne[0] === entete)
      const fin = cellules.findIndex((ligne, i) => i > debut && ligne.length === 1 && ligne[0] === "")
      return cellules.slice(debut, fin === -1 ? undefined : fin)
    }

    for (const [entete, colonnes] of [["Versement libératoire", 7], ["Déplacements professionnels", 5], ["Frais professionnels", 10], ["Voiture des trajets", 4]] as const) {
      const tableau = tableauSous(entete)
      expect(tableau.length, entete).toBeGreaterThan(1)
      expect(tableau.every(ligne => ligne.length === colonnes), entete).toBe(true)
    }
    expect(tableauSous("Frais professionnels")[1][0]).toBe(NOMS.p1)
    expect(tableauSous("Déplacements professionnels")[1][0]).toBe(`'${NOMS.c1}`)

    const synthese = relire(csvSyntheseDesAnnees(session, pluriannuelleExemple()))
    expect(synthese.find(ligne => ligne[0] === "2026" && ligne.length === 3)).toEqual(["2026", `${NOMS.p1}, ${NOMS.p2}`, "19500,00"])
  })

  it("protège le nom de l'activité comparée", () => {
    const cellules = relire(csvComparaison(comparaisonExemple(), optionsExemple(), NOMS.c1))
    expect(cellules.find(ligne => ligne[0] === "Activité comparée")).toEqual(["Activité comparée", `'${NOMS.c1}`])
    expect(cellules.find(ligne => ligne[0].startsWith("Conservé dans"))?.[0]).toBe(`Conservé dans « ${NOMS.c1} »`)
  })
})

describe("csvComparaison", () => {
  it("écrit un statut par colonne, puis les réglages et les avertissements", () => {
    expect(lignes(csvComparaison(comparaisonExemple(), optionsExemple(), "Ma SASU"))).toEqual([
      "Indicateur;SASU;Micro-entreprise",
      "Statut actuel;oui;non",
      "Situation telle que saisie;oui;non",
      "Meilleur net;non;oui",
      "Net dans la poche;20000,00;22500,50",
      "Taux global de prélèvement (%);25;25",
      "Revenus avant prélèvements;30000,00;30000,00",
      "Frais de gestion par rapport au statut actuel;0,00;-2050,00",
      "Cotisations sociales;6000,00;6000,00",
      "Impôt sur les sociétés;0,00;0,00",
      "Impôt sur le revenu;1500,00;1500,00",
      "Prélèvements sociaux;0,00;0,00",
      "Total des prélèvements;7500,00;7500,00",
      "Conservé dans « Ma SASU »;400,00;0,00",
      "Protection sociale (étoiles sur 5);3;2",
      "Trimestres de retraite validés;4;4",
      "Écart avec votre situation telle que saisie;;2500,50",
      "Net de votre situation telle que saisie;20000,00",
      "",
      "Réglage;Valeur",
      "Activité comparée;Ma SASU",
      "Bénéfice de la société (SASU, EURL);Rémunération saisie, le reste en dividendes",
      "Rémunération nette annuelle (SASU, EURL);20000,00",
      "Épargne retraite (PER);versements du dirigeant comme dans la simulation",
      "Part des prestations en BNC en micro (%);50",
      "Frais de fonctionnement supposés (pour l'écart entre statuts), SASU;2900,00",
      "Frais de fonctionnement supposés (pour l'écart entre statuts), EURL;2900,00",
      "Frais de fonctionnement supposés (pour l'écart entre statuts), EI au réel;2050,00",
      "Frais de fonctionnement supposés (pour l'écart entre statuts), Micro-entreprise;850,00",
      "Portage salarial : conditions de la société de portage;frais de gestion de 7 % du chiffre d'affaires HT, CDI, société de 50 salariés et plus, réduction générale gardée par la société, sans mutuelle (valeurs typiques)",
      "",
      "Avertissement;Statuts concernés",
      "Comparaison indicative.;Tous",
      "Plafond dépassé.;Micro-entreprise"
    ])
  })

  it("signale une colonne du portage salarial non retenue, et pourquoi", () => {
    const result = comparaisonExemple()
    const [sasu] = result.scenarios
    result.scenarios = [...result.scenarios, avecSaRaison({ ...sasu, nonRetenue: undefined, statut: "portage", libelle: "Portage salarial", actuel: false, telleQueSaisie: false, portageNonRetenu: "sansPrestations" })]
    const csv = lignes(csvComparaison(result, optionsExemple(), "Ma SASU"))
    expect(csv[0]).toBe("Indicateur;SASU;Micro-entreprise;Portage salarial")
    expect(csv).toContain("Portage salarial non retenu;;;non retenue : aucune prestation à facturer")
  })

  it("signale les colonnes micro plus accessibles après la sortie du régime, et la CFE de l'année de création", () => {
    const result = comparaisonExemple()
    result.scenarios = result.scenarios.map(s => (s.statut === "micro" ? avecSaRaison({ ...s, nonRetenue: undefined, regimeMicroFerme: { depuis: 2028, depassements: [2026, 2027] } }) : s))
    result.noteCFE = "CFE exonérée l'année de création (2026)."
    const csv = lignes(csvComparaison(result, optionsExemple(), "Ma SASU"))
    expect(csv.slice(1, 5)).toEqual(["Statut actuel;oui;non", "Situation telle que saisie;oui;non", "Meilleur net;non;oui", "Régime plus accessible;non;oui"])
    expect(csv).toContain("CFE exonérée l'année de création (2026).;Tous")
  })

  it("signale une société non retenue pour sa rémunération, et une rémunération limitée à ce que la société peut verser", () => {
    const nonCouverte = comparaisonExemple()
    nonCouverte.scenarios = nonCouverte.scenarios.map(s => (s.statut === "SASU" ? avecSaRaison({ ...s, nonRetenue: undefined, remunerationNonCouverte: true }) : s))
    expect(lignes(csvComparaison(nonCouverte, optionsExemple(), "Ma SASU"))).toContain("Non retenue : rémunération supérieure au bénéfice;oui;non")

    const plafonnee = comparaisonExemple()
    plafonnee.scenarios = plafonnee.scenarios.map(s => (s.statut === "SASU" ? { ...s, remunerationPlafonnee: { demandee: 80000000, retenue: 38000 } } : s))
    expect(lignes(csvComparaison(plafonnee, optionsExemple(), "Ma SASU"))).toContain("Rémunération limitée à;38000,00;")

    // Sans l'un ni l'autre, ces lignes n'existent pas.
    const csv = lignes(csvComparaison(comparaisonExemple(), optionsExemple(), "Ma SASU")).join("\n")
    expect(csv).not.toContain("Rémunération limitée à")
    expect(csv).not.toContain("rémunération supérieure au bénéfice")
  })

  it("déduit la perte restée dans la société : une ligne le montre, et les écarts en tiennent compte", () => {
    const result = comparaisonExemple()
    const reference = result.scenarios.find(s => s.telleQueSaisie)!.netApresImpots
    result.scenarios = result.scenarios.map(s => (s.statut === "micro" ? s : { ...s, perteConservee: 5000 }))
    result.situationSaisie = { statut: "SASU", libelle: "SASU", netApresImpots: reference, perteConservee: 5000 }
    const csv = lignes(csvComparaison(result, optionsExemple(), "Ma SASU"))
    const micro = result.scenarios.find(s => s.statut === "micro")!.netApresImpots
    expect(csv.find(ligne => ligne.startsWith("Net, perte restée dans l'activité déduite;"))).toBe(`Net, perte restée dans l'activité déduite;${(reference - 5000).toFixed(2).replace(".", ",")};${micro.toFixed(2).replace(".", ",")}`)
    // L'écart de la micro se mesure à la situation saisie une fois sa perte déduite : 5 000 € de plus qu'entre les deux nets.
    // La situation saisie n'a pas d'écart avec elle-même : la case est vide, comme le tiret du rapport Markdown.
    expect(csv.find(ligne => ligne.startsWith("Écart avec votre situation telle que saisie;"))).toBe(`Écart avec votre situation telle que saisie;;${(micro - reference + 5000).toFixed(2).replace(".", ",")}`)
    expect(csv).toContain("Perte restée dans l'activité, déduite pour comparer;5000,00")
    // La perte de chaque colonne, que l'écran écrit sous son net.
    expect(csv).toContain("Perte restée dans l'activité;5000,00;0,00")
    // Sans perte, pas de ligne.
    expect(lignes(csvComparaison(comparaisonExemple(), optionsExemple(), "Ma SASU")).join("\n")).not.toContain("perte restée dans l'activité déduite")
  })

  it("dit le bénéfice que la situation saisie garde dans l'activité, non compté dans le net", () => {
    const result = comparaisonExemple()
    result.situationSaisie = { statut: "SASU", libelle: "SASU", netApresImpots: 40000, beneficeGarde: 12000 }
    expect(lignes(csvComparaison(result, optionsExemple(), "Ma SASU"))).toContain("Bénéfice gardé dans l'activité, non compté dans le net;12000,00")
    expect(lignes(csvComparaison(comparaisonExemple(), optionsExemple(), "Ma SASU")).join("\n")).not.toContain("Bénéfice gardé dans l'activité")
  })

  it("signale une colonne micro non retenue, plafond dépassé", () => {
    const result = comparaisonExemple()
    result.scenarios = result.scenarios.map(s => (s.statut === "micro" ? avecSaRaison({ ...s, nonRetenue: undefined, horsPlafond: true }) : s))
    expect(lignes(csvComparaison(result, optionsExemple(), "Ma SASU"))).toContain("Non retenue : plafond dépassé;non;oui")
  })

  it("signale la SASU d'une profession en société d'exercice libéral, et rien sans elle", () => {
    const result = comparaisonExemple()
    expect(lignes(csvComparaison(result, optionsExemple(), "Ma SASU")).join("\n")).not.toContain("société d'exercice libéral")
    result.scenarios = result.scenarios.map(s => (s.statut === "SASU" ? { ...s, nonRetenue: "societeExerciceLiberal" as const } : s))
    expect(lignes(csvComparaison(result, optionsExemple(), "Ma SASU"))).toContain("Non retenue : société d'exercice libéral;oui;non")
  })

  it("explique un meilleur statut qui fait moins bien que la situation saisie, comme le verdict", () => {
    const result = comparaisonExemple()
    result.sousLaSituationSaisie = { ecart: 756, raison: "trimestres", explication: "Valider 4 trimestres de retraite vous coûterait environ 756 € par rapport à votre situation telle que saisie." }
    const csv = lignes(csvComparaison(result, optionsExemple(), "Ma SASU"))
    const situation = csv.indexOf("Net de votre situation telle que saisie;20000,00")
    expect(csv[situation + 1]).toBe("Meilleur statut sous la situation telle que saisie;Valider 4 trimestres de retraite vous coûterait environ 756 € par rapport à votre situation telle que saisie.")
  })

  it("laisse vides le taux sans revenus et l'écart sans situation saisie, et omet les avertissements absents", () => {
    const result = comparaisonExemple()
    result.scenarios = result.scenarios.map(s => ({ ...s, actuel: false, telleQueSaisie: false, warnings: [], revenusAvantPrelevements: 0 }))
    result.situationSaisie = undefined
    result.warnings = []
    const csv = lignes(csvComparaison(result, { ...optionsExemple(), fraisFonctionnement: undefined, repartition: { mode: "grille", partDistribuee: 1 } }, "Ma SASU"))
    expect(csv).toContain("Taux global de prélèvement (%);;")
    expect(csv).toContain("Écart avec votre situation telle que saisie;;")
    expect(csv).toContain("Bénéfice de la société (SASU, EURL);Dividendes saisis dans la grille")
    expect(csv[csv.length - 2]).toBe("Part des prestations en BNC en micro (%);50")
    expect(csv[csv.length - 1]).toMatch(/^Portage salarial : conditions de la société de portage;frais de gestion de 7 %/)
  })
})

describe("reglagesDuComparateur", () => {
  it("donne la part distribuée d'une répartition personnalisée, et aucune rémunération chiffrée quand tout part en rémunération", () => {
    const personnalisee = reglagesDuComparateur({ ...optionsExemple(), repartition: { mode: "personnalisee", partDistribuee: 0.35 } }, "X")
    expect(personnalisee).toContainEqual(["Bénéfice de la société (SASU, EURL)", "Répartition personnalisée"])
    expect(personnalisee).toContainEqual(["Part du bénéfice distribuable versée en dividendes (%)", 35])
    const remuneration = reglagesDuComparateur({ ...optionsExemple(), repartition: { mode: "remuneration", partDistribuee: 1 } }, "X")
    expect(remuneration).toContainEqual(["Rémunération nette annuelle (SASU, EURL)", "la plus haute possible"])
    expect(remuneration.map(([libelle]) => libelle)).not.toContain("Part du bénéfice distribuable versée en dividendes (%)")
  })

  it("au meilleur net, donne la rémunération retenue dans chaque colonne de société, et si 4 trimestres sont exigés", () => {
    const optimale = (remunerationNette: number) => ({ remunerationOptimale: { remunerationNette, avecRetraite: true, retraiteHorsDAtteinte: false } })
    const [sasu, micro] = comparaisonExemple().scenarios
    const scenarios = [{ ...sasu, ...optimale(12300) }, { ...sasu, statut: "EURL" as const, libelle: "EURL", ...optimale(25700) }, micro]
    const reglages = reglagesDuComparateur({ ...optionsExemple(), repartition: { mode: "meilleurNet", partDistribuee: 1, avecRetraite: true } }, "X", scenarios)

    expect(reglages).toContainEqual(["Bénéfice de la société (SASU, EURL)", "Au meilleur net"])
    expect(reglages).toContainEqual(["Rémunération nette annuelle (SASU, EURL)", "au meilleur net de chaque statut"])
    expect(reglages).toContainEqual(["4 trimestres de retraite exigés", "oui"])
    expect(reglages).toContainEqual(["Rémunération nette annuelle retenue, SASU", { montant: 12300 }])
    expect(reglages).toContainEqual(["Rémunération nette annuelle retenue, EURL", { montant: 25700 }])
    expect(reglages.map(([libelle]) => libelle)).not.toContain("Rémunération nette annuelle retenue, Micro-entreprise")
    expect(reglagesDuComparateur({ ...optionsExemple(), repartition: { mode: "meilleurNet", partDistribuee: 1 } }, "X")).toContainEqual(["4 trimestres de retraite exigés", "non"])
    // Un choix propre à une colonne : la ligne dit laquelle.
    expect(reglagesDuComparateur({ ...optionsExemple(), repartition: { mode: "meilleurNet", partDistribuee: 1, avecRetraite: true, retraiteEn: { EURL: false } } }, "X")).toContainEqual(["4 trimestres de retraite exigés", "en SASU seulement"])
  })

  it("au meilleur net, donne le net perdu avec 4 trimestres de retraite dans les colonnes où ils coûtent", () => {
    const [sasu, micro] = comparaisonExemple().scenarios
    const scenarios = [{ ...sasu, remunerationOptimale: { remunerationNette: 5800, avecRetraite: false, retraiteHorsDAtteinte: false, coutDesQuatreTrimestres: 1234 } }, { ...sasu, statut: "EURL" as const, libelle: "EURL", remunerationOptimale: { remunerationNette: 9000, avecRetraite: false, retraiteHorsDAtteinte: false } }, micro]
    const reglages = reglagesDuComparateur({ ...optionsExemple(), repartition: { mode: "meilleurNet", partDistribuee: 1, avecRetraite: false } }, "X", scenarios)

    expect(reglages).toContainEqual(["Net en moins avec 4 trimestres de retraite, SASU", { montant: 1234 }])
    expect(reglages.map(([libelle]) => libelle)).not.toContain("Net en moins avec 4 trimestres de retraite, EURL")
  })

  it("omet les frais quand le comparateur n'en ajoute pas", () => {
    expect(reglagesDuComparateur({ ...optionsExemple(), fraisFonctionnement: undefined }, "X")).toHaveLength(6)
  })
})

describe("csvCourbeRemuneration", () => {
  it("écrit tous les points et signale la meilleure rémunération", () => {
    expect(lignes(csvCourbeRemuneration(optimisationExemple()))).toEqual([
      "Statut;Rémunération nette;Dividendes;Net du foyer;Cotisations sociales;Impôt sur les sociétés;Impôt sur le revenu;Prélèvements sociaux;Trimestres de retraite;Repère",
      "SASU;0,00;10000,00;9000,00;0,00;500,00;300,00;100,00;0;",
      "SASU;5000,00;5000,00;9500,00;4000,00;500,00;300,00;100,00;4;Meilleur net, 4 trimestres validés",
      "SASU;10000,00;0,00;9200,00;8000,00;500,00;300,00;100,00;4;"
    ])
  })

  it("distingue le meilleur net du meilleur net avec 4 trimestres", () => {
    const optimisation = optimisationExemple()
    optimisation.meilleur = optimisation.points[0]
    optimisation.meilleurAvecRetraite = optimisation.points[2]
    const reperes = lignes(csvCourbeRemuneration(optimisation)).slice(1).map(l => l.split(";").pop())
    expect(reperes).toEqual(["Meilleur net", "", "Meilleur net avec 4 trimestres"])
  })

  it("se limite à l'en-tête sans point", () => {
    expect(lignes(csvCourbeRemuneration({ ...optimisationExemple(), points: [], meilleur: null, meilleurAvecRetraite: null }))).toHaveLength(1)
  })
})

describe("réserves des sociétés", () => {
  it("ajoutent un tableau aux résultats de l'année", () => {
    const fin = lignes(csvResultats(sessionExemple(), rapportAvecReserves())).slice(-2)

    expect(fin).toEqual(["Réserves de la société;Ajouté aux réserves;Dont réserve légale;Dividendes pris sur les réserves;Déficit de l'année;Déficit antérieur déduit avant l'IS;Réserves au 31 décembre;Réserve légale au 31 décembre", "Ma SASU;400,00;20,00;0,00;0,00;0,00;1380,00;100,00"])
  })

  it("et une ligne par année et par société à la synthèse des années", () => {
    const simulation = { annees: [{ annee: 2026, report: rapportAvecReserves(), erreur: null }, { annee: 2027, report: { ...rapportAvecReserves(), annee: 2027 }, erreur: null }] }
    const csv = lignes(csvSyntheseDesAnnees(sessionExemple(), simulation))

    expect(csv).toEqual(expect.arrayContaining(["Année;Société;Réserves au 31 décembre;Réserve légale au 31 décembre", "2026;Ma SASU;1380,00;100,00", "2027;Ma SASU;1380,00;100,00"]))
  })
})

describe("pensions", () => {
  it("ajoutent un tableau aux résultats de l'année : pensions, abattement et ce qui le fixe", () => {
    const report = rapportExemple()
    const [premiere, ...autres] = report.persons
    report.persons = [{ ...premiere, detail: { ...premiere.detail, pensionsDeRetraite: 3000 }, abattementPensions: { pensions: 3000, montant: 454, retenu: "minimum", titulaires: 1, taux: 0.1, minimum: 454, plafond: 4439 } }, ...autres]
    const fin = lignes(csvResultats(sessionExemple(), report)).slice(-2)

    expect(fin).toEqual(["Pensions;Pensions de retraite;Autres pensions;Abattement de 10 % sur les pensions;Précision", `${premiere.name};3000,00;0,00;454,00;minimum de 454 € par personne`])
  })

  it("rien sans pension", () => {
    expect(csvResultats(sessionExemple(), rapportExemple())).not.toContain("Pensions;")
  })
})
