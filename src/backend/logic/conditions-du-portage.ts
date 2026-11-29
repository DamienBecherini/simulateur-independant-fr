// src/backend/logic/conditions-du-portage.ts
// Conditions d'une société de portage (voir l'ADR 016) : leurs valeurs typiques, leur nom, et celles qu'on retient
// quand une partie seulement est saisie. Elles servent à la simulation d'une activité en portage comme à la colonne du
// comparateur, à l'interface et aux outils des clients d'IA : ce module ne dépend que des types.

import type { ConditionsPortage, ConditionsPortageRetenues } from "../../types.js"

/**
 * Conditions d'une société de portage quand elles ne sont pas saisies (voir l'ADR 016, décisions du 14 octobre 2026) :
 * des valeurs typiques, annoncées comme telles, à remplacer par celles de sa société. Aucun texte ne fixe les frais de
 * gestion : 7 % est le milieu de la fourchette de 5 à 10 % couramment annoncée. CDI : le contrat qui couvre plusieurs
 * clients ; sa réserve est montrée conservée. 50 salariés et plus : les salariés portés sont regroupés dans des sociétés
 * qui en emploient beaucoup. Réduction générale non reversée et versement mobilité nul : rien ne permet de supposer le
 * contraire. Mutuelle à 0 € : son prix dépend du contrat.
 */
export function conditionsPortageParDefaut(): ConditionsPortageRetenues {
  return {
    tauxFraisDeGestion: 0.07,
    plancherMensuel: null,
    plafondMensuel: null,
    fraisFixesMensuels: 0,
    contrat: "CDI",
    effectif: "50EtPlus",
    tauxVersementMobilite: 0,
    reductionGeneraleReversee: false,
    mutuelleMensuelle: 0
  }
}

/** Nom de chaque condition de la société de portage, tel que le disent l'interface, les notes et les exports. */
export const LIBELLES_DES_CONDITIONS_PORTAGE: Record<keyof ConditionsPortageRetenues, string> = {
  tauxFraisDeGestion: "frais de gestion",
  plancherMensuel: "plancher mensuel des frais de gestion",
  plafondMensuel: "plafond mensuel des frais de gestion",
  fraisFixesMensuels: "frais fixes mensuels",
  contrat: "contrat",
  effectif: "effectif de la société",
  tauxVersementMobilite: "versement mobilité",
  reductionGeneraleReversee: "réduction générale reversée",
  mutuelleMensuelle: "mutuelle"
}

/** Les conditions saisies, complétées par les valeurs typiques, et la liste de celles qui en sont. */
export function conditionsPortageRetenues(saisies: ConditionsPortage | undefined): { conditions: ConditionsPortageRetenues; valeursTypiques: (keyof ConditionsPortageRetenues)[] } {
  const conditions = conditionsPortageParDefaut()
  const valeursTypiques: (keyof ConditionsPortageRetenues)[] = []
  for (const cle of Object.keys(conditions) as (keyof ConditionsPortageRetenues)[]) {
    const saisie = saisies?.[cle]
    if (saisie === undefined) valeursTypiques.push(cle)
    else Object.assign(conditions, { [cle]: saisie })
  }
  // Un plancher au-dessus du plafond fait écarter les deux, comme à la lecture d'un fichier (ConditionsPortageSchema).
  if (plancherAuDessusDuPlafond(conditions)) return { conditions: { ...conditions, plancherMensuel: null, plafondMensuel: null }, valeursTypiques }
  return { conditions, valeursTypiques }
}

/** Le plancher mensuel des frais de gestion dépasse-t-il leur plafond ? Les deux sont alors écartés. */
export function plancherAuDessusDuPlafond({ plancherMensuel, plafondMensuel }: Pick<ConditionsPortageRetenues, "plancherMensuel" | "plafondMensuel">): boolean {
  return plancherMensuel !== null && plafondMensuel !== null && plancherMensuel > plafondMensuel
}
