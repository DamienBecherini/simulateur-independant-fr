// src/backend/logic/simulation-pluriannuelle.ts

/*
 * Simulation de toutes les années d'une session (voir l'ADR 008) : chaque année est simulée comme une
 * simulation d'un an, avec les acteurs et les relations de la session, sa propre grille et ses propres règles
 * (reglesDeLAnnee : celles de l'année, les dernières connues pour une année plus récente, aucune avant).
 * Le comparateur et l'optimiseur travaillent sur une seule année, celle que l'utilisateur consulte.
 */

import type { ChiffreDAffairesPourUnNet, ComparaisonOptions, EtatDeLaSociete, ComparaisonResult, DonneesDeLAnnee, OptimisationRemuneration, ResultatAnnee, SessionState, SimulationPluriannuelle, SimulationReport, StatutSociete } from "../../types.js"
import { anneeExistante, donneesDeLAnnee } from "./annees.js"
import { chiffreDAffairesPourUnNet } from "./chiffre-d-affaires-pour-un-net.js"
import { comparerStatuts, situationActuelle, type SituationActuelle } from "./comparateur.js"
import { activiteComparee, convertirLActivite, statutActuel } from "./conversion-de-statut.js"
import { regimesMicroDesAnnees, type RegimeMicroDeLAnnee } from "./sortie-du-regime-micro.js"
import { plafondsLaissesALAnneeSuivante } from "./epargne-retraite.js"
import { avecLaCFEDeLAnnee, ecartDeFrais } from "./frais-de-fonctionnement.js"
import { optimiserRemuneration } from "./optimisation-remuneration.js"
import { premiereAnneeSimulable, reglesDeLAnnee, type ReglesFiscales } from "./regles.js"
import { anneeDuContexte } from "./routage-des-flux.js"
import { runMetaSimulation, type ContexteDeLAnnee } from "./simulation-engine.js"

/** Tout ce qu'il faut pour simuler une année : ses données, ses règles et son contexte ; ou l'erreur qui l'en empêche. */
type PreparationDeLAnnee = { donnees: DonneesDeLAnnee; regles: ReglesFiscales; contexte: ContexteDeLAnnee } | { erreur: string }

/** Revenu fiscal de référence de chaque personne, celui de son foyer, d'après le rapport d'une année. */
function rfrParPersonne(report: SimulationReport): Record<string, number> {
  return Object.fromEntries(report.foyers.flatMap(foyer => foyer.personIds.map(id => [id, foyer.revenuFiscalDeReference])))
}

/** Assiette sociale de chaque activité au réel (entreprise individuelle, gérant d'EURL), d'après le rapport d'une année. */
function assiettesParActivite(report: SimulationReport): Record<string, number> {
  return Object.fromEntries(report.activities.flatMap(a => (a.cotisationsTNS ? [[a.entityId, a.cotisationsTNS.assiette]] : [])))
}

/**
 * Épargne retraite : ce que chaque personne reçoit de l'année précédente, d'après son rapport (plafond calculé sur ses
 * revenus, plafonds restants). La première année simulée de la session n'en reçoit rien : le plafond saisi s'y applique
 * (une année d'avant les premières règles n'est pas simulée, et ne compte donc pas). Une année suivante dont la
 * précédente manque à la session retient le minimum légal (ADR 021).
 */
function epargneRetraiteHeritee(session: SessionState, annee: number, reportN1: SimulationReport | null): Pick<ContexteDeLAnnee, "epargneRetraite"> {
  if (annee === premiereAnneeSimulable(session.annees.map(a => a.annee))) return {}
  if (!reportN1) return { epargneRetraite: { parPersonne: null } }
  const personnes = reportN1.foyers.flatMap(foyer => foyer.epargneRetraite.personnes)
  return { epargneRetraite: { parPersonne: Object.fromEntries(personnes.map(personne => [personne.personId, plafondsLaissesALAnneeSuivante(personne)])) } }
}

