// src/backend/logic/outils/resultats.ts
// Outils qui rendent les résultats du moteur : une année, toutes les années, et le détail d'un acteur. Chaque montant
// vient de simulerLesAnnees, comme à l'écran ; l'outil ne fait qu'arrondir à l'euro et nommer les lignes en français.

import { z } from "zod"
import type { ActivityResult, BienLoueResult, CotisationPortage, CotisationSalarie, CotisationTNS, DetailCotisationsSalarie, DetailCotisationsTNS, DetailPortage, FoyerFiscalResult, PersonResult, ReservesDeLaSociete, SessionState, SimulationReport } from "../../../types.js"
import { baseDuPlafondCalculeEnClair, consigneDeLaMiseEnCommun, deductionDeTouteLaRemuneration, DU_REVENU_PROFESSIONNEL, effetSurLePlafondCalculeEnClair, origineDuPlafondEnClair, TITRE_DE_LA_MISE_EN_COMMUN } from "../epargne-retraite.js"
import { enTexteBrut, euros, pourcent, pourcentDeNombre } from "../format.js"
import { blocDesHautsRevenus } from "../hauts-revenus-en-clair.js"
import { LIBELLES_DES_COTISATIONS_TNS } from "../libelles-des-cotisations.js"
import { HYPOTHESE_DES_PENSIONS, LIBELLE_ABATTEMENT_PENSIONS, precisionDeLAbattementDesPensions } from "../pensions.js"
import { HYPOTHESE_DU_CAPITAL, lignesDuBien, lignesFoncieresDuFoyer } from "../revenus-fonciers-en-clair.js"
import { simulerLesAnnees } from "../simulation-pluriannuelle.js"
import { anneeDeLaSession, arrondir, ErreurOutil, genreDe, nomDe, trouverActeur } from "./commun.js"
import { AnneeSchema, IdentifiantSchema } from "./limites.js"
import { definirOutil, resultatSeul } from "./outil.js"

/** Le rapport du moteur pour une année de la session (la plus récente sans année demandée). */
function rapportDeLAnnee(session: SessionState, annee?: number): SimulationReport {
  const anneeRetenue = anneeDeLaSession(session, annee)
  const resultat = simulerLesAnnees(session).annees.find(a => a.annee === anneeRetenue)
  if (!resultat?.report) throw new ErreurOutil(`L'année ${anneeRetenue} ne peut pas être simulée : ${resultat?.erreur ?? "erreur inconnue"}`)
  return resultat.report
}

/** Les mêmes champs, chaque montant arrondi à l'euro. */
export function arrondirTout<T extends Record<string, number>>(montants: T): T {
  return Object.fromEntries(Object.entries(montants).map(([cle, valeur]) => [cle, arrondir(valeur)])) as T
}

const Montants = z.record(z.string(), z.number())

// ===================================================================================
// == simuler
// ===================================================================================

const FoyerSchema = z.object({ personnes: z.array(z.string()), parts: z.number(), revenusEncaisses: z.number(), revenuImposable: z.number(), deductionEpargneRetraite: z.number().describe("Versements PER déduits du revenu global, déjà retirés de revenuImposable et compris dans revenuFiscalDeReference ; 0 sans versement. Ce qui dépasse les plafonds d'un entrepreneur individuel au réel ou d'un gérant d'EURL se déduit de son bénéfice ou de sa rémunération : versementPerDeduit de l'activité."), revenuFiscalDeReference: z.number(), beneficesExoneres: z.number().describe("Bénéfices exonérés en zone, compris dans revenuFiscalDeReference ; 0 sans exonération."), impotSurLeRevenu: z.number(), versementLiberatoire: z.number().describe("Part de impotSurLeRevenu payée avec les cotisations des micro-entreprises au versement libératoire ; 0 sans versement libératoire."), impotEconomiseEpargneRetraite: z.number().describe("Impôt économisé par les versements PER, déductions du revenu global et du bénéfice ou de la rémunération comprises : l'impôt recalculé sans aucun versement, moins impotSurLeRevenu, contributions sur les hauts revenus comprises (la contribution différentielle peut en reprendre une part)."), contributionExceptionnelle: z.number().describe("Contribution exceptionnelle sur les hauts revenus (article 223 sexies), lissage compris : 3 % puis 4 % du revenu fiscal de référence au-delà de 250 000 € (500 000 € pour un couple) ; 0 sous le seuil. Le calcul est dans expliquer_resultat d'un membre du foyer."), contributionDifferentielle: z.number().describe("Contribution différentielle sur les hauts revenus (article 224, imposition minimale de 20 %, revenus 2025 et suivants), avec un acompte de 95 % à payer en décembre ; 0 quand elle n'est pas due."), prelevementsSociaux: z.number(), optionDividendes: z.enum(["pfu", "bareme"]).nullable(), netApresImpots: z.number(), versementsEpargneRetraite: z.number().describe("Versements PER de l'année, compris dans netApresImpots : épargne bloquée jusqu'à la retraite. Le détail par personne est dans expliquer_resultat."), resultatConserve: z.number(), avertissements: z.array(z.string()) })

