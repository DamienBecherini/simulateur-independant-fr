// src/backend/logic/hauts-revenus.ts
// Contributions sur les hauts revenus d'un foyer (ADR 022) : la contribution exceptionnelle (CEHR, article 223 sexies
// du CGI), lissage compris, et la contribution différentielle (CDHR, article 224, imposition minimale de 20 %). Le
// module ne connaît ni la grille ni les activités : impot-du-foyer.ts lui donne les revenus et l'impôt du foyer.

import type { ContributionDifferentielleDuFoyer, HautsRevenusDuFoyer, RevenusPrecedentsDuFoyer, SituationDuFoyer, TrancheDeLaContribution } from "../../types.js"
import type { ReglesHautsRevenus, TrancheDeContribution } from "./regles.js"

/** Ce que les deux contributions demandent d'un foyer, pour une imposition des dividendes donnée. */
export interface RevenusDesHautsRevenus {
  situation: SituationDuFoyer
  personnesACharge: number
  revenuFiscalDeReference: number
  /** Abattement de 40 % des dividendes imposés au barème : dans le revenu fiscal de référence, pas dans celui de la CDHR. */
  abattementDesDividendes: number
  /** Bénéfices exonérés en zone : dans le revenu fiscal de référence, pas dans celui de la CDHR. */
  beneficesExoneres: number
  /** Impôt sur le revenu au barème et au prélèvement forfaitaire. */
  impotSurLeRevenu: number
  /**
   * Versement libératoire des micro-entreprises, compté dans l'impôt comparé de la CDHR (décision 4 de l'ADR 022) :
   * l'article 151-0 en fait un « versement libératoire de l'impôt sur le revenu », mais le BOFiP ne le cite pas.
   */
  versementLiberatoire: number
  revenusPrecedents: RevenusPrecedentsDuFoyer
}

/** Le barème de la contribution exceptionnelle appliqué à un revenu : les tranches où il tombe quelque chose. */
export function baremeDeLaContribution(revenu: number, tranches: TrancheDeContribution[]): TrancheDeLaContribution[] {
  return tranches.flatMap(({ aPartirDe, taux }, i) => {
    const fin = tranches[i + 1]?.aPartirDe ?? Number.POSITIVE_INFINITY
    const base = Math.max(0, Math.min(revenu, fin) - aPartirDe)
    return base > 0 ? [{ aPartirDe, taux, base, montant: base * taux }] : []
  })
}

const totalDu = (tranches: TrancheDeLaContribution[]) => tranches.reduce((cumul, tranche) => cumul + tranche.montant, 0)

/** Premier seuil de la contribution exceptionnelle : au-dessous, le foyer n'a aucune des deux contributions. */
function seuilDesHautsRevenus(regles: ReglesHautsRevenus, situation: SituationDuFoyer): number {
  return regles.contributionExceptionnelle.bareme[situation][0].aPartirDe
}

/**
 * Le revenu lissé (article 223 sexies, II, 1), quand les conditions sont réunies : le revenu de l'année atteint `bond`
 * fois la moyenne M des deux précédents, et chacun d'eux ne dépasse pas le seuil. Il vaut M + (RFR − M) / 2.
 */
function baseLissee(revenu: number, seuil: number, precedents: RevenusPrecedentsDuFoyer, bond: number): number | undefined {
  if (!precedents) return undefined
  const moyenne = (precedents.n1 + precedents.n2) / 2
  if (precedents.n1 > seuil || precedents.n2 > seuil || revenu < bond * moyenne) return undefined
  return moyenne + (revenu - moyenne) / 2
}

/** Contribution exceptionnelle : le barème sur le revenu fiscal de référence, ou deux fois le barème sur le revenu lissé. */
function contributionExceptionnelle(revenus: RevenusDesHautsRevenus, regles: ReglesHautsRevenus["contributionExceptionnelle"]): HautsRevenusDuFoyer["contributionExceptionnelle"] {
  const bareme = regles.bareme[revenus.situation]
  const seuil = bareme[0].aPartirDe
  const tranches = baremeDeLaContribution(revenus.revenuFiscalDeReference, bareme)
  const sansLissage = totalDu(tranches)
  const lissee = baseLissee(revenus.revenuFiscalDeReference, seuil, revenus.revenusPrecedents, regles.lissage.bond)
  return {
    montant: lissee === undefined ? sansLissage : 2 * totalDu(baremeDeLaContribution(lissee, bareme)),
    seuil,
    tranches,
    sansLissage,
    revenusPrecedents: revenus.revenusPrecedents,
    bond: regles.lissage.bond,
    ...(lissee === undefined ? {} : { baseLissee: lissee })
  }
}

