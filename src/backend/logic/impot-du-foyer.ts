// src/backend/logic/impot-du-foyer.ts
// Après les activités : résultat de chaque personne (revenus directs, revenus d'activité, déduction pour frais
// professionnels, forfaitaire ou aux frais réels), puis impôt de chaque foyer sur l'ensemble des revenus de ses membres
// (barème, dividendes au prélèvement forfaitaire ou au barème, versement libératoire, revenu fiscal de référence).

import type { AbattementPensionsResult, BienLoueResult, RevenusFonciersDuFoyer, DeductionDuRevenuProfessionnel, EpargneRetraiteDeLaPersonne, EpargneRetraiteDuFoyer, FoyerFiscalResult, FraisProfessionnelsResult, HautsRevenusDuFoyer, Person, PersonResult, RevenusPrecedentsDuFoyer } from "../../types.js"
import { calculerIR, trancheMarginale } from "./calculsIR.js"
import { hautsRevenusArrondis, hautsRevenusDuFoyer, totalDesHautsRevenus } from "./hauts-revenus.js"
import { avertissementsEpargneRetraite, deductionDuRevenuProfessionnel, epargneRetraiteDesMembres, excedentsSurLesPlafonds, plafondSaisiDeLAnnee, type MembreDuFoyer, type RevenuDeductible, type RevenuProfessionnelDeLActivite, type VersantDuFoyer } from "./epargne-retraite.js"
import type { Foyer } from "./foyers.js"
import { fraisReelsDeLaPersonne } from "./frais-kilometriques.js"
import { abattementsDesPensions } from "./pensions.js"
import { revenusFonciersArrondis, revenusFonciersDuFoyer, type PartDUnBien } from "./revenus-fonciers.js"
import type { ReglesFiscales } from "./regles.js"
import { anneeSimulee, encaisse, revenusDe, somme, total, type Contexte, type HeritageFoncier } from "./routage-des-flux.js"

/** La personne de la session qui porte cet identifiant. */
function personneDe(ctx: Contexte, personId: string): Person | undefined {
  return ctx.session.entities.find((e): e is Person => e.id === personId && e.type === "person")
}

/** Revenus saisis directement sur une personne, hors de ses activités : comptés dans son encaissé. */
const REVENUS_DIRECTS = ["salary", "are", "other_taxable_income", "pension_retraite", "autre_pension"] as const

export function resultatPersonne(ctx: Contexte, personne: Person): PersonResult {
  const revenus = revenusDe(ctx, personne.id)
  const pensionsDeRetraite = total(ctx, personne.id, "pension_retraite")
  const autresPensions = total(ctx, personne.id, "autre_pension")
  const abattement = abattementPensionsDe(ctx, personne.id)
  return {
    entityId: personne.id,
    name: personne.name,
    revenusDirects: Math.round(total(ctx, personne.id, ...REVENUS_DIRECTS)),
    revenusActivites: Math.round(encaisse(revenus)),
    detail: {
      salaires: Math.round(total(ctx, personne.id, "salary")),
      allocationsChomage: Math.round(total(ctx, personne.id, "are")),
      autresRevenus: Math.round(total(ctx, personne.id, "other_taxable_income")),
      remunerationsDirigeant: Math.round(revenus.remunerations),
      dividendes: Math.round(revenus.dividendesEncaisses),
      benefices: Math.round(revenus.beneficesEncaisses),
      ...(revenus.salairesPortes > 0 ? { salairesPortage: Math.round(revenus.salairesPortes) } : {}),
      ...(pensionsDeRetraite !== 0 ? { pensionsDeRetraite: Math.round(pensionsDeRetraite) } : {}),
      ...(autresPensions !== 0 ? { autresPensions: Math.round(autresPensions) } : {})
    },
    ...(abattement ? { abattementPensions: { ...abattement, pensions: Math.round(abattement.pensions), montant: Math.round(abattement.montant) } } : {}),
    cotisationsSalariales: Math.round(ctx.cotisationsSalariales.get(personne.id) ?? 0),
    depenses: Math.round(total(ctx, personne.id, "expense")),
    ...detailFraisProfessionnels(ctx, personne)
  }
}

/**
 * Les propriétaires d'un bien loué : les personnes reliées à lui par « Propriétaire », quel que soit le sens dans lequel
 * la relation a été créée (ADR 024).
 */
function proprietairesDuBien(ctx: Pick<Contexte, "session">, bienId: string): string[] {
  const personnes = new Set(ctx.session.entities.filter(e => e.type === "person").map(e => e.id))
  const ids = ctx.session.relationships.filter(r => r.type === "Propriétaire" && (r.toId === bienId || r.fromId === bienId)).map(r => (r.toId === bienId ? r.fromId : r.toId))
  return [...new Set(ids)].filter(id => personnes.has(id))
}

