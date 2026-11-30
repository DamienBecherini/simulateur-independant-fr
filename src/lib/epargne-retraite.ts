// src/lib/epargne-retraite.ts
// Ce que la carte d'un foyer et le rapport Markdown disent de son épargne retraite (PER, ADR 021) : les lignes du bloc
// « Épargne retraite (PER) », la mention sous le net et la précision du revenu fiscal de référence. Les montants
// viennent du moteur ; ce module ne fait que les nommer.

import type { DeductionDuRevenuProfessionnel, DonneesDeLAnnee, EpargneRetraiteDeLaColonne, EpargneRetraiteDeLaPersonne, FoyerFiscalResult, Person, PlafondReporte, SimulationReport } from "@/types"
import { anneeDuPlafondASaisir, baseDuPlafondCalculeEnClair, consigneDeLaMiseEnCommun, deductionDeTouteLaRemuneration, DU_REVENU_PROFESSIONNEL, duRevenuProfessionnelEnClair, effetSurLePlafondCalculeEnClair, limiteDuRevenuProfessionnelEnClair, origineDuPlafondEnClair, plafondMinimalDeLAnnee } from "@/backend/logic/epargne-retraite"
import { deNom, euros, pourcent } from "@/backend/logic/format"
import { personnesDeLActivite } from "@/backend/logic/conversion-de-statut"
import { premiereAnneeSimulable } from "@/backend/logic/regles"
import { reglesDeLAnneeAffichee } from "./regles-affichees"

/** Une ligne du bloc « Épargne retraite (PER) » d'un foyer. */
interface LigneEpargneRetraite {
  /** Ce que la ligne dit, pour la retrouver : l'écran met en valeur l'impôt économisé et replie le reste en affichage « Résumé ». */
  nature: "verse" | "deduit" | "deduitDuRevenuProfessionnel" | "nonDeduit" | "economie" | "reste" | "plafondCalcule"
  libelle: string
  /** Montant ou montants mis en forme : « 4 710 € », « 9 000 € et 4 806 € ». */
  valeur: string
  precision?: string
}

/** Le bloc « Épargne retraite (PER) » d'un foyer qui a versé : ses lignes, et la consigne d'un couple dont les plafonds sont mis en commun. */
export interface BlocEpargneRetraite {
  lignes: LigneEpargneRetraite[]
  /** Ce qu'un couple doit faire pour que la mise en commun soit retenue (case 6QR) ; `null` sans mise en commun. */
  consigne: string | null
}

type NomDe = (personId: string) => string

const total = (personnes: EpargneRetraiteDeLaPersonne[], montant: (personne: EpargneRetraiteDeLaPersonne) => number) => personnes.reduce((cumul, personne) => cumul + montant(personne), 0)
const impute = (personne: EpargneRetraiteDeLaPersonne) => personne.imputeSurSesPlafonds + personne.imputeSurLeConjoint
const sommeDesPlafonds = (plafonds: PlafondReporte[]) => plafonds.reduce((cumul, plafond) => cumul + plafond.montant, 0)

/** « Paul et Sophie », « Paul, Sophie et Léa ». */
function enumeration(elements: string[]): string {
  return elements.length <= 1 ? elements.join("") : `${elements.slice(0, -1).join(", ")} et ${elements[elements.length - 1]}`
}

/** Le plafond d'une personne qui a versé : son montant et son origine, ou ses plafonds reportés avec lui. */
function plafondEnClair(personne: EpargneRetraiteDeLaPersonne, annee: number, nom: string): string {
  const reportes = sommeDesPlafonds(personne.plafondsReportes)
  const deLAnnee = `${euros(personne.plafond)}, ${origineDuPlafondEnClair(personne, annee, nom)}`
  if (reportes === 0) return `plafond pour les versements de ${annee} : ${deLAnnee}`
  return `plafonds utilisables en ${annee} : ${euros(personne.plafond + reportes)}, dont ${euros(reportes)} reportés des années précédentes (plafond de l'année : ${deLAnnee})`
}

