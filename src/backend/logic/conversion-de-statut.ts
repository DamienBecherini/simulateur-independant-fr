// src/backend/logic/conversion-de-statut.ts

import { CAPITAL_SOCIAL_PAR_DEFAUT, estEntrepriseOuMicro, estSocieteIS, type Company, type ConditionsPortage, type DonneesDeLAnnee, type FinancialFlow, type MicroEntreprise, type Portage, type Relationship, type StatutCompare } from "../../types.js"
import { genreDeStructure, rolesDeQuiExerce, rolesQui, type GenreDeStructure } from "./regles-de-structure.js"

/*
 * Conversion d'une activité dans un autre statut : l'entité change de type, ses relations prennent le titre du
 * dirigeant de ce statut et ses flux leur équivalent (chiffre d'affaires, charges), sans rien ajouter. Le reste des
 * données de l'année ne change pas. Sert au comparateur (une colonne par statut) et à la simulation des années, qui
 * simule au réel une micro-entreprise sortie du régime micro (simulation-pluriannuelle.ts). Le changement de statut
 * demandé depuis la fiche d'une activité reprend les mêmes conversions d'entité et de flux (changement-de-statut.ts).
 * Dans la colonne « Portage salarial » (voir l'ADR 016), l'activité devient une activité en portage : ses prestations
 * sont le chiffre d'affaires facturé par la société de portage, ses charges des frais professionnels remboursés ; sa
 * vente de marchandises, gardée telle quelle, est écartée par le calcul du portage, qui le dit.
 */

/** Une activité : société ou entreprise individuelle au réel, ou micro-entreprise. */
export type Activite = Company | MicroEntreprise

type Nature = "vente" | "services" | "bic" | "bnc" | "charges" | "remuneration" | "dividendes" | "autre"

const NATURE_DES_FLUX: Partial<Record<FinancialFlow["type"], Nature>> = {
  ca_vente: "vente",
  ca_micro_vente: "vente",
  ca_services: "services",
  ca_micro_services_bic: "bic",
  ca_micro_services_bnc: "bnc",
  deductible_expense: "charges",
  expense: "charges",
  director_remuneration: "remuneration",
  dividends_payment: "dividendes"
}

/** Les deux colonnes de la micro-entreprise, avec et sans versement libératoire. */
export function estMicro(statut: StatutCompare): statut is "micro" | "micro-vfl" {
  return statut === "micro" || statut === "micro-vfl"
}

/** Les statuts d'une activité qu'on exploite soi-même : tous ceux du comparateur, sauf le portage salarial. */
export type StatutDeLActivite = Exclude<StatutCompare, "portage">

/** Le statut d'une activité, tel que le comparateur le nomme. */
export function statutActuel(activite: Activite): StatutCompare {
  if (activite.type === "micro-entreprise") return activite.opteVFL ? "micro-vfl" : "micro"
  return activite.legalStatus
}

/**
 * L'activité à comparer, ou `undefined` si l'identifiant ne désigne aucune activité qu'on peut convertir : pas encore
 * une activité en portage salarial, que le comparateur ne convertit pas encore dans les autres statuts : il compare en
 * portage les activités qu'on exploite soi-même (colonne « Portage salarial », voir l'ADR 016).
 */
export function activiteComparee(session: DonneesDeLAnnee, activityId: string): Activite | undefined {
  return session.entities.filter(estEntrepriseOuMicro).find(e => e.id === activityId)
}

/** La forme d'une activité dans ce statut, pour les règles de structure (regles-de-structure.ts). */
export function genreDuStatut(statut: StatutCompare): GenreDeStructure {
  if (estMicro(statut)) return "micro-entreprise"
  return statut
}

/**
 * Relations de la personne qui exerce seule une activité de ce statut : elle la dirige (titulaire d'une micro-entreprise,
 * d'une entreprise individuelle ou d'une activité en portage, dont elle est le salarié porté ; président de SASU ; gérant
 * d'EURL) et, en société, en est l'associée : le président d'une SASU reçoit aussi « Associé ».
 */
export function relationsDeQuiExerce(statut: StatutCompare): Relationship["type"][] {
  return rolesDeQuiExerce(genreDuStatut(statut))
}

/** Relation qui fait diriger une activité de ce statut, ou en être titulaire : la première de `relationsDeQuiExerce`. */
export function relationDuDirigeant(statut: StatutCompare): Relationship["type"] {
  return relationsDeQuiExerce(statut)[0]
}

/**
 * La personne possède-t-elle l'activité : elle l'exerce en son nom (entreprise individuelle, micro-entreprise, portage),
 * ou elle est associée de la société ? Le président d'une SASU qui n'en est pas associé ne la possède pas : converti
 * dans une autre société, il n'en devient pas associé.
 */