/** La part d'un foyer dans chaque bien loué de la session : à parts égales entre propriétaires (ADR 024, décision 1). */
function partsDesBiens(ctx: Contexte, foyer: Foyer): PartDUnBien[] {
  const membres = new Set([...foyer.declarantIds, ...foyer.enfantIds])
  return ctx.session.entities.flatMap(bien => {
    if (bien.type !== "bien-loue") return []
    const proprietaires = proprietairesDuBien(ctx, bien.id)
    const part = proprietaires.filter(id => membres.has(id)).length / Math.max(1, proprietaires.length)
    if (part === 0) return []
    const montant = (type: "loyers" | "charges_foncieres" | "interets_emprunt" | "travaux_energetiques") => total(ctx, bien.id, type) * part
    return [{ id: bien.id, loyers: montant("loyers"), charges: montant("charges_foncieres"), interets: montant("interets_emprunt"), travauxEnergetiques: montant("travaux_energetiques"), optionReel: bien.optionReel ?? false }]
  })
}

/**
 * Chaque bien loué de la session sur l'année (ADR 024) : ses montants entiers, ses propriétaires, et le régime de leur
 * foyer (« mixte » s'ils sont de foyers aux régimes différents). Un bien sans propriétaire n'est imposé nulle part : un
 * avertissement le dit.
 */
export function resultatsDesBiens(ctx: Contexte, foyers: readonly Foyer[]): BienLoueResult[] {
  return ctx.session.entities.flatMap(bien => {
    if (bien.type !== "bien-loue") return []
    const proprietaireIds = proprietairesDuBien(ctx, bien.id)
    const regimes = new Set(foyers.filter(f => [...f.declarantIds, ...f.enfantIds].some(id => proprietaireIds.includes(id))).map(f => revenusFonciersDe(ctx, f)?.regime ?? "micro"))
    const montant = (type: "loyers" | "charges_foncieres" | "interets_emprunt" | "travaux_energetiques") => Math.round(total(ctx, bien.id, type))
    const loyers = montant("loyers")
    const charges = montant("charges_foncieres")
    const interets = montant("interets_emprunt")
    const travauxEnergetiques = montant("travaux_energetiques")
    return [
      {
        entityId: bien.id,
        name: bien.name,
        proprietaireIds,
        loyers,
        charges,
        interets,
        travauxEnergetiques,
        resultatAuReel: loyers - charges - interets - travauxEnergetiques,
        regime: regimes.size > 1 ? "mixte" : regimes.has("reel") ? "reel" : "micro",
        warnings: proprietaireIds.length === 0 ? ["Aucun propriétaire : reliez le bien à la personne qui le possède (relation « Propriétaire »), sans quoi ses loyers ne sont imposés nulle part."] : []
      }
    ]
  })
}

/** Prélèvements sociaux du foyer : sur ses dividendes et sur ses revenus fonciers (ADR 024). */
function prelevementsSociauxDuFoyer(revenus: Pick<ReturnType<typeof revenusDuFoyer>, "dividendesSoumisPS" | "fonciers">, regles: ReglesFiscales["dividendes"]): number {
  return revenus.dividendesSoumisPS * regles.prelevementsSociaux + (revenus.fonciers?.prelevementsSociaux ?? 0)
}

/** Les revenus fonciers du résultat d'un foyer, arrondis ; rien sans bien loué. */
function champsFonciers(fonciers: RevenusFonciersDuFoyer | null): Pick<FoyerFiscalResult, "revenusFonciers"> {
  return fonciers ? { revenusFonciers: revenusFonciersArrondis(fonciers) } : {}
}

/** Les revenus fonciers d'un foyer cette année, ou `null` sans bien loué (ADR 024). */
function revenusFonciersDe(ctx: Contexte, foyer: Foyer): RevenusFonciersDuFoyer | null {
  return revenusFonciersDuFoyer(partsDesBiens(ctx, foyer), anneeSimulee(ctx), ctx.regles.revenusFonciers, heritageFoncierDuFoyer(ctx, foyer))
}

/**
 * Ce que le foyer reçoit de l'année précédente en revenus fonciers : celle-ci dans la session, les déficits et la CSG
 * déductible de chacun de ses membres (rangés sous le premier déclarant de leur foyer d'alors) ; sinon, pour l'année de
 * la fiche, les déficits saisis sur ses membres (case 4BD), supposés nés l'année d'avant (ADR 024).
 */
function heritageFoncierDuFoyer(ctx: Contexte, foyer: Foyer): HeritageFoncier {
  const membres = [...foyer.declarantIds, ...foyer.enfantIds]
  const recu = ctx.annee.revenusFonciers
  if (recu) {
    const parts = membres.flatMap(id => (recu.parPersonne[id] ? [recu.parPersonne[id]] : []))
    return { deficits: parts.flatMap(p => p.deficits), csgDeductible: somme(parts, p => p.csgDeductible) }
  }
  const annee = anneeSimulee(ctx)
  const deficits = membres.flatMap(id => {
    const saisis = personneDe(ctx, id)?.deficitsFonciers
    return saisis && saisis.annee === annee && saisis.montant > 0 ? [{ annee: annee - 1, montant: saisis.montant }] : []
  })
  return { deficits, csgDeductible: 0 }
}

