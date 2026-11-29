// src/backend/logic/simulation-au-reel.ts
// Calcul d'une activité au réel, par statut juridique (SIMULATION_PAR_STATUT) : sociétés à l'IS (SASU, EURL, avec
// CALCUL_DES_SOCIETES), qui versent rémunération et dividendes et gardent des réserves, et entreprise individuelle,
// dont le bénéfice revient à son titulaire. Les versements sont inscrits sur le compte des personnes (routage-des-flux.ts).

import type { ActivityResult, Company, DeductionDuRevenuProfessionnel, EtatDeLaSociete, MicroEntreprise, PartageDuBenefice, StatutJuridique, StatutSociete } from "../../types.js"
import type { RevenuProfessionnelDeLActivite } from "./epargne-retraite.js"
import { calculerEI } from "./calculsEI.js"
import { calculerEURL, type EntreesEURL } from "./calculsEURL.js"
import { calculerSASU } from "./calculsSASU.js"
import { etatSansReserves, type ResultatSociete } from "./calculsSociete.js"
import type { ReglesApplicables, ReglesDeLaPeriode, ReglesFiscales } from "./regles.js"
import { euros, pourcentDeNombre } from "./format.js"
import { partsDuPlafond } from "./plafond-entre-mandats.js"
import { remunerationMaximale } from "./remuneration-maximale.js"
import type { ParametresDeLaCaisse } from "./cotisations-liberales.js"
import { avertissementsDeLaProfession, parametresDeLaCaisse, professionDe } from "./professions.js"
import { ecrireMois, lireMois } from "./mois-civil.js"
import { noteSortie } from "./sortie-du-regime-micro.js"
import { avertissementsAvantLaCreation, noteAvantLaCreation, noteDeCreationIndependant, noteDeCreationSociete, periodeDeLActivite, reglesDeLaPeriode, type PeriodeDeLActivite } from "./annee-de-creation.js"
import { avecLaZone, beneficeExonereDeLActivite, detailDeLaZone, parametresDExoneration, zoneDeLActivite } from "./exoneration-de-zone.js"
import { anneeSimulee, anomaliesDeLActivite, associesDe, attribuerResultatSociete, dirigeantsDe, revenusDe, total, verserDividendes, verserRemuneration, type Contexte } from "./routage-des-flux.js"
import { deplacementsProfessionnels, detailDeplacements, detailProfession, detailSalaries, masseSalariale } from "./details-des-activites.js"

/**
 * Calcul de la société à l'IS de chaque statut de société : le président de SASU est assimilé salarié et reste au
 * régime général ; le gérant d'EURL est travailleur non salarié et cotise à la caisse de sa profession, y compris sur
 * ses dividendes au-delà de 10 % du capital. Un nouveau statut à l'IS doit y dire quel calcul est le sien. Les règles
 * sont celles de la société pour l'année : réduites l'année de sa création (voir l'ADR 020).
 */
const CALCUL_DES_SOCIETES: Record<StatutSociete, (entrees: EntreesEURL, regles: ReglesApplicables, caisse: ParametresDeLaCaisse | undefined) => ResultatSociete> = {
  SASU: (entrees, regles) => calculerSASU(entrees, regles),
  EURL: (entrees, regles, caisse) => calculerEURL(entrees, regles, caisse)
}

/**
 * Les deux jeux de règles d'une activité pour l'année simulée, et la période qui les sépare (sa date de création) :
 *   - `deLaPeriode` : ce que ses calculs appliquent (cotisations, impôt sur les sociétés, caisse) ;
 *   - `deLAnnee` : l'année entière, pour ce qui ne dépend pas de la période (profession, zone, notes, état de départ).
 * Le compilateur refuse de donner les premières à qui demande les secondes (`ReglesDeLaPeriode`).
 */
function reglesDeLActivite(ctx: Contexte, activite: Company): { periode: PeriodeDeLActivite; deLaPeriode: ReglesDeLaPeriode; deLAnnee: ReglesFiscales } {
  const periode = periodeDeLActivite(activite.dateDeCreation, anneeSimulee(ctx))
  return { periode, deLaPeriode: reglesDeLaPeriode(ctx.regles, periode), deLAnnee: ctx.regles }
}

