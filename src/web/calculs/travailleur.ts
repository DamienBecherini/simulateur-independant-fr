// src/web/calculs/travailleur.ts
// Worker de calcul de la démo web : les simulations tournent ici, hors de la page, qui reste fluide (défilement,
// saisie, indicateurs « Calcul en cours… ») pendant les calculs longs, comme dans l'application de bureau où ils
// tournent dans le process principal. Il est créé par la racine de composition (src/web/main.tsx) ; la page lui parle
// par calculs-delegues.ts.

import { calculsDuPont } from "@/backend/logic/calculs-du-pont"
import { executer, type DemandeDeCalcul, type ReponseDeCalcul } from "./protocole"

// Les types du contexte d'un worker (lib « webworker ») ne cohabitent pas avec ceux de la page (lib « DOM ») : seul ce
// qui sert ici est décrit.
interface ContexteDuTravailleur {
  addEventListener(type: "message", ecouteur: (evenement: MessageEvent<DemandeDeCalcul>) => void): void
  postMessage(reponse: ReponseDeCalcul): void
}

const contexte = self as unknown as ContexteDuTravailleur
contexte.addEventListener("message", evenement => {
  const reponse = executer(evenement.data, calculsDuPont)
  try {
    contexte.postMessage(reponse)
  } catch (error) {
    // Un résultat qui ne se copie pas (DataCloneError) : la page doit tout de même recevoir une réponse.
    contexte.postMessage({ id: reponse.id, erreur: { nom: "DataCloneError", message: error instanceof Error ? error.message : String(error) } })
  }
})
