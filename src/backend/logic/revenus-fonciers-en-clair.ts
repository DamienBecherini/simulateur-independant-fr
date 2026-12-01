// src/backend/logic/revenus-fonciers-en-clair.ts
// Les revenus fonciers en lignes à lire (ADR 024) : celles de la carte d'un bien loué, celles de la carte du foyer, et
// les phrases qui les accompagnent. Une seule source pour l'écran, le rapport Markdown et les outils des IA.

import type { BienLoueResult, FoyerFiscalResult, RevenusFonciersDuFoyer } from "../../types.js"
import { euros, pourcent } from "./format.js"
import { totalDesDeficits } from "./revenus-fonciers.js"

/** Une ligne : libellé, montant déjà écrit, précision facultative. */
export interface LigneFonciere {
  libelle: string
  valeur: string
  precision?: string
  /** Ligne de résultat, mise en avant. */
  forte?: true
}

const moins = (montant: number) => `− ${euros(montant)}`

/** Hypothèse dite sur chaque carte de bien : le remboursement du capital emprunté n'est pas compté (décision 5). */
export const HYPOTHESE_DU_CAPITAL = "Le remboursement du capital d'un emprunt n'est pas compté : seuls les intérêts le sont."

/** Le régime d'un bien ou d'un foyer en deux ou trois mots : sous le nom du bien, et dans les exports. */
export const LIBELLES_DU_REGIME: Record<BienLoueResult["regime"], string> = { micro: "micro-foncier", reel: "régime réel", mixte: "régime de chaque foyer" }

/** Le régime d'un foyer, en quelques mots, pour la précision de ses revenus fonciers. */
export function regimeEnClair(r: Pick<RevenusFonciersDuFoyer, "regime" | "raisonDuReel" | "seuilDuMicroFoncier">): string {
  if (r.regime === "micro") return `micro-foncier, loyers du foyer sous ${euros(r.seuilDuMicroFoncier)}`
  return r.raisonDuReel === "seuil" ? `régime réel : loyers du foyer au-delà de ${euros(r.seuilDuMicroFoncier)}` : "régime réel, sur option"
}

/**
 * Les lignes de la carte d'un bien. Au micro-foncier, l'abattement et le revenu imposable du bien, et ce que donnerait
 * le réel ; au réel, les charges, les intérêts et le résultat. `foyers` : ceux du rapport ; le taux de l'abattement est
 * celui des revenus fonciers d'un foyer propriétaire (au micro-foncier, tous ont le même, même à plusieurs foyers).
 */
export function lignesDuBien(bien: BienLoueResult, foyers: readonly Pick<FoyerFiscalResult, "personIds" | "revenusFonciers">[]): LigneFonciere[] {
  const foyer = foyers.find(f => f.revenusFonciers && f.personIds.some(id => bien.proprietaireIds.includes(id)))?.revenusFonciers
  const loyers: LigneFonciere = { libelle: "Loyers", valeur: euros(bien.loyers), precision: "charges non comprises" }
  const encaisse: LigneFonciere = { libelle: "Encaissé (loyers moins charges)", valeur: bien.resultatAuReel < 0 ? moins(-bien.resultatAuReel) : euros(bien.resultatAuReel) }
  if (bien.regime === "micro" && foyer) {
    const abattement = bien.loyers * foyer.tauxDAbattement
    const reelPlusFavorable = bien.resultatAuReel < bien.loyers - abattement
    return [
      loyers,
      { libelle: `Abattement du micro-foncier (${pourcent(foyer.tauxDAbattement)})`, valeur: moins(abattement), precision: "représente toutes les charges" },
      { libelle: "Revenu foncier imposable", valeur: euros(bien.loyers - abattement), forte: true },
      {
        libelle: "Au réel, il serait de",
        valeur: bien.resultatAuReel < 0 ? moins(-bien.resultatAuReel) : euros(bien.resultatAuReel),
        precision: reelPlusFavorable ? "loyers moins les charges saisies : l'option pour le réel, dans la fiche du bien, serait plus favorable" : "loyers moins les charges saisies : le micro-foncier est plus favorable"
      },
      encaisse
    ]
  }
  const charges = bien.charges + bien.travauxEnergetiques
  const resultat: LigneFonciere =
    bien.resultatAuReel < 0
      ? { libelle: "Déficit foncier", valeur: moins(-bien.resultatAuReel), forte: true, precision: "imputé et reporté dans le foyer du propriétaire" }
      : { libelle: "Résultat foncier", valeur: euros(bien.resultatAuReel), forte: true }
  return [
    loyers,
    ...(bien.interets > 0 ? [{ libelle: "Intérêts d'emprunt", valeur: moins(bien.interets), precision: "imputés d'abord sur les loyers" }] : []),
    ...(charges > 0 ? [{ libelle: "Charges déductibles", valeur: moins(charges), ...(bien.travauxEnergetiques > 0 ? { precision: `dont ${euros(bien.travauxEnergetiques)} de rénovation énergétique` } : {}) }] : []),
    bien.regime === "mixte" ? { ...resultat, precision: "au réel ; chaque propriétaire l'impose au régime de son foyer, sur sa part" } : resultat,
    encaisse
  ]
}