/**
 * Le bénéfice d'une entreprise individuelle au réel ou la rémunération d'un gérant d'EURL, inscrit comme revenu dont le
 * titulaire ou le gérant peut déduire ce qui dépasse ses plafonds d'épargne retraite (article 154 bis, ADR 021), avec
 * le plafond de la sécurité sociale de la période d'activité, réduit l'année de création. Rend ce qui en est déduit
 * cette année : rien au premier calcul des activités (simulation-engine.ts), ni avant la création de l'activité, qui
 * n'a pas encore d'exercice.
 */
function epargneRetraiteDeLActivite(ctx: Contexte, revenu: Omit<RevenuProfessionnelDeLActivite, "plafondSecuriteSociale">, periode: PeriodeDeLActivite, deLaPeriode: ReglesDeLaPeriode): DeductionDuRevenuProfessionnel | undefined {
  if (periode.cas === "avant") return undefined
  ctx.revenusProfessionnelsDeductibles.push({ ...revenu, plafondSecuriteSociale: deLaPeriode.TNS.plafondSecuriteSociale })
  return ctx.deductionsDuRevenuProfessionnel.get(revenu.activiteId)
}

/** Ce qu'une déduction d'épargne retraite retire du revenu imposable : son montant, 0 sans déduction. */
const montantDeduit = (deduction: DeductionDuRevenuProfessionnel | undefined): number => deduction?.montant ?? 0

/** La déduction d'épargne retraite que le résultat de l'activité montre, quand il y en a une. */
const avecLEpargneRetraite = (deduction: DeductionDuRevenuProfessionnel | undefined): Pick<ActivityResult, "epargneRetraite"> => (deduction ? { epargneRetraite: deduction } : {})

/**
 * EURL : la rémunération de son gérant, travailleur non salarié, dont il peut déduire ses versements d'épargne retraite
 * au-delà de ses plafonds ; rien pour une SASU, dont le président est assimilé salarié, ni sans rémunération versée.
 */
function epargneRetraiteDuGerant(ctx: Contexte, societe: Company, statut: StatutSociete, resultat: ResultatSociete, { periode, deLaPeriode }: { periode: PeriodeDeLActivite; deLaPeriode: ReglesDeLaPeriode }): DeductionDuRevenuProfessionnel | undefined {
  // Comme verserRemuneration : la rémunération va au premier dirigeant.
  const gerant = dirigeantsDe(ctx, societe)[0]
  if (statut !== "EURL" || gerant === undefined || resultat.remunerationNette <= 0) return undefined
  return epargneRetraiteDeLActivite(ctx, { activiteId: societe.id, personId: gerant, cadre: "remuneration", revenuAvantDeduction: resultat.remunerationImposable }, periode, deLaPeriode)
}

/** La note d'une année avant la création ; rien pour une année entière ou l'année de création (sa note est propre au statut). */
function noteDeLaPeriode(periode: PeriodeDeLActivite, annee: number): string[] {
  return periode.cas === "avant" ? [noteAvantLaCreation(periode.creation, annee)] : []
}

/**
 * Les limites d'une société l'année de sa création : celle du taux réduit d'IS, et le plafond des cotisations du gérant
 * d'EURL, ou du président rémunéré qui n'a qu'un mandat (un plafond aussi partagé entre mandats, `plafondPartage`, a sa
 * note à part).
 */
function limitesDeLaSociete(statut: StatutSociete, regles: ReglesDeLaPeriode, remunerationNette: number, plafondPartage: boolean): { plafondSecuriteSociale?: number; plafondTauxReduitIS: number } {
  const presidentSeul = remunerationNette > 0 && !plafondPartage
  const plafond = statut === "EURL" ? regles.TNS.plafondSecuriteSociale : presidentSeul ? regles.regimeGeneral.plafondSecuriteSociale : undefined
  return { plafondTauxReduitIS: regles.IS.plafondTauxReduit, ...(plafond === undefined ? {} : { plafondSecuriteSociale: plafond }) }
}