/**
 * Revenus fonciers (ADR 024) : ce que chaque foyer de l'année précédente laisse (ses déficits à reporter, la CSG
 * déductible de ses revenus fonciers), rangé sous son premier déclarant. Un couple qui reste ensemble le retrouve une
 * fois ; un couple qui se forme additionne ceux de ses deux foyers ; un foyer qui se sépare les laisse au premier
 * déclarant. Sans l'année précédente dans la session, rien : la fiche des personnes vaut pour la première année.
 */
function revenusFonciersHerites(reportN1: SimulationReport | null): Pick<ContexteDeLAnnee, "revenusFonciers"> {
  if (!reportN1) return {}
  const parPersonne = Object.fromEntries(
    reportN1.foyers.flatMap(foyer => {
      const r = foyer.revenusFonciers
      return r && foyer.personIds.length > 0 ? [[foyer.personIds[0], { deficits: r.deficitsRestants, csgDeductible: r.csgDeductibleAnneeSuivante }]] : []
    })
  )
  return { revenusFonciers: { parPersonne } }
}

/** Ce qu'une année reçoit des années précédentes de la session. */
interface Heritage {
  /** Rapport de l'année N-2 s'il a pu être calculé : son revenu fiscal de référence sert au versement libératoire de N. */
  reportN2: SimulationReport | null
  /**
   * Rapport de l'année N-1 s'il a pu être calculé : la CARPIMKO assoit sur son assiette la complémentaire et l'ASV de N,
   * et son revenu fiscal de référence, avec celui de N-2, décide du lissage de la contribution exceptionnelle (ADR 022).
   */
  reportN1: SimulationReport | null
  regimeMicro: RegimeMicroDeLAnnee | undefined
  /** Réserves, réserve légale et déficit reportable de chaque société au 1er janvier (voir l'ADR 014). */
  etatsDesSocietes: Record<string, EtatDeLaSociete>
}

/** Prépare une année avec ce qu'elle hérite des précédentes. */
function preparerLAnnee(session: SessionState, annee: number, heritage: Heritage): PreparationDeLAnnee {
  const { reportN2, reportN1, regimeMicro, etatsDesSocietes } = heritage
  const regles = reglesDeLAnnee(annee)
  if (regles.regles === null) return { erreur: regles.erreur }
  const assiettes = reportN1 ? assiettesParActivite(reportN1) : {}
  const contexte: ContexteDeLAnnee = {
    annee,
    avertissements: regles.avertissement ? [regles.avertissement] : [],
    ...(reportN2 ? { rfrN2: { annee: annee - 2, parPersonne: rfrParPersonne(reportN2) } } : {}),
    ...(reportN1 ? { rfrN1: { annee: annee - 1, parPersonne: rfrParPersonne(reportN1) } } : {}),
    ...(Object.keys(assiettes).length > 0 ? { assiettesAnneePrecedente: { annee: annee - 1, parActivite: assiettes } } : {}),
    ...(regimeMicro ? { regimeMicro } : {}),
    ...(Object.keys(etatsDesSocietes).length > 0 ? { etatsDesSocietes } : {}),
    ...epargneRetraiteHeritee(session, annee, reportN1),
    ...revenusFonciersHerites(reportN1)
  }
  return { donnees: auRegimeReel(donneesDeLAnnee(session, annee), regimeMicro), regles: regles.regles, contexte }
}

/**
 * Ce que les sociétés à l'IS passent à l'année suivante : leur situation au 31 décembre d'après le rapport de l'année,
 * ou, pour une année qui n'a pas pu être simulée, celle qu'elles avaient au 1er janvier.
 */
function etatsALaFin(report: SimulationReport | null, auDebut: Record<string, EtatDeLaSociete>): Record<string, EtatDeLaSociete> {
  if (!report) return auDebut
  return { ...auDebut, ...Object.fromEntries(report.activities.flatMap(a => (a.reserves ? [[a.entityId, a.reserves.aLaFin]] : []))) }
}

