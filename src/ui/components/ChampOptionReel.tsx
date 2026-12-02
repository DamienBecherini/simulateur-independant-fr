// src/ui/components/ChampOptionReel.tsx
// Fiche d'un bien loué nu (ADR 024) : l'option pour le régime réel, qui vaut pour tous les biens du foyer et engage
// trois ans. Au-delà du seuil de loyers du foyer, le réel s'applique d'office : l'aide le dit.

import { Switch } from "@/components/ui/switch"
import { euros } from "@/backend/logic/format"
import type { BienLoue } from "@/types"

interface ChampOptionReelProps {
  bien: BienLoue
  onChange: (bien: BienLoue) => void
  /** Seuil du micro-foncier de l'année affichée. */
  seuil: number
}

export function ChampOptionReel({ bien, onChange, seuil }: ChampOptionReelProps) {
  return (
    <div className="grid grid-cols-4 items-start gap-4">
      <span className="text-right text-sm font-medium" aria-hidden="true" />
      <div className="col-span-3">
        <label className="flex items-center gap-2 text-sm pointer-coarse:min-h-11">
          <Switch checked={bien.optionReel === true} aria-describedby="option-reel-aide" onCheckedChange={coche => onChange({ ...bien, optionReel: coche || undefined })} />
          Opter pour le régime réel
        </label>
        <p id="option-reel-aide" className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Vaut pour tous les biens loués nus du foyer, et engage trois ans. Bien partagé : vaut pour le foyer de chaque propriétaire. Au-delà de {euros(seuil)} de loyers par an pour le foyer, le réel s'applique d'office.
        </p>
      </div>
    </div>
  )
}