/** L'année de création et ses limites réduites, que le détail de la carte rappelle sous les montants ; rien sinon. */
function limitesDeLAnneeDeCreation(periode: PeriodeDeLActivite, limites: { plafondSecuriteSociale?: number; plafondTauxReduitIS?: number }): Pick<ActivityResult, "anneeDeCreation"> {
  return periode.cas === "creation" ? { anneeDeCreation: { creation: ecrireMois(periode.creation), mois: periode.mois, ...limites } } : {}
}

/**
 * La grille verse au dirigeant plus que la société ne gagne. Le moteur le calcule tel quel (ce sont les montants de
 * l'utilisateur), mais l'alerte le dit en tête, avec la limite : la plus haute rémunération possible sans déficit.
 */
function alerteDeRemuneration(nette: number, beneficeAvantIS: number, limite: number, reserves: number): string[] {
  const couverture = couvertureParLesReserves(-beneficeAvantIS, reserves)
  if (limite <= 0) return [`Rémunération du dirigeant impossible à verser : ${euros(nette)} nets saisis, alors que l'activité est déjà déficitaire sans elle. Cette année, aucune rémunération n'est possible sans creuser le déficit.${couverture}`]
  return [`Rémunération du dirigeant supérieure à ce que la société gagne : ${euros(nette)} nets saisis, pour ${euros(limite)} au plus sans déficit cette année.${couverture}`]
}

/**
 * La limite d'une rémunération est un bénéfice positif ou nul sur l'année (voir l'ADR 019). Une société qui a des
 * réserves peut pourtant verser davantage, en les entamant : l'alerte le dit, pour ne pas présenter comme impossible
 * ce que les années précédentes financent.
 */
function couvertureParLesReserves(deficit: number, reserves: number): string {
  if (reserves < 0.5) return ""
  if (reserves >= deficit) return ` Les réserves des années précédentes (${euros(reserves)}) couvrent le déficit de l'année.`
  return ` Les réserves des années précédentes (${euros(reserves)}) n'en couvrent qu'une partie.`
}

/**
 * La plus haute rémunération nette que la société peut verser à son dirigeant sans déficit sur l'année, à 100 € près ;
 * 0 quand l'activité est déjà déficitaire sans rémunération.
 */
function limiteDeRemuneration(benefice: (remunerationNette: number) => number): number {
  return benefice(0) > 0 ? remunerationMaximale(benefice) : 0
}

/**
 * La limite de rémunération de la société, et l'alerte quand la grille la dépasse. La limite demande une quinzaine de
 * calculs de la société : elle n'est cherchée que pour les résultats de l'année (`demandee` : la fenêtre de saisie
 * l'affiche), ou pour la dire dans l'alerte. Jamais à chaque simulation d'une colonne du comparateur, qui en fait des
 * centaines.
 */
function limiteEtAlerte(demandee: boolean, entrees: EntreesEURL & { etat: EtatDeLaSociete }, beneficeAvantIS: number, benefice: (remunerationNette: number) => number): { limite: number | undefined; alerte: string[] } {
  const depassee = entrees.remunerationNette > 0 && beneficeAvantIS < 0
  if (!demandee && !depassee) return { limite: undefined, alerte: [] }
  const limite = limiteDeRemuneration(benefice)
  return { limite, alerte: depassee ? alerteDeRemuneration(entrees.remunerationNette, beneficeAvantIS, limite, entrees.etat.reserves) : [] }
}

/**
 * La part du plafond de la sécurité sociale qu'une SASU applique à son président, quand d'autres SASU qu'il préside le
 * rémunèrent aussi (plafond-entre-mandats.ts), et la phrase qui le dit ; rien avec un seul mandat rémunéré.
 */