export function possedeLActivite(relationships: Relationship[], personneId: string, activite: Activite): boolean {
  const genre = genreDeStructure(activite)
  const associes = rolesQui(genre, "associe")
  if (associes.length === 0) return true
  return relationships.some(rel => associes.includes(rel.type as (typeof associes)[number]) && ((rel.fromId === personneId && rel.toId === activite.id) || (rel.fromId === activite.id && rel.toId === personneId)))
}

/** Type d'un flux de l'activité dans le statut cible ; `null` si le flux n'y a pas d'équivalent. */
function typeCible(nature: Nature, statut: StatutCompare): FinancialFlow["type"] | null {
  if (estMicro(statut)) {
    const pourMicro: Partial<Record<Nature, FinancialFlow["type"]>> = { vente: "ca_micro_vente", bic: "ca_micro_services_bic", bnc: "ca_micro_services_bnc", charges: "expense" }
    return pourMicro[nature] ?? null
  }
  // Au réel comme en portage : les prestations facturées, la vente (que le calcul du portage écarte), les charges
  // déductibles ou remboursées.
  const pourReel: Partial<Record<Nature, FinancialFlow["type"]>> = { vente: "ca_vente", services: "ca_services", bic: "ca_services", bnc: "ca_services", charges: "deductible_expense" }
  return pourReel[nature] ?? null
}

/**
 * Convertit un flux de l'activité vers le statut cible. Les prestations d'une société deviennent, en micro,
 * du BNC ou du BIC selon la part choisie ; la rémunération et les dividendes sont recalculés à part.
 */
export function convertirFlux(flux: FinancialFlow, statut: StatutCompare, partBnc: number): FinancialFlow[] {
  const nature = NATURE_DES_FLUX[flux.type] ?? "autre"
  if (nature === "autre") return [flux]
  if (nature === "remuneration" || nature === "dividendes") return []

  if (nature === "services" && estMicro(statut)) {
    const parts: [FinancialFlow["type"], number][] = [
      ["ca_micro_services_bnc", flux.amount * partBnc],
      ["ca_micro_services_bic", flux.amount * (1 - partBnc)]
    ]
    return parts.filter(([, amount]) => amount > 0).map(([type, amount]) => ({ ...flux, id: `${flux.id}-${type}`, type, amount, grossAmount: undefined }))
  }

  const type = typeCible(nature, statut)
  return type ? [{ ...flux, type }] : []
}

/** Personnes reliées à l'activité : la principale (dirigeant ou titulaire) et les autres associés. */
export function personnesDeLActivite(session: DonneesDeLAnnee, activiteId: string): { principale: string | undefined; associes: string[] } {
  const personIds = new Set(session.entities.filter(e => e.type === "person").map(e => e.id))
  const liees = (types: Relationship["type"][]) =>
    session.relationships.filter(rel => types.includes(rel.type) && (rel.fromId === activiteId || rel.toId === activiteId)).map(rel => (rel.fromId === activiteId ? rel.toId : rel.fromId)).filter(id => personIds.has(id))

  const principale = liees(["Président", "Gérant", "Titulaire"])[0] ?? liees(["Associé"])[0]
  const associes = [...new Set(liees(["Associé"]))].filter(id => id !== principale)
  return { principale, associes }
}

/** Ce que l'activité garde dans tout statut : son identité et ce dont dépend son calcul. */
function champsQuiSuivent(source: Activite) {
  return {
    id: source.id,
    name: source.name,
    avatar: source.avatar,
    locked: source.locked,
    // Les déplacements professionnels suivent l'activité dans chaque statut : le moteur les convertit au barème de
    // l'année, en charge déductible (société, EI) ou en simple dépense (micro-entreprise).
    ...(source.deplacementsProfessionnels ? { deplacementsProfessionnels: source.deplacementsProfessionnels } : {}),
    // La date de création suit l'activité : ACRE, plafonds au prorata et CFE en dépendent dans chaque statut.
    ...(source.dateDeCreation ? { dateDeCreation: source.dateDeCreation } : {}),
    // L'implantation en zone aussi : l'exonération d'impôt tient au lieu, pas au statut (ADR 017).
    ...(source.implantationEnZone ? { implantationEnZone: source.implantationEnZone } : {}),
    // La profession aussi : sa caisse, son taux micro et ses avertissements s'appliquent dans chaque statut (ADR 015).
    ...(source.profession === undefined ? {} : { profession: source.profession }),
    ...(source.partConventionnee === undefined ? {} : { partConventionnee: source.partConventionnee })
  }
}

/** La micro-entreprise de la colonne : l'ACRE et le revenu fiscal de référence d'une micro-entreprise la suivent. */
function microCible(source: Activite, statut: "micro" | "micro-vfl"): MicroEntreprise {
  const micro = source.type === "micro-entreprise" ? source : undefined
  return { ...champsQuiSuivent(source), type: "micro-entreprise", beneficieACRE: micro?.beneficieACRE ?? false, opteVFL: statut === "micro-vfl", ...(micro?.rfrN2 !== undefined ? { rfrN2: micro.rfrN2 } : {}) }
}

