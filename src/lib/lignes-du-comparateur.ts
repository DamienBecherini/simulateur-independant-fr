// src/lib/lignes-du-comparateur.ts
// Les lignes du tableau du comparateur, un statut par colonne : une seule table pour l'écran, le CSV et le Markdown.
// Chaque ligne dit les champs numériques de `ScenarioStatut` qu'elle montre : un champ numérique ajouté à une colonne ne
// compile pas tant qu'aucune ligne ne le montre, ou qu'il n'est pas écarté ici avec sa raison. Avant elle, chaque sortie
// tenait sa liste : la perte et le bénéfice gardés, écrits sous le net à l'écran, manquaient aux deux exports, et le
// Markdown n'avait ni les revenus avant prélèvements ni leur total (audit du 26 novembre 2026, constat C2).
//
// Les marques d'une colonne (statut actuel, meilleur net, non retenue) ne sont pas des lignes : le CSV les écrit en
// lignes « oui / non », le Markdown dans le titre de la colonne, l'écran dans son en-tête.

import type { ComparaisonResult, ScenarioStatut } from "@/types"
import { netCompare } from "@/backend/logic/net-compare"
import { avecUnePerteConservee, ecartAvecLaSituationSaisie } from "./resume"
import { tauxGlobalDePrelevement } from "./lignes-du-bilan"

/** Les sorties qui montrent le tableau du comparateur. */
export type SortieDuComparateur = "ecran" | "csv" | "markdown"

/**
 * Ce que la valeur d'une ligne représente, d'où la façon de l'écrire :
 * - « euros » : un montant ;
 * - « taux » : une part (0,25 pour 25 %), `null` sans revenus ;
 * - « frais » : l'écart de frais de gestion avec le statut actuel, signé, un tiret s'il est nul ;
 * - « ecart » : l'écart de net avec la situation telle que saisie, signé, `null` pour cette situation elle-même ;
 * - « protection » : les étoiles et les trimestres de retraite, que chaque sortie écrit à sa façon (deux lignes dans le CSV).
 */
type NatureDeLaLigne = "euros" | "taux" | "frais" | "ecart" | "protection"

/** Les champs d'une colonne qui sont des nombres. */
type ChampNumeriqueDuScenario = { [Champ in keyof ScenarioStatut]-?: NonNullable<ScenarioStatut[Champ]> extends number ? Champ : never }[keyof ScenarioStatut]

/**
 * Les champs numériques qu'aucune ligne ne montre, chacun avec sa raison :
 * - `resultatConserve` : le bénéfice conservé de toute la simulation ; le tableau montre celui de l'activité comparée
 *   (`resultatConserveActivite`).
 */
type ChampEcarte = Extract<ChampNumeriqueDuScenario, "resultatConserve">

export interface LigneDuComparateur {
  id: string
  /** Le libellé ; celui qui nomme l'activité comparée le reçoit (déjà échappé pour le Markdown). */
  libelle: string | ((nomActivite: string) => string)
  champs: readonly ChampNumeriqueDuScenario[]
  nature: NatureDeLaLigne
  /** La valeur de la ligne dans une colonne ; `null` quand elle n'a pas de sens (voir `NatureDeLaLigne`). */
  valeur: (scenario: ScenarioStatut, result: ComparaisonResult) => number | null
  sorties: readonly SortieDuComparateur[]
  /** Ligne montrée seulement quand la comparaison en a besoin. */
  si?: (result: ComparaisonResult) => boolean
  /** Le montant à retenir : en gras. */
  fort?: true
}

const PARTOUT = ["ecran", "csv", "markdown"] as const
const EXPORTS = ["csv", "markdown"] as const

/** Une colonne au moins a-t-elle un versement d'épargne retraite du dirigeant ? */
const avecUneEpargneRetraite = (result: ComparaisonResult) => result.scenarios.some(s => s.epargneRetraite !== undefined)

