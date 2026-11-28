// src/web/calculs/calculs-delegues.ts
// Côté page des calculs de la démo web : chaque calcul est confié au worker (travailleur.ts), et sa promesse tenue à
// l'arrivée de la réponse qui porte son numéro. Sans worker (navigateur qui le refuse, script introuvable, worker en
// panne), les calculs se font dans la page, comme avant : plus lents à l'écran, mais justes.

import { erreurReconstruite, lancer, type CalculsAsynchrones, type CalculsDuPont, type CanalDeCalcul, type DemandeDeCalcul, type ReponseDeCalcul } from "./protocole"

/** Ce qui sert ici de l'interface Worker du navigateur. */
export interface Travailleur {
  postMessage(demande: DemandeDeCalcul): void
  addEventListener(type: "message", ecouteur: (evenement: { data: ReponseDeCalcul }) => void): void
  addEventListener(type: "error" | "messageerror", ecouteur: () => void): void
  terminate(): void
}

// Tous les calculs du pont, et eux seuls : le compilateur le vérifie.
const CANAUX = Object.keys({ simulerLesAnnees: true, compareStatuts: true, optimiserRemuneration: true, chiffreDAffairesPourUnNet: true, comparerStrategies: true } satisfies Record<CanalDeCalcul, true>) as CanalDeCalcul[]

interface CalculEnAttente {
  canal: CanalDeCalcul
  parametres: unknown[]
  tenir: (resultat: unknown) => void
  rompre: (erreur: unknown) => void
}

/** Les calculs faits dans la page, rendus par une promesse ; une erreur rompt la promesse. */
export function calculsDansLaPage(calculs: CalculsDuPont): CalculsAsynchrones {
  return avecUnCalculParCanal(canal => async (...parametres) => lancer(calculs, canal, parametres))
}

/**
 * Les calculs confiés au worker que `creer` fabrique, au premier calcul demandé ; `creer` rend `null`, ou lève une
 * erreur, quand le navigateur n'en a pas. Un worker en panne (erreur au chargement du script, message illisible) est
 * arrêté : les calculs qu'il n'a pas rendus, puis tous les suivants, se font dans la page.
 */
export function calculsDelegues(creer: () => Travailleur | null, calculs: CalculsDuPont): CalculsAsynchrones {
  const enAttente = new Map<number, CalculEnAttente>()
  let dernierNumero = 0
  let travailleur: Travailleur | null | undefined

  const calculerDansLaPage = ({ canal, parametres, tenir, rompre }: CalculEnAttente) => {
    try {
      tenir(lancer(calculs, canal, parametres))
    } catch (error) {
      rompre(error)
    }
  }

  const abandonnerLeTravailleur = (raison: unknown) => {
    console.warn("Démo web : worker de calcul indisponible, calculs dans la page.", raison instanceof Error ? raison.message : raison)
    travailleur?.terminate()
    travailleur = null
    const restants = [...enAttente.values()]
    enAttente.clear()
    restants.forEach(calculerDansLaPage)
  }

  const recevoir = (reponse: ReponseDeCalcul) => {
    const calcul = enAttente.get(reponse.id)
    if (!calcul) return
    enAttente.delete(reponse.id)
    if ("erreur" in reponse) calcul.rompre(erreurReconstruite(reponse.erreur))
    else calcul.tenir(reponse.resultat)
  }

  const leTravailleur = (): Travailleur | null => {
    if (travailleur !== undefined) return travailleur
    try {
      travailleur = creer()
    } catch (error) {
      travailleur = null
      console.warn("Démo web : worker de calcul refusé, calculs dans la page.", error instanceof Error ? error.message : error)
    }
    travailleur?.addEventListener("message", evenement => recevoir(evenement.data))
    travailleur?.addEventListener("error", () => abandonnerLeTravailleur("erreur du worker"))
    travailleur?.addEventListener("messageerror", () => abandonnerLeTravailleur("réponse illisible"))
    return travailleur
  }

  return avecUnCalculParCanal(
    canal =>
      (...parametres) =>
        new Promise((tenir, rompre) => {
          const calcul: CalculEnAttente = { canal, parametres, tenir, rompre }
          const actif = leTravailleur()
          if (!actif) return calculerDansLaPage(calcul)
          const id = ++dernierNumero
          enAttente.set(id, calcul)
          try {
            actif.postMessage({ id, canal, parametres })
          } catch (error) {
            // Des paramètres qui ne se copient pas (DataCloneError) : ce calcul-là se fait dans la page.
            enAttente.delete(id)
            console.warn(`Démo web : ${canal} calculé dans la page, paramètres non transmissibles au worker.`, error instanceof Error ? error.message : error)
            calculerDansLaPage(calcul)
          }
        })
  )
}

function avecUnCalculParCanal(fabriquer: (canal: CanalDeCalcul) => (...parametres: unknown[]) => Promise<unknown>): CalculsAsynchrones {
  return Object.fromEntries(CANAUX.map(canal => [canal, fabriquer(canal)])) as CalculsAsynchrones
}