/** Ce que la ligne « Déduit du revenu » précise : le revenu qui a manqué, le plafond de chacun, ou ce qui est pris sur celui du conjoint. */
function precisionDeLaDeduction(foyer: FoyerFiscalResult, annee: number, nomDe: NomDe): string {
  const { personnes, miseEnCommun } = foyer.epargneRetraite
  const deduction = foyer.deductionEpargneRetraite ?? 0
  if (deduction < total(personnes, impute)) return deduction === 0 ? "aucun revenu imposable au barème" : `le foyer n'a que ${euros(foyer.revenuImposableGlobal + deduction)} de revenu imposable au barème`
  const versants = personnes.filter(personne => personne.verse > 0)
  if (miseEnCommun) {
    const surLesSiens = versants.filter(personne => personne.imputeSurSesPlafonds > 0).map(personne => `${euros(personne.imputeSurSesPlafonds)} sur le plafond ${deNom(nomDe(personne.personId))}`)
    const surLeConjoint = personnes.filter(personne => personne.preteAuConjoint > 0).map(personne => `${euros(personne.preteAuConjoint)} sur celui ${deNom(nomDe(personne.personId))}`)
    return [...surLesSiens, ...surLeConjoint].join(", ")
  }
  return versants.map(personne => (versants.length > 1 ? `${nomDe(personne.personId)} : ${plafondEnClair(personne, annee, nomDe(personne.personId))}` : plafondEnClair(personne, annee, nomDe(personne.personId)))).join(" ; ")
}

/** Ce qui reste des plafonds d'une personne après les versements du foyer ; rien quand tout est utilisé. */
function ligneDuReste(personne: EpargneRetraiteDeLaPersonne, plusieurs: boolean, nomDe: NomDe): LigneEpargneRetraite[] {
  const libelle = plusieurs ? `Reste à ${nomDe(personne.personId)}` : "Reste du plafond"
  // Le reste du plafond saisi ne se reporte pas : on n'en connaît que le total (hypothèse 1 de l'ADR 021).
  if (personne.originePlafond === "saisi") {
    if (!personne.resteNonReporte) return []
    return [{ nature: "reste", libelle, valeur: euros(personne.resteNonReporte.montant), precision: "du plafond saisi ; non reporté sur les années suivantes, faute de connaître l'année d'origine de chaque part" }]
  }
  const restants = personne.plafondsRestants
  if (restants.length === 0) return []
  const precision = restants.length === 1 ? `${plusieurs ? "de son" : "du"} plafond de ${restants[0].annee}, utilisables jusqu'en ${restants[0].utilisableJusquEn}` : restants.map(plafond => `${euros(plafond.montant)} du plafond de ${plafond.annee}, jusqu'en ${plafond.utilisableJusquEn}`).join(" ; ")
  return [{ nature: "reste", libelle, valeur: euros(sommeDesPlafonds(restants)), precision }]
}

/** Le plafond que l'année prépare à la suivante, pour ceux que les versements du foyer concernent, et ce que la déduction du bénéfice ou de la rémunération en retire. */
function ligneDesPlafondsCalcules(concernes: EpargneRetraiteDeLaPersonne[], annee: number, partDesRevenus: number, nomDe: NomDe): LigneEpargneRetraite {
  if (concernes.length === 1) {
    const effet = effetSurLePlafondCalculeEnClair(concernes[0])
    return { nature: "plafondCalcule", libelle: `Plafond calculé sur ${annee}`, valeur: euros(concernes[0].plafondCalcule), precision: `pour les versements de ${annee + 1} : ${baseDuPlafondCalculeEnClair(concernes[0], annee, partDesRevenus)}${effet ? ` ; ${effet}` : ""}` }
  }
  const effets = concernes.flatMap(personne => {
    const effet = effetSurLePlafondCalculeEnClair(personne)
    return effet ? [`celui ${deNom(nomDe(personne.personId))} : ${effet}`] : []
  })
  return { nature: "plafondCalcule", libelle: `Plafonds calculés sur ${annee}`, valeur: enumeration(concernes.map(personne => euros(personne.plafondCalcule))), precision: [`${enumeration(concernes.map(personne => nomDe(personne.personId)))}, pour les versements de ${annee + 1}`, ...effets].join(" ; ") }
}

/**
 * La précision de « Non déduit » : au-delà de quoi. Ce qui se déduit du bénéfice ou de la rémunération n'est cité que pour
 * qui en déduit et garde un reste ; dans un couple où un seul est dans ce cas, il est nommé.
 */
