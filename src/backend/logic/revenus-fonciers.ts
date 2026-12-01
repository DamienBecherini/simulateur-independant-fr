// src/backend/logic/revenus-fonciers.ts
// Les revenus fonciers d'un foyer, en location nue (ADR 024, documentation/recherche/revenus-fonciers.md) : régime du
// foyer (micro-foncier ou réel), revenu foncier ou déficit, imputation du déficit sur le revenu global dans la limite de
// l'année, report des déficits sur les revenus fonciers des années suivantes, prélèvements sociaux, et CSG déductible
// l'année suivante. Le module ne connaît que des montants : la part du foyer dans chaque bien, ce qu'il a reçu de
// l'année précédente, et les règles de l'année.

import type { DeficitFoncier, RevenusFonciersDuFoyer } from "../../types.js"
import type { ReglesFiscales } from "./regles.js"
import type { HeritageFoncier } from "./routage-des-flux.js"

/** La part d'un foyer dans un bien loué, sur l'année : chaque montant est déjà multiplié par cette part. */
export interface PartDUnBien {
  id: string
  loyers: number
  charges: number
  interets: number
  travauxEnergetiques: number
  /** Le bien porte l'option pour le régime réel : elle vaut pour tous les biens du foyer. */
  optionReel: boolean
}

/** Rien reçu de l'année précédente. */
const SANS_HERITAGE: HeritageFoncier = { deficits: [], csgDeductible: 0 }

/** Le régime du foyer : réel au-delà du seuil de loyers, ou sur option d'un de ses biens ; sinon micro-foncier. */
function regimeDuFoyer(loyers: number, biens: readonly PartDUnBien[], seuil: number): Pick<RevenusFonciersDuFoyer, "regime" | "raisonDuReel"> {
  if (loyers > seuil) return { regime: "reel", raisonDuReel: "seuil" }
  if (biens.some(bien => bien.optionReel)) return { regime: "reel", raisonDuReel: "option" }
  return { regime: "micro" }
}

/**
 * Le plafond du déficit imputable sur le revenu global cette année : le plafond, augmenté des travaux de rénovation
 * énergétique payés tant que la majoration existe, sans dépasser le plafond majoré.
 */
function plafondDuDeficit(travauxEnergetiques: number, annee: number, regles: ReglesFiscales["revenusFonciers"]["deficit"]): number {
  if (travauxEnergetiques <= 0 || annee > regles.derniereAnneeDesTravauxEnergetiques) return regles.plafond
  return Math.min(regles.plafond + travauxEnergetiques, regles.plafondMajore)
}

/** Le résultat de l'année avant les déficits antérieurs : revenu, déficit imputé sur le revenu global, déficit à reporter. */
interface ResultatDeLAnnee {
  revenu: number
  tauxDAbattement: number
  abattement: number
  deficitImpute: number
  deficitReportable: number
  plafondDuDeficit: number
}

function resultatDeLAnnee(regime: RevenusFonciersDuFoyer["regime"], montants: { loyers: number; charges: number; interets: number; travauxEnergetiques: number }, annee: number, regles: ReglesFiscales["revenusFonciers"]): ResultatDeLAnnee {
  const { loyers, charges, interets, travauxEnergetiques } = montants
  if (regime === "micro") {
    const abattement = loyers * regles.microFoncier.abattement
    return { revenu: loyers - abattement, tauxDAbattement: regles.microFoncier.abattement, abattement, deficitImpute: 0, deficitReportable: 0, plafondDuDeficit: 0 }
  }
  // Les intérêts d'abord sur les loyers : ce qu'ils laissent de déficit ne se reporte que sur les revenus fonciers.
  const apresInterets = loyers - interets
  const deficitDesInterets = Math.max(0, -apresInterets)
  const apresCharges = Math.max(0, apresInterets) - charges - travauxEnergetiques
  const plafond = plafondDuDeficit(travauxEnergetiques, annee, regles.deficit)
  const deficitDesCharges = Math.max(0, -apresCharges)
  const deficitImpute = Math.min(deficitDesCharges, plafond)
  return { revenu: Math.max(0, apresCharges), tauxDAbattement: 0, abattement: 0, deficitImpute, deficitReportable: deficitDesCharges - deficitImpute + deficitDesInterets, plafondDuDeficit: plafond }
}

/**
 * Les déficits des années précédentes imputés sur le revenu foncier de l'année, les plus anciens d'abord ; ceux qui ont
 * passé la durée du report sont perdus. Rend l'imputé et ce qui reste.
 */
