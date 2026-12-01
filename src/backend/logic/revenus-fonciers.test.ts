// src/backend/logic/revenus-fonciers.test.ts
// Revenus fonciers d'un foyer (ADR 024) : les cas calculés à la main de documentation/recherche/revenus-fonciers.md
// (§ 8), avec les règles de chaque année, puis dans le moteur : régime du foyer, option, seuil, bien partagé, bien sans
// propriétaire, encaissé, prélèvements sociaux, revenu fiscal de référence.

import { describe, expect, it } from "vitest"
import type { BienLoue, Entity, Relationship, SimulationReport } from "../../types.js"
import { enTexteBrut } from "./format.js"
import { reglesPubliees } from "./regles.js"
import { revenusFonciersDuFoyer, type PartDUnBien } from "./revenus-fonciers.js"
import { lignesDuBien, lignesFoncieresDuFoyer, origineDesPrelevementsSociaux } from "./revenus-fonciers-en-clair.js"
import { runMetaSimulation } from "./simulation-engine.js"
import { reglesDeTest } from "./testing/regles-de-test.js"
import { personne, relation, session, type Flux } from "./testing/session-de-test.js"

const REGLES_2026 = reglesPubliees(2026).revenusFonciers
const bien = (montants: Partial<PartDUnBien> = {}): PartDUnBien => ({ id: "b", loyers: 0, charges: 0, interets: 0, travauxEnergetiques: 0, optionReel: false, ...montants })

describe("règles de chaque année", () => {
  it.each([2024, 2025, 2026])("revenus %i : seuil de 15 000 €, abattement de 30 %, plafonds de 10 700 € et 21 400 €, 17,2 % de prélèvements sociaux", annee => {
    expect(reglesPubliees(annee).revenusFonciers).toMatchObject({
      microFoncier: { seuil: 15000, abattement: 0.3 },
      deficit: { plafond: 10700, plafondMajore: 21400, derniereAnneeDesTravauxEnergetiques: 2027, dureeDuReport: 10 },
      prelevementsSociaux: { taux: 0.172, csgDeductible: 0.068 }
    })
  })
})