/**
 * Les micro-entreprises sorties du régime micro cette année (deux années de suite au-delà des plafonds) sont simulées
 * en entreprise individuelle au réel, avec la conversion du comparateur (conversion-de-statut.ts) : chiffre d'affaires
 * en recettes, dépenses en charges déductibles, relation « Titulaire » conservée. La session elle-même ne change pas.
 */
function auRegimeReel(donnees: DonneesDeLAnnee, regimeMicro: RegimeMicroDeLAnnee | undefined): DonneesDeLAnnee {
  const sorties = Object.keys(regimeMicro?.sorties ?? {})
  return sorties.reduce((courantes, id) => {
    const micro = activiteComparee(courantes, id)
    return micro?.type === "micro-entreprise" ? convertirLActivite(courantes, micro, "EI") : courantes
  }, donnees)
}

/** Une année préparée : ses données, ses règles et son contexte. */
export type AnneePreparee = Exclude<PreparationDeLAnnee, { erreur: string }>

/** Ce que chaque année hérite des précédentes, et son résultat. */
interface Parcours {
  annee: number
  heritage: Heritage
  resultat: ResultatAnnee
}

/**
 * Simule chaque année de la session, de la plus ancienne à la plus récente : le revenu fiscal de référence calculé
 * pour l'année N-2 sert au versement libératoire de l'année N, le chiffre d'affaires des années précédentes décide
 * du régime des micro-entreprises (voir sortie-du-regime-micro.ts), et les sociétés à l'IS gardent d'une année à l'autre leurs
 * réserves, leur réserve légale et leur déficit reportable (voir l'ADR 014). `ajuster` peut modifier les données de
 * chaque année avant sa simulation (stratégies de distribution du comparateur).
 */
function parcourirLesAnnees(session: SessionState, ajuster?: (preparee: AnneePreparee) => DonneesDeLAnnee): Parcours[] {
  const regimes = regimesMicroDesAnnees(session)
  const parcours: Parcours[] = []
  let etatsDesSocietes: Record<string, EtatDeLaSociete> = {}
  for (const { annee } of session.annees) {
    const reportN2 = parcours.find(p => p.annee === annee - 2)?.resultat.report ?? null
    const reportN1 = parcours.find(p => p.annee === annee - 1)?.resultat.report ?? null
    const heritage: Heritage = { reportN2, reportN1, regimeMicro: regimes.get(annee), etatsDesSocietes }
    const preparation = preparerLAnnee(session, annee, heritage)
    const resultat: ResultatAnnee =
      "erreur" in preparation
        ? { annee, report: null, erreur: preparation.erreur }
        : { annee, report: simulerLAnnee(preparation, ajuster), erreur: null }
    parcours.push({ annee, heritage, resultat })
    etatsDesSocietes = etatsALaFin(resultat.report, etatsDesSocietes)
  }
  return parcours
}

/**
 * Les résultats d'une année. Sans ajustement, ce sont ceux que la page affiche : ils donnent aussi la limite de
 * rémunération de chaque société (fenêtre de saisie). Les parcours ajustés (stratégies de distribution, qui en simulent
 * beaucoup) s'en passent.
 */
function simulerLAnnee(preparation: AnneePreparee, ajuster?: (preparee: AnneePreparee) => DonneesDeLAnnee): SimulationReport {
  if (ajuster) return runMetaSimulation(ajuster(preparation), preparation.regles, preparation.contexte)
  return runMetaSimulation(preparation.donnees, preparation.regles, { ...preparation.contexte, limitesDeRemuneration: true })
}

/** Simule chaque année de la session (voir `parcourirLesAnnees`). */
export function simulerLesAnnees(session: SessionState, ajuster?: (preparee: AnneePreparee) => DonneesDeLAnnee): SimulationPluriannuelle {
  return { annees: parcourirLesAnnees(session, ajuster).map(p => p.resultat) }
}

/**
 * Prépare l'année demandée (la plus récente si elle n'est pas dans la session), avec ce qu'elle hérite des années
 * précédentes de la session ; une année sans règles est une erreur.
 */