function imputerLesDeficitsAnterieurs(revenu: number, deficits: readonly DeficitFoncier[], annee: number, dureeDuReport: number): { impute: number; restants: DeficitFoncier[] } {
  let disponible = revenu
  let impute = 0
  const restants: DeficitFoncier[] = []
  for (const deficit of [...deficits].filter(d => annee - d.annee <= dureeDuReport).sort((a, b) => a.annee - b.annee)) {
    const pris = Math.min(disponible, deficit.montant)
    disponible -= pris
    impute += pris
    if (deficit.montant - pris > 0) restants.push({ annee: deficit.annee, montant: deficit.montant - pris })
  }
  return { impute, restants }
}

/**
 * Les revenus fonciers d'un foyer, ou `null` s'il n'a ni bien loué, ni déficit à reporter, ni CSG déductible reçue.
 *
 * Au réel, les intérêts d'emprunt s'imputent d'abord sur les loyers : ce qu'ils laissent de déficit ne se reporte que
 * sur les revenus fonciers des années suivantes. Le déficit des autres charges (travaux de rénovation énergétique
 * compris) s'impute sur le revenu global dans la limite du plafond de l'année ; le reste se reporte. Les déficits des
 * années précédentes s'imputent sur le revenu foncier de l'année, au micro-foncier comme au réel.
 */
export function revenusFonciersDuFoyer(biens: readonly PartDUnBien[], annee: number, regles: ReglesFiscales["revenusFonciers"], heritage: HeritageFoncier = SANS_HERITAGE): RevenusFonciersDuFoyer | null {
  if (biens.length === 0 && heritage.deficits.length === 0 && heritage.csgDeductible === 0) return null
  const somme = (cle: "loyers" | "charges" | "interets" | "travauxEnergetiques") => biens.reduce((total, bien) => total + bien[cle], 0)
  const montants = { loyers: somme("loyers"), charges: somme("charges"), interets: somme("interets"), travauxEnergetiques: somme("travauxEnergetiques") }
  const regime = regimeDuFoyer(montants.loyers, biens, regles.microFoncier.seuil)
  const resultat = resultatDeLAnnee(regime.regime, montants, annee, regles)
  const anterieurs = imputerLesDeficitsAnterieurs(resultat.revenu, heritage.deficits, annee, regles.deficit.dureeDuReport)
  const revenuImposable = resultat.revenu - anterieurs.impute
  return {
    ...regime,
    ...montants,
    resultatAuReel: montants.loyers - montants.charges - montants.interets - montants.travauxEnergetiques,
    seuilDuMicroFoncier: regles.microFoncier.seuil,
    tauxDesPrelevementsSociaux: regles.prelevementsSociaux.taux,
    tauxDAbattement: resultat.tauxDAbattement,
    abattement: resultat.abattement,
    deficitImpute: resultat.deficitImpute,
    deficitReportable: resultat.deficitReportable,
    plafondDuDeficit: resultat.plafondDuDeficit,
    revenuImposable,
    deficitsAnterieursImputes: anterieurs.impute,
    deficitsRestants: resultat.deficitReportable > 0 ? [...anterieurs.restants, { annee, montant: resultat.deficitReportable }] : anterieurs.restants,
    csgDeductible: heritage.csgDeductible,
    csgDeductibleAnneeSuivante: revenuImposable * regles.prelevementsSociaux.csgDeductible,
    prelevementsSociaux: revenuImposable * regles.prelevementsSociaux.taux
  }
}

/** Les mêmes montants, arrondis à l'euro pour le rapport ; les déficits restants le sont un à un. */
export function revenusFonciersArrondis(r: RevenusFonciersDuFoyer): RevenusFonciersDuFoyer {
  const arrondir = (montant: number) => Math.round(montant)
  return {
    ...r,
    loyers: arrondir(r.loyers),
    charges: arrondir(r.charges),
    interets: arrondir(r.interets),
    travauxEnergetiques: arrondir(r.travauxEnergetiques),
    resultatAuReel: arrondir(r.resultatAuReel),
    abattement: arrondir(r.abattement),
    revenuImposable: arrondir(r.revenuImposable),
    deficitImpute: arrondir(r.deficitImpute),
    deficitReportable: arrondir(r.deficitReportable),
    deficitsAnterieursImputes: arrondir(r.deficitsAnterieursImputes),
    deficitsRestants: r.deficitsRestants.map(d => ({ annee: d.annee, montant: arrondir(d.montant) })),
    csgDeductible: arrondir(r.csgDeductible),
    csgDeductibleAnneeSuivante: arrondir(r.csgDeductibleAnneeSuivante),
    prelevementsSociaux: arrondir(r.prelevementsSociaux)
  }
}

/** Le total des déficits qui restent à reporter. */
export function totalDesDeficits(deficits: readonly DeficitFoncier[]): number {
  return deficits.reduce((total, deficit) => total + deficit.montant, 0)
}