/**
 * Les lignes des revenus fonciers sur la carte du foyer : le revenu imposable, ou le déficit imputé sur le revenu global
 * et ce qui reste à reporter. `annee` : celle du rapport, pour l'obligation de louer.
 */
export function lignesFoncieresDuFoyer(foyer: Pick<FoyerFiscalResult, "revenusFonciers">, annee: number): { lignes: LigneFonciere[]; informations: string[] } {
  const r = foyer.revenusFonciers
  if (!r) return { lignes: [], informations: [] }
  const lignes: LigneFonciere[] = []
  const apresReport = r.deficitsAnterieursImputes > 0 ? ` ; après ${euros(r.deficitsAnterieursImputes)} de déficit des années précédentes` : ""
  if (r.loyers > 0 && (r.revenuImposable > 0 || r.deficitImpute === 0)) lignes.push({ libelle: "Revenus fonciers imposables", valeur: euros(r.revenuImposable), precision: `${regimeEnClair(r)}${apresReport}` })
  if (r.deficitImpute > 0) lignes.push({ libelle: "Déficit foncier imputé", valeur: moins(r.deficitImpute), precision: `sur le revenu global ; plafond de ${euros(r.plafondDuDeficit)} cette année` })
  const aReporter = totalDesDeficits(r.deficitsRestants)
  if (aReporter > 0) lignes.push({ libelle: "Déficits fonciers à reporter", valeur: euros(aReporter), precision: "sur les revenus fonciers des 10 années qui suivent chacun, les plus anciens d'abord" })
  if (r.csgDeductible > 0) lignes.push({ libelle: "CSG déductible de l'année précédente", valeur: moins(r.csgDeductible), precision: "payée cette année sur les revenus fonciers de l'année d'avant, déduite du revenu global" })
  const informations = r.deficitImpute > 0 ? [`Pour garder la déduction du déficit, le bien doit rester loué jusqu'au 31 décembre ${annee + 3}.`] : []
  return { lignes, informations }
}

/** D'où viennent les prélèvements sociaux d'un foyer : dividendes, revenus fonciers, ou les deux. */
export function origineDesPrelevementsSociaux(foyer: Pick<FoyerFiscalResult, "prelevementsSociaux" | "revenusFonciers">): string | undefined {
  const fonciers = foyer.revenusFonciers?.prelevementsSociaux ?? 0
  if (fonciers <= 0) return "sur les dividendes"
  if (fonciers >= foyer.prelevementsSociaux) return `${pourcent(foyer.revenusFonciers?.tauxDesPrelevementsSociaux ?? 0)} des revenus fonciers`
  return `dont ${euros(fonciers)} sur les revenus fonciers, le reste sur les dividendes`
}
