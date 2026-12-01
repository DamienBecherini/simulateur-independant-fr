// src/backend/logic/revenus-fonciers.ts
// Les revenus fonciers d'un foyer, en location nue (ADR 024, documentation/recherche/revenus-fonciers.md) : régime du
// foyer (micro-foncier ou réel), revenu foncier ou déficit, imputation du déficit sur le revenu global dans la limite de
// l'année, part reportable, prélèvements sociaux. Le module ne connaît que des montants : la part du foyer dans chaque
// bien, et les règles de l'année.

import type { RevenusFonciersDuFoyer } from "../../types.js"
import type { ReglesFiscales } from "./regles.js"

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

/**
 * Les revenus fonciers d'un foyer, ou `null` s'il n'a aucun bien loué.
 *
 * Au réel, les intérêts d'emprunt s'imputent d'abord sur les loyers : ce qu'ils laissent de déficit ne se reporte que
 * sur les revenus fonciers des années suivantes. Le déficit des autres charges (travaux de rénovation énergétique
 * compris) s'impute sur le revenu global dans la limite du plafond de l'année ; le reste se reporte.
 */
export function revenusFonciersDuFoyer(biens: readonly PartDUnBien[], annee: number, regles: ReglesFiscales["revenusFonciers"]): RevenusFonciersDuFoyer | null {
  if (biens.length === 0) return null
  const somme = (cle: "loyers" | "charges" | "interets" | "travauxEnergetiques") => biens.reduce((total, bien) => total + bien[cle], 0)
  const loyers = somme("loyers")
  const charges = somme("charges")
  const interets = somme("interets")
  const travauxEnergetiques = somme("travauxEnergetiques")
  const resultatAuReel = loyers - charges - interets - travauxEnergetiques
  const regime = regimeDuFoyer(loyers, biens, regles.microFoncier.seuil)
  const commun = { loyers, charges, interets, travauxEnergetiques, resultatAuReel, seuilDuMicroFoncier: regles.microFoncier.seuil, tauxDesPrelevementsSociaux: regles.prelevementsSociaux.taux }

  if (regime.regime === "micro") {
    const abattement = loyers * regles.microFoncier.abattement
    const revenuImposable = loyers - abattement
    return { ...regime, ...commun, tauxDAbattement: regles.microFoncier.abattement, abattement, revenuImposable, deficitImpute: 0, deficitReportable: 0, plafondDuDeficit: 0, prelevementsSociaux: revenuImposable * regles.prelevementsSociaux.taux }
  }

  const apresInterets = loyers - interets
  const deficitDesInterets = Math.max(0, -apresInterets)
  const apresCharges = Math.max(0, apresInterets) - charges - travauxEnergetiques
  const plafond = plafondDuDeficit(travauxEnergetiques, annee, regles.deficit)
  const deficitDesCharges = Math.max(0, -apresCharges)
  const deficitImpute = Math.min(deficitDesCharges, plafond)
  const revenuImposable = Math.max(0, apresCharges)
  return {
    ...regime,
    ...commun,
    tauxDAbattement: 0,
    abattement: 0,
    revenuImposable,
    deficitImpute,
    deficitReportable: deficitDesCharges - deficitImpute + deficitDesInterets,
    plafondDuDeficit: plafond,
    prelevementsSociaux: revenuImposable * regles.prelevementsSociaux.taux
  }
}

/** Les mêmes montants, arrondis à l'euro pour le rapport. */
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
    prelevementsSociaux: arrondir(r.prelevementsSociaux)
  }
}
