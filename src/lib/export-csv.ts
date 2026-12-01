// src/lib/export-csv.ts
// Exports CSV pour un tableur : la grille mensuelle, les résultats de la simulation, le tableau du comparateur
// et les points de la courbe rémunération / dividendes. Les montants sont écrits au centime, sans symbole €.

import type { ComparaisonOptions, ComparaisonResult, FoyerFiscalResult, OptimisationRemuneration, PointRemuneration, ScenarioStatut, SimulationAnnuelle, SimulationPluriannuelle, SimulationReport } from "@/types"
import { documentCsv, montant, type CelluleCsv } from "./csv"
import { dispositifsDesAnnees, exonerationsDeZone, fluxParActeur, fraisProfessionnelsDesPersonnes, issueDuVersementLiberatoire, libelleDeduction, libelleRetenue, libelleVoiture, MOIS, lignesDesCotisations, natureActeur, nomDeLActeur, nomDuFoyer, origineDuRfr, pensionsDesPersonnes, reservesDeLAnnee, reservesDesAnnees, rfrDesAnnees } from "./export-commun"
import { LIBELLE_ABATTEMENT_PENSIONS, precisionDeLAbattementDesPensions } from "@/backend/logic/pensions"
import { totalDesDeficits } from "@/backend/logic/revenus-fonciers"
import { LIBELLES_DU_REGIME } from "@/backend/logic/revenus-fonciers-en-clair"
import { conditionsDuPortageEnPhrase, libellesEpargneRetraite, libellesRepartition, posteFraisLabels, quatreTrimestresExiges, statutsFrais } from "./comparateur-options"
import { numeroterNotes } from "./notes"
import { netDeLaSituationSaisie, raisonDeNonRetenue } from "./resume"
import { statutEtProfession } from "./professions"
import { origineDuPlafondEnClair } from "@/backend/logic/epargne-retraite"
import { enTexteBrut } from "@/backend/logic/format"
import { CHAMPS_DU_FOYER, champsDuFoyerMontres, nombreDuFoyer, type ChampDuFoyer } from "@/backend/logic/champs-du-foyer"
import { lignesDuBilanMontrees } from "./lignes-du-bilan"
import { libelleDuComparateur, lignesDuComparateurMontrees } from "./lignes-du-comparateur"

type Ligne = CelluleCsv[]

const ouiNon = (valeur: boolean) => (valeur ? "oui" : "non")

// --- Grille mensuelle ---

/** Une ligne par acteur et par type de flux : les douze mois, puis le total de l'année. */
export function csvGrilleMensuelle(session: SimulationAnnuelle): string {
  const entete: Ligne = ["Acteur", "Nature", "Flux", "Sens", ...MOIS, "Total"]
  const lignes = fluxParActeur(session).flatMap(({ entity, lignes }) => lignes.map((l): Ligne => [entity.name, natureActeur(entity), l.libelle, l.sortie ? "Sortie" : "Entrée", ...l.mois.map(montant), montant(l.total)]))
  return documentCsv([entete, ...lignes])
}

// --- Résultats de la simulation ---

/** Un taux en pourcentage à une décimale, comme à l'écran (25 pour 25 %) ; une cellule vide sans revenus. */
const tauxEnPourcentage = (taux: number | null): number | null => (taux === null ? null : Math.round(taux * 1000) / 10)

/** Le bilan, avec les lignes de la table commune (`LIGNES_DU_BILAN`) que le CSV montre : toutes. */
function lignesDuBilan(report: SimulationReport): Ligne[] {
  const lignes = lignesDuBilanMontrees("csv", report).map(({ ligne, valeur }): Ligne => (ligne.taux ? [`${ligne.libelle} (%)`, tauxEnPourcentage(valeur)] : [ligne.libelle, montant(valeur ?? 0)]))
  return [["Bilan", "Montant"], ["Année simulée", report.annee], ["Année des règles fiscales", report.anneeDesRegles], ...lignes]
}

function lignesDesActivites(session: SimulationAnnuelle, report: SimulationReport): Ligne[] {
  const entete: Ligne = ["Activité", "Statut", "Chiffre d'affaires", "Charges", "Cotisations sociales", "Impôt sur les sociétés", "Revenu versé aux personnes", "Résultat conservé", "Bénéficiaires", "Dispositifs de l'année"]
  const lignes = report.activities.map((a): Ligne => [a.name, statutEtProfession(a), montant(a.chiffreAffaires), montant(a.charges), montant(a.cotisationsSociales), montant(a.impotSocietes), montant(a.revenuVerse), montant(a.resultatConserve), a.beneficiaireIds.map(id => nomDeLActeur(session, id)).join(", "), (a.dispositifs ?? []).join(" ")])
  return [entete, ...lignes]
}

