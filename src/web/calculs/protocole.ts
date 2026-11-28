// src/web/calculs/protocole.ts
// Les messages échangés entre la page de la démo web et son worker de calcul (travailleur.ts) : une demande nomme un
// des calculs du pont (calculs-du-pont.ts, communs avec l'application de bureau) et ses paramètres ; la réponse rend
// son résultat, ou son erreur, sous le numéro de la demande.

import type { calculsDuPont } from "@/backend/logic/calculs-du-pont"

export type CalculsDuPont = typeof calculsDuPont
export type CanalDeCalcul = keyof CalculsDuPont

/** Les calculs du pont, rendus par une promesse comme ceux de `window.api`. */
export type CalculsAsynchrones = { [C in CanalDeCalcul]: (...parametres: Parameters<CalculsDuPont[C]>) => Promise<ReturnType<CalculsDuPont[C]>> }

export interface DemandeDeCalcul {
  id: number
  canal: CanalDeCalcul
  parametres: unknown[]
}

/** Une erreur ne traverse pas intacte d'un fil d'exécution à l'autre : seuls son nom et son message passent. */
export interface ErreurDeCalcul {
  nom: string
  message: string
}

export type ReponseDeCalcul = { id: number; resultat: unknown } | { id: number; erreur: ErreurDeCalcul }

/** Lance le calcul demandé ; l'erreur d'un calcul (paramètres invalides…) fait partie de la réponse. */
export function executer(demande: DemandeDeCalcul, calculs: CalculsDuPont): ReponseDeCalcul {
  try {
    return { id: demande.id, resultat: lancer(calculs, demande.canal, demande.parametres) }
  } catch (error) {
    return { id: demande.id, erreur: error instanceof Error ? { nom: error.name, message: error.message } : { nom: "Error", message: String(error) } }
  }
}

/** Le calcul `canal`, avec des paramètres que le pont vérifie lui-même (calculs-du-pont.ts). */
export function lancer(calculs: CalculsDuPont, canal: CanalDeCalcul, parametres: readonly unknown[]): unknown {
  const calcul = calculs[canal] as (...parametres: unknown[]) => unknown
  return calcul(...parametres)
}

/** L'erreur rendue par le worker, reconstruite dans la page. */
export function erreurReconstruite({ nom, message }: ErreurDeCalcul): Error {
  const erreur = new Error(message)
  erreur.name = nom
  return erreur
}