describe("revenus fonciers d'un foyer (cas de la recherche, règles 2026)", () => {
  it("sans bien loué : rien", () => {
    expect(revenusFonciersDuFoyer([], 2026, REGLES_2026)).toBeNull()
  })

  it("cas 1 : micro-foncier, 9 600 € de loyers : 6 720 € imposables, 1 155,84 € de prélèvements sociaux", () => {
    const r = revenusFonciersDuFoyer([bien({ loyers: 9600, charges: 2400 })], 2026, REGLES_2026)!
    expect(r).toMatchObject({ regime: "micro", abattement: 2880, revenuImposable: 6720, deficitImpute: 0, resultatAuReel: 7200 })
    expect(r.prelevementsSociaux).toBeCloseTo(1155.84, 6)
    expect(r.raisonDuReel).toBeUndefined()
  })

  it("cas 2 : 18 000 € de loyers, au-delà du seuil : réel d'office, 11 000 € imposables, 1 892 € de prélèvements sociaux", () => {
    const r = revenusFonciersDuFoyer([bien({ loyers: 18000, charges: 3000, interets: 4000 })], 2026, REGLES_2026)!
    expect(r).toMatchObject({ regime: "reel", raisonDuReel: "seuil", revenuImposable: 11000, deficitImpute: 0, deficitReportable: 0 })
    expect(r.prelevementsSociaux).toBeCloseTo(1892, 6)
  })

  it("cas 3 : les intérêts d'abord sur les loyers, puis 17 000 € de déficit des travaux : 10 700 € imputés, 6 300 € reportés", () => {
    const r = revenusFonciersDuFoyer([bien({ loyers: 8000, interets: 5000, charges: 20000, optionReel: true })], 2026, REGLES_2026)!
    expect(r).toMatchObject({ regime: "reel", raisonDuReel: "option", revenuImposable: 0, deficitImpute: 10700, deficitReportable: 6300, plafondDuDeficit: 10700, prelevementsSociaux: 0 })
  })

  it("cas 4 : un déficit dû aux intérêts ne s'impute pas sur le revenu global", () => {
    const r = revenusFonciersDuFoyer([bien({ loyers: 4000, interets: 6000, charges: 2000, optionReel: true })], 2026, REGLES_2026)!
    expect(r).toMatchObject({ deficitImpute: 2000, deficitReportable: 2000 })
  })

  it("cas 6 : rénovation énergétique, 19 000 € de déficit sous le plafond relevé (10 700 + 25 000, ramenés à 21 400 €)", () => {
    const r = revenusFonciersDuFoyer([bien({ loyers: 6000, travauxEnergetiques: 25000, optionReel: true })], 2026, REGLES_2026)!
    expect(r).toMatchObject({ plafondDuDeficit: 21400, deficitImpute: 19000, deficitReportable: 0 })
  })

  it("les travaux énergétiques payés après la fin de la majoration ne relèvent plus le plafond", () => {
    const r = revenusFonciersDuFoyer([bien({ loyers: 6000, travauxEnergetiques: 25000, optionReel: true })], 2028, REGLES_2026)!
    expect(r).toMatchObject({ plafondDuDeficit: 10700, deficitImpute: 10700, deficitReportable: 8300 })
  })

  it("cas 5 : l'année suivante, 9 000 € de revenu au réel moins 6 300 € de déficit reporté : 2 700 € imposables", () => {
    const r = revenusFonciersDuFoyer([bien({ loyers: 10000, charges: 1000, optionReel: true })], 2027, REGLES_2026, { deficits: [{ annee: 2026, montant: 6300 }], csgDeductible: 0 })!
    expect(r).toMatchObject({ revenuImposable: 2700, deficitsAnterieursImputes: 6300, deficitsRestants: [] })
    expect(r.prelevementsSociaux).toBeCloseTo(2700 * 0.172, 6)
    expect(r.csgDeductibleAnneeSuivante).toBeCloseTo(2700 * 0.068, 6)
  })

  it("cas 7 : au micro-foncier, les déficits antérieurs restent imputables : 6 720 € - 2 000 € = 4 720 €", () => {
    const r = revenusFonciersDuFoyer([bien({ loyers: 9600 })], 2026, REGLES_2026, { deficits: [{ annee: 2025, montant: 2000 }], csgDeductible: 0 })!
    expect(r).toMatchObject({ regime: "micro", revenuImposable: 4720, deficitsAnterieursImputes: 2000, deficitsRestants: [] })
  })

  it("les plus anciens d'abord ; au-delà de dix ans, un déficit est perdu ; le déficit de l'année s'ajoute à ceux qui restent", () => {
    const deficits = [{ annee: 2020, montant: 3000 }, { annee: 2015, montant: 5000 }, { annee: 2018, montant: 1000 }]
    // 2015 + 10 = 2025 : perdu en 2026. Revenu de 3 500 € : 1 000 € de 2018, puis 2 500 € de 2020.
    const r = revenusFonciersDuFoyer([bien({ loyers: 5000 })], 2026, REGLES_2026, { deficits, csgDeductible: 0 })!
    expect(r).toMatchObject({ revenuImposable: 0, deficitsAnterieursImputes: 3500, deficitsRestants: [{ annee: 2020, montant: 500 }] })
    const deficitie = revenusFonciersDuFoyer([bien({ loyers: 1000, interets: 3000, optionReel: true })], 2026, REGLES_2026, { deficits: [{ annee: 2024, montant: 800 }], csgDeductible: 0 })!
    expect(deficitie.deficitsRestants).toEqual([{ annee: 2024, montant: 800 }, { annee: 2026, montant: 2000 }])
  })

  it("sans bien cette année, un foyer garde ses déficits à reporter et déduit la CSG de l'année d'avant", () => {
    const r = revenusFonciersDuFoyer([], 2027, REGLES_2026, { deficits: [{ annee: 2026, montant: 4000 }], csgDeductible: 300 })!
    expect(r).toMatchObject({ loyers: 0, revenuImposable: 0, deficitsRestants: [{ annee: 2026, montant: 4000 }], csgDeductible: 300, csgDeductibleAnneeSuivante: 0, prelevementsSociaux: 0 })
  })

  it("le seuil et l'option sont ceux du foyer : deux biens s'additionnent, l'option de l'un vaut pour l'autre", () => {
    expect(revenusFonciersDuFoyer([bien({ loyers: 9000 }), bien({ id: "b2", loyers: 7000 })], 2026, REGLES_2026)).toMatchObject({ regime: "reel", raisonDuReel: "seuil" })
    expect(revenusFonciersDuFoyer([bien({ loyers: 6000 }), bien({ id: "b2", loyers: 3000, optionReel: true })], 2026, REGLES_2026)).toMatchObject({ regime: "reel", raisonDuReel: "option", revenuImposable: 9000 })
  })
})

