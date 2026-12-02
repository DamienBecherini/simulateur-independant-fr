// src/ui/components/ChampDeficitsFonciers.tsx
// Fiche d'une personne propriétaire d'un bien loué (ADR 024) : ses déficits fonciers à reporter, la case 4BD de la
// déclaration, pour la première année simulée de la session à la saisie. Les années suivantes, le simulateur les reporte.

import { Label } from "@/components/ui/label"
import { premiereAnneeSimulable } from "@/backend/logic/regles"
import type { Person } from "@/types"
import { ChampNumerique } from "./ChampNumerique"

interface ChampDeficitsFonciersProps {
  personne: Person
  onChange: (personne: Person) => void
  anneesSimulees: number[]
}

/** La personne avec ce montant de déficits pour l'année du champ ; sans montant, le champ est retiré. */
function avecLesDeficits(personne: Person, montant: number | undefined, annee: number | undefined): Person {
  const modifiee: Person = { ...personne }
  delete modifiee.deficitsFonciers
  return montant === undefined || montant <= 0 || annee === undefined ? modifiee : { ...modifiee, deficitsFonciers: { montant, annee } }
}

export function ChampDeficitsFonciers({ personne, onChange, anneesSimulees }: ChampDeficitsFonciersProps) {
  // L'année enregistrée avec le montant, ou celle où il le sera : la première année simulée de la session.
  const annee = personne.deficitsFonciers?.annee ?? premiereAnneeSimulable(anneesSimulees)
  return (
    <div className="grid grid-cols-4 items-start gap-4">
      <Label htmlFor="deficitsFonciers" className="pt-2 text-right leading-snug">
        Déficits fonciers à reporter{annee === undefined ? "" : ` ${annee}`}
      </Label>
      <div className="col-span-3">
        <ChampNumerique
          id="deficitsFonciers"
          name="deficitsFonciers"
          min="0"
          step="any"
          pas={100}
          quoi="les déficits fonciers à reporter"
          placeholder="Aucun"
          aria-describedby="deficitsFonciers-aide"
          value={personne.deficitsFonciers?.montant ?? ""}
          onChange={e => {
            const valeur = Number.parseFloat(e.target.value)
            onChange(avecLesDeficits(personne, Number.isFinite(valeur) ? valeur : undefined, annee))
          }}
        />
        <p id="deficitsFonciers-aide" className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {annee === undefined ? "Les déficits fonciers des années précédentes pas encore imputés : la case 4BD de la déclaration." : `Les déficits fonciers des années avant ${annee} pas encore imputés : la case 4BD de la déclaration des revenus de ${annee}.`} Les années suivantes de la simulation, le simulateur les reporte lui-même. Marié ou pacsé : un seul des deux le saisit.
        </p>
      </div>
    </div>
  )
}