/** Les pensions de l'année d'une personne, de retraite et autres, au montant net imposable. */
function pensionsDe(ctx: Contexte, personId: string): number {
  return total(ctx, personId, "pension_retraite", "autre_pension")
}

/** L'abattement de 10 % des pensions d'un foyer, part de chaque titulaire (ADR 023). */
function abattementsDuFoyer(ctx: Contexte, foyer: Foyer): Map<string, AbattementPensionsResult> {
  const membres = [...foyer.declarantIds, ...foyer.enfantIds].map(id => ({ id, pensions: pensionsDe(ctx, id) }))
  return abattementsDesPensions(membres, ctx.regles.IR.abattementPensions)
}

/** La part d'une personne dans l'abattement des pensions de son foyer ; rien sans pension ou hors de tout foyer. */
function abattementPensionsDe(ctx: Contexte, personId: string): AbattementPensionsResult | undefined {
  const foyer = ctx.foyers.find(f => f.declarantIds.includes(personId) || f.enfantIds.includes(personId))
  return foyer ? abattementsDuFoyer(ctx, foyer).get(personId) : undefined
}

/** La déduction retenue, pour une personne qui a saisi des frais réels et perçoit des revenus imposés comme des salaires. */
function detailFraisProfessionnels(ctx: Contexte, personne: Person): Pick<PersonResult, "fraisProfessionnels"> {
  if (!personne.fraisReels) return {}
  const frais = fraisProfessionnels(ctx, personne.id)
  if (frais.revenusSalariaux <= 0) return {}
  return {
    fraisProfessionnels: {
      ...frais,
      revenusSalariaux: Math.round(frais.revenusSalariaux),
      deductionForfaitaire: Math.round(frais.deductionForfaitaire),
      fraisReels: Math.round(frais.fraisReels),
      fraisDeTrajet: Math.round(frais.fraisDeTrajet),
      distanceRetenue: Math.round(frais.distanceRetenue),
      voitures: frais.voitures.map(voiture => ({ ...voiture, distance: Math.round(voiture.distance), montant: Math.round(voiture.montant) })),
      autresFrais: Math.round(frais.autresFrais),
      deduction: Math.round(frais.deduction)
    }
  }
}

/** Déduction forfaitaire pour frais professionnels sur les revenus imposés comme des salaires, par personne. */
function abattementSalaires(salaires: number, regles: ReglesFiscales["IR"]["abattementSalaires"]): number {
  const abattement = Math.min(Math.max(salaires * regles.taux, regles.minimum), regles.maximum)
  return Math.min(salaires, abattement)
}

/**
 * Revenus imposés comme des salaires d'une personne : salaires et allocations chômage saisis, rémunérations de dirigeant
 * (président de SASU, gérant d'EURL) et salaires d'une activité en portage salarial, imposables. Salarié d'une activité
 * de la simulation : sa CSG non déductible et sa CRDS s'ajoutent au net imposable. Ni les bénéfices (micro, EI) ni les
 * dividendes n'en font partie.
 */
function revenusSalariaux(ctx: Contexte, personId: string): number {
  const salarie = ctx.salaries.get(personId)?.bulletin
  const revenus = revenusDe(ctx, personId)
  return total(ctx, personId, "salary", "are") + revenus.remunerationsImposables + revenus.salairesPortesImposables + (salarie?.partNonDeductible ?? 0)
}

/**
 * Déduction pour frais professionnels d'une personne (article 83, 3° du CGI) : la déduction forfaitaire de 10 % (avec son
 * minimum et son maximum), ou ses frais réels s'ils sont plus élevés. Le choix vaut pour l'ensemble de ses revenus
 * imposés comme des salaires. Simplification : la déduction ne dépasse jamais ces revenus (pas de déficit).
 */
function fraisProfessionnels(ctx: Contexte, personId: string): FraisProfessionnelsResult {
  const salaires = revenusSalariaux(ctx, personId)
  const deductionForfaitaire = abattementSalaires(salaires, ctx.regles.IR.abattementSalaires)
  const personne = personneDe(ctx, personId)
  const reels = personne?.fraisReels ? fraisReelsDeLaPersonne(personne.fraisReels, ctx.regles.baremeKilometrique) : { distanceRetenue: 0, fraisDeTrajet: 0, autresFrais: 0, voitures: [], total: 0 }
  const retenue = salaires > 0 && reels.total > deductionForfaitaire ? "reels" : "forfait"
  return {
    revenusSalariaux: salaires,
    tauxDeductionForfaitaire: ctx.regles.IR.abattementSalaires.taux,
    deductionForfaitaire,
    fraisReels: reels.total,
    fraisDeTrajet: reels.fraisDeTrajet,
    distanceRetenue: reels.distanceRetenue,
    nombreDeTrajets: personne?.fraisReels?.trajets.length ?? 0,
    voitures: reels.voitures,
    autresFrais: reels.autresFrais,
    retenue,
    deduction: retenue === "reels" ? Math.min(salaires, reels.total) : deductionForfaitaire
  }
}