function lignesDesPersonnes(report: SimulationReport): Ligne[] {
  const entete: Ligne = ["Personne", "Revenus directs", "Revenus des activités", "Salaires", "Allocations chômage", "Autres revenus", "Rémunérations de dirigeant", "Dividendes", "Bénéfices", "Cotisations salariales", "Dépenses"]
  const lignes = report.persons.map(({ name, revenusDirects, revenusActivites, detail: d, cotisationsSalariales, depenses }): Ligne => [name, ...[revenusDirects, revenusActivites, d.salaires, d.allocationsChomage, d.autresRevenus, d.remunerationsDirigeant, d.dividendes, d.benefices, cotisationsSalariales, depenses].map(montant)])
  return [entete, ...lignes]
}

const optionsDividendes: Record<NonNullable<FoyerFiscalResult["optionDividendes"]>, string> = { pfu: "Prélèvement forfaitaire unique", bareme: "Barème progressif" }

/** Les foyers, avec les champs de la table commune (`CHAMPS_DU_FOYER`) que le CSV montre : tous. */
function lignesDesFoyers(session: SimulationAnnuelle, report: SimulationReport): Ligne[] {
  const champs = champsDuFoyerMontres("csv", report.foyers)
  const cellule = (f: FoyerFiscalResult, champ: ChampDuFoyer): CelluleCsv => {
    if (champ === "optionDividendes") return f.optionDividendes ? optionsDividendes[f.optionDividendes] : ""
    return champ === "totalParts" ? f.totalParts : montant(nombreDuFoyer(f, champ))
  }
  const entete: Ligne = ["Foyer fiscal", ...champs.map(champ => CHAMPS_DU_FOYER[champ].libelle)]
  return [entete, ...report.foyers.map((f): Ligne => [nomDuFoyer(session, f), ...champs.map(champ => cellule(f, champ))])]
}

/** Un tableau précédé d'une ligne vide, ou rien s'il n'a aucune ligne sous son en-tête. */
const tableauFacultatif = (entete: Ligne, lignes: Ligne[]): Ligne[] => (lignes.length > 0 ? [[], entete, ...lignes] : [])

/** Micro-entreprises : le revenu fiscal de référence N-2 comparé au seuil du versement libératoire, et l'issue. */
function lignesDuVersementLiberatoire(report: SimulationReport): Ligne[] {
  const entete: Ligne = ["Versement libératoire", "Année du revenu fiscal de référence", "Revenu fiscal de référence retenu", "Origine", "Parts", "Seuil", "Issue"]
  const lignes = report.activities.flatMap(({ name, versementLiberatoire: v }): Ligne[] => (v ? [[name, v.anneeRfr, v.rfrN2 === null ? null : montant(v.rfrN2), origineDuRfr(v), v.partsFiscales, montant(v.plafondRfr), issueDuVersementLiberatoire(v)]] : []))
  return tableauFacultatif(entete, lignes)
}

/** Réserves des sociétés à l'IS : ce qui s'y ajoute ou en sort dans l'année, et ce qu'il en reste au 31 décembre. */
function lignesDesReserves(report: SimulationReport): Ligne[] {
  const entete: Ligne = ["Réserves de la société", "Ajouté aux réserves", "Dont réserve légale", "Dividendes pris sur les réserves", "Déficit de l'année", "Déficit antérieur déduit avant l'IS", "Réserves au 31 décembre", "Réserve légale au 31 décembre"]
  const lignes = reservesDeLAnnee(report).map(({ activite, lecture: l }): Ligne => [activite, ...[l.ajoutees, l.reserveLegaleDotee, l.prisesSurLesReserves, l.deficit, l.deficitImpute, l.aLaFin, l.reserveLegale].map(montant)])
  return tableauFacultatif(entete, lignes)
}