function auDelaDeCeQuiSeDeduit(personnes: EpargneRetraiteDeLaPersonne[], nomDe: NomDe): string {
  const nonDeduits = personnes.filter(personne => personne.nonDeduit > 0)
  const aLeurLimite = nonDeduits.filter(personne => personne.deduitDuRevenuProfessionnel !== undefined)
  if (aLeurLimite.length === 0) return "au-delà du plafond, sans report"
  const deQuoi = `de ce qui se déduit ${duRevenuProfessionnelEnClair(aLeurLimite.flatMap(personne => personne.deduitDuRevenuProfessionnel ?? []))}`
  if (aLeurLimite.length === nonDeduits.length) return `au-delà du plafond et ${deQuoi}, sans report`
  return `au-delà du plafond et, pour ${enumeration(aLeurLimite.map(personne => nomDe(personne.personId)))}, ${deQuoi}, sans report`
}

/**
 * Ce qu'une personne déduit de son bénéfice ou de sa rémunération (article 154 bis) : une ligne du bloc, après celle du
 * revenu global. La limite est dite ; pour un gérant, que le versement se déduit avant la déduction pour frais.
 */
function ligneDuRevenuProfessionnel(personne: EpargneRetraiteDeLaPersonne & { deduitDuRevenuProfessionnel: DeductionDuRevenuProfessionnel }, plusieurs: boolean, nomDe: NomDe): LigneEpargneRetraite {
  const { cadre, montant, limite } = personne.deduitDuRevenuProfessionnel
  const avantLesFrais = cadre === "remuneration" ? "avant la déduction pour frais ; " : ""
  const borne = deductionDeTouteLaRemuneration(personne.deduitDuRevenuProfessionnel) ? `toute la rémunération imposable, sous la limite de ${euros(limite)}` : `${montant < limite ? "sous" : "à"} sa limite de ${euros(limite)}`
  return {
    nature: "deduitDuRevenuProfessionnel",
    libelle: `Déduit ${DU_REVENU_PROFESSIONNEL[cadre]}${plusieurs ? ` ${deNom(nomDe(personne.personId))}` : ""}`,
    valeur: `− ${euros(montant)}`,
    precision: `${avantLesFrais}${borne}`
  }
}

/**
 * Ce que la ligne « Impôt économisé » précise : l'impôt est recalculé sans le versement ; au-dessus du seuil des hauts
 * revenus, la contribution différentielle qu'il fait payer en plus est déjà retirée (ADR 022, décision 5).
 */
function precisionDeLEconomie(trancheMarginale: number, contributionDifferentielleEnPlus: number | undefined): string {
  const reprise = contributionDifferentielleEnPlus ? `, moins ${euros(contributionDifferentielleEnPlus)} de contribution différentielle sur les hauts revenus en plus` : ""
  return `impôt recalculé sans le versement${reprise} ; tranche marginale : ${pourcent(trancheMarginale)} (indicatif)`
}

/**
 * Le bloc « Épargne retraite (PER) » d'un foyer, ou `null` s'il n'a rien versé dans l'année : ce que chacun a versé,
 * ce qui est déduit et sur quel plafond, ce qui ne l'est pas, l'impôt économisé, ce qui reste des plafonds et le
 * plafond que l'année prépare à la suivante. Les noms ne sont écrits que dans un foyer de plusieurs personnes.
 */