/**
 * Additionne les revenus de tous les membres d'un foyer, par traitement fiscal, et garde pour chacun ses revenus
 * d'activité professionnelle, dont dépend son plafond d'épargne retraite de l'année suivante (article 163 quatervicies,
 * II du CGI ; ADR 021, hypothèse 5) : revenus imposés comme des salaires après la déduction pour frais, bénéfices
 * imposables (déficits compris), bénéfices exonérés en zone et chiffre d'affaires après abattement d'une
 * micro-entreprise au versement libératoire. Ni les « autres revenus », de nature inconnue, ni les pensions, ni les
 * dividendes. Les pensions entrent dans la base du barème après leur abattement de 10 % (ADR 023).
 */
function revenusDuFoyer(ctx: Contexte, foyer: Foyer) {
  const cumul = { baseBareme: 0, dividendes: 0, dividendesSoumisPS: 0, versementLiberatoire: 0, revenusAuVersementLiberatoire: 0, beneficesExoneres: 0, encaisse: 0, depenses: 0, prelevementsActivites: 0, resultatConserve: 0 }
  const professionnels = new Map<string, number>()
  const abattements = abattementsDuFoyer(ctx, foyer)
  for (const personId of [...foyer.declarantIds, ...foyer.enfantIds]) {
    const revenus = revenusDe(ctx, personId)
    const salarie = ctx.salaries.get(personId)?.bulletin
    const frais = fraisProfessionnels(ctx, personId)
    const autresRevenus = total(ctx, personId, "other_taxable_income")
    const pensionsImposables = pensionsDe(ctx, personId) - (abattements.get(personId)?.montant ?? 0)

    professionnels.set(personId, frais.revenusSalariaux - frais.deduction + revenus.beneficesImposables + revenus.beneficesExoneres + revenus.revenusAuVersementLiberatoire)
    cumul.baseBareme += frais.revenusSalariaux - frais.deduction + autresRevenus + pensionsImposables + revenus.beneficesImposables
    cumul.dividendes += revenus.dividendes
    cumul.dividendesSoumisPS += revenus.dividendesSoumisPS
    cumul.versementLiberatoire += revenus.versementLiberatoire
    cumul.revenusAuVersementLiberatoire += revenus.revenusAuVersementLiberatoire
    cumul.beneficesExoneres += revenus.beneficesExoneres
    cumul.encaisse += total(ctx, personId, ...REVENUS_DIRECTS) + encaisse(revenus)
    cumul.depenses += total(ctx, personId, "expense")
    // Les cotisations patronales de son salaire comptent parmi les prélèvements de son foyer.
    cumul.prelevementsActivites += revenus.prelevementsActivites + (ctx.cotisationsSalariales.get(personId) ?? 0) + (salarie ? salarie.coutEmployeur - salarie.brut : 0)
    cumul.resultatConserve += revenus.resultatConserve
  }
  // Revenus fonciers (ADR 024) : le revenu imposable s'ajoute à la base du barème, le déficit imputé s'en retire ; ce
  // que les biens laissent sur l'année (loyers moins charges, intérêts et travaux) entre dans l'encaissé.
  const fonciers = revenusFonciersDe(ctx, foyer)
  if (fonciers) {
    // La CSG déductible payée cette année sur les revenus fonciers de l'année précédente se retire aussi du revenu global.
    cumul.baseBareme += fonciers.revenuImposable - fonciers.deficitImpute - fonciers.csgDeductible
    cumul.encaisse += fonciers.resultatAuReel
  }
  return { ...cumul, professionnels, fonciers }
}

/** Chaque membre du foyer : ses versements d'épargne retraite de l'année, son plafond saisi, et ce qu'il reçoit de l'année précédente. */
function versantsDuFoyer(ctx: Contexte, foyer: Foyer): VersantDuFoyer[] {
  const anneePrecedente = ctx.annee.epargneRetraite
  const enCouple = foyer.declarantIds.length >= 2
  return [...foyer.declarantIds, ...foyer.enfantIds].map(personId => ({
    personId,
    enCouple: enCouple && foyer.declarantIds.includes(personId),
    verse: total(ctx, personId, "versement_per"),
    // Sans contexte d'épargne retraite, l'année est la première de la session (ou la seule simulée).
    ...plafondSaisiDeLAnnee(personneDe(ctx, personId), anneeSimulee(ctx), anneePrecedente === undefined),
    herites: anneePrecedente === undefined ? undefined : (anneePrecedente.parPersonne?.[personId] ?? null)
  }))
}