function plafondDuPresident(ctx: Contexte, societe: Company, regles: ReglesDeLaPeriode): { partDuPlafond: number; note: string } | undefined {
  const [president] = dirigeantsDe(ctx, societe)
  const remuneration = (id: string) => total(ctx, id, "director_remuneration")
  if (!president || remuneration(societe.id) <= 0) return undefined
  const mandats = ctx.session.entities.filter((e): e is Company => e.type === "company" && e.legalStatus === "SASU" && dirigeantsDe(ctx, e)[0] === president && remuneration(e.id) > 0)
  if (mandats.length < 2) return undefined
  // Le plafond de la société, réduit l'année de sa création, est ensuite partagé entre les mandats (ADR 018 et 020).
  const parts = partsDuPlafond(
    mandats.map(m => remuneration(m.id)),
    regles.regimeGeneral
  )
  const partDuPlafond = parts[mandats.findIndex(m => m.id === societe.id)]
  const autres = mandats.filter(m => m.id !== societe.id).map(m => `« ${m.name} »`)
  return {
    partDuPlafond,
    note: `Président rémunéré aussi par ${autres.join(", ")} : la société n'applique que ${pourcentDeNombre(partDuPlafond * 100)} du plafond de la sécurité sociale à sa rémunération, au prorata des rémunérations versées (article L242-3 du code de la sécurité sociale).`
  }
}

/**
 * La note de l'année de création d'une société : pour une EURL, celle d'un indépendant (plafond réduit, écart avec une
 * année pleine) suivie de la limite de l'impôt sur les sociétés ; pour une SASU, le plafond du président et cette limite.
 */
function notesDeCreationDeLaSociete(periode: PeriodeDeLActivite, statut: StatutSociete, ctx: Contexte, deLAnnee: ReglesFiscales, resultat: ResultatSociete, enAnneePleine: () => ResultatSociete): string[] {
  if (periode.cas !== "creation") return noteDeLaPeriode(periode, anneeSimulee(ctx))
  if (statut === "SASU") return [noteDeCreationSociete(periode, deLAnnee, resultat.remunerationNette > 0)]
  const ecart = resultat.cotisationsSociales - enAnneePleine().cotisationsSociales
  return [noteDeCreationIndependant(periode, deLAnnee, ecart, (resultat.cotisationsTNS?.supplementMinimum ?? 0) > 0, true)]
}