export function blocEpargneRetraite(foyer: FoyerFiscalResult, annee: number, nomDe: NomDe): BlocEpargneRetraite | null {
  if (!foyer.versementsEpargneRetraite) return null
  const { personnes, trancheMarginale, partDesRevenus } = foyer.epargneRetraite
  const plusieurs = personnes.length > 1
  const deduction = foyer.deductionEpargneRetraite ?? 0
  const nonDeduit = total(personnes, personne => personne.nonDeduit)
  // Ceux que les versements concernent : qui a versé, et qui a prêté de son plafond.
  const concernes = personnes.filter(personne => personne.verse > 0 || personne.preteAuConjoint > 0)
  // Ceux qui déduisent aussi de leur bénéfice ou de leur rémunération (article 154 bis).
  const duRevenuProfessionnel = personnes.filter((personne): personne is typeof personne & { deduitDuRevenuProfessionnel: DeductionDuRevenuProfessionnel } => personne.deduitDuRevenuProfessionnel !== undefined)
  const deductions = duRevenuProfessionnel.map(personne => personne.deduitDuRevenuProfessionnel)
  const auDela = auDelaDeCeQuiSeDeduit(personnes, nomDe)
  return {
    lignes: [
      ...personnes.filter(personne => personne.verse > 0).map((personne): LigneEpargneRetraite => ({ nature: "verse", libelle: plusieurs ? `Versé en ${annee} par ${nomDe(personne.personId)}` : `Versé en ${annee}`, valeur: euros(personne.verse) })),
      // À côté d'une déduction du bénéfice ou de la rémunération, celle-ci se nomme : le revenu global.
      { nature: "deduit", libelle: deductions.length > 0 ? "Déduit du revenu global" : "Déduit du revenu", valeur: deduction > 0 ? `− ${euros(deduction)}` : euros(0), precision: precisionDeLaDeduction(foyer, annee, nomDe) },
      ...duRevenuProfessionnel.map(personne => ligneDuRevenuProfessionnel(personne, plusieurs, nomDe)),
      ...(nonDeduit > 0 ? [{ nature: "nonDeduit", libelle: "Non déduit", valeur: euros(nonDeduit), precision: auDela } satisfies LigneEpargneRetraite] : []),
      { nature: "economie", libelle: "Impôt économisé", valeur: euros(foyer.impotEconomiseEpargneRetraite ?? 0), ...(deduction + deductions.reduce((cumul, d) => cumul + d.montant, 0) > 0 ? { precision: precisionDeLEconomie(trancheMarginale, foyer.epargneRetraite.contributionDifferentielleEnPlus) } : {}) },
      ...concernes.flatMap(personne => ligneDuReste(personne, plusieurs, nomDe)),
      ligneDesPlafondsCalcules(concernes, annee, partDesRevenus, nomDe)
    ],
    consigne: consigneDeLaMiseEnCommun(foyer.epargneRetraite, nomDe)
  }
}

/**
 * La ligne de la carte d'une entreprise individuelle au réel ou d'une EURL qui porte une déduction d'épargne retraite
 * (article 154 bis) : ce qui est déduit du bénéfice ou de la rémunération, et sa limite. Elle n'entre pas dans le calcul
 * de ce que l'activité verse : seul le revenu imposable de la personne baisse. Les règles de l'année donnent les taux.
 */
export function ligneDEpargneRetraiteDeLActivite(deduction: DeductionDuRevenuProfessionnel, annee: number): { libelle: string; valeur: string; precision: string } {
  const regles = reglesDeLAnneeAffichee(annee)
  const avantLesFrais = deduction.cadre === "remuneration" ? ", avant la déduction pour frais" : ""
  return {
    libelle: `Versement PER déduit ${DU_REVENU_PROFESSIONNEL[deduction.cadre]}`,
    valeur: euros(deduction.montant),
    precision: `au-delà du plafond du revenu global${avantLesFrais} ; ${limiteDuRevenuProfessionnelEnClair(deduction, regles.IR.epargneRetraite.deductionDuRevenuProfessionnel, regles.TNS.plafondSecuriteSociale)}. Seul le revenu imposable baisse : ni les cotisations ni ce que l'activité verse ne changent`
  }
}

/** Ce que les exports disent en tête de leur partie sur l'épargne retraite. */
export const INTRODUCTION_DE_L_EPARGNE_RETRAITE = "Versements sur un plan d'épargne retraite déduits du revenu imposable, dans la limite du plafond de chaque personne ; au-delà, du bénéfice d'une entreprise individuelle au réel ou de la rémunération d'un gérant d'EURL, dans une limite de l'année. La somme versée reste dans le net après impôts : elle est au foyer, bloquée jusqu'à la retraite, et sa sortie sera imposée."

/** Les foyers qui ont versé sur un plan d'épargne retraite dans l'année, chacun avec son bloc. */
export function epargneRetraiteDesFoyers(report: SimulationReport, nomDe: NomDe): { foyer: FoyerFiscalResult; bloc: BlocEpargneRetraite }[] {
  return report.foyers.flatMap(foyer => {
    const bloc = blocEpargneRetraite(foyer, report.annee, nomDe)
    return bloc ? [{ foyer, bloc }] : []
  })
}