/**
 * Le revenu d'une activité sur lequel se calcule la limite de ce qui s'en déduit (article 154 bis) : le bénéfice ; pour
 * un gérant, sa rémunération moins sa part de la déduction pour frais professionnels, qui porte sur tous ses revenus
 * imposés comme des salaires (hypothèse 2 de l'ADR 021).
 */
function revenuDeLaLimite(ctx: Contexte, { personId, cadre }: Pick<RevenuProfessionnelDeLActivite, "personId" | "cadre">, revenu: number): number {
  if (cadre === "benefice") return revenu
  const frais = fraisProfessionnels(ctx, personId)
  return frais.revenusSalariaux > 0 ? revenu - (frais.deduction * revenu) / frais.revenusSalariaux : revenu
}

/**
 * Ce que chaque personne déduit de son bénéfice ou de sa rémunération (article 154 bis du CGI, ADR 021) : ce qui dépasse
 * ses plafonds du revenu global, mise en commun d'un couple comprise, dans la limite de l'année. D'après un calcul des
 * activités sans cette déduction (`ctx`) : ses revenus en donnent la limite. Par identifiant de l'activité qui la porte.
 */
export function deductionsDuRevenuProfessionnel(ctx: Contexte): Map<string, DeductionDuRevenuProfessionnel> {
  const regles = ctx.regles.IR.epargneRetraite.deductionDuRevenuProfessionnel
  const deductions = new Map<string, DeductionDuRevenuProfessionnel>()
  for (const foyer of ctx.foyers) {
    for (const [personId, excedent] of excedentsSurLesPlafonds(versantsDuFoyer(ctx, foyer), anneeSimulee(ctx), ctx.regles)) {
      const deduction = deductionDuRevenuProfessionnel(excedent, candidatsDe(ctx, personId), regles)
      if (deduction) deductions.set(deduction.activiteId, deduction)
    }
  }
  return deductions
}

/**
 * Le plus grand versement d'épargne retraite qu'une personne peut déduire cette année, pour le réglage « maximum
 * déductible » du comparateur (ADR 021, livraison 3) : ce que prennent ses plafonds du revenu global et le reste de ceux
 * de son conjoint, plus ce qui se déduit de son bénéfice ou de sa rémunération. D'après le premier calcul des activités
 * (`ctx`), où elle verse `sansLimite`, un montant qui dépasse tout. Rien quand le foyer n'a aucun revenu au barème : un
 * versement n'y réduirait aucun impôt.
 */
export function versementMaximalDeductible(ctx: Contexte, personId: string, sansLimite: number): number {
  const foyer = ctx.foyers.find(f => f.declarantIds.includes(personId) || f.enfantIds.includes(personId))
  if (!foyer) return 0
  const revenus = revenusDuFoyer(ctx, foyer)
  if (revenus.baseBareme <= 0 && revenus.dividendes <= 0) return 0
  const excedent = excedentsSurLesPlafonds(versantsDuFoyer(ctx, foyer), anneeSimulee(ctx), ctx.regles).get(personId) ?? 0
  const deduction = deductionDuRevenuProfessionnel(excedent, candidatsDe(ctx, personId), ctx.regles.IR.epargneRetraite.deductionDuRevenuProfessionnel)
  return sansLimite - excedent + (deduction?.montant ?? 0)
}

/** Les bénéfices et rémunérations dont une personne peut déduire, avec le revenu de leur limite, d'après le calcul des activités de `ctx`. */
function candidatsDe(ctx: Contexte, personId: string): RevenuDeductible[] {
  return ctx.revenusProfessionnelsDeductibles.filter(revenu => revenu.personId === personId).map(revenu => ({ ...revenu, revenuDeLaLimite: revenuDeLaLimite(ctx, revenu, revenu.revenuAvantDeduction) }))
}

/**
 * L'épargne retraite de chaque membre du foyer : l'imputation de ses versements, ce qui se déduit de son bénéfice ou de
 * sa rémunération avec le revenu qui en reste, et ses revenus d'activité professionnelle, pour le plafond suivant.
 */
function epargneRetraiteDuFoyer(ctx: Contexte, foyer: Foyer, revenusProfessionnels: Map<string, number>): EpargneRetraiteDeLaPersonne[] {
  const deductions = [...ctx.deductionsDuRevenuProfessionnel.values()]
  const membres = versantsDuFoyer(ctx, foyer).map((versant): MembreDuFoyer => {
    const deduction = deductions.find(d => d.personId === versant.personId)
    // Ce qui reste du revenu après la déduction, sur la même base que la limite : la part de 15 % s'y calcule.
    const duRevenuProfessionnel = deduction ? { deduction, revenuApresDeduction: revenuDeLaLimite(ctx, deduction, deduction.revenuAvantDeduction - deduction.montant) } : undefined
    return { ...versant, revenusProfessionnels: revenusProfessionnels.get(versant.personId) ?? 0, ...(duRevenuProfessionnel ? { duRevenuProfessionnel } : {}) }
  })
  return epargneRetraiteDesMembres(membres, anneeSimulee(ctx), ctx.regles)
}