function resumeDuFoyer(session: SessionState, foyer: FoyerFiscalResult): z.infer<typeof FoyerSchema> {
  return {
    personnes: foyer.personIds.map(id => nomDe(session, id)),
    parts: foyer.totalParts,
    revenusEncaisses: arrondir(foyer.revenusEncaisses),
    revenuImposable: arrondir(foyer.revenuImposableGlobal),
    deductionEpargneRetraite: arrondir(foyer.deductionEpargneRetraite ?? 0),
    revenuFiscalDeReference: arrondir(foyer.revenuFiscalDeReference),
    beneficesExoneres: arrondir(foyer.beneficesExoneres ?? 0),
    impotSurLeRevenu: arrondir(foyer.impotSurLeRevenu),
    versementLiberatoire: arrondir(foyer.versementLiberatoire ?? 0),
    impotEconomiseEpargneRetraite: arrondir(foyer.impotEconomiseEpargneRetraite ?? 0),
    contributionExceptionnelle: arrondir(foyer.contributionExceptionnelle ?? 0),
    contributionDifferentielle: arrondir(foyer.contributionDifferentielle ?? 0),
    prelevementsSociaux: arrondir(foyer.prelevementsSociaux),
    optionDividendes: foyer.optionDividendes,
    netApresImpots: arrondir(foyer.netApresImpots),
    versementsEpargneRetraite: arrondir(foyer.versementsEpargneRetraite ?? 0),
    resultatConserve: arrondir(foyer.resultatConserve),
    avertissements: foyer.warnings
  }
}

const ActiviteSchema = z.object({ id: z.string(), nom: z.string(), statut: z.string(), chiffreAffaires: z.number(), charges: z.number(), cotisationsSociales: z.number(), impotSocietes: z.number(), revenuVerse: z.number(), resultatConserve: z.number(), reservesALaFin: z.number().optional(), limiteDeRemuneration: z.number().optional().describe("Société à l'IS : rémunération nette annuelle du dirigeant la plus haute sans déficit sur l'année, réserves non comptées."), beneficeExonereEnZone: z.number().optional(), versementPerDeduit: z.number().optional().describe("Entreprise individuelle au réel ou EURL : versements PER de son titulaire ou de son gérant déduits du bénéfice ou de la rémunération, au-delà de ses plafonds du revenu global. Seul son revenu imposable baisse : ni les cotisations ni revenuVerse ne changent."), dispositifs: z.array(z.string()), avertissements: z.array(z.string()) })

const resumeDeLActivite = (a: ActivityResult): z.infer<typeof ActiviteSchema> => ({
  id: a.entityId,
  nom: a.name,
  statut: a.statut,
  ...arrondirTout({ chiffreAffaires: a.chiffreAffaires, charges: a.charges, cotisationsSociales: a.cotisationsSociales, impotSocietes: a.impotSocietes, revenuVerse: a.revenuVerse, resultatConserve: a.resultatConserve }),
  // Société à l'IS : ses réserves distribuables au 31 décembre, reportées d'une année à l'autre (voir l'ADR 014).
  ...(a.reserves ? { reservesALaFin: arrondir(a.reserves.aLaFin.reserves) } : {}),
  ...(a.limiteDeRemuneration === undefined ? {} : { limiteDeRemuneration: a.limiteDeRemuneration }),
  // Activité implantée en zone (ZFU-TE, QPV) : son bénéfice exonéré d'impôt cette année (voir l'ADR 017).
  ...(a.exonerationDeZone && a.exonerationDeZone.beneficeExonere > 0 ? { beneficeExonereEnZone: arrondir(a.exonerationDeZone.beneficeExonere) } : {}),
  // Épargne retraite au-delà des plafonds du titulaire ou du gérant, déduite du bénéfice ou de la rémunération (ADR 021).
  ...(a.epargneRetraite ? { versementPerDeduit: a.epargneRetraite.montant } : {}),
  dispositifs: a.dispositifs ?? [],
  avertissements: a.warnings
})

const PersonneSchema = z.object({ id: z.string(), nom: z.string(), revenusDirects: z.number(), revenusActivites: z.number(), cotisationsSalariales: z.number(), depenses: z.number() })

const resumeDeLaPersonne = (p: PersonResult): z.infer<typeof PersonneSchema> => ({ id: p.entityId, nom: p.name, ...arrondirTout({ revenusDirects: p.revenusDirects, revenusActivites: p.revenusActivites, cotisationsSalariales: p.cotisationsSalariales, depenses: p.depenses }) })