/**
 * L'année que le champ du plafond d'une personne nomme : celle enregistrée avec son plafond, même absente de la session
 * (l'aide le dit) ; sans plafond, celle pour laquelle un plafond saisi s'enregistrera (`anneeDuPlafondASaisir`). Pour un
 * plafond d'un fichier d'avant cet enregistrement, la première année simulée de la session.
 */
export function anneeDuChampDuPlafond(personne: Pick<Person, "plafondEpargneRetraite" | "anneeDuPlafondEpargneRetraite">, annees: number[]): number | undefined {
  if (personne.plafondEpargneRetraite === undefined) return anneeDuPlafondASaisir(personne.anneeDuPlafondEpargneRetraite, annees)
  return personne.anneeDuPlafondEpargneRetraite ?? premiereAnneeSimulable(annees)
}

/**
 * Le libellé (« Plafond épargne retraite 2026 ») et l'aide du champ de la fiche d'une personne, pour l'année que le
 * champ nomme (`anneeDuChampDuPlafond`) ; sans elle, la première année simulée de la session (une année d'avant les
 * premières règles ne l'est pas). L'aide cite le minimum que le simulateur retient cette année-là sans saisie, d'après
 * ses règles, et ce qu'il en est des années d'avant et d'après.
 */
export function texteDuPlafondSaisi(annees: number[], anneeEnregistree?: number): { libelle: string; aide: string } {
  const premiere = premiereAnneeSimulable(annees)
  const annee = anneeEnregistree ?? premiere
  if (annee === undefined) return { libelle: "Plafond épargne retraite", aide: "Le plafond de déduction des versements sur un PER, sur votre avis d'impôt, rubrique « Plafond épargne retraite »." }
  const ensuite = annees.some(a => a > annee) ? " Les années suivantes, il est calculé sur les revenus de l'année précédente." : ""
  return {
    libelle: `Plafond épargne retraite ${annee}`,
    aide: `La ligne « Plafond pour les cotisations versées en ${annee} » de l'avis d'impôt reçu en ${annee}.${siVide(annees, annee, premiere)}${ensuite}${avantOuHors(annees, annee, premiere)} Les versements se saisissent dans la grille, avec le type « Versement PER ». Marié ou pacsé : chacun saisit le sien.`
  }
}

/**
 * Ce que le simulateur retient pour l'année du champ quand il est vide, comme le moteur : le plafond calculé sur l'année
 * précédente si elle est simulée, sinon le minimum légal. Rien pour une année absente de la session : vidé, le champ
 * passe à la première année.
 */
function siVide(annees: number[], annee: number, premiere: number | undefined): string {
  if (!annees.includes(annee)) return ""
  if (premiere !== undefined && annee > premiere && annees.includes(annee - 1)) return ` Vide : il est calculé sur les revenus de ${annee - 1}.`
  return ` Vide : le minimum légal est retenu (${euros(plafondMinimalDeLAnnee(annee, reglesDeLAnneeAffichee(annee)))}).`
}

/** Ce que l'aide du champ dit d'un plafond enregistré pour une autre année que la première, ou pour une année absente. */
function avantOuHors(annees: number[], annee: number, premiere: number | undefined): string {
  if (!annees.includes(annee)) return ` ${annee} n'est pas dans la simulation : ce plafond ne sert pas.`
  return premiere !== undefined && premiere < annee ? ` En ${premiere}, première année de la simulation, le minimum légal est retenu.` : ""
}

/** Sous le net après impôts : la part qui est de l'épargne retraite, bloquée ; `null` sans versement. */
export function mentionDeLEpargneDansLeNet(versements: number | undefined): string | null {
  return versements ? `dont ${euros(versements)} d'épargne retraite (PER), bloqués jusqu'à la retraite` : null
}

/**
 * Ce qui reste au foyer après ses dépenses saisies. L'épargne retraite, comprise dans le net après impôts, n'est pas
 * disponible : elle en est retirée aussi, et la ligne le dit. `null` quand aucune dépense n'est saisie.
 */