const LIGNES = [
  // À l'écran, la perte et le bénéfice gardés sont écrits sous le net de la colonne ; les exports en font deux lignes.
  { id: "net", libelle: "Net dans la poche", champs: ["netApresImpots"], nature: "euros", valeur: s => s.netApresImpots, sorties: PARTOUT, fort: true },
  { id: "perte", libelle: "Perte restée dans l'activité", champs: ["perteConservee"], nature: "euros", valeur: s => s.perteConservee ?? 0, sorties: EXPORTS, si: r => r.scenarios.some(s => (s.perteConservee ?? 0) > 0) },
  { id: "beneficeGarde", libelle: "Bénéfice gardé dans l'activité, non compté dans le net", champs: ["beneficeGarde"], nature: "euros", valeur: s => s.beneficeGarde ?? 0, sorties: EXPORTS, si: r => r.scenarios.some(s => (s.beneficeGarde ?? 0) > 0) },
  // L'épargne retraite du dirigeant (ADR 021, livraison 3) : elle reste dans le net ; l'écran dit dessous où elle se déduit.
  { id: "epargne", libelle: "Épargne retraite versée", champs: [], nature: "euros", valeur: s => s.epargneRetraite?.verse ?? 0, sorties: PARTOUT, si: avecUneEpargneRetraite },
  { id: "impotEconomise", libelle: "Impôt économisé grâce à l'épargne retraite", champs: [], nature: "euros", valeur: s => s.epargneRetraite?.impotEconomise ?? 0, sorties: EXPORTS, si: avecUneEpargneRetraite },
  { id: "taux", libelle: "Taux global de prélèvement", champs: [], nature: "taux", valeur: s => tauxGlobalDePrelevement(s.totalPrelevements, s.revenusAvantPrelevements), sorties: PARTOUT },
  { id: "revenus", libelle: "Revenus avant prélèvements", champs: ["revenusAvantPrelevements"], nature: "euros", valeur: s => s.revenusAvantPrelevements, sorties: EXPORTS },
  { id: "frais", libelle: "Frais de gestion par rapport au statut actuel", champs: [], nature: "frais", valeur: s => s.ecartDeFrais.total, sorties: PARTOUT },
  { id: "cotisations", libelle: "Cotisations sociales", champs: ["cotisationsSociales"], nature: "euros", valeur: s => s.cotisationsSociales, sorties: PARTOUT },
  { id: "impotSocietes", libelle: "Impôt sur les sociétés", champs: ["impotSocietes"], nature: "euros", valeur: s => s.impotSocietes, sorties: PARTOUT },
  { id: "impotSurLeRevenu", libelle: "Impôt sur le revenu", champs: ["impotSurLeRevenu"], nature: "euros", valeur: s => s.impotSurLeRevenu, sorties: PARTOUT },
  // Les deux contributions sur les hauts revenus, réunies (ADR 022) : seulement quand une colonne en paie.
  { id: "hautsRevenus", libelle: "Contributions sur les hauts revenus", champs: ["contributionsHautsRevenus"], nature: "euros", valeur: s => s.contributionsHautsRevenus, sorties: PARTOUT, si: r => r.scenarios.some(s => s.contributionsHautsRevenus > 0) },
  { id: "prelevementsSociaux", libelle: "Prélèvements sociaux", champs: ["prelevementsSociaux"], nature: "euros", valeur: s => s.prelevementsSociaux, sorties: PARTOUT },
  { id: "total", libelle: "Total des prélèvements", champs: ["totalPrelevements"], nature: "euros", valeur: s => s.totalPrelevements, sorties: EXPORTS },
  { id: "conserve", libelle: (nomActivite: string) => `Conservé dans « ${nomActivite} »`, champs: ["resultatConserveActivite"], nature: "euros", valeur: s => s.resultatConserveActivite, sorties: PARTOUT },
  // Une société déficitaire : sa perte, que le net du foyer ne montre pas, est déduite pour comparer les colonnes.
  { id: "netPerteDeduite", libelle: "Net, perte restée dans l'activité déduite", champs: [], nature: "euros", valeur: s => netCompare(s), sorties: PARTOUT, si: avecUnePerteConservee },
  // L'écran montre la protection sociale et l'écart dans ses propres lignes, sous le détail repliable.
  { id: "protection", libelle: "Protection sociale", champs: [], nature: "protection", valeur: s => s.protectionSociale.etoiles, sorties: EXPORTS },
  { id: "ecart", libelle: "Écart avec votre situation telle que saisie", champs: [], nature: "ecart", valeur: (s, r) => ecartAvecLaSituationSaisie(r, s), sorties: EXPORTS }
] as const satisfies readonly LigneDuComparateur[]

/** Les champs numériques qu'aucune ligne ne montre ni n'écarte : aucun, sinon `LIGNES_DU_COMPARATEUR` ne compile pas et l'erreur les nomme. */
type ChampsSansLigne = Exclude<ChampNumeriqueDuScenario, (typeof LIGNES)[number]["champs"][number] | ChampEcarte>

/** Les lignes du tableau du comparateur, dans l'ordre où les sorties les montrent. */
export const LIGNES_DU_COMPARATEUR: readonly LigneDuComparateur[] = LIGNES satisfies [ChampsSansLigne] extends [never] ? unknown : { champsSansLigne: ChampsSansLigne }

/** Les lignes qu'une sortie montre pour cette comparaison. */
export function lignesDuComparateurMontrees(sortie: SortieDuComparateur, result: ComparaisonResult): LigneDuComparateur[] {
  return LIGNES_DU_COMPARATEUR.filter(ligne => ligne.sorties.includes(sortie) && (ligne.si?.(result) ?? true))
}

/** Le libellé d'une ligne, qui peut nommer l'activité comparée. */
export const libelleDuComparateur = (ligne: LigneDuComparateur, nomActivite: string): string => (typeof ligne.libelle === "string" ? ligne.libelle : ligne.libelle(nomActivite))