function simulerSocieteIS(ctx: Contexte, societe: Company, statut: StatutSociete): ActivityResult {
  const { periode, deLaPeriode, deLAnnee } = reglesDeLActivite(ctx, societe)
  const caisse = caisseDeLActivite(ctx, societe, deLaPeriode)
  const calculer = (e: EntreesEURL) => CALCUL_DES_SOCIETES[statut](e, deLaPeriode, caisse)
  const masse = masseSalariale(ctx, societe.id)
  const deplacements = deplacementsProfessionnels(ctx, societe)
  const zone = zoneDeLActivite(societe, anneeSimulee(ctx), deLAnnee)
  const exonerationDeZone = parametresDExoneration(zone)
  const plafond = statut === "SASU" ? plafondDuPresident(ctx, societe, deLaPeriode) : undefined
  const entrees = {
    chiffreAffaires: total(ctx, societe.id, "ca_services", "ca_vente"),
    chargesDeductibles: total(ctx, societe.id, "deductible_expense") + masse.cout + deplacements,
    remunerationNette: total(ctx, societe.id, "director_remuneration"),
    dividendesDemandes: total(ctx, societe.id, "dividends_payment"),
    capitalSocial: societe.capitalSocial,
    etat: ctx.annee.etatsDesSocietes?.[societe.id] ?? etatAuDebutDeLaSimulation(societe, anneeSimulee(ctx), deLAnnee),
    ...(exonerationDeZone ? { exonerationDeZone } : {}),
    ...(plafond ? { partDuPlafond: plafond.partDuPlafond } : {})
  }
  const resultat = calculer(entrees)
  const profession = professionDe(societe, deLAnnee)
  const { limite, alerte } = limiteEtAlerte(ctx.annee.limitesDeRemuneration === true, entrees, resultat.beneficeAvantIS, remunerationNette => calculer({ ...entrees, remunerationNette, dividendesDemandes: 0 }).beneficeAvantIS)
  const warnings = [...alerte, ...resultat.warnings, ...(plafond ? [plafond.note] : []), ...avertissementsDeLaProfession(profession, statut), ...anomaliesDeLActivite(ctx, societe), ...avertissementsAvantLaCreation(ctx.session.monthlyData, societe, anneeSimulee(ctx))]
  const notes = notesDeCreationDeLaSociete(periode, statut, ctx, deLAnnee, resultat, () => CALCUL_DES_SOCIETES[statut](entrees, deLAnnee, caisseDeLActivite(ctx, societe, deLAnnee)))
  // Le versement se déduit de la rémunération imposable, avant la déduction pour frais : ni les cotisations ni le net versé ne changent.
  const epargneRetraite = epargneRetraiteDuGerant(ctx, societe, statut, resultat, { periode, deLaPeriode })

  verserRemuneration(ctx, societe, { nette: resultat.remunerationNette, imposable: resultat.remunerationImposable - montantDeduit(epargneRetraite), cotisations: resultat.cotisationsSociales - resultat.cotisationsSurDividendes }, warnings)
  attribuerResultatSociete(ctx, societe, resultat)
  verserDividendes(ctx, societe, { verses: resultat.dividendesVerses, soumisPS: resultat.dividendesSoumisPS, cotisations: resultat.cotisationsSurDividendes }, warnings)

  const activite: ActivityResult = {
    entityId: societe.id,
    name: societe.name,
    type: "company",
    statut: societe.legalStatus,
    chiffreAffaires: resultat.chiffreAffaires,
    // Les salaires bruts sont des charges, les cotisations patronales des cotisations sociales.
    charges: resultat.chargesDeductibles - masse.patronales,
    cotisationsSociales: resultat.cotisationsSociales + masse.patronales,
    impotSocietes: resultat.impotSocietes,
    revenuVerse: resultat.remunerationNette + resultat.dividendesVerses - resultat.cotisationsSurDividendes,
    resultatConserve: resultat.resultatConserve,
    // Ceux qui en reçoivent un revenu : le dirigeant, pour sa rémunération, et les associés, pour les dividendes.
    beneficiaireIds: [...new Set([...dirigeantsDe(ctx, societe), ...associesDe(ctx, societe)])],
    ...(resultat.cotisationsTNS ? { cotisationsTNS: resultat.cotisationsTNS } : {}),
    ...(resultat.cotisationsPresident && resultat.remunerationNette > 0 ? { cotisationsPresident: resultat.cotisationsPresident } : {}),
    ...detailSalaries(masse),
    ...detailDeplacements(societe, deplacements, true),
    partage: partageDuBenefice(resultat),
    reserves: resultat.reserves,
    ...(limite === undefined ? {} : { limiteDeRemuneration: limite }),
    ...detailProfession(profession, deLAnnee, false),
    ...(notes.length > 0 ? { dispositifs: notes } : {}),
    ...limitesDeLAnneeDeCreation(periode, limitesDeLaSociete(statut, deLaPeriode, resultat.remunerationNette, plafond !== undefined)),
    ...avecLEpargneRetraite(epargneRetraite),
    warnings
  }
  return avecLaZone(activite, detailDeLaZone(zone, anneeSimulee(ctx), deLAnnee, { beneficeExonere: resultat.beneficeExonere, recettesLiberales: recettesLiberalesHorsSante(profession) }))
}

/**
 * Profession libérale réglementée qui n'est pas, à coup sûr, une profession de santé : seules celles de la CARPIMKO
 * (auxiliaires médicaux) le sont toutes. Sans profession, le simulateur ne sait pas si l'activité est libérale.
 */
function recettesLiberalesHorsSante(profession: ReturnType<typeof professionDe>): boolean {
  return profession !== null && profession !== undefined && profession.caisse !== "CARPIMKO"
}

/**
 * Paramètres de la caisse de l'activité pour l'année, avec, pour la CARPIMKO, son assiette de l'année précédente quand
 * celle-ci est dans la session (ADR 015) ; `undefined` sans profession réglementée dont le simulateur connaît la caisse.
 */
