// src/lib/color-constants.ts

import type { FinancialFlow } from "@/types"

/**
 * Couleurs par défaut des flux. Chaque type garde une famille de couleur qui a du sens (vert pour le salaire, rouge
 * pour les dépenses, violets pour la rémunération et les dividendes…), et la nuance est choisie pour que deux types
 * restent distincts : écart d'au moins 14 en OKLab (x 100) entre deux couleurs, contre 3,5 avec l'ancienne palette.
 * Les numéros de la légende s'écrivent en blanc ou en foncé selon la couleur (voir couleurDeTexteSur).
 */
export const DEFAULT_FLOW_COLORS: Record<FinancialFlow["type"], string> = {
  // --- Revenus des personnes ---
  salary: "#22c55e", // green-500
  are: "#0284c7", // sky-600
  other_taxable_income: "#facc15", // yellow-400
  // Pensions (ADR 023) : deux tons de brun, à l'écart des verts des salaires et du jaune des autres revenus.
  pension_retraite: "#b45309", // amber-700
  autre_pension: "#a8a29e", // stone-400

  // --- Bien loué (ADR 024) : les loyers en indigo, les charges et intérêts en bruns et orangés, à l'écart des rouges ---
  loyers: "#4338ca", // indigo-700
  charges_foncieres: "#78350f", // amber-900
  interets_emprunt: "#c2410c", // orange-700
  travaux_energetiques: "#0f766e", // teal-700

  // --- Chiffre d'affaires d'une société ---
  ca_services: "#1d4ed8", // blue-700
  ca_vente: "#047857", // emerald-700

  // --- Chiffre d'affaires d'une micro-entreprise ---
  ca_micro_services_bic: "#fb923c", // orange-400
  ca_micro_services_bnc: "#d946ef", // fuchsia-500
  ca_micro_vente: "#22d3ee", // cyan-400

  // --- Dépenses : le rouge, foncé pour les charges déductibles, rose pour les autres ---
  deductible_expense: "#b91c1c", // red-700
  expense: "#f43f5e", // rose-500

  // --- Épargne retraite : une sortie d'argent qui reste au foyer, un rose pâle à l'écart des dépenses ---
  versement_per: "#f9a8d4", // pink-300

  // --- Rémunération du dirigeant et dividendes : deux violets bien séparés ---
  director_remuneration: "#7e22ce", // purple-700
  dividends_payment: "#a78bfa", // violet-400

  // --- Type de test, sans usage dans l'interface ---
  income: "#eab308" // yellow-500
}