/**
 * La mise en commun des plafonds d'un couple : ce qui est pris sur le plafond du conjoint, et l'impôt en plus sans la
 * case 6QR. Quand celui qui prend sur le plafond de son conjoint pourrait encore déduire de son bénéfice ou de sa
 * rémunération (sa limite n'est pas atteinte), ces versements ne seraient pas tous perdus sans la case : cet impôt en
 * plus, calculé comme s'ils l'étaient, n'est qu'un maximum. La limite se lit sur le calcul des activités sans déduction.
 */
function miseEnCommun(avantDeduction: Contexte, personnes: EpargneRetraiteDeLaPersonne[], montant: number, impotEnPlusSansElle: number): NonNullable<EpargneRetraiteDuFoyer["miseEnCommun"]> {
  const regles = avantDeduction.regles.IR.epargneRetraite.deductionDuRevenuProfessionnel
  const marge = (personne: EpargneRetraiteDeLaPersonne) => {
    // Le plus que permettrait sa limite (ou sa rémunération), face à ce qu'il en déduit déjà.
    const maximum = deductionDuRevenuProfessionnel(Number.MAX_SAFE_INTEGER, candidatsDe(avantDeduction, personne.personId), regles)
    return maximum && maximum.montant > (personne.deduitDuRevenuProfessionnel?.montant ?? 0) ? maximum.cadre : undefined
  }
  const cadre = personnes.filter(personne => personne.imputeSurLeConjoint > 0).map(marge).find(c => c !== undefined)
  return { montant, impotEnPlusSansElle, ...(cadre ? { deductibleDuRevenuProfessionnel: cadre } : {}) }
}

/**
 * L'impôt du foyer sans aucun versement d'épargne retraite : sans la déduction du revenu global et, quand une part se
 * déduit du bénéfice ou de la rémunération, sur les revenus d'avant cette déduction.
 */
function sansAucunVersement(ctx: Contexte, foyer: Foyer, calcul: { revenus: RevenusDuFoyer; impute: number; duRevenuProfessionnel: number; retenu: ReturnType<typeof imposer>; avantDeduction: Contexte }) {
  if (calcul.duRevenuProfessionnel > 0) return imposer(calcul.avantDeduction, foyer, revenusDuFoyer(calcul.avantDeduction, foyer), 0)
  return calcul.impute > 0 ? imposer(ctx, foyer, calcul.revenus, 0) : calcul.retenu
}

/** Une déduction d'épargne retraite sur un revenu imposable : elle ne le rend jamais négatif (pas de déficit global). */
function deduire(impute: number, revenuAvantDeduction: number) {
  const deduction = Math.min(impute, Math.max(0, revenuAvantDeduction))
  return { revenuAvantDeduction, deduction, revenuImposable: revenuAvantDeduction - deduction }
}

/** Les champs du résultat du foyer pour les contributions sur les hauts revenus : aucun sous le seuil. */
function champsDesHautsRevenus(hautsRevenus: HautsRevenusDuFoyer | null): Pick<FoyerFiscalResult, "contributionExceptionnelle" | "contributionDifferentielle" | "hautsRevenus"> {
  if (!hautsRevenus) return {}
  const arrondis = hautsRevenusArrondis(hautsRevenus)
  const cdhr = arrondis.contributionDifferentielle
  return { contributionExceptionnelle: arrondis.contributionExceptionnelle.montant, ...(cdhr ? { contributionDifferentielle: cdhr.montant } : {}), hautsRevenus: arrondis }
}

/** La contribution différentielle d'une imposition, non arrondie ; 0 sans elle. */
function differentielle(imposition: ReturnType<typeof imposer>): number {
  return imposition.hautsRevenus?.contributionDifferentielle?.montant ?? 0
}

/** Les revenus du foyer, tels que `revenusDuFoyer` les additionne. */
type RevenusDuFoyer = ReturnType<typeof revenusDuFoyer>

/**
 * Le revenu fiscal de référence du foyer les deux années précédentes, pour le lissage de la contribution
 * exceptionnelle : celui de son premier déclarant, puisque les foyers sont les mêmes toutes les années de la session.
 */
function revenusPrecedents(ctx: Contexte, foyer: Foyer): RevenusPrecedentsDuFoyer {
  const [declarant] = foyer.declarantIds
  const n1 = ctx.annee.rfrN1?.parPersonne[declarant]
  const n2 = ctx.annee.rfrN2?.parPersonne[declarant]
  return n1 === undefined || n2 === undefined ? null : { n1, n2 }
}

/**
 * Une imposition des dividendes, en entier : l'impôt sur le revenu, le revenu fiscal de référence et les contributions
 * sur les hauts revenus qui en découlent (ADR 022).
 */