export const simuler = definirOutil({
  nom: "simuler",
  titre: "Simuler une année",
  description: [
    "Calcule une année avec le moteur du simulateur et en rend le résumé : bilan (chiffre d'affaires, charges, cotisations, impôt sur les sociétés, impôt sur le revenu, prélèvements sociaux, résultat conservé), chaque foyer fiscal (net après impôts, impôt, revenu fiscal de référence), chaque activité et chaque personne.",
    "Société à l'IS : resultatConserve, ce que ses réserves gagnent dans l'année (négatif si elle perd, ou distribue plus que son bénéfice) ; reservesALaFin, ses réserves distribuables au 31 décembre, reportées d'une année à l'autre. Portage salarial : resultatConserve reste sur le compte d'activité (réserve d'un CDI).",
    "Montants annuels en euros, arrondis. C'est la seule source des chiffres à donner à l'utilisateur : ne les recalculez pas. Pour le détail d'une ligne : expliquer_resultat."
  ].join(" "),
  lecture: true,
  parametres: z.strictObject({ annee: AnneeSchema.optional().describe("Année à simuler ; par défaut, la plus récente de la simulation.") }),
  resultat: z.object({ annee: z.number(), anneeDesRegles: z.number(), avertissements: z.array(z.string()), totalNetApresImpots: z.number(), bilan: Montants, foyers: z.array(FoyerSchema), activites: z.array(ActiviteSchema), personnes: z.array(PersonneSchema) }),
  executer: (session, { annee }) => {
    const rapport = rapportDeLAnnee(session, annee)
    return resultatSeul({
      annee: rapport.annee,
      anneeDesRegles: rapport.anneeDesRegles,
      avertissements: rapport.avertissements,
      totalNetApresImpots: arrondir(rapport.totalNetApresImpots),
      bilan: arrondirTout({ ...rapport.bilan }),
      foyers: rapport.foyers.map(foyer => resumeDuFoyer(session, foyer)),
      activites: rapport.activities.map(resumeDeLActivite),
      personnes: rapport.persons.map(resumeDeLaPersonne)
    })
  }
})

// ===================================================================================
// == synthese_des_annees
// ===================================================================================

const LigneAnnuelleSchema = z.object({ annee: z.number(), erreur: z.string().nullable(), totalNetApresImpots: z.number().nullable(), chiffreAffaires: z.number().nullable(), totalPrelevements: z.number().nullable(), impotSurLeRevenu: z.number().nullable(), cotisationsSociales: z.number().nullable(), resultatConserve: z.number().nullable() })

export const syntheseDesAnnees = definirOutil({
  nom: "synthese_des_annees",
  titre: "Synthèse de toutes les années",
  description:
    "Une ligne par année de la simulation, calculée par le moteur : net après impôts de tous les foyers, chiffre d'affaires, total des prélèvements, impôt sur le revenu, cotisations sociales et résultat conservé des sociétés. Montants annuels en euros, arrondis. Une année incalculable (règles inconnues) porte son erreur et des montants null. Pour comparer des années ; le détail d'une année est dans simuler.",
  lecture: true,
  parametres: z.strictObject({}),
  resultat: z.object({ annees: z.array(LigneAnnuelleSchema) }),
  executer: session =>
    resultatSeul({
      annees: simulerLesAnnees(session).annees.map(({ annee, report, erreur }) => {
        const b = report?.bilan
        const ou = (valeur: number | undefined) => (valeur === undefined ? null : arrondir(valeur))
        return { annee, erreur, totalNetApresImpots: ou(report?.totalNetApresImpots), chiffreAffaires: ou(b?.chiffreAffaires), totalPrelevements: ou(b?.totalPrelevements), impotSurLeRevenu: ou(b?.impotSurLeRevenu), cotisationsSociales: ou(b?.cotisationsSociales), resultatConserve: ou(b?.resultatConserve) }
      })
    })
})

// ===================================================================================
// == expliquer_resultat
// ===================================================================================

const LIBELLES_REGIME_GENERAL: Record<CotisationSalarie, string> = {
  maladie: "Maladie",
  vieillessePlafonnee: "Vieillesse plafonnée",
  vieillesseDeplafonnee: "Vieillesse déplafonnée",
  allocationsFamiliales: "Allocations familiales",
  accidentsDuTravail: "Accidents du travail",
  contributionSolidariteAutonomie: "Contribution solidarité autonomie",
  fnal: "Fonds national d'aide au logement",
  retraiteComplementaire: "Retraite complémentaire",
  contributionEquilibreGeneral: "Contribution d'équilibre général",
  contributionEquilibreTechnique: "Contribution d'équilibre technique",
  assuranceChomage: "Assurance chômage",
  ags: "Garantie des salaires (AGS)",
  dialogueSocial: "Dialogue social",
  formationProfessionnelle: "Formation professionnelle",
  taxeApprentissage: "Taxe d'apprentissage",
  csgDeductible: "CSG déductible",
  csgNonDeductibleEtCrds: "CSG non déductible et CRDS"
}

/** Les cotisations propres au salarié porté (voir l'ADR 016). */
const LIBELLES_DU_PORTAGE: Record<CotisationPortage, string> = {
  apec: "APEC (cadres)",
  prevoyanceCadres: "Prévoyance des cadres",
  formationConventionnelle: "Formation professionnelle conventionnelle",
  effortConstruction: "Participation à l'effort de construction",
  versementMobilite: "Versement mobilité",
  csgCrdsPrevoyance: "CSG et CRDS sur la prévoyance patronale",
  forfaitSocialPrevoyance: "Forfait social sur la prévoyance patronale"
}