/** Bénéfices exonérés d'impôt en zone franche urbaine ou en quartier prioritaire (ADR 017) : régime, taux, montant et plafond. */
function lignesDesExonerationsDeZone(report: SimulationReport): Ligne[] {
  const entete: Ligne = ["Exonération d'impôt en zone", "Régime", "Part du bénéfice exonérée (%)", "Part du chiffre d'affaires dans la zone (%)", "Bénéfice exonéré d'impôt", "Plafond de l'année", "Plafond atteint"]
  const pourcents = (part: number) => Math.round(part * 1000) / 10
  const lignes = exonerationsDeZone(report).map(({ activite, regime, exoneration: e }): Ligne => [activite, regime, pourcents(e.partExoneree), pourcents(e.partDansLaZone), montant(e.beneficeExonere), e.plafond === undefined ? null : montant(e.plafond), ouiNon(e.plafondAtteint)])
  return tableauFacultatif(entete, lignes)
}

/** Les cotisations sociales de chaque activité, une ligne par cotisation : celles de l'écran, à l'euro, dont la somme est le total. */
function lignesDesCaisses(report: SimulationReport): Ligne[] {
  const entete: Ligne = ["Détail des cotisations", "Profession", "Cotisation", "Montant", "Précision"]
  const lignes = lignesDesCotisations(report).map((l): Ligne => [l.activite, l.profession ?? "", l.cotisation, montant(l.montant), l.precision ?? ""])
  return tableauFacultatif(entete, lignes)
}

/** Déplacements professionnels des activités au barème kilométrique, compris dans leurs charges. */
function lignesDesDeplacements(report: SimulationReport): Ligne[] {
  const entete: Ligne = ["Déplacements professionnels", "Statut", "Kilomètres", "Montant au barème", "Déductible"]
  const lignes = report.activities.flatMap(({ name, statut, fraisDeDeplacement: d }): Ligne[] => (d ? [[name, statut, d.kilometres, montant(d.montant), ouiNon(d.deductible)]] : []))
  return tableauFacultatif(entete, lignes)
}

/**
 * Épargne retraite (PER) : une ligne par membre des foyers qui ont versé dans l'année, avec son plafond, ce qui est
 * imputé et ce qui reste. Ce que le foyer déduit et économise est dans le tableau des foyers.
 */
function lignesDeLEpargneRetraite(session: SimulationAnnuelle, report: SimulationReport): Ligne[] {
  const entete: Ligne = [
    "Épargne retraite (PER)",
    "Foyer fiscal",
    "Versé",
    "Plafond de l'année",
    "Origine du plafond",
    "Plafonds reportés",
    "Imputé sur ses plafonds",
    "Imputé sur le plafond du conjoint",
    "Pris par le conjoint sur ses plafonds",
    "Déduit du bénéfice ou de la rémunération",
    "Activité de cette déduction",
    "Limite de cette déduction",
    "Non déduit",
    "Reste reportable",
    "Reste non reporté",
    "Revenus d'activité professionnelle",
    "Réduction du plafond calculé",
    "Plafond calculé pour l'année suivante",
    "Tranche marginale du foyer (%)"
  ]
  const somme = (plafonds: { montant: number }[]) => plafonds.reduce((cumul, plafond) => cumul + plafond.montant, 0)
  const lignes = report.foyers
    .filter(foyer => foyer.versementsEpargneRetraite)
    .flatMap(foyer =>
      foyer.epargneRetraite.personnes.map((p): Ligne => {
        // Ce qui dépasse les plafonds du revenu global et se déduit du bénéfice ou de la rémunération (article 154 bis).
        const duRevenu = p.deduitDuRevenuProfessionnel
        return [
          nomDeLActeur(session, p.personId),
          nomDuFoyer(session, foyer),
          montant(p.verse),
          montant(p.plafond),
          origineDuPlafondEnClair(p, report.annee),
          montant(somme(p.plafondsReportes)),
          montant(p.imputeSurSesPlafonds),
          montant(p.imputeSurLeConjoint),
          montant(p.preteAuConjoint),
          montant(duRevenu?.montant ?? 0),
          duRevenu ? nomDeLActeur(session, duRevenu.activiteId) : "",
          duRevenu ? montant(duRevenu.limite) : null,
          montant(p.nonDeduit),
          montant(somme(p.plafondsRestants)),
          // Le reste d'un plafond saisi, que le simulateur ne reporte pas ; les années suivantes, il n'est que rappelé.
          montant(p.originePlafond === "saisi" ? (p.resteNonReporte?.montant ?? 0) : 0),
          montant(p.revenusProfessionnels),
          montant(p.reductionDuPlafondCalcule ?? 0),
          montant(p.plafondCalcule),
          Math.round(foyer.epargneRetraite.trancheMarginale * 1000) / 10
        ]
      })
    )
  return tableauFacultatif(entete, lignes)
}