function preparerOuEchouer(session: SessionState, annee: number) {
  const existante = anneeExistante(session, annee)
  const { heritage } = parcourirLesAnnees(session).find(p => p.annee === existante)!
  const preparation = preparerLAnnee(session, existante, heritage)
  if ("erreur" in preparation) throw new Error(preparation.erreur)
  return preparation
}

/** Compare les statuts d'une activité sur une année de la session, avec les règles de cette année. */
export function comparerStatutsDeLAnnee(session: SessionState, options: ComparaisonOptions, annee: number): ComparaisonResult {
  const { donnees, regles, contexte } = preparerOuEchouer(session, annee)
  return comparerStatuts(donnees, options, regles, contexte)
}

/**
 * Calcul à l'envers sur une année de la session : le chiffre d'affaires de l'activité qui donne ce net du foyer dans
 * chaque colonne du comparateur, avec les règles de cette année et ce qu'elle hérite des précédentes.
 */
export function chiffreDAffairesPourUnNetDeLAnnee(session: SessionState, options: ComparaisonOptions, netVise: number, annee: number): ChiffreDAffairesPourUnNet {
  const { donnees, regles, contexte } = preparerOuEchouer(session, annee)
  return chiffreDAffairesPourUnNet(donnees, options, netVise, regles, contexte)
}

/**
 * Prépare l'arbitrage d'une année : ses données, ses règles, l'activité étudiée et les réglages, dont la CFE des frais
 * de fonctionnement tient compte, comme dans le comparateur, de la date de création de l'activité.
 */
function preparerLArbitrage(session: SessionState, options: ComparaisonOptions, annee: number) {
  const { donnees, regles, contexte } = preparerOuEchouer(session, annee)
  const source = activiteComparee(donnees, options.activityId)
  const cfe = source ? avecLaCFEDeLAnnee(options, source, anneeDuContexte(contexte, regles), regles) : { options }
  return { donnees, regles, contexte, source, ...cfe }
}

/** Arbitre rémunération et dividendes sur une année de la session, avec les règles de cette année. */
export function optimiserRemunerationDeLAnnee(session: SessionState, options: ComparaisonOptions, statut: StatutSociete, annee: number): OptimisationRemuneration {
  const { donnees, regles, contexte, options: avecCFE } = preparerLArbitrage(session, options, annee)
  return optimiserRemuneration(donnees, avecCFE, statut, regles, contexte)
}

/** L'arbitrage d'une année, avec la situation actuelle de l'activité et l'écart de frais de fonctionnement retenu. */
export interface ArbitrageDeLAnnee {
  optimisation: OptimisationRemuneration
  /** L'activité telle que la grille la décrit, dans son statut actuel, sans frais supposés ; `null` sans activité à étudier. */
  situationActuelle: SituationActuelle | null
  /**
   * Frais de fonctionnement supposés du statut étudié moins ceux du statut actuel, CFE de l'année comprise : ce que
   * chaque point de la courbe ajoute aux charges saisies (0 quand le statut étudié est le statut actuel).
   */
  ecartDeFrais: number
  /** CFE exonérée ou réduite l'année de création ou la suivante : ce qui est retenu. */
  noteCFE?: string
}

/**
 * L'arbitrage rémunération / dividendes d'une année et, en une simulation de plus, la situation actuelle de l'activité
 * avec les mêmes réglages : de quoi dire l'écart entre ce qui est saisi et le meilleur net.
 */
export function arbitrageDeLAnnee(session: SessionState, options: ComparaisonOptions, statut: StatutSociete, annee: number): ArbitrageDeLAnnee {
  const { donnees, regles, contexte, source, options: avecCFE, noteCFE } = preparerLArbitrage(session, options, annee)
  return {
    optimisation: optimiserRemuneration(donnees, avecCFE, statut, regles, contexte),
    situationActuelle: source ? situationActuelle({ donnees, source, options: avecCFE, regles, contexte }) : null,
    ecartDeFrais: source ? ecartDeFrais(statut, statutActuel(source), avecCFE).total : 0,
    ...(noteCFE ? { noteCFE } : {})
  }
}
