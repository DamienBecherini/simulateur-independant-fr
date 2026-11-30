// src/backend/logic/hauts-revenus-en-clair.ts
// Ce que la carte d'un foyer, le rapport Markdown et les outils des IA disent des contributions sur les hauts revenus
// (ADR 022) : la précision de chaque ligne de la carte, et le bloc « Hauts revenus » du détail. Les montants viennent
// du moteur (hauts-revenus.ts) ; ce module ne fait que les nommer.

import type { FoyerFiscalResult, HautsRevenusDuFoyer, TrancheDeLaContribution } from "../../types.js"
import { euros, pourcent } from "./format.js"
import { baremeDeLaContribution } from "./hauts-revenus.js"

/** Une ligne du bloc « Hauts revenus » : un libellé, un montant ou un mot (« oui », « rien »), et une précision. */
interface LigneDesHautsRevenus {
  libelle: string
  valeur: string
  precision?: string
}

/** Le bloc « Hauts revenus » d'un foyer : ses lignes, et les hypothèses du calcul qui le concernent. */
export interface BlocDesHautsRevenus {
  lignes: LigneDesHautsRevenus[]
  hypotheses: string[]
}

type ContributionExceptionnelle = HautsRevenusDuFoyer["contributionExceptionnelle"]

/** « 3 % × 250 000 € + 4 % × 100 000 € ». */
function calculDuBareme(tranches: TrancheDeLaContribution[]): string {
  return tranches.map(tranche => `${pourcent(tranche.taux)} × ${euros(tranche.base)}`).join(" + ")
}

/** « 3 % puis 4 % du revenu fiscal de référence au-delà de 250 000 € », ou la raison du lissage. */
function precisionDeLExceptionnelle(cehr: ContributionExceptionnelle, annee: number): string {
  if (cehr.baseLissee !== undefined) return `lissée : revenu de ${annee} bien au-dessus de celui de ${annee - 2} et ${annee - 1}`
  return `${cehr.tranches.map(tranche => pourcent(tranche.taux)).join(" puis ")} du revenu fiscal de référence au-delà de ${euros(cehr.seuil)}`
}

/** Les précisions des deux lignes de la carte du foyer ; `null` pour un foyer sous le seuil. */
export function precisionsDesHautsRevenus(foyer: FoyerFiscalResult, annee: number): { exceptionnelle: string; differentielle: string | null } | null {
  const hautsRevenus = foyer.hautsRevenus
  if (!hautsRevenus) return null
  const cdhr = hautsRevenus.contributionDifferentielle
  return {
    exceptionnelle: precisionDeLExceptionnelle(hautsRevenus.contributionExceptionnelle, annee),
    differentielle: cdhr && cdhr.montant > 0 ? `imposition minimale de ${pourcent(cdhr.tauxMinimal)} ; acompte de ${euros(cdhr.acompte)} (${pourcent(cdhr.partDeLAcompte)}) à payer du 1er au 15 décembre ${annee}` : null
  }
}

/** La ligne du lissage : appliqué, écarté (et pourquoi), ou pas vérifiable faute des deux années précédentes. */
function ligneDuLissage(cehr: ContributionExceptionnelle, revenu: number, annee: number): LigneDesHautsRevenus {
  const precedents = cehr.revenusPrecedents
  if (!precedents) return { libelle: "Lissage", valeur: "non vérifié", precision: `${annee - 2} et ${annee - 1} ne sont pas tous deux dans la simulation : ajoutez-les pour qu'il soit vérifié` }
  const bond = cehr.bond.toLocaleString("fr-FR")
  if (cehr.baseLissee !== undefined) return { libelle: "Lissage", valeur: "oui", precision: `${euros(revenu)} atteint ${bond} fois la moyenne, et les deux années sont sous ${euros(cehr.seuil)}` }
  const auDessus = [annee - 1, annee - 2].filter((_, i) => (i === 0 ? precedents.n1 : precedents.n2) > cehr.seuil)
  if (auDessus.length > 0) return { libelle: "Lissage", valeur: "non", precision: `${auDessus.join(" et ")} ${auDessus.length > 1 ? "dépassent" : "dépasse"} déjà ${euros(cehr.seuil)}` }
  return { libelle: "Lissage", valeur: "non", precision: `${euros(revenu)} n'atteint pas ${bond} fois la moyenne` }
}

/** La précision du revenu fiscal de référence : les deux années précédentes quand elles sont connues, sinon le seuil. */
function precisionDuRevenu(hautsRevenus: HautsRevenusDuFoyer, annee: number): string {
  const { revenusPrecedents: precedents, seuil } = hautsRevenus.contributionExceptionnelle
  if (precedents) return `${annee - 1} : ${euros(precedents.n1)} ; ${annee - 2} : ${euros(precedents.n2)} ; moyenne ${euros((precedents.n1 + precedents.n2) / 2)}`
  return `seuil ${hautsRevenus.situation === "couple" ? "du couple" : "de la personne seule"} : ${euros(seuil)}`
}

/** Les lignes de la contribution exceptionnelle : le revenu, le lissage, le montant et son calcul. */
function lignesDeLExceptionnelle(foyer: FoyerFiscalResult, hautsRevenus: HautsRevenusDuFoyer, annee: number): LigneDesHautsRevenus[] {
  const cehr = hautsRevenus.contributionExceptionnelle
  const calcul = cehr.baseLissee === undefined ? calculDuBareme(cehr.tranches) : `2 × (${calculDuBareme(baremeDeLaContribution(cehr.baseLissee, cehr.tranches))}) sur le revenu lissé de ${euros(cehr.baseLissee)}, au lieu de ${euros(cehr.sansLissage)}`
  return [
    { libelle: "Revenu fiscal de référence", valeur: euros(foyer.revenuFiscalDeReference), precision: precisionDuRevenu(hautsRevenus, annee) },
    ligneDuLissage(cehr, foyer.revenuFiscalDeReference, annee),
    { libelle: "Contribution exceptionnelle", valeur: euros(cehr.montant), precision: calcul }
  ]
}