/** La société ou l'entreprise individuelle au réel de la colonne. */
function reelCible(source: Activite, statut: Company["legalStatus"]): Company {
  // Le capital d'une société à l'IS la suit dans l'autre statut de société (capital par défaut sinon) ; l'EI n'en a pas.
  const capitalSource = source.type === "company" && estSocieteIS(source.legalStatus) ? source.capitalSocial : CAPITAL_SOCIAL_PAR_DEFAUT
  return { ...champsQuiSuivent(source), type: "company", legalStatus: statut, capitalSocial: estSocieteIS(statut) ? capitalSource : 0, ...reservesQuiSuivent(source, statut) }
}

/** L'activité dans le statut de la colonne. */
export function entiteCible(source: Activite, statut: StatutDeLActivite): Activite {
  return estMicro(statut) ? microCible(source, statut) : reelCible(source, statut)
}

/**
 * L'activité en portage salarial de la colonne, avec les conditions de la société de portage réglées dans le
 * comparateur. Elle ne garde que son identité : sans création, ni ACRE, ni CFE ; le salarié porté relève du régime
 * général, sans caisse de profession libérale ; ses déplacements deviennent des frais remboursés (simulation-d-un-statut.ts).
 */
function portageCible(source: Activite, conditions: ConditionsPortage | undefined): Portage {
  return { id: source.id, type: "portage", name: source.name, avatar: source.avatar, locked: source.locked, ...(conditions ? { conditions } : {}) }
}

/** Les réserves de départ d'une société à l'IS la suivent dans l'autre statut de société (voir l'ADR 014). */
function reservesQuiSuivent(source: Activite, statut: StatutCompare): Pick<Company, "reservesInitiales"> {
  return source.type === "company" && source.reservesInitiales !== undefined && estSocieteIS(statut) ? { reservesInitiales: source.reservesInitiales } : {}
}

function relationsCibles(session: DonneesDeLAnnee, source: Activite, statut: StatutCompare): Relationship[] {
  const { principale, associes } = personnesDeLActivite(session, source.id)
  // Les salariés de l'activité le restent dans tous les statuts : leur coût employeur pèse sur chaque colonne. Sauf la
  // personne principale, quand c'est un associé salarié qui reprend une société sans dirigeant : on ne dirige pas
  // l'activité dont on est salarié.
  const deLaSource = (rel: Relationship) => rel.fromId === source.id || rel.toId === source.id
  const duPrincipal = (rel: Relationship) => deLaSource(rel) && (rel.fromId === principale || rel.toId === principale)
  const autres = session.relationships.filter(rel => (rel.type === "Salarié" && !duPrincipal(rel)) || !deLaSource(rel))
  if (!principale) return autres

  const lien = (personId: string, type: Relationship["type"]): Relationship => ({ id: `comparateur-${source.id}-${personId}-${type}`, fromId: personId, toId: source.id, type })
  // La personne principale prend les relations de qui exerce ; « Associé », seulement si elle possédait l'activité.
  const proprietaire = possedeLActivite(session.relationships, principale, source)
  const dirigeant = relationsDeQuiExerce(statut).filter(type => type !== "Associé" || proprietaire).map(type => lien(principale, type))
  // Seule une société garde ses associés.
  return estSocieteIS(statut) ? [...autres, ...dirigeant, ...associes.map(id => lien(id, "Associé"))] : [...autres, ...dirigeant]
}

/** Ce qui règle une conversion : part des prestations en BNC, dividendes de la grille gardés, conditions du portage. */
export interface ReglagesDeLaConversion {
  partBncPrestations?: number
  garderLesDividendes?: boolean
  conditionsPortage?: ConditionsPortage
}

/**
 * Données de l'année dans lesquelles l'activité a pris le statut demandé : entité, relations et flux convertis, sans
 * rien ajouter. Les dividendes saisis sont gardés tels quels si on le demande, quand le statut cible est une société ;
 * en portage salarial, l'activité prend les conditions de société de portage données.
 */
export function convertirLActivite(session: DonneesDeLAnnee, source: Activite, statut: StatutCompare, { partBncPrestations = 1, garderLesDividendes = false, conditionsPortage }: ReglagesDeLaConversion = {}): DonneesDeLAnnee {
  const partBnc = Math.min(1, Math.max(0, partBncPrestations))
  const monthlyData = session.monthlyData.map(mois => ({
    ...mois,
    flows: mois.flows.flatMap(flux => {
      if (flux.entityId !== source.id) return [flux]
      if (flux.type === "dividends_payment" && estSocieteIS(statut) && garderLesDividendes) return [flux]
      return convertirFlux(flux, statut, partBnc)
    })
  }))
  return {
    ...session,
    entities: session.entities.map(e => {
      if (e.id !== source.id) return e
      return statut === "portage" ? portageCible(source, conditionsPortage) : entiteCible(source, statut)
    }),
    relationships: relationsCibles(session, source, statut),
    monthlyData
  }
}
