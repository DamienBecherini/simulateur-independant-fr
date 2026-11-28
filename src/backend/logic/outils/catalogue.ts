// src/backend/logic/outils/catalogue.ts
// Le catalogue des outils pour les clients d'IA (voir l'ADR 010), servi par le serveur MCP local. Aucun transport ici :
// des fonctions pures, qui reçoivent la session et rendent du JSON.
//
//   catalogueDesOutils()                → { nom, titre, description, inputSchema, lecture }[] (MCP tools/list)
//   executerOutil(nom, session, args)   → { ok: true, resultat, nouvelleSession? } | { ok: false, erreur }
//
// Seul appliquer_proposition rend une `nouvelleSession` : l'hôte la montre à l'utilisateur et ne l'enregistre (comme
// une étape d'annulation) qu'avec son accord.

import { z } from "zod"
import type { SessionState } from "../../../types.js"
import { ErreurOutil } from "./commun.js"
import { LIMITES } from "./limites.js"
import { chiffreAffairesPourNetVise, comparerStatuts, optimiserRemuneration } from "./comparaison.js"
import { decrireSimulation, listerFlux, reglesDeLAnneeOutil } from "./lecture.js"
import { ParametresInvalides, type Outil } from "./outil.js"
import { appliquerProposition, proposerActeur, proposerFlux, proposerModification, proposerReglagesComparateur, proposerRelation, proposerSuppression, rafraichirProposition } from "./outils-de-proposition.js"
import { expliquerResultat, simuler, syntheseDesAnnees } from "./resultats.js"

/** Les outils, dans l'ordre où un modèle s'en sert le plus souvent : lire, calculer, proposer, appliquer. */
export const OUTILS: readonly Outil[] = [
  decrireSimulation,
  listerFlux,
  simuler,
  syntheseDesAnnees,
  expliquerResultat,
  comparerStatuts,
  chiffreAffairesPourNetVise,
  optimiserRemuneration,
  reglesDeLAnneeOutil,
  proposerFlux,
  proposerActeur,
  proposerRelation,
  proposerModification,
  proposerSuppression,
  proposerReglagesComparateur,
  rafraichirProposition,
  appliquerProposition
]

type JsonSchema = Record<string, unknown>

/**
 * Schéma JSON des paramètres d'un outil, tel qu'un client d'IA l'attend. Le schéma du résultat n'est pas publié : il
 * pesait autant que celui des paramètres, et le modèle lit les champs dans le JSON rendu (les descriptions expliquent
 * ceux qui le demandent) ; son schéma Zod sert aux tests.
 */
function schemaJson(schema: z.ZodType): JsonSchema {
  // La version du format (« $schema ») est retirée : MCP et les fournisseurs attendent l'objet seul.
  const json = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as JsonSchema
  delete json.$schema
  sansLesBornesInternes(json)
  return json
}

/** Les seules longueurs maximales publiées : celles des textes que le modèle écrit d'après un document. */
const LONGUEURS_PUBLIEES = new Set<unknown>([LIMITES.longueurLibelle, LIMITES.longueurNom])

/**
 * Retire du schéma publié les bornes que Zod vérifie à l'exécution, mais dont le modèle n'a pas besoin pour bien
 * appeler un outil : un texte non vide, la longueur d'un identifiant ou d'une empreinte, qu'il recopie, et les années
 * de 1900 à 2200. Le catalogue est envoyé à chaque échange ; ces bornes en faisaient près de 1 000 caractères (ADR 010,
 * addendum du 2026-11-28). Une valeur hors borne reçoit le message d'erreur de Zod, qui la nomme. Restent publiées les
 * bornes qui guident le modèle : la longueur d'un libellé et d'un nom, le montant maximal (qui signale une erreur
 * d'unité), les mois de 1 à 12, les parts de 0 à 1, les montants positifs, les tailles des listes.
 */
function sansLesBornesInternes(noeud: unknown): void {
  if (Array.isArray(noeud)) return noeud.forEach(sansLesBornesInternes)
  if (noeud === null || typeof noeud !== "object") return
  const schema = noeud as JsonSchema
  if (schema.type === "string") {
    if (schema.minLength === 1) delete schema.minLength
    if (schema.maxLength !== undefined && !LONGUEURS_PUBLIEES.has(schema.maxLength)) delete schema.maxLength
  }
  if (schema.type === "integer" && schema.minimum === LIMITES.anneeMinimale && schema.maximum === LIMITES.anneeMaximale) {
    delete schema.minimum
    delete schema.maximum
  }
  Object.values(schema).forEach(sansLesBornesInternes)
}

export interface DescriptionOutil {
  nom: string
  titre: string
  description: string
  inputSchema: JsonSchema
  /** Vrai si l'outil ne modifie jamais la session (MCP : `annotations.readOnlyHint`). */
  lecture: boolean
}

/** Le catalogue, prêt pour `tools/list` d'un serveur MCP ou les définitions d'outils d'un fournisseur. */
export function catalogueDesOutils(): DescriptionOutil[] {
  return OUTILS.map(outil => ({ nom: outil.nom, titre: outil.titre, description: outil.description, inputSchema: schemaJson(outil.parametres), lecture: outil.lecture }))
}

export type ReponseOutil = { ok: true; resultat: unknown; nouvelleSession?: SessionState } | { ok: false; erreur: string }

/**
 * Exécute un outil sur la session, avec des arguments venus du modèle (inconnus, donc validés). Ne lève jamais :
 * une erreur devient un message en français, à rendre au modèle pour qu'il corrige son appel.
 */
export function executerOutil(nom: string, session: SessionState, argumentsInconnus: unknown): ReponseOutil {
  const outil = OUTILS.find(o => o.nom === nom)
  if (!outil) return { ok: false, erreur: `Outil inconnu : « ${String(nom).slice(0, 80)} ». Outils disponibles : ${OUTILS.map(o => o.nom).join(", ")}.` }
  try {
    const { resultat, nouvelleSession } = outil.executer(session, argumentsInconnus)
    return nouvelleSession ? { ok: true, resultat, nouvelleSession } : { ok: true, resultat }
  } catch (erreur) {
    if (erreur instanceof ErreurOutil || erreur instanceof ParametresInvalides) return { ok: false, erreur: erreur.message }
    // Une erreur imprévue du moteur : le message seul, sans pile d'appels, que le modèle n'a pas à voir.
    return { ok: false, erreur: `Erreur du simulateur pendant ${nom} : ${erreur instanceof Error ? erreur.message : String(erreur)}` }
  }
}