function avecLesHautsRevenus(ctx: Contexte, foyer: Foyer, revenus: RevenusDuFoyer, imposition: { optionBareme: boolean; impot: number } & ReturnType<typeof deduire>) {
  const reglesDividendes = ctx.regles.dividendes
  // Revenu fiscal de référence : on rajoute ce que le barème ne voit pas. Au prélèvement forfaitaire, les dividendes
  // bruts ; au barème, l'abattement de 40 % (le reste y est déjà, net de la CSG déductible).
  const abattementDesDividendes = imposition.optionBareme ? revenus.dividendes * reglesDividendes.abattementBareme : 0
  const dividendesHorsBareme = imposition.optionBareme ? abattementDesDividendes : revenus.dividendes
  // Les bénéfices exonérés d'impôt en zone (ZFU-TE, QPV) y reviennent aussi (article 1417, IV, 1°, b du CGI), comme
  // les versements d'épargne retraite déduits du revenu global (1°, a du même IV) : ils ne le font donc pas baisser.
  const revenuFiscalDeReference = Math.max(0, imposition.revenuImposable) + imposition.deduction + dividendesHorsBareme + revenus.revenusAuVersementLiberatoire + revenus.beneficesExoneres
  const hautsRevenus = hautsRevenusDuFoyer(
    {
      situation: foyer.nombreDeclarants >= 2 ? "couple" : "seul",
      personnesACharge: foyer.enfantIds.length,
      revenuFiscalDeReference,
      abattementDesDividendes,
      beneficesExoneres: revenus.beneficesExoneres,
      impotSurLeRevenu: imposition.impot,
      versementLiberatoire: revenus.versementLiberatoire,
      revenusPrecedents: revenusPrecedents(ctx, foyer)
    },
    ctx.regles.hautsRevenus
  )
  // Ce que l'imposition coûte au foyer : c'est sur ce total que se choisit l'option et que se mesure l'épargne retraite.
  const total = imposition.impot + totalDesHautsRevenus(hautsRevenus)
  return { ...imposition, revenuFiscalDeReference, hautsRevenus, total }
}

/**
 * L'impôt au barème et sur les dividendes d'un foyer, avec les contributions sur les hauts revenus, pour un montant de
 * versements d'épargne retraite imputé sur les plafonds du revenu global. Les dividendes sont imposés de la façon la
 * plus favorable entre le prélèvement forfaitaire et l'option pour le barème (abattement, CSG en partie déductible),
 * sur le total : le barème retire l'abattement de 40 % de l'assiette de la contribution différentielle (ADR 022,
 * décision 2). Au prélèvement forfaitaire, ils ne sont pas dans le revenu global : la déduction ne porte que sur les
 * autres revenus.
 */
function imposer(ctx: Contexte, foyer: Foyer, revenus: RevenusDuFoyer, impute: number) {
  const { IR, dividendes: reglesDividendes } = ctx.regles
  const quotient = { partsFiscales: foyer.totalParts, nombreDeclarants: foyer.nombreDeclarants }
  const auForfait = deduire(impute, revenus.baseBareme)
  const impotForfaitaire = calculerIR({ revenuNetGlobalImposable: auForfait.revenuImposable, ...quotient }, IR) + revenus.dividendes * reglesDividendes.tauxIrForfaitaire
  const forfait = avecLesHautsRevenus(ctx, foyer, revenus, { optionBareme: false, impot: impotForfaitaire, ...auForfait })
  if (revenus.dividendes <= 0) return forfait
  const baseAvecDividendes = revenus.baseBareme + revenus.dividendes * (1 - reglesDividendes.abattementBareme) - revenus.dividendesSoumisPS * reglesDividendes.csgDeductible
  const auBareme = deduire(impute, baseAvecDividendes)
  const impotAuBareme = calculerIR({ revenuNetGlobalImposable: auBareme.revenuImposable, ...quotient }, IR)
  const bareme = avecLesHautsRevenus(ctx, foyer, revenus, { optionBareme: true, impot: impotAuBareme, ...auBareme })
  return bareme.total < forfait.total ? bareme : forfait
}

/**
 * Impôt du foyer ; les prélèvements sociaux sur les dividendes sont dus quelle que soit leur imposition. Les versements
 * d'épargne retraite imputés sur les plafonds se déduisent du revenu imposable au barème, et ce qui les dépasse, du
 * bénéfice ou de la rémunération, déjà dans les revenus de `ctx` (ADR 021). Pour dire ce qu'ils économisent, l'impôt est
 * recalculé sans aucun versement, sur les revenus d'avant cette seconde déduction (`avantDeduction`, le premier calcul
 * des activités) ; et sans la mise en commun des plafonds d'un couple, pour dire ce qu'elle rapporte.
 */
