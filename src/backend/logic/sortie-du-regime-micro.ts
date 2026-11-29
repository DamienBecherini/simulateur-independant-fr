// src/backend/logic/sortie-du-regime-micro.ts

/*
 * Sortie du régime micro sur plusieurs années (phase 13, point 7) : au 1er janvier qui suit deux années de suite
 * au-delà des plafonds, l'activité passe au réel ; une année sous les plafonds la fait revenir (service-public.fr,
 * F32353). Seul calcul du moteur, avec `simulation-pluriannuelle.ts`, qui lit lui-même les règles de plusieurs années
 * (`reglesDeLAnnee`) : celles de l'année testée et de la suivante.
 */

import type { MicroEntreprise, MonthlyGridData, SortieDuRegimeMicro } from "../../types.js"
import { depassePlafondMicro } from "./calculsAE.js"
import { chiffreAffairesReuni, microsReunies, prorataDeLEntreprise } from "./dispositifs.js"
import { lireMois } from "./mois-civil.js"
import { reglesDeLAnnee, type ReglesFiscales } from "./regles.js"
import type { Relations } from "./regles-de-structure.js"

/** Ce que le régime micro devient, une année donnée, pour les micro-entreprises de la session (par identifiant). */
export interface RegimeMicroDeLAnnee {
  /** Passées au réel : deux années de suite au-delà des plafonds avant cette année. Elles sont simulées en EI au réel. */
  sorties: Record<string, SortieDuRegimeMicro>
  /** Deuxième année de suite au-delà des plafonds : sortie au 1er janvier de l'année suivante. */
  annonces: Record<string, SortieDuRegimeMicro>
  /** Revenues au régime micro cette année, après une année au réel : l'une des deux années précédentes est sous les plafonds. */
  retours: string[]
}

/** Le strict nécessaire d'une session pour suivre le régime de ses micro-entreprises. */
export interface SessionPourLeRegimeMicro {
  entities: { id: string; type: string; legalStatus?: string }[]
  /** Pour réunir les micro-entreprises d'un même titulaire ; absentes, chaque micro-entreprise est seule. */
  relationships?: Relations
  annees: { annee: number; monthlyData: MonthlyGridData }[]
}

type Micro = Pick<MicroEntreprise, "id" | "dateDeCreation" | "horsPlafondAnneePrecedente">

/**
 * L'année `x` est-elle au-delà des plafonds en vigueur l'année testée (dont on donne les règles) ? Avant la création,
 * non ; l'année de création, au prorata ; l'année qui précède la session, d'après la case de la fiche ; plus tôt, on
 * ne sait pas : non. Le chiffre d'affaires est celui de toutes les micro-entreprises du titulaire, qui ne forment
 * qu'une entreprise : elles sortent du régime, et y reviennent, ensemble.
 */
function auDelaDesPlafonds(session: SessionPourLeRegimeMicro, micro: Micro, x: number, reglesTestees: ReglesFiscales): boolean {
  const creees = (microsReunies(session, micro.id) as Micro[]).filter(m => !((lireMois(m.dateDeCreation)?.annee ?? x) > x))
  if (creees.length === 0) return false
  const annee = session.annees.find(a => a.annee === x)
  if (!annee) return x === session.annees[0].annee - 1 && creees.some(m => m.horsPlafondAnneePrecedente === true)
  return depassePlafondMicro(chiffreAffairesReuni(annee.monthlyData, creees.map(m => m.id)), reglesTestees, prorataDeLEntreprise(creees, x))
}

/**
 * Le régime d'une micro-entreprise sur chaque année de la session. Le régime micro s'applique en N si le chiffre
 * d'affaires de N-1 ou de N-2 ne dépasse pas les plafonds en vigueur en N (F32353) : deux années de suite au-delà font
 * passer au réel au 1er janvier suivant, une année sous les plafonds y fait revenir. Les années avant la session sont
 * inconnues, sauf celle qui la précède (case « hors plafond l'année précédente ») ; une année sans règles est ignorée.
 */
function regimesDeLaMicro(session: SessionPourLeRegimeMicro, micro: Micro) {
  const sorties = new Map<number, SortieDuRegimeMicro>()
  const annonces = new Map<number, SortieDuRegimeMicro>()
  for (const { annee } of session.annees) {
    const regles = reglesDeLAnnee(annee).regles
    const suivantes = reglesDeLAnnee(annee + 1).regles
    if (!regles || !suivantes) continue
    if (auDelaDesPlafonds(session, micro, annee - 1, regles) && auDelaDesPlafonds(session, micro, annee - 2, regles)) {
      // Toujours au réel l'année suivante : la sortie reste datée du premier 1er janvier, avec ses deux années d'origine.
      sorties.set(annee, sorties.get(annee - 1) ?? { depuis: annee, depassements: [annee - 2, annee - 1] })
    } else if (auDelaDesPlafonds(session, micro, annee, suivantes) && auDelaDesPlafonds(session, micro, annee - 1, suivantes)) {
      annonces.set(annee, { depuis: annee + 1, depassements: [annee - 1, annee] })
    }
  }
  return { sorties, annonces }
}

/** Pour chaque année de la session, le régime de ses micro-entreprises (sorties, annonces, retours). */
export function regimesMicroDesAnnees(session: SessionPourLeRegimeMicro): Map<number, RegimeMicroDeLAnnee> {
  const parAnnee = new Map<number, RegimeMicroDeLAnnee>(session.annees.map(({ annee }) => [annee, { sorties: {}, annonces: {}, retours: [] }]))
  const micros = session.entities.filter((e): e is Micro & { type: "micro-entreprise" } => e.type === "micro-entreprise")
  for (const micro of micros) {
    const { sorties, annonces } = regimesDeLaMicro(session, micro)
    for (const [annee, regime] of parAnnee) {
      const sortie = sorties.get(annee)
      const annonce = annonces.get(annee)
      if (sortie) regime.sorties[micro.id] = sortie
      if (annonce) regime.annonces[micro.id] = annonce
      if (!sortie && sorties.has(annee - 1)) regime.retours.push(micro.id)
    }
  }
  return parAnnee
}

/** « Sortie du régime micro au 1er janvier 2028 : chiffre d'affaires au-delà des plafonds en 2026 et 2027. » */
export function noteSortie({ depuis, depassements }: SortieDuRegimeMicro, annee: number): string {
  const cause = `chiffre d'affaires au-delà des plafonds en ${depassements[0]} et ${depassements[1]}`
  if (depuis === annee) return `Sortie du régime micro au 1er janvier ${depuis} : ${cause}. L'activité est simulée en entreprise individuelle au réel : charges réelles déductibles, cotisations des indépendants sur le bénéfice.`
  return `Régime réel depuis le 1er janvier ${depuis} (sortie du régime micro : ${cause}) : l'activité reste simulée en entreprise individuelle au réel tant que le chiffre d'affaires dépasse les plafonds.`
}

/** L'annonce de la sortie, l'année du second dépassement. */
export function noteAnnonce({ depuis, depassements }: SortieDuRegimeMicro): string {
  return `Deuxième année de suite au-delà des plafonds (${depassements[0]} et ${depassements[1]}) : sortie du régime micro au 1er janvier ${depuis}, l'activité passera au régime réel.`
}

/** Le retour au régime micro, après une année au réel. */
export function noteRetour(annee: number): string {
  return `Retour au régime micro au 1er janvier ${annee} : le chiffre d'affaires de ${annee - 1} ne dépasse pas les plafonds.`
}