function caisseDeLActivite(ctx: Contexte, activite: Company | MicroEntreprise, regles: ReglesApplicables): ParametresDeLaCaisse | undefined {
  return parametresDeLaCaisse(activite, regles, anneeSimulee(ctx), ctx.annee.assiettesAnneePrecedente?.parActivite[activite.id])
}

/**
 * Ce qu'une société à l'IS a au 1er janvier de la première année simulée (voir l'ADR 014) : les réserves saisies dans sa
 * fiche, aucun déficit reportable, et une réserve légale déjà constituée, sauf si la société est créée cette année-là
 * ou plus tard (date de création connue) : sa réserve légale part alors de zéro.
 */
function etatAuDebutDeLaSimulation(societe: Company, premiereAnnee: number, regles: ReglesFiscales): EtatDeLaSociete {
  const creation = lireMois(societe.dateDeCreation)
  const nouvelle = creation !== null && creation.annee >= premiereAnnee
  return { ...etatSansReserves(nouvelle ? 0 : societe.capitalSocial, regles.reserveLegale), reserves: societe.reservesInitiales ?? 0 }
}

/** Le bénéfice avant rémunération du dirigeant, poste par poste : la somme des postes le redonne exactement. */
function partageDuBenefice(resultat: ResultatSociete): PartageDuBenefice {
  const cotisationsRemuneration = resultat.cotisationsSociales - resultat.cotisationsSurDividendes
  return {
    beneficeAvantRemuneration: resultat.chiffreAffaires - resultat.chargesDeductibles,
    remunerationNette: resultat.remunerationNette,
    cotisationsRemuneration,
    impotSocietes: resultat.impotSocietes,
    dividendesNets: resultat.dividendesVerses - resultat.cotisationsSurDividendes,
    cotisationsSurDividendes: resultat.cotisationsSurDividendes,
    resultatConserve: resultat.resultatConserve
  }
}