const ComposanteSchema = z.object({ libelle: z.string(), montant: z.number() })
const LigneSchema = z.object({ libelle: z.string(), montant: z.number(), composantes: z.array(ComposanteSchema).optional() })
type Ligne = z.infer<typeof LigneSchema>

const ligne = (libelle: string, montant: number, composantes?: Ligne["composantes"]): Ligne => ({ libelle, montant: arrondir(montant), ...(composantes ? { composantes } : {}) })
const composante = (libelle: string, montant: number) => ({ libelle, montant: arrondir(montant) })

function lignesTNS(detail: DetailCotisationsTNS): Ligne {
  const composantes = (Object.keys(LIBELLES_DES_COTISATIONS_TNS) as CotisationTNS[]).map(cle => composante(LIBELLES_DES_COTISATIONS_TNS[cle], detail.cotisations[cle]))
  // Profession libérale réglementée : l'ASV et la CURPS s'ajoutent aux lignes, comprises dans le total.
  const caisse = detail.caisse ? [composante("Avantage social vieillesse (ASV)", detail.caisse.asv), composante("CURPS", detail.caisse.curps)] : []
  const titre = detail.caisse ? `Cotisations du travailleur non salarié, ${detail.caisse.libelleProfession} (${detail.caisse.caisse})` : "Cotisations du travailleur non salarié"
  return ligne(`${titre} (assiette ${arrondir(detail.assiette)} € après abattement)`, detail.total, [...composantes, ...caisse])
}