/** Les biens loués nus, puis les revenus fonciers de chaque foyer (ADR 024) ; rien sans bien loué. */
function lignesDesBiensLoues(session: SimulationAnnuelle, report: SimulationReport): Ligne[] {
  const nom = (id: string) => report.persons.find(p => p.entityId === id)?.name ?? id
  const biens = (report.biens ?? []).map((b): Ligne => [b.name, b.proprietaireIds.map(nom).join(", "), LIBELLES_DU_REGIME[b.regime],montant(b.loyers), montant(b.charges), montant(b.interets), montant(b.travauxEnergetiques), montant(b.resultatAuReel)])
  const foyers = report.foyers.flatMap((f): Ligne[] => {
    const r = f.revenusFonciers
    return r ? [[nomDuFoyer(session, f), LIBELLES_DU_REGIME[r.regime],montant(r.revenuImposable), montant(r.deficitsAnterieursImputes), montant(r.deficitImpute), montant(totalDesDeficits(r.deficitsRestants)), montant(r.csgDeductible), montant(r.prelevementsSociaux)]] : []
  })
  return [
    ...tableauFacultatif(["Bien loué", "Propriétaires", "Régime", "Loyers", "Charges", "Intérêts d'emprunt", "Travaux de rénovation énergétique", "Résultat au réel"], biens),
    ...tableauFacultatif(["Revenus fonciers du foyer", "Régime", "Revenu foncier imposable", "Déficits antérieurs imputés", "Déficit imputé sur le revenu global", "Déficits à reporter", "CSG déductible de l'année précédente", "Prélèvements sociaux"], foyers)
  ]
}

/** Pensions des personnes qui en ont, et leur part de l'abattement de 10 % du foyer (ADR 023) ; rien sans pension. */
function lignesDesPensions(report: SimulationReport): Ligne[] {
  const lignes = pensionsDesPersonnes(report).map(({ name, pensionsDeRetraite, autresPensions, abattement }): Ligne => [name, montant(pensionsDeRetraite), montant(autresPensions), montant(abattement.montant), enTexteBrut(precisionDeLAbattementDesPensions(abattement))])
  return tableauFacultatif(["Pensions", "Pensions de retraite", "Autres pensions", LIBELLE_ABATTEMENT_PENSIONS, "Précision"], lignes)
}

/** Frais professionnels des personnes qui ont saisi des frais réels, puis leurs trajets au barème, voiture par voiture. */
function lignesDesFraisProfessionnels(report: SimulationReport): Ligne[] {
  const personnes = fraisProfessionnelsDesPersonnes(report)
  if (personnes.length === 0) return []
  // Toutes les personnes d'un rapport ont les règles de la même année : la première donne le taux de l'en-tête.
  const entete: Ligne = ["Frais professionnels", "Revenus imposés comme des salaires", libelleDeduction(personnes[0].frais), "Frais réels", "Retenue", "Montant déduit", "Trajets domicile-travail", "Distance retenue (km)", "Frais de trajet", "Autres frais"]
  const lignes = personnes.map(({ name, frais: f }): Ligne => [name, montant(f.revenusSalariaux), montant(f.deductionForfaitaire), montant(f.fraisReels), libelleRetenue(f), montant(f.deduction), f.nombreDeTrajets, f.distanceRetenue, montant(f.fraisDeTrajet), montant(f.autresFrais)])
  const voitures = personnes.flatMap(({ name, frais }) => frais.voitures.map((v): Ligne => [name, libelleVoiture(v), v.distance, montant(v.montant)]))
  return [...tableauFacultatif(entete, lignes), ...tableauFacultatif(["Voiture des trajets", "Puissance", "Distance retenue (km)", "Montant au barème"], voitures)]
}

/**
 * Bilan, activités, personnes et foyers fiscaux, séparés par une ligne vide ; puis, quand la simulation en contient,
 * le versement libératoire, les bénéfices exonérés en zone, les déplacements professionnels, l'épargne retraite, les
 * pensions et les frais professionnels.
 */
