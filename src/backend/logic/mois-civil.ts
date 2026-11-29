// src/backend/logic/mois-civil.ts

/*
 * Le mois civil (« AAAA-MM ») : celui d'une date de création ou d'une installation dans une zone. Objet-valeur partagé
 * par le moteur, les exports et l'interface ; ce module ne dépend de rien d'autre.
 */

/** Un mois du calendrier : son année et son numéro, de 1 (janvier) à 12. */
export interface MoisCivil {
  annee: number
  mois: number
}

const NOMS_DES_MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]

/** Le mois « AAAA-MM » d'une date de création, ou `null` s'il est absent ou mal formé. */
export function lireMois(valeur: string | undefined): MoisCivil | null {
  const lu = valeur === undefined ? null : /^(\d{4})-(\d{2})$/.exec(valeur)
  if (!lu) return null
  const mois = Number(lu[2])
  return mois >= 1 && mois <= 12 ? { annee: Number(lu[1]), mois } : null
}

/** « 2026-09 ». */
export function ecrireMois({ annee, mois }: MoisCivil): string {
  return `${annee}-${String(mois).padStart(2, "0")}`
}

/** « septembre 2026 » ; « septembre » seul si `avecAnnee` est faux. */
export function libelleDuMois({ annee, mois }: MoisCivil, avecAnnee = true): string {
  return avecAnnee ? `${NOMS_DES_MOIS[mois - 1]} ${annee}` : NOMS_DES_MOIS[mois - 1]
}

/** Rang du mois depuis l'an 0 : deux mois se comparent et s'additionnent comme des nombres. */
export const rangDuMois = ({ annee, mois }: MoisCivil) => annee * 12 + mois - 1
export const moisDuRang = (rang: number): MoisCivil => ({ annee: Math.floor(rang / 12), mois: (rang % 12) + 1 })

const MS_PAR_JOUR = 86_400_000

/** Jours d'activité de l'année de création, l'activité commençant le 1er jour de son mois de création. */
export function joursDActivite(creation: MoisCivil): number {
  return (Date.UTC(creation.annee + 1, 0, 1) - Date.UTC(creation.annee, creation.mois - 1, 1)) / MS_PAR_JOUR
}
