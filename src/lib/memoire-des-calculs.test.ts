// src/lib/memoire-des-calculs.test.ts
// La mémoire des calculs refaits à l'identique (src/backend/logic/memoire.ts) ne change aucun résultat. Chaque session
// est calculée sans mémoire, puis deux fois avec : la mémoire y rend ce que la session elle-même et les sessions
// précédentes y ont laissé, et une clé incomplète y rendrait le résultat d'un autre calcul. L'égalité est exacte,
// sans arrondi. Les clés une à une sont testées dans src/backend/logic/memoire.test.ts.

import { describe, expect, it } from "vitest"
import { vueDeLAnnee } from "@/backend/logic/annees"
import { activiteComparee } from "@/backend/logic/conversion-de-statut"
import { sansMemoire } from "@/backend/logic/memoire"
import { optionsDuComparateur } from "@/backend/logic/options-du-comparateur"
import { chiffreDAffairesPourUnNetDeLAnnee, comparerStatutsDeLAnnee, simulerLesAnnees } from "@/backend/logic/simulation-pluriannuelle"
import type { SessionState } from "@/types"
import { MONTAGES_TYPES, sessionDUnMontage } from "./montages/montages"
import { SCENARIOS_DE_TEST } from "./scenarios-de-test"
import { sessionMaximale } from "./testing/session-maximale"

const CAS: { nom: string; session: SessionState }[] = [
  ...MONTAGES_TYPES.map(montage => ({ nom: `situation ${montage.id}`, session: sessionDUnMontage(montage) })),
  ...SCENARIOS_DE_TEST.map(scenario => ({ nom: `scénario ${scenario.id}`, session: scenario.session() })),
  { nom: "session maximale", session: sessionMaximale() }
]

/**
 * Les années de la session, et la comparaison au meilleur net de chaque activité comparable de la dernière année : le
 * mode qui relance l'année entière des centaines de fois, et qui sollicite donc le plus la mémoire.
 */
function resultats(session: SessionState) {
  const annee = session.annees[session.annees.length - 1].annee
  const vue = vueDeLAnnee(session, annee)
  const comparaisons = session.entities
    .filter(entite => activiteComparee(vue, entite.id))
    .map(activite => {
      const options = optionsDuComparateur(vue, activite.id, session.comparateur?.reglagesParActivite[activite.id])
      return comparerStatutsDeLAnnee(session, { ...options, repartition: { ...options.repartition, mode: "meilleurNet", avecRetraite: true } }, annee)
    })
  return { annees: simulerLesAnnees(session), comparaisons }
}

/** Sans mémoire, le comparateur au meilleur net de la session maximale prend plusieurs secondes sous la couverture. */
const DELAI = 60_000

describe("mémoire des calculs : les mêmes résultats avec et sans elle", () => {
  it.each(CAS.map(cas => [cas.nom, cas.session] as const))(
    "%s",
    (_, session) => {
      const sans = sansMemoire(() => resultats(session))
      // La première passe trouve en mémoire ce que les sessions précédentes y ont laissé ; la seconde, tout.
      expect(resultats(session)).toEqual(sans)
      expect(resultats(session)).toEqual(sans)
    },
    DELAI
  )

  it("pour le calcul à l'envers, une micro-entreprise et la SASU du conjoint", () => {
    const montage = MONTAGES_TYPES.find(m => m.id === "micro-et-sasu-du-conjoint")
    if (!montage) throw new Error("Situation type « micro-et-sasu-du-conjoint » absente")
    const session = sessionDUnMontage(montage)
    const annee = session.annees[session.annees.length - 1].annee
    const vue = vueDeLAnnee(session, annee)
    const activite = session.entities.find(entite => activiteComparee(vue, entite.id))
    if (!activite) throw new Error("Aucune activité comparable")
    const options = optionsDuComparateur(vue, activite.id, session.comparateur?.reglagesParActivite[activite.id])
    const calcul = () => chiffreDAffairesPourUnNetDeLAnnee(session, { ...options, repartition: { ...options.repartition, mode: "meilleurNet", avecRetraite: true } }, 90000, annee)
    const sans = sansMemoire(calcul)
    expect(calcul()).toEqual(sans)
    expect(calcul()).toEqual(sans)
  }, DELAI)
})