function simulerEntrepriseIndividuelle(ctx: Contexte, entreprise: Company): ActivityResult {
  const { periode, deLaPeriode, deLAnnee } = reglesDeLActivite(ctx, entreprise)
  const masse = masseSalariale(ctx, entreprise.id)
  const deplacements = deplacementsProfessionnels(ctx, entreprise)
  const entrees = { chiffreAffaires: total(ctx, entreprise.id, "ca_services", "ca_vente"), chargesDeductibles: total(ctx, entreprise.id, "deductible_expense") + masse.cout + deplacements }
  const resultat = calculerEI(entrees, deLaPeriode, caisseDeLActivite(ctx, entreprise, deLaPeriode))
  const profession = professionDe(entreprise, deLAnnee)
  const warnings = [...resultat.warnings, ...avertissementsDeLaProfession(profession, "EI"), ...anomaliesDeLActivite(ctx, entreprise), ...avertissementsAvantLaCreation(ctx.session.monthlyData, entreprise, anneeSimulee(ctx))]
  const notes =
    periode.cas === "creation"
      ? [noteDeCreationIndependant(periode, deLAnnee, resultat.cotisationsSociales - calculerEI(entrees, deLAnnee, caisseDeLActivite(ctx, entreprise, deLAnnee)).cotisationsSociales, resultat.cotisationsTNS.supplementMinimum > 0, false)]
      : noteDeLaPeriode(periode, anneeSimulee(ctx))
  const sortie = detailSortieDuRegimeMicro(ctx, entreprise.id)
  const dispositifs = [...(sortie.dispositifs ?? []), ...notes]

  if (total(ctx, entreprise.id, "director_remuneration", "dividends_payment") > 0) {
    warnings.push("Une entreprise individuelle ne verse ni rémunération de dirigeant ni dividendes : ces flux sont ignorés, tout le bénéfice revient à l'entrepreneur.")
  }

  const exploitant = dirigeantsDe(ctx, entreprise)[0]
  // Les versements d'épargne retraite au-delà des plafonds du titulaire se déduisent du bénéfice imposable : ni les
  // cotisations ni le bénéfice encaissé ne changent.
  const epargneRetraite = exploitant === undefined ? undefined : epargneRetraiteDeLActivite(ctx, { activiteId: entreprise.id, personId: exploitant, cadre: "benefice", revenuAvantDeduction: resultat.revenuImposable }, periode, deLaPeriode)
  const beneficeImposable = resultat.revenuImposable - montantDeduit(epargneRetraite)

  // Implantée en zone : une part du bénéfice imposable est exonérée d'impôt sur le revenu, sans changer les cotisations.
  const zone = zoneDeLActivite(entreprise, anneeSimulee(ctx), deLAnnee)
  const beneficeExonere = beneficeExonereDeLActivite(zone, beneficeImposable)

  if (exploitant) {
    const revenus = revenusDe(ctx, exploitant)
    // Un déficit d'entreprise individuelle au réel s'impute sur les autres revenus du foyer (article 156 du CGI).
    revenus.beneficesImposables += beneficeImposable - beneficeExonere
    revenus.beneficesExoneres += beneficeExonere
    revenus.beneficesEncaisses += resultat.revenuNet
    revenus.prelevementsActivites += resultat.cotisationsSociales
  } else {
    warnings.push("Aucune relation « Titulaire » vers une personne : le bénéfice de cette entreprise n'est rattaché à aucun foyer.")
    ctx.nonRattache += resultat.revenuNet
  }

  const activite: ActivityResult = {
    entityId: entreprise.id,
    name: entreprise.name,
    type: "company",
    statut: "EI au réel",
    chiffreAffaires: resultat.chiffreAffaires,
    charges: resultat.chargesDeductibles - masse.patronales,
    cotisationsSociales: resultat.cotisationsSociales + masse.patronales,
    impotSocietes: 0,
    revenuVerse: resultat.revenuNet,
    resultatConserve: 0,
    beneficiaireIds: exploitant ? [exploitant] : [],
    cotisationsTNS: resultat.cotisationsTNS,
    ...detailSalaries(masse),
    ...detailDeplacements(entreprise, deplacements, true),
    ...sortie,
    ...(dispositifs.length > 0 ? { dispositifs } : {}),
    ...limitesDeLAnneeDeCreation(periode, { plafondSecuriteSociale: deLaPeriode.TNS.plafondSecuriteSociale }),
    ...detailProfession(profession, deLAnnee, false),
    ...avecLEpargneRetraite(epargneRetraite),
    warnings
  }
  return avecLaZone(activite, detailDeLaZone(zone, anneeSimulee(ctx), deLAnnee, { beneficeExonere, recettesLiberales: recettesLiberalesHorsSante(profession) }))
}

/** Micro-entreprise sortie du régime micro, simulée en entreprise individuelle au réel : la sortie et sa note. */
function detailSortieDuRegimeMicro(ctx: Contexte, entityId: string): Pick<ActivityResult, "sortieDuRegimeMicro" | "dispositifs"> {
  const sortie = ctx.annee.regimeMicro?.sorties[entityId]
  return sortie ? { sortieDuRegimeMicro: sortie, dispositifs: [noteSortie(sortie, anneeSimulee(ctx))] } : {}
}

/**
 * Simulation d'une activité au réel selon son statut : les sociétés à l'IS versent rémunération et dividendes et gardent
 * des réserves (`simulerSocieteIS`, puis le calcul de `CALCUL_DES_SOCIETES`) ; le bénéfice de l'entreprise individuelle
 * est le revenu de son titulaire. Un nouveau statut doit y dire comment il se calcule, au lieu d'être calculé comme un
 * autre.
 */
export const SIMULATION_PAR_STATUT: Record<StatutJuridique, (ctx: Contexte, activite: Company) => ActivityResult> = {
  SASU: (ctx, societe) => simulerSocieteIS(ctx, societe, "SASU"),
  EURL: (ctx, societe) => simulerSocieteIS(ctx, societe, "EURL"),
  EI: simulerEntrepriseIndividuelle
}
