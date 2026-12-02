// src/lib/montages/construction.ts
// Petites fabriques pour décrire un montage type en quelques lignes : acteurs, relations et grille d'une année.

import { relationsDeQuiExerce } from "@/backend/logic/conversion-de-statut"
import type { BienLoue, Comparateur, Company, FinancialFlow, MicroEntreprise, Person, Relationship, SessionState } from "@/types"

/**
 * Année des montages types : celle dont les règles ont servi à figer leurs chiffres de référence et leurs textes
 * (plafonds, taux). Elle ne suit pas l'année en cours : les montages de 2026 restent en 2026, l'année 2027 aura les
 * siens. Ce n'est donc pas l'année d'une nouvelle session.
 */
export const ANNEE_DES_MONTAGES = 2026

/** Couleurs des pastilles, prises dans la palette des réglages d'un acteur (voir entity-factory.ts). */
const COULEURS = { personne: "#3b82f6", conjoint: "#16a34a", SASU: "#b91c1c", EURL: "#16a34a", EI: "#7e22ce", micro: "#d97706" } as const
const ICONES = { SASU: "Briefcase", EURL: "Building", EI: "User" } as const

/** Une personne, ses initiales tirées de son prénom ; `conjoint` change la couleur de sa pastille. */
export function personne(id: string, prenom: string, conjoint = false): Person {
  return { id, type: "person", name: prenom, fiscalParts: 1, avatar: { type: "initials", value: prenom.slice(0, 2).toUpperCase(), color: conjoint ? COULEURS.conjoint : COULEURS.personne }, locked: false }
}

export function microEntreprise(id: string, name: string, options: Pick<MicroEntreprise, "opteVFL"> & Partial<Pick<MicroEntreprise, "rfrN2">>): MicroEntreprise {
  return { id, type: "micro-entreprise", name, beneficieACRE: false, ...options, avatar: { type: "icon", value: "Store", color: COULEURS.micro }, locked: false }
}

export function societe(id: string, name: string, legalStatus: Company["legalStatus"], capitalSocial: number): Company {
  return { id, type: "company", name, legalStatus, capitalSocial, avatar: { type: "icon", value: ICONES[legalStatus], color: COULEURS[legalStatus] }, locked: false }
}

/** Un bien loué nu (ADR 024), avec ou sans l'option pour le régime réel ; même pastille qu'un bien ajouté dans la grille. */
export function bienLoue(id: string, name: string, optionReel: boolean): BienLoue {
  return { id, type: "bien-loue", name, ...(optionReel ? { optionReel } : {}), avatar: { type: "icon", value: "House", color: "#4338ca" }, locked: false }
}

export function relation(fromId: string, toId: string, type: Relationship["type"]): Relationship {
  // Une même personne peut être président et associé de la même société : l'identifiant de la seconde relation le dit.
  return { id: `rel-${fromId}-${toId}${type === "Associé" ? "-associe" : ""}`, fromId, toId, type }
}

/**
 * Les relations de la personne qui exerce seule une activité de ce statut (voir regles-de-structure.ts) : elle la dirige
 * et, en société, en est l'associée. Le président d'une SASU est donc relié deux fois : « Président » et « Associé ».
 */
export function exercant(personneId: string, activiteId: string, statut: Company["legalStatus"] | "micro"): Relationship[] {
  return relationsDeQuiExerce(statut).map(type => relation(personneId, activiteId, type))
}

/** Un flux de la grille, sans son identifiant : il est saisi chaque mois, ou un seul mois (`mois`, de 0 à 11). */
export interface FluxDuMontage {
  entityId: string
  type: FinancialFlow["type"]
  amount: number
  label: string
  /** Salaire brut mensuel, pour un salaire seulement. */
  grossAmount?: number
  /** Mois du flux ponctuel ; absent, le flux revient chaque mois. */
  mois?: number
  /** Distingue dans son identifiant deux flux du même type le même mois (plusieurs charges, par exemple). */
  cle?: string
}

export function fluxDuMois(flux: FluxDuMontage, mois: number): FinancialFlow {
  const { entityId, type, amount, label, grossAmount, cle } = flux
  return { id: `${entityId}-${type}${cle ? `-${cle}` : ""}-${mois}`, label, amount, entityId, type, ...(grossAmount === undefined ? {} : { grossAmount }) }
}

/** Ce qui décrit la session d'un montage : ses acteurs, leurs relations, les flux de l'année et, si besoin, le comparateur. */
export interface ContenuDuMontage {
  entities: SessionState["entities"]
  relationships: Relationship[]
  flux: FluxDuMontage[]
  comparateur?: Comparateur
}

/** La session d'un montage : une seule année, nommée d'après le montage. */
export function sessionDuMontage(name: string, { entities, relationships, flux, comparateur }: ContenuDuMontage): SessionState {
  const monthlyData = Array.from({ length: 12 }, (_, month) => ({
    month,
    flows: flux.filter(f => f.mois === undefined || f.mois === month).map(f => fluxDuMois(f, month))
  }))
  return { name, entities, relationships, annees: [{ annee: ANNEE_DES_MONTAGES, monthlyData }], ...(comparateur ? { comparateur } : {}) }
}

/** Le comparateur ouvert sur une activité, au meilleur net : avec ou sans l'exigence de 4 trimestres de retraite. */
export function comparateurAuMeilleurNet(activityId: string, avecRetraite: boolean): Comparateur {
  return { activiteComparee: activityId, reglagesParActivite: { [activityId]: { repartition: { mode: "meilleurNet", partDistribuee: 1, avecRetraite } } } }
}
