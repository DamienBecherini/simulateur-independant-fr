// src/ui/components/CalculEnCours.tsx
// L'indicateur d'un calcul qui dure (useCalculDiffere, `lent` : plus de DELAI_DE_L_INDICATEUR ms) : la pastille
// « Calcul en cours… » près du titre de la zone, et son résultat précédent grisé, qui reste à sa place pour que la page
// ne saute pas. Les lecteurs d'écran l'apprennent par aria-busy, sans annonce à chaque calcul.

import type { ReactNode } from "react"
import { LoaderCircle } from "lucide-react"
import { cn } from "@/lib/utils"

/** L'allure de la pastille, reprise par la phrase d'état de « Combien facturer ? ». */
export const PASTILLE = "inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-sm font-medium text-blue-800 dark:bg-blue-950/60 dark:text-blue-200 print:hidden"

/** La pastille « Calcul en cours… » ; rien quand le calcul n'est pas lent. Fixe sous « mouvement réduit ». */
export function PastilleDuCalcul({ lent, className }: { lent: boolean; className?: string }) {
  if (!lent) return null
  return (
    <span className={cn(PASTILLE, className)}>
      <LoaderCircle aria-hidden="true" className="size-3.5 shrink-0 motion-safe:animate-spin" />
      Calcul en cours…
    </span>
  )
}

/**
 * Le résultat d'une zone : grisé et signalé occupé (`aria-busy`) pendant un calcul lent, ou quand il est périmé ;
 * `inert` quand il ne doit plus servir (l'arbitrage d'un autre statut).
 */
export function ResultatDuCalcul({ lent, inert, className, children }: { lent: boolean; inert?: boolean; className?: string; children: ReactNode }) {
  return (
    <div aria-busy={lent} inert={inert} className={cn("motion-safe:transition-opacity", lent && "opacity-40", className)}>
      {children}
    </div>
  )
}