describe("textes des revenus fonciers", () => {
  it("la carte d'un bien au micro-foncier dit quand le réel serait plus favorable", () => {
    const foyer = revenusFonciersDuFoyer([bien({ loyers: 9600, charges: 5000 })], 2026, REGLES_2026)!
    const lignes = lignesDuBien({ entityId: "b", name: "Studio", proprietaireIds: ["p"], loyers: 9600, charges: 5000, interets: 0, travauxEnergetiques: 0, resultatAuReel: 4600, regime: "micro", warnings: [] }, [{ personIds: ["p"], revenusFonciers: foyer }])
    expect(lignes.map(l => [enTexteBrut(l.libelle), enTexteBrut(l.valeur), l.precision && enTexteBrut(l.precision)])).toEqual([
      ["Loyers", "9 600 €", "charges non comprises"],
      ["Abattement du micro-foncier (30 %)", "− 2 880 €", "représente toutes les charges"],
      ["Revenu foncier imposable", "6 720 €", undefined],
      ["Au réel, il serait de", "4 600 €", "loyers moins les charges saisies : l'option pour le réel, dans la fiche du bien, serait plus favorable"],
      ["Encaissé (loyers moins charges)", "4 600 €", undefined]
    ])
  })

  it("le foyer en déficit : imputé, à reporter, et l'obligation de louer trois ans", () => {
    const revenusFonciers = revenusFonciersDuFoyer([bien({ loyers: 8000, interets: 5000, charges: 20000, optionReel: true })], 2026, REGLES_2026)!
    const { lignes, informations } = lignesFoncieresDuFoyer({ revenusFonciers }, 2026)
    expect(lignes.map(l => [l.libelle, enTexteBrut(l.valeur)])).toEqual([
      ["Déficit foncier imputé", "− 10 700 €"],
      ["Déficits fonciers à reporter", "6 300 €"]
    ])
    expect(informations).toEqual(["Pour garder la déduction du déficit, le bien doit rester loué jusqu'au 31 décembre 2029."])
  })

  it("l'année suivante : le déficit reporté, et la CSG déductible de l'année d'avant", () => {
    const revenusFonciers = revenusFonciersDuFoyer([bien({ loyers: 10000, charges: 1000, optionReel: true })], 2027, REGLES_2026, { deficits: [{ annee: 2026, montant: 6300 }], csgDeductible: 457 })!
    const { lignes } = lignesFoncieresDuFoyer({ revenusFonciers }, 2027)
    expect(lignes.map(l => [l.libelle, enTexteBrut(l.valeur), enTexteBrut(l.precision ?? "")])).toEqual([
      ["Revenus fonciers imposables", "2 700 €", "régime réel, sur option ; après 6 300 € de déficit des années précédentes"],
      ["CSG déductible de l'année précédente", "− 457 €", "payée cette année sur les revenus fonciers de l'année d'avant, déduite du revenu global"]
    ])
  })

  it("l'origine des prélèvements sociaux : dividendes, revenus fonciers, ou les deux", () => {
    const revenusFonciers = revenusFonciersDuFoyer([bien({ loyers: 9600 })], 2026, REGLES_2026)!
    expect(origineDesPrelevementsSociaux({ prelevementsSociaux: 500 })).toBe("sur les dividendes")
    expect(enTexteBrut(origineDesPrelevementsSociaux({ prelevementsSociaux: 1156, revenusFonciers: { ...revenusFonciers, prelevementsSociaux: 1156 } })!)).toBe("17,2 % des revenus fonciers")
    expect(enTexteBrut(origineDesPrelevementsSociaux({ prelevementsSociaux: 2000, revenusFonciers: { ...revenusFonciers, prelevementsSociaux: 1156 } })!)).toBe("dont 1 156 € sur les revenus fonciers, le reste sur les dividendes")
  })
})

/*
 * Dans le moteur, avec les règles de test : barème à 0 / 10 / 30 / 40 % (seuils 10 000, 30 000, 80 000 €), déduction
 * de 10 % sur les salaires ; micro-foncier sous 15 000 €, abattement de 30 % ; déficit plafonné à 10 000 € ;
 * prélèvements sociaux de 20 % sur les revenus fonciers.
 */
