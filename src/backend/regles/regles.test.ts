// src/backend/regles/regles.test.ts

import { readdirSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { CAISSES_LIBERALES, PUISSANCES_FISCALES, STATUTS_JURIDIQUES } from "../../types.js"
import { reductionGenerale } from "../logic/cotisationsSalarie.js"
import { montantBaremeKilometrique } from "../logic/frais-kilometriques.js"
import { type BaremeProgressif, type CotisationRegimeGeneral, type ReglesFiscales, type ReglesLiberauxReglementes, type ReglesPortageSalarial, type TrancheCotisation } from "../logic/regles.js"
import fichier2024 from "./2024.json" with { type: "json" }
import fichier2025 from "./2025.json" with { type: "json" }
import fichier2026 from "./2026.json" with { type: "json" }
import { ANNEE_COURANTE, FICHIERS_DE_REGLES } from "./index.js"

/*
 * Garde-fous des règles par année (convention : documentation/adr/007-convention-annee-des-regles.md).
 * Le moteur les lit par reglesDeLAnnee (src/backend/logic/regles.ts) : ces tests attrapent les fautes de frappe
 * et les oublis, ils ne vérifient pas les calculs.
 */

// Vérification de type : chaque fichier respecte le schéma du moteur (champ manquant ou de mauvais type : erreur de compilation)…
const regles2024: ReglesFiscales = fichier2024
const regles2025: ReglesFiscales = fichier2025
const regles2026: ReglesFiscales = fichier2026

// … et a exactement la forme du fichier de l'année en cours, descriptions et sources comprises (champ en trop ou manquant : erreur de compilation).
type MemeForme<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
const formesIdentiques: [MemeForme<typeof fichier2024, typeof fichier2026>, MemeForme<typeof fichier2025, typeof fichier2026>] = [true, true]

/** Les années connues, dans l'ordre chronologique, avec leur fichier brut (pour parcourir descriptions et sources). */
const annees = [
  { annee: 2024, regles: regles2024, brut: fichier2024 as unknown },
  { annee: 2025, regles: regles2025, brut: fichier2025 as unknown },
  { annee: 2026, regles: regles2026, brut: fichier2026 as unknown }
]

/** Les paires d'années consécutives : l'année précédente et la suivante. */
const consecutives = annees.slice(1).map((apres, i) => ({ avant: annees[i], apres }))

/** Toutes les feuilles d'un objet JSON, avec leur chemin (`IR.bareme.0.taux`). */
function feuilles(valeur: unknown, chemin = ""): [string, unknown][] {
  if (valeur === null || typeof valeur !== "object") return [[chemin, valeur]]
  return Object.entries(valeur).flatMap(([cle, enfant]) => feuilles(enfant, chemin ? `${chemin}.${cle}` : cle))
}

/**
 * Tous les taux du fichier, c'est-à-dire des fractions entre 0 et 1, avec leur nom. Dans le bloc du régime général,
 * ne sont pas des taux : le plafond de la sécurité sociale et le SMIC annuel (des montants), les limites de tranche
 * `jusquA` (des multiples du plafond), l'exposant `puissance` et le seuil `plafondEnSmic` de la réduction générale
 * (1,75 et 3 en 2026). Le reste en est : parts de chaque tranche, part du brut retenue pour la CSG, taux de CSG et de
 * CRDS, bornes Tmin et Tdelta du coefficient de réduction.
 */
function taux(r: ReglesFiscales): [string, number][] {
  const rg = r.regimeGeneral
  const tns = r.TNS
  const micro = r.microEntreprise
  const parTranches = (nom: string, tranches: TrancheCotisation[]) => tranches.map(({ taux }, i): [string, number] => [`${nom}.${i}`, taux])
  const progressif = (nom: string, { points, tauxAuDela }: BaremeProgressif) => [...points.map(({ taux }, i): [string, number] => [`${nom}.${i}`, taux]), [`${nom}.auDela`, tauxAuDela] as [string, number]]
  const parActivite = (nom: string, t: { venteBic: number; servicesBic: number; servicesBnc: number }): [string, number][] => [
    [`${nom}.venteBic`, t.venteBic],
    [`${nom}.servicesBic`, t.servicesBic],
    [`${nom}.servicesBnc`, t.servicesBnc]
  ]
  return [
    ...r.IR.bareme.map(({ taux }, i): [string, number] => [`IR.bareme.${i}`, taux]),
    ["IR.decote.taux", r.IR.decote.taux],
    ["IR.abattementSalaires.taux", r.IR.abattementSalaires.taux],
    ["IR.epargneRetraite.partDesRevenus", r.IR.epargneRetraite.partDesRevenus],
    ["IR.epargneRetraite.minimumPartDuPlafond", r.IR.epargneRetraite.minimumPartDuPlafond],
    ["IR.epargneRetraite.deductionDuRevenuProfessionnel.partDuRevenu", r.IR.epargneRetraite.deductionDuRevenuProfessionnel.partDuRevenu],
    ["IR.epargneRetraite.deductionDuRevenuProfessionnel.partAuDelaDUnPlafond", r.IR.epargneRetraite.deductionDuRevenuProfessionnel.partAuDelaDUnPlafond],
    ["IR.epargneRetraite.deductionDuRevenuProfessionnel.minimumPartDuPlafond", r.IR.epargneRetraite.deductionDuRevenuProfessionnel.minimumPartDuPlafond],
    ["baremeKilometrique.majorationElectrique", r.baremeKilometrique.majorationElectrique],
    ...Object.entries(r.baremeKilometrique.voitures).flatMap(([cv, tranches]) => tranches.map(({ taux }, i): [string, number] => [`baremeKilometrique.voitures.${cv}.${i}`, taux])),
    ["IS.tauxReduit", r.IS.tauxReduit],
    ["IS.tauxNormal", r.IS.tauxNormal],
    ["dividendes.tauxIrForfaitaire", r.dividendes.tauxIrForfaitaire],
    ["dividendes.prelevementsSociaux", r.dividendes.prelevementsSociaux],
    ["dividendes.abattementBareme", r.dividendes.abattementBareme],
    ["dividendes.csgDeductible", r.dividendes.csgDeductible],
    ...Object.entries(rg.cotisations).flatMap(([nom, { salariale, patronale }]) => [
      ...parTranches(`regimeGeneral.cotisations.${nom}.salariale`, salariale),
      ...parTranches(`regimeGeneral.cotisations.${nom}.patronale`, patronale)
    ]),
    ...parTranches("regimeGeneral.csgCrds.assiette", rg.csgCrds.assiette),
    ["regimeGeneral.csgCrds.csgDeductible", rg.csgCrds.csgDeductible],
    ["regimeGeneral.csgCrds.csgNonDeductible", rg.csgCrds.csgNonDeductible],
    ["regimeGeneral.csgCrds.crds", rg.csgCrds.crds],
    ["regimeGeneral.reductionGenerale.tMin", rg.reductionGenerale.tMin],
    ["regimeGeneral.reductionGenerale.tDelta", rg.reductionGenerale.tDelta],
    ["TNS.abattement.taux", tns.abattement.taux],
    ...progressif("TNS.maladieMaternite", tns.maladieMaternite),
    ...progressif("TNS.allocationsFamiliales", tns.allocationsFamiliales),
    ...parTranches("TNS.indemnitesJournalieres", tns.indemnitesJournalieres.tranches),
    ...parTranches("TNS.retraiteDeBase", tns.retraiteDeBase.tranches),
    ...parTranches("TNS.retraiteComplementaire", tns.retraiteComplementaire.tranches),
    ...parTranches("TNS.invaliditeDeces", tns.invaliditeDeces.tranches),
    ["TNS.csgCrds.csgDeductible", tns.csgCrds.csgDeductible],
    ["TNS.csgCrds.csgNonDeductible", tns.csgCrds.csgNonDeductible],
    ["TNS.csgCrds.crds", tns.csgCrds.crds],
    ["TNS.formationProfessionnelle.tauxSurPlafond", tns.formationProfessionnelle.tauxSurPlafond],
    ...tauxDesLiberaux(r.liberauxReglementes),
    ...tauxDuPortage(r.portageSalarial),
    ["protectionSociale.tauxRetraiteDeBase", r.protectionSociale.tauxRetraiteDeBase],
    ...parActivite("protectionSociale.partRetraiteDeBaseMicro", r.protectionSociale.partRetraiteDeBaseMicro),
    ["EURL.seuilDividendesPartDuCapital", r.EURL.seuilDividendesPartDuCapital],
    ["IS.reportEnAvantDesDeficits.partAuDela", r.IS.reportEnAvantDesDeficits.partAuDela],
    ["reserveLegale.partDuBenefice", r.reserveLegale.partDuBenefice],
    ["reserveLegale.plafondPartDuCapital", r.reserveLegale.plafondPartDuCapital],
    ...parActivite("microEntreprise.cotisations", micro.cotisations),
    ["microEntreprise.reductionACRE", micro.reductionACRE],
    ...micro.ACRE.reductionsParDateDeCreation.map(({ reduction }, i): [string, number] => [`microEntreprise.ACRE.reductionsParDateDeCreation.${i}`, reduction]),
    ["CFE.partDueAnneeDeCreation", r.CFE.partDueAnneeDeCreation],
    ["CFE.partDueAnneeSuivante", r.CFE.partDueAnneeSuivante],
    ...r.exonerationsDeZone.regimes.flatMap(regime => regime.partsExonereesEnsuite.map((part, i): [string, number] => [`exonerationsDeZone.${regime.id}.partsExonereesEnsuite.${i}`, part])),
    ...parActivite("microEntreprise.abattement", micro.abattement),
    ...parActivite("microEntreprise.versementLiberatoire.taux", micro.versementLiberatoire.taux)
  ]
}

/** Les taux du portage salarial, avec leur nom (« portage.selonLEffectif.50EtPlus.fnal.patronale.0 »). */
function tauxDuPortage(p: ReglesPortageSalarial): [string, number][] {
  const cotisation = (nom: string, { salariale, patronale }: CotisationRegimeGeneral) => [...salariale.map(({ taux }, i): [string, number] => [`portage.${nom}.salariale.${i}`, taux]), ...patronale.map(({ taux }, i): [string, number] => [`portage.${nom}.patronale.${i}`, taux])]
  return [
    ["portage.indemniteApportDAffaires", p.indemniteApportDAffaires.taux],
    ["portage.reserveFinanciere", p.reserveFinanciere.taux],
    ...cotisation("apec", p.cotisationsDuCadre.apec),
    ...cotisation("prevoyanceCadres", p.cotisationsDuCadre.prevoyanceCadres),
    ...Object.entries(p.selonLEffectif).flatMap(([effectif, e]): [string, number][] => [
      ...cotisation(`selonLEffectif.${effectif}.fnal`, e.fnal),
      ...cotisation(`selonLEffectif.${effectif}.formationProfessionnelle`, e.formationProfessionnelle),
      ...cotisation(`selonLEffectif.${effectif}.formationConventionnelle`, e.formationConventionnelle),
      ...cotisation(`selonLEffectif.${effectif}.effortConstruction`, e.effortConstruction),
      [`portage.selonLEffectif.${effectif}.tDeltaReductionGenerale`, e.tDeltaReductionGenerale]
    ])
  ]
}

/** Les taux des professions libérales réglementées, avec leur nom (« liberaux.CIPAV.invaliditeDeces.taux »). */
function tauxDesLiberaux(l: ReglesLiberauxReglementes): [string, number][] {
  const parTranches = (nom: string, tranches: TrancheCotisation[]) => tranches.map(({ taux }, i): [string, number] => [`liberaux.${nom}.${i}`, taux])
  const { CIPAV: cipav, CARPIMKO: carpimko, commun } = l
  return [
    ...commun.maladieMaternite.points.map(({ taux }, i): [string, number] => [`liberaux.commun.maladieMaternite.${i}`, taux]),
    ["liberaux.commun.maladieMaternite.auDela", commun.maladieMaternite.tauxAuDela],
    ...parTranches("commun.indemnitesJournalieres", commun.indemnitesJournalieres.tranches),
    ...parTranches("commun.retraiteDeBase", commun.retraiteDeBase.tranches),
    ["liberaux.commun.curps.taux", commun.curps.taux],
    ["liberaux.commun.curps.plafondPartDuPlafond", commun.curps.plafondPartDuPlafond],
    ...parTranches("CIPAV.retraiteComplementaire", cipav.retraiteComplementaire.tranches),
    ["liberaux.CIPAV.invaliditeDeces.taux", cipav.invaliditeDeces.taux],
    ["liberaux.CIPAV.microEntreprise.cotisations", cipav.microEntreprise.cotisations],
    ["liberaux.CIPAV.microEntreprise.tauxRetraiteDeBase", cipav.microEntreprise.tauxRetraiteDeBase],
    ...Object.entries(cipav.microEntreprise.repartition).map(([nom, part]): [string, number] => [`liberaux.CIPAV.microEntreprise.repartition.${nom}`, part]),
    ["liberaux.CARPIMKO.retraiteComplementaire.taux", carpimko.retraiteComplementaire.taux],
    ["liberaux.CARPIMKO.invaliditeDeces.taux", carpimko.invaliditeDeces.taux],
    ["liberaux.CARPIMKO.asv.tauxPraticien", carpimko.asv.tauxPraticien],
    ["liberaux.CARPIMKO.asv.tauxAssuranceMaladie", carpimko.asv.tauxAssuranceMaladie],
    ["liberaux.CARPIMKO.priseEnChargeMaladie.resteALaChargeDuPraticien", carpimko.priseEnChargeMaladie.resteALaChargeDuPraticien],
    ["liberaux.CARPIMKO.priseEnChargeMaladie.majorationHorsConvention", carpimko.priseEnChargeMaladie.majorationHorsConvention]
  ]
}

/** Les limites chiffrées du barème de l'impôt sur le revenu (sans la dernière tranche, illimitée). */
const limitesIR = (r: ReglesFiscales) => r.IR.bareme.flatMap(({ trancheJusqua }) => (trancheJusqua === null ? [] : [trancheJusqua]))

/** Vérifie qu'une suite est strictement croissante. */
function expectCroissante(valeurs: number[]) {
  valeurs.slice(1).forEach((valeur, i) => expect(valeur).toBeGreaterThan(valeurs[i]))
}

describe("règles par année", () => {
  it("chaque fichier du dossier est chargé, une seule fois, et les années se suivent de la plus ancienne à la plus récente", () => {
    // Un fichier ajouté au dossier mais oublié dans index.ts ne serait jamais lu : ce test le signale.
    const anneesDesFichiers = readdirSync(new URL(".", import.meta.url)).flatMap(nom => /^(\d{4})\.json$/.exec(nom)?.slice(1) ?? []).map(Number)
    const chargees = FICHIERS_DE_REGLES.map(r => r.annee)
    expect(chargees).toEqual([...anneesDesFichiers].sort((a, b) => a - b))
    expect(chargees).toEqual(chargees.map((_, i) => chargees[0] + i))
    expect(annees.map(a => a.annee)).toEqual(chargees)
  })

  it("l'année en cours est la plus récente des années dont un fichier existe", () => {
    expect(ANNEE_COURANTE).toBe(FICHIERS_DE_REGLES.at(-1)?.annee)
  })

  it("ont exactement la même forme", () => {
    expect(formesIdentiques).toEqual([true, true])
    // Même vérification à l'exécution, indices des listes confondus.
    const cles = (brut: unknown) => [...new Set(feuilles(brut).map(([chemin]) => chemin.replace(/\.\d+(?=\.|$)/g, ".n")))].sort()
    expect(cles(fichier2024)).toEqual(cles(fichier2026))
    expect(cles(fichier2025)).toEqual(cles(fichier2026))
  })

  describe.each(annees)("$annee", ({ annee, regles, brut }) => {
    it("porte son année", () => {
      expect(regles.annee).toBe(annee)
    })

    it("a des descriptions renseignées et des sources en adresse directe", () => {
      for (const [chemin, valeur] of feuilles(brut)) {
        if (/(^|\.)(description|\w+Description)$/.test(chemin)) expect(valeur, chemin).toMatch(/\S{3,}/)
        if (/(^|\.)source$/.test(chemin)) expect(valeur, chemin).toMatch(/^https:\/\/\S+$/)
      }
    })

    it("n'a que des montants et des taux finis et positifs", () => {
      for (const [chemin, valeur] of feuilles(brut)) {
        if (typeof valeur === "number") {
          expect(Number.isFinite(valeur), chemin).toBe(true)
          expect(valeur, chemin).toBeGreaterThanOrEqual(0)
        }
      }
    })

    it("a tous ses taux entre 0 et 1", () => {
      for (const [nom, valeur] of taux(regles)) {
        expect(valeur, nom).toBeGreaterThanOrEqual(0)
        expect(valeur, nom).toBeLessThanOrEqual(1)
      }
    })

    it("a un barème d'impôt sur le revenu ordonné, dont seule la dernière tranche est illimitée", () => {
      const { bareme } = regles.IR
      expect(bareme.at(-1)?.trancheJusqua).toBeNull()
      expect(limitesIR(regles)).toHaveLength(bareme.length - 1)
      expectCroissante(limitesIR(regles))
      expectCroissante(bareme.map(({ taux }) => taux))
      expect(bareme[0].taux).toBe(0)
    })

    it("a une décote plus forte pour un couple et une déduction de 10 % bornée", () => {
      const { decote, abattementSalaires, plafonnementQuotientFamilial } = regles.IR
      expect(decote.forfaitCouple).toBeGreaterThan(decote.forfaitSeul)
      expect(abattementSalaires.maximum).toBeGreaterThan(abattementSalaires.minimum)
      expect(plafonnementQuotientFamilial.avantageMaxParDemiPart).toBeGreaterThan(0)
    })

    it("a un plafond d'épargne retraite assis sur le plafond de la sécurité sociale de l'année précédente, plus bas que celui de l'année", () => {
      const { revenusRetenusEnPlafonds, plafondSecuriteSocialeAnneePrecedente, anneesDeReport } = regles.IR.epargneRetraite
      expect(revenusRetenusEnPlafonds).toBeGreaterThanOrEqual(1)
      expect(plafondSecuriteSocialeAnneePrecedente).toBeGreaterThan(0)
      expect(plafondSecuriteSocialeAnneePrecedente).toBeLessThan(regles.regimeGeneral.plafondSecuriteSociale)
      expect(Number.isInteger(anneesDeReport)).toBe(true)
      expect(anneesDeReport).toBeGreaterThanOrEqual(1)
    })

    it("limite la déduction du bénéfice à 10 % de 8 plafonds plus 15 % de 7 plafonds, soit 1,85 plafond, et au moins 10 % d'un plafond", () => {
      const { partDuRevenu, revenuRetenuEnPlafonds, partAuDelaDUnPlafond, minimumPartDuPlafond } = regles.IR.epargneRetraite.deductionDuRevenuProfessionnel
      expect(partDuRevenu * revenuRetenuEnPlafonds + partAuDelaDUnPlafond * (revenuRetenuEnPlafonds - 1)).toBeCloseTo(1.85, 10)
      expect(minimumPartDuPlafond).toBe(0.1)
    })

    it("a un barème kilométrique des voitures de 3 à 7 CV, en trois tranches (5 000 km, 20 000 km, au-delà)", () => {
      const { voitures, majorationElectrique, domicileTravail } = regles.baremeKilometrique
      expect(Object.keys(voitures).sort()).toEqual([...PUISSANCES_FISCALES])
      for (const [cv, tranches] of Object.entries(voitures)) {
        expect(tranches.map(({ jusquA }) => jusquA), cv).toEqual([5000, 20000, null])
        tranches.forEach(({ taux }) => expect(taux, cv).toBeGreaterThan(0))
        // Seule la tranche du milieu a un forfait.
        expect(tranches.map(({ forfait }) => forfait > 0), cv).toEqual([false, true, false])
      }
      expect(majorationElectrique).toBe(0.2)
      expect(domicileTravail.distanceMaxParTrajet).toBe(40)
    })

    it("a un barème kilométrique continu aux limites des tranches, aux arrondis près", () => {
      // Les taux sont publiés au millième : à la limite L, chacun des deux taux peut s'écarter de 0,0005 €/km, et le
      // forfait d'un demi-euro ; on tolère donc 2 x 0,0005 x L + 1 € (6 € à 5 000 km, 21 € à 20 000 km).
      for (const [cv, tranches] of Object.entries(regles.baremeKilometrique.voitures)) {
        tranches.slice(0, -1).forEach((tranche, i) => {
          const limite = tranche.jusquA ?? 0
          const suivante = tranches[i + 1]
          const ecart = Math.abs(limite * tranche.taux + tranche.forfait - (limite * suivante.taux + suivante.forfait))
          expect(ecart, `${cv} CV à ${limite} km`).toBeLessThanOrEqual(2 * 0.0005 * limite + 1)
        })
      }
    })

    it("a un barème kilométrique qui croît avec la puissance fiscale", () => {
      const { voitures } = regles.baremeKilometrique
      for (const distance of [3000, 12000, 30000]) {
        expectCroissante(PUISSANCES_FISCALES.map(cv => montantBaremeKilometrique(distance, { puissanceFiscale: cv, electrique: false }, regles.baremeKilometrique)))
      }
      expect(voitures["3"][0].taux).toBeLessThan(1)
    })

    it("a des réductions de l'ACRE datées « AAAA-MM », dans l'ordre, et des sources en adresse directe", () => {
      const { reductionsParDateDeCreation, trimestresCivilsApresLeDebut } = regles.microEntreprise.ACRE
      expect(trimestresCivilsApresLeDebut).toBe(3)
      reductionsParDateDeCreation.forEach(({ aPartirDe }) => expect(aPartirDe).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/))
      expect(reductionsParDateDeCreation.map(({ aPartirDe }) => aPartirDe)).toEqual(reductionsParDateDeCreation.map(({ aPartirDe }) => aPartirDe).sort())
    })

    it("a une CFE non due l'année de création et réduite l'année suivante", () => {
      expect(regles.CFE.partDueAnneeDeCreation).toBe(0)
      expect(regles.CFE.partDueAnneeSuivante).toBe(0.5)
    })

    it("a des régimes d'exonération en zone aux fenêtres de création datées, qui se suivent sans se chevaucher (ADR 017)", () => {
      const { regimes } = regles.exonerationsDeZone
      expect(regimes.map(regime => regime.id)).toEqual(["zfuTe", "qpv"])
      for (const regime of regimes) {
        expect(regime.creationDepuis, regime.id).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/)
        expect(regime.creationJusquA, regime.id).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/)
        expect(regime.creationDepuis < regime.creationJusquA, regime.id).toBe(true)
        expect(regime.moisExonerationTotale, regime.id).toBe(60)
        // La part exonérée décroît d'une période de douze mois à la suivante.
        expectCroissante([...regime.partsExonereesEnsuite].reverse())
        expect(regime.nom, regime.id).toMatch(/\S/)
        expect(regime.source, regime.id).toMatch(/^https:\/\/(bofip\.impots\.gouv\.fr|www\.legifrance\.gouv\.fr)\//)
        regime.hypotheses.forEach(hypothese => expect(hypothese.texte, regime.id).toMatch(/\S{3,}.*\.$/))
        // L'hypothèse d'une installation après la création cite son article, et dit que le simulateur ne vérifie pas les exclusions.
        expect(regime.hypotheseDeLInstallation, regime.id).toMatch(/^Installation .*article 44 octies [AB].*Le simulateur ne le vérifie pas\.$/)
        // Un statut mal écrit ferait disparaître l'hypothèse pour tout le monde.
        regime.hypotheses.flatMap(hypothese => hypothese.statuts ?? []).forEach(statut => expect([...STATUTS_JURIDIQUES, "micro-entreprise"], regime.id).toContain(statut))
        // L'hypothèse sur les cotisations de l'entreprise individuelle ne concerne qu'elle : elle n'est montrée qu'à elle.
        // Confirmée pour la ZFU-TE (notice Urssaf 2026 des indépendants, qui cite l'article 44 octies A), elle n'en est
        // plus une ; le régime QPV la garde, faute d'un texte qui le cite.
        const attendues = regime.id === "qpv" ? [["Entreprise individuelle au réel", ["EI"]]] : []
        expect(regime.hypotheses.filter(hypothese => hypothese.statuts).map(hypothese => [hypothese.texte.split(" :")[0], hypothese.statuts]), regime.id).toEqual(attendues)
      }
      // La ZFU-TE, plafonnée, est fermée aux créations le mois où le régime QPV, sans plafond annuel, s'ouvre.
      const [zfuTe, qpv] = regimes
      expect([zfuTe.creationJusquA, qpv.creationDepuis]).toEqual(["2025-12", "2026-01"])
      expect(zfuTe.plafondAnnuel).toBe(50000)
      expect(qpv.plafondAnnuel).toBeNull()
    })

    it("a un impôt sur les sociétés au taux réduit inférieur au taux normal", () => {
      expect(regles.IS.tauxReduit).toBeLessThan(regles.IS.tauxNormal)
      expect(regles.IS.plafondTauxReduit).toBeGreaterThan(0)
    })

    it("a des barèmes de cotisation des travailleurs non salariés ordonnés", () => {
      const tns = regles.TNS
      for (const { points } of [tns.maladieMaternite, tns.allocationsFamiliales]) {
        expectCroissante(points.map(({ partDuPlafond }) => partDuPlafond))
        // Taux non décroissants : le barème de 2024 garde 6,7 % de 110 % à 5 PASS.
        points.slice(1).forEach(({ taux }, i) => expect(taux).toBeGreaterThanOrEqual(points[i].taux))
      }
      for (const { tranches } of [tns.indemnitesJournalieres, tns.retraiteDeBase, tns.retraiteComplementaire, tns.invaliditeDeces]) {
        const bornes = tranches.map(({ jusquA }) => jusquA ?? Infinity)
        expectCroissante(bornes)
        expect(bornes[0]).toBeGreaterThan(0)
      }
      expect(tns.abattement.minimumPartDuPlafond).toBeLessThan(tns.abattement.maximumPartDuPlafond)
    })

    it("a des assiettes minimales cohérentes avec le plafond de la sécurité sociale et le revenu d'un trimestre", () => {
      const { plafondSecuriteSociale, cotisationsMinimales } = regles.TNS
      // Indemnités journalières : 40 % du PASS ; invalidité-décès : 11,5 % du PASS (à l'euro près).
      expect(Math.abs(cotisationsMinimales.indemnitesJournalieres - 0.4 * plafondSecuriteSociale)).toBeLessThanOrEqual(1)
      expect(Math.abs(cotisationsMinimales.invaliditeDeces - 0.115 * plafondSecuriteSociale)).toBeLessThanOrEqual(1)
      // Retraite de base : de quoi valider au moins 3 trimestres, sans dépasser le plafond.
      expect(cotisationsMinimales.retraiteDeBase).toBeGreaterThanOrEqual(3 * regles.protectionSociale.revenuParTrimestre - 1)
      expect(cotisationsMinimales.retraiteDeBase).toBeLessThan(plafondSecuriteSociale)
    })

    it("a une liste de professions réglementées dans l'ordre de l'ADR 015, chacune avec une caisse connue et sa source", () => {
      const { liste } = regles.liberauxReglementes.professions
      const ids = liste.map(p => p.id)
      expect(new Set(ids).size).toBe(ids.length)
      expect(ids).not.toContain("non-reglementee")
      // Santé (CARPIMKO), puis CIPAV, enfin « autre profession réglementée », seule sans caisse.
      const caisses = liste.map(p => p.caisse)
      expect(caisses).toEqual([...caisses.filter(c => c === "CARPIMKO"), ...caisses.filter(c => c === "CIPAV"), null])
      expect(caisses.filter(c => c === "CARPIMKO")).toHaveLength(5)
      expect(caisses.filter(c => c === "CIPAV")).toHaveLength(21)
      for (const p of liste) {
        expect(p.caisse === null || (CAISSES_LIBERALES as readonly string[]).includes(p.caisse), p.id).toBe(true)
        expect(p.libelle, p.id).toMatch(/\S{3,}/)
        expect(p.id, p.id).toMatch(/^[a-z]+(-[a-z]+)*$/)
        // Micro-entreprise interdite aux praticiens et auxiliaires médicaux, seuls conventionnables et redevables de la CURPS.
        expect(p.microEntreprise, p.id).toBe(p.caisse !== "CARPIMKO")
        expect(p.conventionnable, p.id).toBe(p.caisse === "CARPIMKO")
        expect(p.curps, p.id).toBe(p.caisse === "CARPIMKO")
      }
    })

    it("a, pour chaque caisse calculée, son bloc de règles et au moins une profession", () => {
      // Une caisse de CAISSES_LIBERALES sans profession ne serait jamais calculée ; sans bloc, elle ne compilerait pas.
      for (const caisse of CAISSES_LIBERALES) {
        expect(regles.liberauxReglementes[caisse], caisse).toBeTypeOf("object")
        expect(regles.liberauxReglementes.professions.liste.some(p => p.caisse === caisse), caisse).toBe(true)
      }
    })

    it("a des barèmes de libéraux réglementés cohérents avec le plafond de la sécurité sociale et ceux des indépendants", () => {
      const { commun, CIPAV: cipav, CARPIMKO: carpimko } = regles.liberauxReglementes
      const pass = regles.TNS.plafondSecuriteSociale
      // Indemnités journalières : 0,30 % jusqu'à 3 PASS, au moins sur 40 % du PASS ; retraite de base : même assiette minimale.
      expect(commun.indemnitesJournalieres.tranches).toEqual([{ jusquA: 3, taux: 0.003 }])
      expect(Math.abs(commun.cotisationsMinimales.indemnitesJournalieres - 0.4 * pass)).toBeLessThanOrEqual(1)
      expect(commun.cotisationsMinimales.retraiteDeBase).toBe(regles.TNS.cotisationsMinimales.retraiteDeBase)
      // Retraite de base : 1,87 % dès le premier euro jusqu'à 5 PASS, plus la tranche 1.
      expect(commun.retraiteDeBase.tranches.map(t => t.jusquA)).toEqual([1, 5])
      expect(commun.retraiteDeBase.tranches[1].taux).toBe(0.0187)
      expect(commun.curps).toMatchObject({ taux: 0.001, plafondPartDuPlafond: 0.005 })
      // Répartition du forfait micro de la CIPAV : la somme fait 100 %.
      const parts = Object.values(cipav.microEntreprise.repartition)
      expect(parts.reduce((somme, part) => somme + part, 0)).toBeCloseTo(1, 10)
      expect(cipav.invaliditeDeces).toMatchObject({ forfait: 0, taux: 0.005, assietteMinimalePartDuPlafond: 0.37, plafondPartDuPlafond: 1.85 })
      expect(carpimko.invaliditeDeces).toMatchObject({ forfait: 1022, taux: 0 })
      const rc = carpimko.retraiteComplementaire
      expect(rc.plafond).toBeGreaterThan(Math.max(rc.seuil, rc.assietteMinimale))
      expect(carpimko.asv.forfaitAssuranceMaladie).toBeGreaterThan(carpimko.asv.forfaitPraticien)
      expect(carpimko.priseEnChargeMaladie).toMatchObject({ resteALaChargeDuPraticien: 0.001, majorationHorsConvention: 0.0325 })
    })

    it("a des cotisations du régime général par tranches ordonnées du plafond de la sécurité sociale", () => {
      const rg = regles.regimeGeneral
      expect(rg.plafondSecuriteSociale).toBe(regles.TNS.plafondSecuriteSociale)
      const listes = [...Object.values(rg.cotisations).flatMap(({ salariale, patronale }) => [salariale, patronale]), rg.csgCrds.assiette]
      for (const tranches of listes) {
        const bornes = tranches.map(({ jusquA }) => jusquA ?? Infinity)
        expectCroissante(bornes)
        if (bornes.length > 0) expect(bornes[0]).toBeGreaterThan(0)
        // Aucune assiette ne dépasse 8 plafonds (tranche 2 de l'Agirc-Arrco) sans être illimitée.
        bornes.forEach(borne => expect(borne === Infinity || borne <= 8).toBe(true))
      }
      // Chaque ligne est due par quelqu'un.
      for (const [nom, { salariale, patronale }] of Object.entries(rg.cotisations)) expect(salariale.length + patronale.length, nom).toBeGreaterThan(0)
      expect(rg.csgCrds.assiette).toEqual([{ jusquA: 4, taux: 0.9825 }, { jusquA: null, taux: 1 }])
    })

    it("réserve aux salariés l'assurance chômage, l'AGS et le dialogue social, et ne doit la CET qu'au-delà du plafond", () => {
      const { cotisations } = regles.regimeGeneral
      expect(Object.entries(cotisations).filter(([, c]) => c.salariesSeulement).map(([nom]) => nom)).toEqual(["assuranceChomage", "ags", "dialogueSocial"])
      expect(Object.entries(cotisations).filter(([, c]) => c.auDelaDuPlafondSeulement).map(([nom]) => nom)).toEqual(["contributionEquilibreTechnique"])
    })

    it("a une réduction générale cohérente avec le SMIC de l'année", () => {
      const rg = regles.regimeGeneral.reductionGenerale
      // SMIC annuel = 1 820 heures au SMIC horaire du 1er janvier, et un trimestre de retraite = 150 heures (à l'euro près).
      expect(Math.abs(rg.smicAnnuel - (regles.protectionSociale.revenuParTrimestre * 1820) / 150)).toBeLessThanOrEqual(1)
      expect(rg.plafondEnSmic).toBeGreaterThan(1)
      expect(rg.puissance).toBeGreaterThanOrEqual(1)
      expect(rg.tMin + rg.tDelta).toBeLessThan(1)
      // Maximale au SMIC (Tmin + Tdelta, arrondi à 4 décimales), nulle à partir du plafond.
      expect(reductionGenerale(rg.smicAnnuel, rg)).toBeCloseTo(rg.smicAnnuel * Math.round((rg.tMin + rg.tDelta) * 10000) / 10000, 6)
      expect(reductionGenerale(rg.plafondEnSmic * rg.smicAnnuel, rg)).toBe(0)
    })

    it("a des règles du portage salarial cohérentes avec le régime général (ADR 016)", () => {
      const { portageSalarial: portage, regimeGeneral } = regles
      const effectifs = portage.selonLEffectif
      // Moins de 50 salariés : le FNAL et le paramètre de la réduction générale sont ceux du régime général du fichier.
      expect(effectifs.moinsDe11.fnal.patronale).toEqual(regimeGeneral.cotisations.fnal.patronale)
      expect(effectifs.moinsDe11.formationProfessionnelle.patronale).toEqual(regimeGeneral.cotisations.formationProfessionnelle.patronale)
      expect([effectifs.moinsDe11.tDeltaReductionGenerale, effectifs.de11a49.tDeltaReductionGenerale]).toEqual([regimeGeneral.reductionGenerale.tDelta, regimeGeneral.reductionGenerale.tDelta])
      // 50 salariés et plus : FNAL de 0,50 % au lieu de 0,10 %, d'où 0,0040 de plus au paramètre de la réduction.
      expect(effectifs["50EtPlus"].tDeltaReductionGenerale - effectifs.moinsDe11.tDeltaReductionGenerale).toBeCloseTo(0.004, 6)
      expect([effectifs.moinsDe11.versementMobiliteDu, effectifs.de11a49.versementMobiliteDu, effectifs["50EtPlus"].versementMobiliteDu]).toEqual([false, true, true])
      expect([portage.indemniteApportDAffaires.taux, portage.reserveFinanciere.taux]).toEqual([0.05, 0.1])
      expect(portage.minimumConventionnel.expert).toBeGreaterThan(portage.minimumConventionnel.mensuel)
    })

    it("a des seuils de micro-entreprise et de TVA positifs et ordonnés", () => {
      const { plafonds, abattement } = regles.microEntreprise
      expect(plafonds.vente).toBeGreaterThan(plafonds.services)
      expect(abattement.minimum).toBeGreaterThan(0)
      for (const activite of ["services", "vente"] as const) {
        const { franchiseBase, seuilMajore } = regles.TVA[activite]
        expect(seuilMajore).toBeGreaterThan(franchiseBase)
        expect(franchiseBase).toBeLessThan(plafonds[activite])
      }
      expect(regles.TVA.vente.franchiseBase).toBeGreaterThan(regles.TVA.services.franchiseBase)
    })
  })

  describe.each(consecutives)("de $avant.annee à $apres.annee", ({ avant, apres }) => {
    const [a, b] = [avant.regles, apres.regles]

    it("fait croître le plafond de la sécurité sociale, le SMIC, le revenu d'un trimestre et les assiettes minimales", () => {
      expect(b.TNS.plafondSecuriteSociale).toBeGreaterThan(a.TNS.plafondSecuriteSociale)
      expect(b.regimeGeneral.plafondSecuriteSociale).toBeGreaterThan(a.regimeGeneral.plafondSecuriteSociale)
      expect(b.regimeGeneral.reductionGenerale.smicAnnuel).toBeGreaterThan(a.regimeGeneral.reductionGenerale.smicAnnuel)
      expect(b.protectionSociale.revenuParTrimestre).toBeGreaterThan(a.protectionSociale.revenuParTrimestre)
      expect(b.TNS.cotisationsMinimales.indemnitesJournalieres).toBeGreaterThan(a.TNS.cotisationsMinimales.indemnitesJournalieres)
      expect(b.TNS.cotisationsMinimales.invaliditeDeces).toBeGreaterThan(a.TNS.cotisationsMinimales.invaliditeDeces)
    })

    it("ne fait jamais baisser les limites du barème de l'impôt sur le revenu ni les montants associés", () => {
      // Égalité permise : l'année en cours reprend le dernier barème voté (ADR 007).
      const [limitesAvant, limitesApres] = [limitesIR(a), limitesIR(b)]
      expect(limitesApres).toHaveLength(limitesAvant.length)
      limitesApres.forEach((limite, i) => expect(limite).toBeGreaterThanOrEqual(limitesAvant[i]))
      expect(b.IR.plafonnementQuotientFamilial.avantageMaxParDemiPart).toBeGreaterThanOrEqual(a.IR.plafonnementQuotientFamilial.avantageMaxParDemiPart)
      expect(b.IR.decote.forfaitSeul).toBeGreaterThanOrEqual(a.IR.decote.forfaitSeul)
      expect(b.IR.decote.forfaitCouple).toBeGreaterThanOrEqual(a.IR.decote.forfaitCouple)
      expect(b.IR.abattementSalaires.minimum).toBeGreaterThanOrEqual(a.IR.abattementSalaires.minimum)
      expect(b.IR.abattementSalaires.maximum).toBeGreaterThanOrEqual(a.IR.abattementSalaires.maximum)
    })

    it("donne à l'épargne retraite le plafond de la sécurité sociale de l'année d'avant, et n'en raccourcit jamais le report", () => {
      expect(b.IR.epargneRetraite.plafondSecuriteSocialeAnneePrecedente).toBe(a.regimeGeneral.plafondSecuriteSociale)
      expect(b.IR.epargneRetraite.anneesDeReport).toBeGreaterThanOrEqual(a.IR.epargneRetraite.anneesDeReport)
    })

    it("fait croître le plafond de revenu fiscal de référence du versement libératoire", () => {
      expect(b.microEntreprise.versementLiberatoire.plafondRfrParPart).toBeGreaterThan(a.microEntreprise.versementLiberatoire.plafondRfrParPart)
    })

    it("ne fait jamais baisser les plafonds de la micro-entreprise", () => {
      expect(b.microEntreprise.plafonds.services).toBeGreaterThanOrEqual(a.microEntreprise.plafonds.services)
      expect(b.microEntreprise.plafonds.vente).toBeGreaterThanOrEqual(a.microEntreprise.plafonds.vente)
    })

    it("garde des taux du même ordre", () => {
      // Un écart de plus de 10 points d'une année à l'autre trahirait une faute de frappe (0,3 au lieu de 0,03…).
      // Les barèmes des travailleurs non salariés changent de structure avec la réforme de l'assiette : ils sont exclus.
      const [tauxAvant, tauxApres] = [new Map(taux(a)), taux(b)]
      for (const [nom, valeur] of tauxApres) {
        const precedent = tauxAvant.get(nom)
        if (precedent !== undefined && !nom.startsWith("TNS.")) expect(Math.abs(valeur - precedent), nom).toBeLessThanOrEqual(0.1)
      }
    })
  })

  describe("professions libérales réglementées (dossier caisses-des-liberaux.md)", () => {
    it("ont la même liste de professions chaque année : le fichier enregistre la profession, la caisse s'en déduit", () => {
      const ids = (r: ReglesFiscales) => r.liberauxReglementes.professions.liste.map(p => p.id)
      expect(ids(regles2024)).toEqual(ids(regles2026))
      expect(ids(regles2025)).toEqual(ids(regles2026))
    })

    it("soins exonérés de TVA (article 261, 4, 1° du CGI) : auxiliaires médicaux, ostéopathes, chiropracteurs, psychologues et psychothérapeutes, chaque année", () => {
      const exoneres = (r: ReglesFiscales) => r.liberauxReglementes.professions.liste.filter(p => p.soinsExoneresDeTVA).map(p => p.id)
      const attendus = ["infirmier", "masseur-kinesitherapeute", "orthophoniste", "orthoptiste", "pedicure-podologue", "osteopathe", "psychologue", "psychotherapeute", "ergotherapeute", "dieteticien", "chiropracteur", "psychomotricien"]
      for (const { regles } of annees) expect(exoneres(regles)).toEqual(attendus)
      // Toute la santé de la CARPIMKO en est ; « autre profession réglementée » n'en est pas, elle peut n'être pas de santé.
      expect(regles2026.liberauxReglementes.professions.liste.filter(p => p.caisse === "CARPIMKO").every(p => p.soinsExoneresDeTVA)).toBe(true)
      expect(fichier2026.liberauxReglementes.professions.description).toContain("BOI-TVA-DECLA-40-10-10, § 230")
    })

    it("complémentaire de la CIPAV : 9 % puis 22 % jusqu'à 3,5 PASS en 2024 ; 11 % puis 21 % jusqu'à 4 PASS en 2025 (décret) et 2026 (Urssaf)", () => {
      expect(regles2024.liberauxReglementes.CIPAV.retraiteComplementaire.tranches).toEqual([{ jusquA: 1, taux: 0.09 }, { jusquA: 3.5, taux: 0.22 }])
      for (const r of [regles2025, regles2026]) expect(r.liberauxReglementes.CIPAV.retraiteComplementaire.tranches).toEqual([{ jusquA: 1, taux: 0.11 }, { jusquA: 4, taux: 0.21 }])
      expect(fichier2025.liberauxReglementes.CIPAV.retraiteComplementaire.description).toContain("décret n° 2025-1076")
      expect(fichier2026.liberauxReglementes.CIPAV.retraiteComplementaire.description).toContain("l'Urssaf SEULE")
    })

    it("retraite de base des libéraux : 8,23 % + 1,87 % en 2024, 8,73 % + 1,87 % à la régularisation de 2025 et en 2026 ; 573 € au minimum en 2026", () => {
      expect(regles2024.liberauxReglementes.commun.retraiteDeBase.tranches[0].taux).toBe(0.101)
      expect(regles2025.liberauxReglementes.commun.retraiteDeBase.tranches[0].taux).toBe(0.106)
      const commun = regles2026.liberauxReglementes.commun
      expect(commun.retraiteDeBase.tranches[0].taux).toBe(0.106)
      expect(Math.round(commun.cotisationsMinimales.retraiteDeBase * 0.106)).toBe(573)
    })

    it("micro-entreprise de la CIPAV : retrouve les seuils de trimestre publiés (2 694 € en 2025, 2 792 € en 2026)", () => {
      const seuil = (r: ReglesFiscales) => {
        const micro = r.liberauxReglementes.CIPAV.microEntreprise
        return (r.protectionSociale.revenuParTrimestre * micro.tauxRetraiteDeBase) / (micro.cotisations * micro.repartition.retraiteDeBase)
      }
      expect(Math.round(seuil(regles2025))).toBe(2694)
      expect(Math.round(seuil(regles2026))).toBe(2792)
      expect(regles2024.liberauxReglementes.CIPAV.microEntreprise.cotisations).toBe(0.212)
      expect(regles2026.liberauxReglementes.CIPAV.microEntreprise.cotisations).toBe(0.232)
    })

    it("CARPIMKO : complémentaire forfaitaire jusqu'en 2025, proportionnelle en 2026 (2 091 € à 12 544 €) ; ASV 2024 non sourcée, reprise de 2025", () => {
      expect(regles2025.liberauxReglementes.CARPIMKO.retraiteComplementaire).toMatchObject({ forfait: 2312, taux: 0.03, seuil: 25246, plafond: 237179 })
      const rc = regles2026.liberauxReglementes.CARPIMKO.retraiteComplementaire
      expect(rc.forfait).toBe(0)
      expect(Math.round(rc.assietteMinimale * rc.taux)).toBe(2091)
      expect(Math.round(rc.plafond * rc.taux)).toBe(12544)
      expect(regles2024.liberauxReglementes.CARPIMKO.asv).toMatchObject({ forfaitPraticien: 221, forfaitAssuranceMaladie: 443 })
      expect(fichier2024.liberauxReglementes.CARPIMKO.asv.description).toContain("NON SOURCÉS")
      // CURPS 2026 : 0,10 %, au plus 240 €.
      expect(Math.round(regles2026.TNS.plafondSecuriteSociale * regles2026.liberauxReglementes.commun.curps.plafondPartDuPlafond)).toBe(240)
    })
  })

  describe("prélèvements sociaux des dividendes et contributions sur les hauts revenus (ADR 022)", () => {
    it("dividendes : 17,2 % versés en 2024 et 2025, 18,6 % depuis le 1er janvier 2026 (LFSS 2026) ; 12,8 % d'impôt forfaitaire et 6,8 points de CSG déductible chaque année", () => {
      // Les revenus du patrimoine passent à 18,6 % dès les revenus 2025, les revenus fonciers restent à 17,2 % : ces
      // catégories viendront avec leurs revenus (phase 17, points 5 et 7). Les dividendes, eux, sont prélevés à la source.
      expect(annees.map(({ regles }) => regles.dividendes.prelevementsSociaux)).toEqual([0.172, 0.172, 0.186])
      expect(annees.map(({ regles }) => regles.dividendes.csgDeductible)).toEqual([0.068, 0.068, 0.068])
      expect(annees.map(({ regles }) => regles.dividendes.tauxIrForfaitaire)).toEqual([0.128, 0.128, 0.128])
    })

    it("CEHR : le même barème de 2024 à 2026, seuils non indexés ; CDHR : à partir des revenus 2025, CEHR retenue au prorata à partir de 2026", () => {
      expect(regles2025.hautsRevenus.contributionExceptionnelle.bareme).toEqual(regles2024.hautsRevenus.contributionExceptionnelle.bareme)
      expect(regles2026.hautsRevenus.contributionExceptionnelle.bareme).toEqual(regles2024.hautsRevenus.contributionExceptionnelle.bareme)
      expect(annees.map(({ regles }) => regles.hautsRevenus.contributionDifferentielle.enVigueur)).toEqual([false, true, true])
      expect(annees.map(({ regles }) => regles.hautsRevenus.contributionDifferentielle.contributionExceptionnelleAuProrata)).toEqual([false, false, true])
    })

    it("CDHR : l'entrée progressive rejoint 20 % du revenu de référence à sa fin, pour une personne seule comme pour un couple", () => {
      for (const { regles } of annees) {
        const { tauxMinimal, seuil, decote } = regles.hautsRevenus.contributionDifferentielle
        for (const situation of ["seul", "couple"] as const) expect(decote.taux * (decote.jusquA[situation] - seuil[situation])).toBeCloseTo(tauxMinimal * decote.jusquA[situation], 6)
      }
    })
  })

  describe("barème kilométrique", () => {
    it("est le même de 2024 à 2026 : non revalorisé depuis l'arrêté du 27 mars 2023, et repris pour 2026 en attendant sa publication", () => {
      // Les valeurs seulement : descriptions et sources diffèrent d'une année à l'autre.
      const valeurs = ({ baremeKilometrique: b }: ReglesFiscales) => ({ voitures: b.voitures, majorationElectrique: b.majorationElectrique, distanceMaxParTrajet: b.domicileTravail.distanceMaxParTrajet })
      expect(valeurs(regles2025)).toEqual(valeurs(regles2024))
      expect(valeurs(regles2026)).toEqual(valeurs(regles2025))
    })

    it("retrouve la ligne des 5 CV publiée par l'administration : d x 0,636 ; d x 0,357 + 1 395 ; d x 0,427", () => {
      expect(regles2026.baremeKilometrique.voitures["5"]).toEqual([
        { jusquA: 5000, taux: 0.636, forfait: 0 },
        { jusquA: 20000, taux: 0.357, forfait: 1395 },
        { jusquA: null, taux: 0.427, forfait: 0 }
      ])
    })
  })

  describe("réduction « Fillon » de 2024 et 2025, portée par les paramètres de la réduction dégressive unique", () => {
    // C = (T / 0,6) x (1,6 x SMIC / brut - 1) : Tmin = 0, Tdelta = T, P = 1, plafond de 1,6 SMIC.
    it.each([regles2024, regles2025])("$annee : Tmin = 0, P = 1, jusqu'à 1,6 SMIC", ({ regimeGeneral }) => {
      expect(regimeGeneral.reductionGenerale).toMatchObject({ tMin: 0, tDelta: 0.3194, puissance: 1, plafondEnSmic: 1.6 })
    })

    it("retrouve l'exemple de l'Urssaf pour 2024 : 1 900 € brut par mois, SMIC de 1 766,92 €, coefficient de 0,2597", () => {
      expect(reductionGenerale(12 * 1900, regles2024.regimeGeneral.reductionGenerale)).toBeCloseTo(12 * 1900 * 0.2597, 6)
    })

    it("retrouve l'exemple de l'Urssaf pour mai 2025 : 2 000 € brut par mois, T de 0,3193, coefficient de 0,2349", () => {
      // Le fichier garde le T du 1er janvier (0,3194) ; l'exemple de l'Urssaf porte sur le T de mai à décembre.
      const tDeMai = { ...regles2025.regimeGeneral.reductionGenerale, tDelta: 0.3193 }
      expect(reductionGenerale(12 * 2000, tDeMai)).toBeCloseTo(12 * 2000 * 0.2349, 6)
    })
  })
})