/** Profession libérale réglementée : profession, caisse, prise en charge et revenu de la complémentaire de la CARPIMKO. */
function informationsDeLaProfession(a: ActivityResult): string[] {
  if (!a.profession) return []
  const caisse = a.cotisationsTNS?.caisse
  const taux = a.profession.tauxMicro === undefined ? "" : `, taux global de ${pourcentDeNombre(a.profession.tauxMicro * 100, 2)} du chiffre d'affaires en micro-entreprise`
  const infos = [`Profession : ${a.profession.libelle}, ${a.profession.caisse ? `caisse ${a.profession.caisse}` : "caisse pas encore prise en compte (calcul d'une profession non réglementée)"}${taux}.`]
  if (caisse && caisse.priseEnCharge.maladie + caisse.priseEnCharge.asv > 0) infos.push(`Pris en charge par l'Assurance maladie (part conventionnée ${pourcentDeNombre(arrondir(caisse.partConventionnee * 100))}), hors des cotisations : maladie ${arrondir(caisse.priseEnCharge.maladie)} €, ASV ${arrondir(caisse.priseEnCharge.asv)} €.`)
  const base = caisse?.baseDesCotisationsDeLAnneePrecedente
  if (base) infos.push(`Retraite complémentaire et ASV de la CARPIMKO calculées sur l'assiette ${base.annee} (${arrondir(base.assiette)} €)${base.anneePrecedenteConnue ? ", celle de l'année précédente" : `, faute de l'année ${base.annee - 1} dans la simulation`}.`)
  return infos
}

function lignesBulletin(titre: string, bulletin: DetailCotisationsSalarie): Ligne {
  const composantes = (Object.keys(LIBELLES_REGIME_GENERAL) as CotisationSalarie[]).map(cle => composante(`${LIBELLES_REGIME_GENERAL[cle]} (salariale + patronale)`, bulletin.cotisations[cle].salariale + bulletin.cotisations[cle].patronale))
  const duPortage = bulletin.cotisationsDuPortage
  const propres = duPortage ? (Object.keys(LIBELLES_DU_PORTAGE) as CotisationPortage[]).map(cle => composante(`${LIBELLES_DU_PORTAGE[cle]} (salariale + patronale)`, duPortage[cle].salariale + duPortage[cle].patronale)) : []
  return ligne(`${titre} : brut ${arrondir(bulletin.brut)} €, net ${arrondir(bulletin.net)} €, coût employeur ${arrondir(bulletin.coutEmployeur)} €`, bulletin.totalSalarial + bulletin.totalPatronal - bulletin.reductionGenerale, [...composantes, ...propres, composante("Réduction générale (en moins)", -bulletin.reductionGenerale)])
}

/** Le portage salarial pas à pas : du chiffre d'affaires à l'enveloppe, puis le partage de la masse salariale (ADR 016). */
function lignesDuPortage(p: DetailPortage): Ligne[] {
  const reserve = p.conditions.contrat === "CDI" ? "Réserve financière, gardée sur le compte d'activité" : "Indemnité de précarité, versée"
  return [
    ligne("Portage salarial : enveloppe disponible", p.enveloppe, [composante("Chiffre d'affaires", p.chiffreAffaires), composante("Frais de gestion (en moins)", -p.fraisDeGestion), composante("Frais professionnels remboursés, ni cotisés ni imposés (en moins)", -p.fraisProfessionnels)]),
    ligne("Masse salariale brute payée par l'enveloppe", p.masseSalariale, [composante("Salaire de base", p.salaireDeBase), composante("Indemnité d'apport d'affaires", p.indemniteApportDAffaires), composante(reserve, p.reserve)]),
    lignesBulletin("Bulletin du salarié porté", p.bulletin),
    ligne("Salaire net versé dans l'année", p.netVerse, [composante("Brut versé", p.brutVerse), composante("Mutuelle, part du salarié (en moins)", -p.mutuelle), composante("Salaire imposable, avant la déduction pour frais professionnels", p.netImposable)]),
    ligne("Gardé sur le compte d'activité", p.reserveConservee + p.reliquat, [composante("Réserve nette de cotisations", p.reserveConservee), composante("Reliquat de l'enveloppe", p.reliquat)])
  ]
}

/** Les conditions de la société de portage retenues, en signalant les valeurs typiques, et la réduction générale gardée. */
function informationsDuPortage(p: DetailPortage): string[] {
  const c = p.conditions
  const bornes = `plancher ${c.plancherMensuel === null ? "aucun" : `${c.plancherMensuel} €`}, plafond ${c.plafondMensuel === null ? "aucun" : `${c.plafondMensuel} €`}, frais fixes ${c.fraisFixesMensuels} €`
  const infos = [`Conditions retenues : frais de gestion de ${pourcent(c.tauxFraisDeGestion)} (${bornes}, par mois avec chiffre d'affaires), ${c.contrat}, effectif ${c.effectif}, versement mobilité ${pourcent(c.tauxVersementMobilite)}, réduction générale ${c.reductionGeneraleReversee ? "reversée" : "non reversée"}, mutuelle ${c.mutuelleMensuelle} € par mois ; ${p.moisAvecChiffreDAffaires} mois avec chiffre d'affaires.`]
  if (p.valeursTypiques.length > 0) infos.push(`Valeurs typiques, à remplacer par celles de la société de portage : ${p.valeursTypiques.join(", ")}.`)
  if (p.reductionGeneraleGardee > 0) infos.push(`Réduction générale des cotisations patronales gardée par la société de portage : ${arrondir(p.reductionGeneraleGardee)} €.`)
  return infos
}

/** Les réserves d'une société à l'IS sur l'année, en une phrase (voir l'ADR 014). */
function phraseDesReserves(r: ReservesDeLaSociete): string {
  const deficit = r.aLaFin.deficitReportable > 0 ? ` Déficit reportable sur l'impôt sur les sociétés des années suivantes : ${arrondir(r.aLaFin.deficitReportable)} €.` : ""
  const impute = r.deficitImpute > 0 ? ` Déficit des années précédentes déduit avant l'impôt sur les sociétés : ${arrondir(r.deficitImpute)} €.` : ""
  return `Réserves distribuables : ${arrondir(r.auDebut.reserves)} € au 1er janvier, ${arrondir(r.aLaFin.reserves)} € au 31 décembre ; bénéfice distribuable de l'année ${arrondir(r.beneficeDistribuableDeLAnnee)} € (après ${arrondir(r.dotationReserveLegale)} € de réserve légale), dividendes pris sur les réserves ${arrondir(r.dividendesPrisSurLesReserves)} €. Réserve légale : ${arrondir(r.aLaFin.reserveLegale)} €.${impute}${deficit}`
}

/** Exonération en zone (ADR 017) : sa note est parmi les dispositifs ; les hypothèses du calcul suivent, pour que l'IA les dise. */
function hypothesesDeLaZone(a: ActivityResult): string[] {
  const hypotheses = a.exonerationDeZone?.hypotheses ?? []
  return hypotheses.length > 0 ? [`Exonération en zone, ce que le calcul suppose : ${hypotheses.join(" ")}`] : []
}

function informationsDeLActivite(session: SessionState, a: ActivityResult): string[] {
  const infos: string[] = []
  const vl = a.versementLiberatoire
  if (vl) infos.push(`Versement libératoire ${vl.applique ? "appliqué" : "non appliqué"} : revenu fiscal de référence ${vl.anneeRfr} ${vl.rfrN2 === null ? "inconnu" : `de ${arrondir(vl.rfrN2)} € (${vl.origineRfr})`}, plafond ${arrondir(vl.plafondRfr)} € pour ${vl.partsFiscales} part(s).`)
  if (a.acre) infos.push(`ACRE : réduction de ${pourcentDeNombre(a.acre.reduction * 100)} du ${a.acre.debut} au ${a.acre.fin}, ${arrondir(a.acre.economie)} € de cotisations économisées cette année.`)
  if (a.fraisDeDeplacement) infos.push(`Déplacements professionnels : ${a.fraisDeDeplacement.kilometres} km, ${arrondir(a.fraisDeDeplacement.montant)} € au barème kilométrique, ${a.fraisDeDeplacement.deductible ? "déductibles" : "non déductibles en micro-entreprise"}.`)
  if (a.sortieDuRegimeMicro) infos.push(`Sortie du régime micro depuis le 1er janvier ${a.sortieDuRegimeMicro.depuis} (plafonds dépassés en ${a.sortieDuRegimeMicro.depassements.join(" et ")}) : simulée en EI au réel.`)
  if (a.reserves) infos.push(phraseDesReserves(a.reserves))
  if (a.portage) infos.push(...informationsDuPortage(a.portage))
  if (a.beneficiaireIds.length > 0) infos.push(`Revenus versés à : ${a.beneficiaireIds.map(id => nomDe(session, id)).join(", ")}.`)
  return [...informationsDeLaProfession(a), ...infos, ...(a.dispositifs ?? []), ...hypothesesDeLaZone(a)]
}

/**
 * Ce que le titulaire d'une entreprise individuelle au réel ou le gérant d'une EURL déduit de son bénéfice ou de sa
 * rémunération, au-delà de ses plafonds d'épargne retraite, avec la limite de l'année ; rien sans déduction.
 */
function epargneRetraiteDeLActivite(session: SessionState, a: ActivityResult): Ligne[] {
  const d = a.epargneRetraite
  if (!d) return []
  const avantLesFrais = d.cadre === "remuneration" ? ", avant la déduction pour frais professionnels" : ""
  const borne = deductionDeTouteLaRemuneration(d) ? `toute la rémunération imposable, sous la limite de l'année de ${euros(d.limite)}` : `limite de l'année : ${euros(d.limite)}`
  return [ligne(enTexteBrut(`Versement PER de ${nomDe(session, d.personId)} déduit ${DU_REVENU_PROFESSIONNEL[d.cadre]}${avantLesFrais} (${borne}, article 154 bis du CGI) : seul son revenu imposable baisse`), d.montant)]
}

/** Le bénéfice exonéré d'impôt d'une activité implantée en zone, avec son régime et son taux ; rien quand il est nul. */
function beneficeExonereEnZone(a: ActivityResult): Ligne[] {
  const e = a.exonerationDeZone
  if (!e || e.beneficeExonere <= 0) return []
  return [ligne(`Bénéfice exonéré d'impôt en zone (${e.nom}, exonéré à ${pourcentDeNombre(e.partExoneree * 100, 1)}${e.plafondAtteint ? ", plafond atteint" : ""})`, e.beneficeExonere)]
}

function expliquerActivite(session: SessionState, a: ActivityResult) {
  const cotisations: Ligne[] = [
    ...(a.cotisationsTNS ? [lignesTNS(a.cotisationsTNS)] : []),
    ...(a.formationProfessionnelle ? [ligne("dont contribution à la formation professionnelle (micro-entreprise, non réduite par l'ACRE)", a.formationProfessionnelle)] : []),
    ...(a.cotisationsPresident ? [lignesBulletin("Cotisations du président (assimilé salarié)", a.cotisationsPresident)] : []),
    ...(a.salaries ?? []).map(s => lignesBulletin(`Salarié ${nomDe(session, s.personId)}`, s)),
    ...(a.portage ? lignesDuPortage(a.portage) : [])
  ]
  const p = a.partage
  const partage = p ? [ligne("Partage du bénéfice avant rémunération", p.beneficeAvantRemuneration, [composante("Rémunération nette", p.remunerationNette), composante("Cotisations sur la rémunération", p.cotisationsRemuneration), composante("Impôt sur les sociétés", p.impotSocietes), composante("Dividendes nets", p.dividendesNets), composante("Cotisations sur les dividendes", p.cotisationsSurDividendes), composante("Ajouté aux réserves (négatif : pris sur les réserves ou déficit)", p.resultatConserve)])] : []
  return {
    lignes: [ligne("Chiffre d'affaires", a.chiffreAffaires), ligne("Charges", a.charges), ligne("Cotisations sociales", a.cotisationsSociales), ...cotisations, ...beneficeExonereEnZone(a), ...epargneRetraiteDeLActivite(session, a), ligne("Impôt sur les sociétés", a.impotSocietes), ligne("Revenu versé aux personnes, avant impôt sur le revenu", a.revenuVerse), ligne("Résultat conservé dans l'activité", a.resultatConserve), ...partage],
    informations: informationsDeLActivite(session, a),
    avertissements: a.warnings
  }
}

/**
 * L'épargne retraite d'une personne : son plafond de l'année et celui que l'année prépare, toujours ; ses versements, et
 * ce que la déduction change pour son foyer, quand le foyer a versé (voir l'ADR 021).
 */
function epargneRetraiteDeLaPersonne(session: SessionState, rapport: SimulationReport, foyer: FoyerFiscalResult, personId: string): { lignes: Ligne[]; informations: string[] } {
  const epargne = foyer.epargneRetraite
  const p = epargne.personnes.find(personne => personne.personId === personId)
  if (!p) return { lignes: [], informations: [] }
  const { annee } = rapport
  const reportes = p.plafondsReportes.reduce((cumul, plafond) => cumul + plafond.montant, 0)
  // Ce qui dépasse ses plafonds et se déduit de son bénéfice ou de sa rémunération (article 154 bis) : seulement s'il y en a.
  const deduit = p.deduitDuRevenuProfessionnel
  const duRevenu = deduit ? [composante(`Déduits ${DU_REVENU_PROFESSIONNEL[deduit.cadre]} de « ${nomDe(session, deduit.activiteId)} », au-delà des plafonds`, deduit.montant)] : []
  const nonDeduits = deduit ? `Non déduits, au-delà des plafonds et de ce qui se déduit ${DU_REVENU_PROFESSIONNEL[deduit.cadre]}` : "Non déduits, au-delà des plafonds"
  const versements = p.verse > 0 ? [ligne("Épargne retraite : versements PER de l'année", p.verse, [composante("Imputés sur son plafond de l'année et ses plafonds reportés", p.imputeSurSesPlafonds), composante("Imputés sur le plafond de son conjoint", p.imputeSurLeConjoint), ...duRevenu, composante(nonDeduits, p.nonDeduit)])] : []
  const aVerse = (foyer.versementsEpargneRetraite ?? 0) > 0
  const duFoyer = aVerse ? [ligne("Foyer : versements PER déduits du revenu global", foyer.deductionEpargneRetraite ?? 0), ligne("Foyer : impôt économisé par les versements PER", foyer.impotEconomiseEpargneRetraite ?? 0)] : []
  const consigne = consigneDeLaMiseEnCommun(epargne, id => nomDe(session, id))
  const effet = effetSurLePlafondCalculeEnClair(p)
  return {
    lignes: [
      ...versements,
      ligne(`Épargne retraite : plafond des versements de ${annee} (${origineDuPlafondEnClair(p, annee)})`, p.plafond + reportes, [composante("Plafond de l'année", p.plafond), composante("Plafonds reportés des années précédentes", reportes)]),
      ligne(enTexteBrut(`Épargne retraite : plafond calculé sur ${annee}, pour les versements de ${annee + 1} (${baseDuPlafondCalculeEnClair(p, annee, epargne.partDesRevenus)}${effet ? ` ; ${effet}` : ""})`), p.plafondCalcule),
      ...duFoyer
    ],
    informations: aVerse ? [enTexteBrut(`Tranche marginale du foyer avant la déduction des versements PER : ${pourcent(epargne.trancheMarginale)}. Indicatif : l'impôt économisé est celui de la ligne du foyer, recalculé sans les versements.`), ...(consigne ? [enTexteBrut(`${TITRE_DE_LA_MISE_EN_COMMUN} ${consigne}`)] : [])] : []
  }
}

/** Les contributions sur les hauts revenus du foyer (ADR 022), quand il dépasse le seuil. */
function lignesDesHautsRevenus(foyer: FoyerFiscalResult): Ligne[] {
  if (foyer.contributionExceptionnelle === undefined) return []
  return [ligne("Foyer : contribution exceptionnelle sur les hauts revenus", foyer.contributionExceptionnelle), ...(foyer.contributionDifferentielle === undefined ? [] : [ligne("Foyer : contribution différentielle sur les hauts revenus", foyer.contributionDifferentielle)])]
}

/** L'option des dividendes du foyer, et le calcul de ses contributions sur les hauts revenus quand il en a. */
function informationsDuFoyer(foyer: FoyerFiscalResult, annee: number): string[] {
  const hautsRevenus = blocDesHautsRevenus(foyer, annee)
  const fonciers = lignesFoncieresDuFoyer(foyer, annee)
  return [
    ...(foyer.optionDividendes ? [`Dividendes imposés ${foyer.optionDividendes === "pfu" ? "au prélèvement forfaitaire unique" : "au barème"}, l'option la plus favorable au foyer, contributions sur les hauts revenus comprises.`] : []),
    ...(hautsRevenus ? [...hautsRevenus.lignes.map(l => enTexteBrut(`Hauts revenus, ${l.libelle} : ${l.valeur}${l.precision ? ` (${l.precision})` : ""}.`)), ...hautsRevenus.hypotheses] : []),
    ...fonciers.lignes.map(l => enTexteBrut(`Revenus fonciers, ${l.libelle} : ${l.valeur}${l.precision ? ` (${l.precision})` : ""}.`)),
    ...fonciers.informations
  ]
}

/** Un bien loué nu (ADR 024) : ses montants de l'année, puis les lignes de sa carte et celles du foyer, avec les hypothèses. */
function expliquerBien(rapport: SimulationReport, bien: BienLoueResult) {
  const foyers = rapport.foyers.filter(f => f.personIds.some(id => bien.proprietaireIds.includes(id)))
  const lignes = lignesDuBien(bien, foyers)
  return {
    lignes: [
      ligne("Loyers, charges non comprises", bien.loyers),
      ligne("Charges déductibles", bien.charges),
      ligne("Intérêts d'emprunt", bien.interets),
      ligne("Travaux de rénovation énergétique", bien.travauxEnergetiques),
      ligne("Résultat au réel (loyers moins charges, intérêts et travaux)", bien.resultatAuReel)
    ],
    informations: [...lignes.map(l => enTexteBrut(`${l.libelle} : ${l.valeur}${l.precision ? ` (${l.precision})` : ""}.`)), ...foyers.flatMap(f => informationsDuFoyer(f, rapport.annee)), HYPOTHESE_DU_CAPITAL],
    avertissements: bien.warnings
  }
}

/** Les revenus de l'année d'une personne, par nature ; celles que la plupart n'ont pas (portage, pensions) seulement si elle les a. */
function revenusDeLaPersonne(p: PersonResult) {
  const d = p.detail
  const facultatives = ([["Salaire en portage salarial", d.salairesPortage], ["Pensions de retraite", d.pensionsDeRetraite], ["Autres pensions", d.autresPensions]] as const).flatMap(([libelle, montant]) => (montant ? [composante(libelle, montant)] : []))
  return ligne("Revenus de l'année, nets de cotisations", p.revenusDirects + p.revenusActivites, [composante("Salaires", d.salaires), composante("Allocations chômage", d.allocationsChomage), composante("Autres revenus", d.autresRevenus), composante("Rémunérations de dirigeant", d.remunerationsDirigeant), composante("Dividendes", d.dividendes), composante("Bénéfices", d.benefices), ...facultatives])
}

function expliquerPersonne(session: SessionState, rapport: SimulationReport, p: PersonResult) {
  const revenus = revenusDeLaPersonne(p)
  const a = p.abattementPensions
  const pensions = a ? [ligne(`${LIBELLE_ABATTEMENT_PENSIONS} (${enTexteBrut(precisionDeLAbattementDesPensions(a))})`, a.montant)] : []
  const f = p.fraisProfessionnels
  const frais = f ? [ligne(`Frais professionnels retenus (${f.retenue === "reels" ? "frais réels" : `déduction forfaitaire de ${pourcent(f.tauxDeductionForfaitaire)}`})`, f.deduction, [composante("Déduction forfaitaire", f.deductionForfaitaire), composante("Frais réels", f.fraisReels), composante("dont trajets domicile-travail", f.fraisDeTrajet)])] : []
  const foyer = rapport.foyers.find(fo => fo.personIds.includes(p.entityId))
  const lignesFoyer = foyer ? [ligne(`Foyer fiscal (${foyer.personIds.map(id => nomDe(session, id)).join(", ")}, ${foyer.totalParts} ${foyer.totalParts > 1 ? "parts" : "part"}) : revenu imposable`, foyer.revenuImposableGlobal), ligne("Foyer : impôt sur le revenu", foyer.impotSurLeRevenu), ...lignesDesHautsRevenus(foyer), ligne("Foyer : prélèvements sociaux", foyer.prelevementsSociaux), ligne("Foyer : net après impôts", foyer.netApresImpots)] : []
  const epargne = foyer ? epargneRetraiteDeLaPersonne(session, rapport, foyer, p.entityId) : { lignes: [], informations: [] }
  return {
    lignes: [revenus, ligne("Cotisations salariales", p.cotisationsSalariales), ligne("Dépenses personnelles", p.depenses), ...pensions, ...frais, ...lignesFoyer, ...epargne.lignes],
    informations: [...(foyer ? informationsDuFoyer(foyer, rapport.annee) : []), ...(a ? [HYPOTHESE_DES_PENSIONS] : []), ...epargne.informations],
    avertissements: foyer?.warnings ?? []
  }
}

export const expliquerResultat = definirOutil({
  nom: "expliquer_resultat",
  titre: "Expliquer le résultat d'un acteur",
  description: [
    "Détaille le résultat calculé par le moteur pour un acteur et une année.",
    "Activité : chiffre d'affaires, charges, cotisations ligne à ligne (caisse d'un libéral réglementé comprise), impôt sur les sociétés, partage du bénéfice, portage salarial pas à pas, versement libératoire, ACRE, avertissements.",
    "Personne : revenus par nature, cotisations salariales, frais professionnels retenus, épargne retraite (plafonds, versements PER déduits), et l'impôt de son foyer fiscal, contributions sur les hauts revenus et leur calcul compris.",
    "Montants annuels en euros, arrondis. Pour répondre à « pourquoi ce montant ? » sans refaire le calcul."
  ].join(" "),
  lecture: true,
  parametres: z.strictObject({ acteurId: IdentifiantSchema.describe("Identifiant de l'acteur (voir decrire_simulation)."), annee: AnneeSchema.optional().describe("Année ; par défaut, la plus récente de la simulation.") }),
  resultat: z.object({ annee: z.number(), acteurId: z.string(), acteur: z.string(), genre: z.string(), lignes: z.array(LigneSchema), informations: z.array(z.string()), avertissements: z.array(z.string()) }),
  executer: (session, { acteurId, annee }) => {
    const acteur = trouverActeur(session, acteurId)
    const rapport = rapportDeLAnnee(session, annee)
    const entete = { annee: rapport.annee, acteurId, acteur: acteur.name, genre: genreDe(acteur) }
    const activite = rapport.activities.find(a => a.entityId === acteurId)
    if (activite) return resultatSeul({ ...entete, ...expliquerActivite(session, activite) })
    const bien = rapport.biens?.find(b => b.entityId === acteurId)
    if (bien) return resultatSeul({ ...entete, ...expliquerBien(rapport, bien) })
    const personne = rapport.persons.find(p => p.entityId === acteurId)
    if (!personne) throw new ErreurOutil(`Le moteur n'a pas de résultat pour « ${acteur.name} » en ${rapport.annee}.`)
    return resultatSeul({ ...entete, ...expliquerPersonne(session, rapport, personne) })
  }
})