const studio = (id = "studio", optionReel?: boolean): BienLoue => ({ id, type: "bien-loue", name: id, ...(optionReel ? { optionReel } : {}), avatar: { type: "icon", value: "House", color: "#4338ca" }, locked: false })
const simuler = (entities: Entity[], relationships: Relationship[] = [], flux: Flux[] = []) => runMetaSimulation(session(entities, relationships, flux), reglesDeTest)
const foyerDe = (report: SimulationReport, personId: string) => report.foyers.find(f => f.personIds.includes(personId))!

describe("revenus fonciers dans le moteur", () => {
  it("micro-foncier : 70 % des loyers au barème, 20 % de prélèvements sociaux, les loyers moins les charges encaissés", () => {
    // 40 000 € de salaire (36 000 € imposables) et 10 000 € de loyers : 7 000 € imposables, 43 000 € au barème.
    const report = simuler([personne("alice"), studio()], [relation("alice", "studio", "Propriétaire")], [["alice", "salary", 40000], ["studio", "loyers", 10000], ["studio", "charges_foncieres", 1000]])
    expect(foyerDe(report, "alice")).toMatchObject({ revenuImposableGlobal: 43000, revenuFiscalDeReference: 43000, prelevementsSociaux: 1400, revenusEncaisses: 49000, revenusFonciers: { regime: "micro", revenuImposable: 7000 } })
    expect(report.biens).toEqual([{ entityId: "studio", name: "studio", proprietaireIds: ["alice"], loyers: 10000, charges: 1000, interets: 0, travauxEnergetiques: 0, resultatAuReel: 9000, regime: "micro", warnings: [] }])
  })

  it("le déficit au réel fait baisser le revenu imposable et le revenu fiscal de référence", () => {
    // 40 000 € de salaire (36 000 €) ; 5 000 € de loyers, 12 000 € de travaux : 7 000 € de déficit imputé, 29 000 € au barème.
    const report = simuler([personne("alice"), studio("studio", true)], [relation("alice", "studio", "Propriétaire")], [["alice", "salary", 40000], ["studio", "loyers", 5000], ["studio", "charges_foncieres", 12000]])
    expect(foyerDe(report, "alice")).toMatchObject({ revenuImposableGlobal: 29000, revenuFiscalDeReference: 29000, prelevementsSociaux: 0, revenusEncaisses: 33000, revenusFonciers: { regime: "reel", deficitImpute: 7000 } })
  })

  it("un bien de deux propriétaires de foyers différents se partage à parts égales ; le régime suit chaque foyer", () => {
    const report = simuler([personne("alice"), personne("bob"), studio("studio"), studio("loft", true)], [relation("alice", "studio", "Propriétaire"), relation("studio", "bob", "Propriétaire"), relation("bob", "loft", "Propriétaire")], [["studio", "loyers", 10000], ["loft", "loyers", 2000]])
    expect(foyerDe(report, "alice").revenusFonciers).toMatchObject({ regime: "micro", loyers: 5000, revenuImposable: 3500 })
    expect(foyerDe(report, "bob").revenusFonciers).toMatchObject({ regime: "reel", raisonDuReel: "option", loyers: 7000, revenuImposable: 7000 })
    expect(report.biens?.find(b => b.entityId === "studio")).toMatchObject({ proprietaireIds: ["alice", "bob"], regime: "mixte" })
  })

  it("un bien de deux foyers au micro-foncier : sa carte est celle du micro-foncier", () => {
    const report = simuler([personne("alice"), personne("bob"), studio("studio")], [relation("alice", "studio", "Propriétaire"), relation("bob", "studio", "Propriétaire")], [["studio", "loyers", 10000]])
    const bien = report.biens![0]
    expect(bien.regime).toBe("micro")
    expect(lignesDuBien(bien, report.foyers).map(l => enTexteBrut(l.libelle))).toEqual(["Loyers", "Abattement du micro-foncier (30 %)", "Revenu foncier imposable", "Au réel, il serait de", "Encaissé (loyers moins charges)"])
  })

  it("un bien sans propriétaire n'est imposé nulle part, et le dit", () => {
    const report = simuler([personne("alice"), studio()], [], [["studio", "loyers", 10000]])
    expect(foyerDe(report, "alice").revenusFonciers).toBeUndefined()
    expect(report.biens?.[0].warnings).toEqual(["Aucun propriétaire : reliez le bien à la personne qui le possède (relation « Propriétaire »), sans quoi ses loyers ne sont imposés nulle part."])
  })

  it("un bien loué n'est pas une activité", () => {
    const report = simuler([personne("alice"), studio()], [relation("alice", "studio", "Propriétaire")], [["studio", "loyers", 10000]])
    expect(report.activities).toEqual([])
  })
})