export function resteApresDepenses(foyer: Pick<FoyerFiscalResult, "netApresImpots" | "depenses" | "versementsEpargneRetraite">): { libelle: string; montant: number; precision: string } | null {
  if (foyer.depenses <= 0) return null
  const epargne = foyer.versementsEpargneRetraite ?? 0
  if (epargne === 0) return { libelle: "Reste après dépenses saisies", montant: foyer.netApresImpots - foyer.depenses, precision: `${euros(foyer.depenses)} de dépenses` }
  return { libelle: "Reste après dépenses et épargne retraite", montant: foyer.netApresImpots - foyer.depenses - epargne, precision: `${euros(foyer.depenses)} de dépenses, ${euros(epargne)} d'épargne retraite` }
}

/** Ce que la ligne du revenu fiscal de référence précise : ce qu'il contient en plus du revenu imposable, et à quoi il sert. */
export function precisionDuRevenuFiscalDeReference(foyer: Pick<FoyerFiscalResult, "beneficesExoneres" | "deductionEpargneRetraite"> & { epargneRetraite?: Pick<FoyerFiscalResult["epargneRetraite"], "personnes"> }): string {
  return [foyer.beneficesExoneres ? `dont ${euros(foyer.beneficesExoneres)} de bénéfice exonéré en zone` : null, precisionDeLEpargneRetraite(foyer), "pour le versement libératoire dans deux ans"].filter(Boolean).join(" ; ")
}

/**
 * Ce que le revenu fiscal de référence fait des versements d'épargne retraite : la part déduite du revenu global y est
 * rajoutée (article 1417, IV, 1°, a du CGI), celle déduite du bénéfice ou de la rémunération ne l'est pas.
 */
function precisionDeLEpargneRetraite(foyer: Pick<FoyerFiscalResult, "deductionEpargneRetraite"> & { epargneRetraite?: Pick<FoyerFiscalResult["epargneRetraite"], "personnes"> }): string | null {
  const deductions = (foyer.epargneRetraite?.personnes ?? []).flatMap(personne => personne.deduitDuRevenuProfessionnel ?? [])
  const duRevenuGlobal = foyer.deductionEpargneRetraite ? (deductions.length > 0 ? "versement PER déduit du revenu global, puis rajouté" : "versement PER déduit, puis rajouté") : null
  const duRevenuProfessionnel = deductions.length > 0 ? `versement PER déduit ${duRevenuProfessionnelEnClair(deductions)}, non rajouté` : null
  return [duRevenuGlobal, duRevenuProfessionnel].filter(Boolean).join(" ; ") || null
}

// --- Comparateur (livraison 3) ---

/** Ce que le dirigeant de l'activité verse dans l'année sur un plan d'épargne retraite, d'après la grille ; 0 sans dirigeant. */
export function versementsDuDirigeant(donnees: DonneesDeLAnnee, activiteId: string): number {
  const dirigeant = personnesDeLActivite(donnees, activiteId).principale
  if (!dirigeant) return 0
  return donnees.monthlyData.reduce((total, mois) => total + mois.flows.filter(flux => flux.entityId === dirigeant && flux.type === "versement_per").reduce((somme, flux) => somme + flux.amount, 0), 0)
}

/**
 * Où se déduit l'épargne retraite du dirigeant dans une colonne, et ce qu'elle fait économiser : « 4 710 € du revenu,
 * 7 791 € du bénéfice ; impôt économisé : 3 750 € ».
 */
export function precisionDeLEpargneDeLaColonne(epargne: EpargneRetraiteDeLaColonne): string {
  const duRevenu = epargne.surSesPlafonds + epargne.surLePlafondDuConjoint
  const conjoint = epargne.surLePlafondDuConjoint > 0 ? ` (dont ${euros(epargne.surLePlafondDuConjoint)} sur le plafond du conjoint)` : ""
  const professionnel = epargne.duRevenuProfessionnel ? `${euros(epargne.duRevenuProfessionnel.montant)} ${DU_REVENU_PROFESSIONNEL[epargne.duRevenuProfessionnel.cadre]}` : null
  const deductions = professionnel ? `${euros(duRevenu)} du revenu${conjoint}, ${professionnel}` : `déduite du revenu${conjoint}`
  return `${duRevenu > 0 || professionnel ? deductions : "rien de déduit"} ; impôt économisé : ${euros(epargne.impotEconomise)}`
}