export function csvResultats(session: SimulationAnnuelle, report: SimulationReport): string {
  const tableaux = [...lignesDuBilan(report), [], ...lignesDesActivites(session, report), [], ...lignesDesPersonnes(report), [], ...lignesDesFoyers(session, report)]
  return documentCsv([...tableaux, ...lignesDesCaisses(report), ...lignesDesReserves(report), ...lignesDuVersementLiberatoire(report), ...lignesDesExonerationsDeZone(report), ...lignesDesDeplacements(report), ...lignesDeLEpargneRetraite(session, report), ...lignesDesPensions(report), ...lignesDesBiensLoues(session, report), ...lignesDesFraisProfessionnels(report)])
}

// --- Toutes les années ---

/**
 * Synthèse de toutes les années de la session : une ligne par année, puis le revenu fiscal de référence de chaque foyer
 * année par année et les dispositifs limités dans le temps. Une année qui n'a pas pu être simulée garde sa ligne, avec l'erreur.
 */
export function csvSyntheseDesAnnees(session: SimulationAnnuelle, simulation: SimulationPluriannuelle): string {
  const entete: Ligne = ["Année", "Année des règles fiscales", "Net après impôts", "Total des prélèvements", "Revenus avant prélèvements", "Cotisations sociales des activités", "Impôt sur les sociétés", "Impôt sur le revenu", "Résultat conservé dans les sociétés", "Erreur"]
  const annees = simulation.annees.map(({ annee, report: r, erreur }): Ligne => (r ? [annee, r.anneeDesRegles, ...[r.totalNetApresImpots, r.bilan.totalPrelevements, r.bilan.revenusAvantPrelevements, r.bilan.cotisationsSociales, r.bilan.impotSocietes, r.bilan.impotSurLeRevenu, r.bilan.resultatConserve].map(montant), ""] : [annee, null, null, null, null, null, null, null, null, erreur ?? "Non calculée"]))
  const rfr = rfrDesAnnees(session, simulation).map(({ annee, foyer, rfr }): Ligne => [annee, foyer, montant(rfr)])
  const dispositifs = dispositifsDesAnnees(simulation).map(({ annee, activite, note }): Ligne => [annee, activite, note])
  const reserves = reservesDesAnnees(simulation).map(({ annee, activite, lecture }): Ligne => [annee, activite, montant(lecture.aLaFin), montant(lecture.reserveLegale)])
  return documentCsv([entete, ...annees, ...tableauFacultatif(["Année", "Foyer fiscal", "Revenu fiscal de référence"], rfr), ...tableauFacultatif(["Année", "Société", "Réserves au 31 décembre", "Réserve légale au 31 décembre"], reserves), ...tableauFacultatif(["Année", "Activité", "Dispositif"], dispositifs)])
}

// --- Comparateur de statuts ---