/**
 * Contribution différentielle (article 224) : l'imposition minimale, 20 % du revenu de référence (ou, dans l'entrée
 * progressive, 82,5 % de ce qui dépasse le seuil), moins l'impôt sur le revenu, la contribution exceptionnelle sans
 * lissage et les majorations (12 500 € pour un couple, 1 500 € par personne à charge) ; jamais négative. Depuis 2026, la
 * contribution exceptionnelle retenue est diminuée de la part des éléments retirés du revenu de référence (IV, B, 2°) :
 * leur part dans le revenu fiscal de référence, comme dans l'exemple du BOFiP (BOI-IR-CDHR-10 § 380 :
 * 9 000 − 9 000 × 60 000 / 800 000), donc la CEHR fois le revenu de référence sur le revenu fiscal de référence.
 */
function contributionDifferentielle(revenus: RevenusDesHautsRevenus, cehrSansLissage: number, regles: ReglesHautsRevenus["contributionDifferentielle"]): ContributionDifferentielleDuFoyer | null {
  if (!regles.enVigueur) return null
  const { situation, revenuFiscalDeReference: rfr } = revenus
  const revenuDeReference = Math.max(0, rfr - revenus.abattementDesDividendes - revenus.beneficesExoneres)
  const seuil = regles.seuil[situation]
  const decote = revenuDeReference <= regles.decote.jusquA[situation] ? { jusquA: regles.decote.jusquA[situation], taux: regles.decote.taux } : null
  const impositionMinimale = revenuDeReference <= seuil ? 0 : decote ? decote.taux * (revenuDeReference - seuil) : regles.tauxMinimal * revenuDeReference
  const contributionExceptionnelle = regles.contributionExceptionnelleAuProrata && rfr > 0 ? (cehrSansLissage * revenuDeReference) / rfr : cehrSansLissage
  const impotSurLeRevenu = revenus.impotSurLeRevenu + revenus.versementLiberatoire
  const majorations = (situation === "couple" ? regles.majorations.couple : 0) + revenus.personnesACharge * regles.majorations.parPersonneACharge
  const montant = Math.max(0, impositionMinimale - (impotSurLeRevenu + contributionExceptionnelle + majorations))
  return {
    montant,
    revenuDeReference,
    seuil,
    tauxMinimal: regles.tauxMinimal,
    decote,
    impositionMinimale,
    impotSurLeRevenu,
    ...(revenus.versementLiberatoire > 0 ? { dontVersementLiberatoire: revenus.versementLiberatoire } : {}),
    contributionExceptionnelle,
    personnesACharge: revenus.personnesACharge,
    majorations,
    acompte: montant * regles.acompte.part,
    partDeLAcompte: regles.acompte.part
  }
}

/**
 * Les deux contributions d'un foyer, montants non arrondis ; `null` quand son revenu fiscal de référence ne dépasse pas
 * le premier seuil de la contribution exceptionnelle (celui de la contribution différentielle n'est pas plus bas).
 */
export function hautsRevenusDuFoyer(revenus: RevenusDesHautsRevenus, regles: ReglesHautsRevenus): HautsRevenusDuFoyer | null {
  if (revenus.revenuFiscalDeReference <= seuilDesHautsRevenus(regles, revenus.situation)) return null
  const exceptionnelle = contributionExceptionnelle(revenus, regles.contributionExceptionnelle)
  return { situation: revenus.situation, contributionExceptionnelle: exceptionnelle, contributionDifferentielle: contributionDifferentielle(revenus, exceptionnelle.sansLissage, regles.contributionDifferentielle) }
}

/** Ce que les deux contributions coûtent au foyer. */
export function totalDesHautsRevenus(hautsRevenus: HautsRevenusDuFoyer | null): number {
  if (!hautsRevenus) return 0
  return hautsRevenus.contributionExceptionnelle.montant + (hautsRevenus.contributionDifferentielle?.montant ?? 0)
}

/** Le détail arrondi à l'euro, pour le résultat du foyer (les taux restent tels quels). */
export function hautsRevenusArrondis(hautsRevenus: HautsRevenusDuFoyer): HautsRevenusDuFoyer {
  const { contributionExceptionnelle: cehr, contributionDifferentielle: cdhr } = hautsRevenus
  const r = Math.round
  return {
    situation: hautsRevenus.situation,
    contributionExceptionnelle: {
      ...cehr,
      montant: r(cehr.montant),
      tranches: cehr.tranches.map(tranche => ({ ...tranche, base: r(tranche.base), montant: r(tranche.montant) })),
      sansLissage: r(cehr.sansLissage),
      ...(cehr.baseLissee === undefined ? {} : { baseLissee: r(cehr.baseLissee) })
    },
    contributionDifferentielle: cdhr && {
      ...cdhr,
      montant: r(cdhr.montant),
      revenuDeReference: r(cdhr.revenuDeReference),
      impositionMinimale: r(cdhr.impositionMinimale),
      impotSurLeRevenu: r(cdhr.impotSurLeRevenu),
      ...(cdhr.dontVersementLiberatoire === undefined ? {} : { dontVersementLiberatoire: r(cdhr.dontVersementLiberatoire) }),
      contributionExceptionnelle: r(cdhr.contributionExceptionnelle),
      acompte: r(cdhr.acompte)
    }
  }
}