export function calculerFoyer(ctx: Contexte, foyer: Foyer, avantDeduction: Contexte = ctx): FoyerFiscalResult {
  const { IR, dividendes: reglesDividendes } = ctx.regles
  const revenus = revenusDuFoyer(ctx, foyer)
  const quotient = { partsFiscales: foyer.totalParts, nombreDeclarants: foyer.nombreDeclarants }

  const personnes = epargneRetraiteDuFoyer(ctx, foyer, revenus.professionnels)
  const verse = somme(personnes, personne => personne.verse)
  const prisSurLeConjoint = somme(personnes, personne => personne.imputeSurLeConjoint)
  const impute = somme(personnes, personne => personne.imputeSurSesPlafonds) + prisSurLeConjoint
  const duRevenuProfessionnel = somme(personnes, personne => personne.deduitDuRevenuProfessionnel?.montant ?? 0)
  const retenu = imposer(ctx, foyer, revenus, impute)
  const sansVersement = sansAucunVersement(ctx, foyer, { revenus, impute, duRevenuProfessionnel, retenu, avantDeduction })
  // Sur le total, contributions sur les hauts revenus comprises (ADR 022, décision 5).
  const impotEconomise = Math.round(sansVersement.total - retenu.total)
  const contributionDifferentielleEnPlus = Math.round(differentielle(retenu) - differentielle(sansVersement))

  const impotSurLeRevenu = retenu.impot + revenus.versementLiberatoire
  const hautsRevenus = totalDesHautsRevenus(retenu.hautsRevenus)
  const prelevementsSociaux = prelevementsSociauxDuFoyer(revenus, reglesDividendes)
  const optionDividendes = retenu.optionBareme ? "bareme" : "pfu"
  const revenuImposableGlobal = Math.max(0, retenu.revenuImposable)

  const epargneRetraite: EpargneRetraiteDuFoyer = {
    trancheMarginale: trancheMarginale({ revenuNetGlobalImposable: sansVersement.revenuAvantDeduction, ...quotient }, IR),
    partDesRevenus: IR.epargneRetraite.partDesRevenus,
    ...(prisSurLeConjoint > 0 ? { miseEnCommun: miseEnCommun(avantDeduction, personnes, prisSurLeConjoint, Math.round(imposer(ctx, foyer, revenus, impute - prisSurLeConjoint).total - retenu.total)) } : {}),
    ...(verse > 0 && contributionDifferentielleEnPlus > 0 ? { contributionDifferentielleEnPlus } : {}),
    personnes
  }
  const avertissements = avertissementsEpargneRetraite({
    annee: anneeSimulee(ctx),
    personnes,
    nomDe: personId => personneDe(ctx, personId)?.name ?? personId,
    nomDeLActivite: activiteId => ctx.session.entities.find(e => e.id === activiteId)?.name ?? activiteId,
    deduction: retenu.deduction,
    revenuAvantDeduction: Math.max(0, retenu.revenuAvantDeduction),
    revenuSansAucuneDeduction: Math.max(0, sansVersement.revenuAvantDeduction),
    impotEconomise,
    contributionDifferentielleEnPlus,
    auVersementLiberatoire: revenus.revenusAuVersementLiberatoire > 0
  })

  return {
    personIds: [...foyer.declarantIds, ...foyer.enfantIds],
    totalParts: foyer.totalParts,
    ...champsFonciers(revenus.fonciers),
    revenusEncaisses: Math.round(revenus.encaisse),
    revenuImposableGlobal: Math.round(revenuImposableGlobal),
    ...(verse > 0 ? { deductionEpargneRetraite: Math.round(retenu.deduction) } : {}),
    revenuFiscalDeReference: Math.round(retenu.revenuFiscalDeReference),
    ...(revenus.beneficesExoneres > 0 ? { beneficesExoneres: Math.round(revenus.beneficesExoneres) } : {}),
    impotSurLeRevenu: Math.round(impotSurLeRevenu),
    ...(revenus.versementLiberatoire > 0 ? { versementLiberatoire: Math.round(revenus.versementLiberatoire) } : {}),
    ...(verse > 0 ? { impotEconomiseEpargneRetraite: impotEconomise } : {}),
    ...champsDesHautsRevenus(retenu.hautsRevenus),
    prelevementsSociaux: Math.round(prelevementsSociaux),
    optionDividendes: revenus.dividendes > 0 ? optionDividendes : null,
    // Les versements d'épargne retraite ne sont pas retranchés : l'argent reste au foyer, bloqué jusqu'à la retraite.
    netApresImpots: Math.round(revenus.encaisse - impotSurLeRevenu - hautsRevenus - prelevementsSociaux),
    ...(verse > 0 ? { versementsEpargneRetraite: verse } : {}),
    // Tout ce que le foyer produit se retrouve soit encaissé, soit prélevé en amont, soit conservé en société.
    revenusAvantPrelevements: Math.round(revenus.encaisse + revenus.prelevementsActivites + revenus.resultatConserve),
    totalPrelevements: Math.round(revenus.prelevementsActivites + impotSurLeRevenu + hautsRevenus + prelevementsSociaux),
    resultatConserve: Math.round(revenus.resultatConserve),
    depenses: Math.round(revenus.depenses),
    epargneRetraite,
    warnings: [...foyer.warnings, ...avertissements]
  }
}