function lignesDesIndicateurs(result: ComparaisonResult, nomActivite: string): Ligne[] {
  const indicateurs: [string, (s: ScenarioStatut) => CelluleCsv][] = [
    ["Statut actuel", s => ouiNon(s.actuel)],
    ["Situation telle que saisie", s => ouiNon(s.telleQueSaisie)],
    ["Meilleur net", s => ouiNon(s.statut === result.meilleur)],
    // Une micro au-delà des plafonds n'est jamais retenue comme meilleur statut.
    ...(result.scenarios.some(s => s.horsPlafond) ? [["Non retenue : plafond dépassé", s => ouiNon(s.horsPlafond)] as [string, (s: ScenarioStatut) => CelluleCsv]] : []),
    // Seulement quand l'activité est sortie du régime micro : ses colonnes micro ne sont plus accessibles.
    ...(result.scenarios.some(s => s.regimeMicroFerme) ? [["Régime plus accessible", s => ouiNon(s.regimeMicroFerme !== undefined)] as [string, (s: ScenarioStatut) => CelluleCsv]] : []),
    // Une colonne du portage salarial sans prestations à facturer, ou avec des salariés, n'est jamais retenue.
    ...(result.scenarios.some(s => s.portageNonRetenu) ? [["Portage salarial non retenu", s => (s.portageNonRetenu ? raisonDeNonRetenue(s) : null)] as [string, (s: ScenarioStatut) => CelluleCsv]] : []),
    // Une société dont la grille verse une rémunération supérieure à son bénéfice n'est jamais retenue.
    ...(result.scenarios.some(s => s.remunerationNonCouverte) ? [["Non retenue : rémunération supérieure au bénéfice", s => ouiNon(s.remunerationNonCouverte === true)] as [string, (s: ScenarioStatut) => CelluleCsv]] : []),
    // La SASU et l'EURL classiques d'une profession qui exerce en société d'exercice libéral ne sont jamais retenues.
    ...(result.scenarios.some(s => s.nonRetenue === "societeExerciceLiberal") ? [["Non retenue : société d'exercice libéral", s => ouiNon(s.nonRetenue === "societeExerciceLiberal")] as [string, (s: ScenarioStatut) => CelluleCsv]] : []),
    // Une rémunération choisie au-delà de ce que la société peut verser : celle que la colonne retient.
    ...(result.scenarios.some(s => s.remunerationPlafonnee) ? [["Rémunération limitée à", s => (s.remunerationPlafonnee ? montant(s.remunerationPlafonnee.retenue) : null)] as [string, (s: ScenarioStatut) => CelluleCsv]] : []),
    // Les lignes de la table commune (`LIGNES_DU_COMPARATEUR`) que le CSV montre ; la protection sociale en deux lignes.
    ...lignesDuComparateurMontrees("csv", result).flatMap((ligne): [string, (s: ScenarioStatut) => CelluleCsv][] => {
      const libelle = libelleDuComparateur(ligne, nomActivite)
      if (ligne.nature === "protection") return [[`${libelle} (étoiles sur 5)`, s => s.protectionSociale.etoiles], ["Trimestres de retraite validés", s => s.protectionSociale.trimestres]]
      if (ligne.nature === "taux") return [[`${libelle} (%)`, s => tauxEnPourcentage(ligne.valeur(s, result))]]
      return [[libelle, s => celluleDeMontant(ligne.valeur(s, result))]]
    })
  ]
  return [["Indicateur", ...result.scenarios.map(s => s.libelle)], ...indicateurs.map(([libelle, valeur]): Ligne => [libelle, ...result.scenarios.map(valeur)])]
}

/** Un montant, ou une cellule vide quand il n'a pas de sens (l'écart de la situation saisie avec elle-même). */
const celluleDeMontant = (valeur: number | null): CelluleCsv => (valeur === null ? null : montant(valeur))

const libellesFrais: Record<(typeof statutsFrais)[number], string> = { SASU: "SASU", EURL: "EURL", EI: "EI au réel", micro: "Micro-entreprise" }

/** Rémunération nette annuelle des colonnes SASU et EURL, selon la répartition choisie. */
function lignesDeRemuneration(options: ComparaisonOptions, scenarios: ScenarioStatut[]): [string, CelluleCsv][] {
  const { mode } = options.repartition
  if (mode === "remuneration") return [["Rémunération nette annuelle (SASU, EURL)", "la plus haute possible"]]
  if (mode !== "meilleurNet") return [["Rémunération nette annuelle (SASU, EURL)", montant(options.remunerationNette)]]
  const retenues = scenarios.flatMap((s): [string, CelluleCsv][] => (s.remunerationOptimale ? [[`Rémunération nette annuelle retenue, ${s.libelle}`, montant(s.remunerationOptimale.remunerationNette)]] : []))
  // Ce que coûtent les 4 trimestres en net du foyer, colonne par colonne, que la case soit cochée ou non.
  const couts = scenarios.flatMap((s): [string, CelluleCsv][] => (s.remunerationOptimale?.coutDesQuatreTrimestres ? [[`Net en moins avec 4 trimestres de retraite, ${s.libelle}`, montant(s.remunerationOptimale.coutDesQuatreTrimestres)]] : []))
  const exiges = quatreTrimestresExiges(options.repartition)
  return [["Rémunération nette annuelle (SASU, EURL)", "au meilleur net de chaque statut"], ["4 trimestres de retraite exigés", typeof exiges === "boolean" ? ouiNon(exiges) : exiges], ...retenues, ...couts]
}