/** « majoration du couple », « majoration pour 2 personnes à charge », « majorations du couple et pour 1 personne à charge ». */
function natureDesMajorations(couple: boolean, personnesACharge: number): string {
  const aCharge = personnesACharge > 0 ? `pour ${personnesACharge} ${personnesACharge > 1 ? "personnes" : "personne"} à charge` : ""
  if (couple && aCharge) return `majorations du couple et ${aCharge}`
  return couple ? "majoration du couple" : `majoration ${aCharge}`
}

/** Les lignes de la contribution différentielle : le revenu de référence, l'imposition minimale, ce qui s'en déduit, le montant. */
function lignesDeLaDifferentielle(foyer: FoyerFiscalResult, hautsRevenus: HautsRevenusDuFoyer, annee: number): LigneDesHautsRevenus[] {
  const cdhr = hautsRevenus.contributionDifferentielle
  if (!cdhr) return []
  const cehr = hautsRevenus.contributionExceptionnelle
  const revenuRetraite = cdhr.revenuDeReference !== foyer.revenuFiscalDeReference
  const reference = revenuRetraite ? [{ libelle: "Revenu de référence de la contribution différentielle", valeur: euros(cdhr.revenuDeReference), precision: "le revenu fiscal de référence, sans l'abattement de 40 % des dividendes au barème ni les bénéfices exonérés en zone" }] : []
  const taux = pourcent(cdhr.tauxMinimal)
  if (cdhr.impositionMinimale <= 0) return [...reference, { libelle: "Contribution différentielle", valeur: "rien", precision: `revenu de référence sous le seuil de ${euros(cdhr.seuil)}` }]
  const minimum = cdhr.decote
    ? `entrée progressive jusqu'à ${euros(cdhr.decote.jusquA)} : ${pourcent(cdhr.decote.taux)} × ${euros(cdhr.revenuDeReference - cdhr.seuil)}`
    : `${taux} de ${euros(cdhr.revenuDeReference)}${revenuRetraite ? "" : " de revenu de référence"}`
  const sansLissage = cehr.baseLissee !== undefined ? " (sans lissage : le texte le veut)" : cdhr.contributionExceptionnelle !== cehr.sansLissage ? " (réduite à proportion du revenu de référence)" : ""
  const composantes = [
    `impôt ${euros(cdhr.impotSurLeRevenu)}${cdhr.dontVersementLiberatoire ? ` (dont versement libératoire ${euros(cdhr.dontVersementLiberatoire)})` : ""}`,
    `CEHR ${euros(cdhr.contributionExceptionnelle)}${sansLissage}`,
    ...(cdhr.majorations > 0 ? [`${natureDesMajorations(hautsRevenus.situation === "couple", cdhr.personnesACharge)} ${euros(cdhr.majorations)}`] : [])
  ]
  const libelleDeLaDeduction = cdhr.majorations > 0 ? "Impôt, CEHR et majorations" : "Impôt sur le revenu et CEHR"
  return [
    ...reference,
    { libelle: `Imposition minimale (${taux})`, valeur: euros(cdhr.impositionMinimale), precision: minimum },
    { libelle: libelleDeLaDeduction, valeur: `− ${euros(cdhr.impotSurLeRevenu + cdhr.contributionExceptionnelle + cdhr.majorations)}`, precision: composantes.join(" + ") },
    cdhr.montant > 0
      ? { libelle: "Contribution différentielle", valeur: euros(cdhr.montant), precision: `acompte de ${pourcent(cdhr.partDeLAcompte)} à payer du 1er au 15 décembre ${annee} : ${euros(cdhr.acompte)}` }
      : { libelle: "Contribution différentielle", valeur: "rien", precision: "l'imposition minimale est déjà atteinte" }
  ]
}

/** Les hypothèses du calcul qui concernent ce foyer (ADR 022). */
function hypotheses(hautsRevenus: HautsRevenusDuFoyer): string[] {
  const cdhr = hautsRevenus.contributionDifferentielle
  return [
    ...(hautsRevenus.contributionExceptionnelle.baseLissee !== undefined ? ["Le lissage suppose le foyer imposable en France les deux années précédentes."] : []),
    ...(cdhr && cdhr.montant > 0
      ? ["Revenus exceptionnels comptés en entier : un revenu qui ne revient pas chaque année (une distribution unique de dividendes, par exemple) et dépasse la moyenne des trois années précédentes peut, sur demande, n'être compté que pour le quart. Ce n'est pas simulé."]
      : []),
    ...(cdhr && cdhr.impositionMinimale > 0 && cdhr.dontVersementLiberatoire
      ? ["Le versement libératoire des micro-entreprises est compté dans l'impôt sur le revenu de la contribution différentielle : la loi en fait un versement de l'impôt sur le revenu, mais l'administration ne l'a pas précisé."]
      : [])
  ]
}

/** Le bloc « Hauts revenus » d'un foyer ; `null` pour un foyer sous le seuil. */
export function blocDesHautsRevenus(foyer: FoyerFiscalResult, annee: number): BlocDesHautsRevenus | null {
  const hautsRevenus = foyer.hautsRevenus
  if (!hautsRevenus) return null
  return { lignes: [...lignesDeLExceptionnelle(foyer, hautsRevenus, annee), ...lignesDeLaDifferentielle(foyer, hautsRevenus, annee)], hypotheses: hypotheses(hautsRevenus) }
}