/** Réglages du comparateur, pour qu'on sache à quoi correspondent les chiffres ; au meilleur net, la rémunération retenue par statut. */
export function reglagesDuComparateur(options: ComparaisonOptions, nomActivite: string, scenarios: ScenarioStatut[] = []): [string, CelluleCsv][] {
  const frais = options.fraisFonctionnement
  const totalFrais = frais ? statutsFrais.map((statut): [string, CelluleCsv] => [`Frais de fonctionnement supposés (pour l'écart entre statuts), ${libellesFrais[statut]}`, montant((Object.keys(posteFraisLabels) as (keyof typeof posteFraisLabels)[]).reduce((somme, poste) => somme + frais[statut][poste], 0))]) : []
  return [
    ["Activité comparée", nomActivite],
    ["Bénéfice de la société (SASU, EURL)", libellesRepartition[options.repartition.mode]],
    ...lignesDeRemuneration(options, scenarios),
    ...(options.repartition.mode === "personnalisee" ? [["Part du bénéfice distribuable versée en dividendes (%)", Math.round(options.repartition.partDistribuee * 100)] as [string, CelluleCsv]] : []),
    ["Épargne retraite (PER)", libellesEpargneRetraite[options.epargneRetraite ?? "simulation"]],
    ["Part des prestations en BNC en micro (%)", options.partBncPrestations * 100],
    ...totalFrais,
    ["Portage salarial : conditions de la société de portage", enTexteBrut(conditionsDuPortageEnPhrase(options.portage))]
  ]
}

function lignesDesAvertissements(result: ComparaisonResult): Ligne[] {
  const { notes } = numeroterNotes(result.scenarios.map(s => ({ id: s.statut, libelle: s.libelle, avertissements: s.warnings })))
  const cfe: Ligne[] = result.noteCFE ? [[result.noteCFE, "Tous"]] : []
  const lignes: Ligne[] = [...result.warnings.map((texte): Ligne => [texte, "Tous"]), ...cfe, ...notes.map((note): Ligne => [note.texte, note.colonnes.join(", ")])]
  return lignes.length > 0 ? [[], ["Avertissement", "Statuts concernés"], ...lignes] : []
}

/** Le tableau du comparateur (un statut par colonne), puis les réglages utilisés et les avertissements. */
export function csvComparaison(result: ComparaisonResult, options: ComparaisonOptions, nomActivite: string): string {
  const reference = netDeLaSituationSaisie(result)
  const situation: Ligne[] = reference === null ? [] : [["Net de votre situation telle que saisie", montant(reference)]]
  if (result.situationSaisie?.perteConservee) situation.push(["Perte restée dans l'activité, déduite pour comparer", montant(result.situationSaisie.perteConservee)])
  if (result.situationSaisie?.beneficeGarde) situation.push(["Bénéfice gardé dans l'activité, non compté dans le net", montant(result.situationSaisie.beneficeGarde)])
  // Un meilleur statut sous la situation saisie : la raison de l'écart, comme dans le verdict de l'application.
  if (result.sousLaSituationSaisie) situation.push(["Meilleur statut sous la situation telle que saisie", enTexteBrut(result.sousLaSituationSaisie.explication)])
  return documentCsv([...lignesDesIndicateurs(result, nomActivite), ...situation, [], ["Réglage", "Valeur"], ...reglagesDuComparateur(options, nomActivite, result.scenarios), ...lignesDesAvertissements(result)])
}

// --- Courbe rémunération / dividendes ---

function repere(p: PointRemuneration, { meilleur, meilleurAvecRetraite }: OptimisationRemuneration): string {
  const estMeilleur = meilleur?.remunerationNette === p.remunerationNette
  const estMeilleurAvecRetraite = meilleurAvecRetraite?.remunerationNette === p.remunerationNette
  if (estMeilleur && estMeilleurAvecRetraite) return "Meilleur net, 4 trimestres validés"
  if (estMeilleur) return "Meilleur net"
  return estMeilleurAvecRetraite ? "Meilleur net avec 4 trimestres" : ""
}

/** Tous les points de la courbe, par rémunération croissante, avec les deux rémunérations retenues signalées. */
export function csvCourbeRemuneration(optimisation: OptimisationRemuneration): string {
  const entete: Ligne = ["Statut", "Rémunération nette", "Dividendes", "Net du foyer", "Cotisations sociales", "Impôt sur les sociétés", "Impôt sur le revenu", "Prélèvements sociaux", "Trimestres de retraite", "Repère"]
  const lignes = optimisation.points.map((p): Ligne => [optimisation.statut, ...[p.remunerationNette, p.dividendes, p.netApresImpots, p.cotisationsSociales, p.impotSocietes, p.impotSurLeRevenu, p.prelevementsSociaux].map(montant), p.trimestres, repere(p, optimisation)])
  return documentCsv([entete, ...lignes])
}
