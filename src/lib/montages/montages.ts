// src/lib/montages/montages.ts
// Bibliothèque des montages types : des simulations d'un an, préremplies, pour partir d'une situation courante plutôt
// que d'une page vide. Chiffres ronds et fictifs, prénoms génériques. Les explications restent prudentes : elles
// renvoient aux sources officielles, et les chiffres de chaque montage sont figés par montages.reference.test.ts.
// Les taux et seuils que citent les textes viennent des règles de l'année des montages, jamais recopiés à la main.

import { libelleDuMois, lireMois } from "@/backend/logic/mois-civil"
import { euros, pourcent } from "@/backend/logic/format"
import { hypothesesDuRegime } from "@/backend/logic/exoneration-de-zone"
import { reglesPubliees } from "@/backend/logic/regles"
import type { SessionState } from "@/types"
import { ANCRES, type Ancre } from "../ancres"
import { SOINS_EXONERES_DE_TVA } from "../professions"
import { ANNEE_DES_MONTAGES, bienLoue, comparateurAuMeilleurNet, exercant, microEntreprise, personne, relation, sessionDuMontage, societe, type ContenuDuMontage, type FluxDuMontage } from "./construction"

/** Les règles de l'année des montages, d'où viennent les taux et seuils cités. */
const REGLES = reglesPubliees(ANNEE_DES_MONTAGES)
const MICRO = REGLES.microEntreprise
const { IS, dividendes: DIVIDENDES } = REGLES
const { CIPAV, CARPIMKO, commun: LIBERAUX } = REGLES.liberauxReglementes

/** Un lien vers une page officielle qui fonde une explication. */
interface SourceOfficielle {
  libelle: string
  url: string
}

/**
 * Une question à laquelle une situation type répond, et la zone de la page où se lit la réponse : après le chargement
 * de la situation depuis la question, la page s'y rend (voir src/ui/allerALaReponse.ts).
 */
export interface QuestionDUneSituation {
  texte: string
  reponse: Ancre
}

export interface MontageType {
  /**
   * Identifiant public : il figure dans l'adresse de la situation dans la démo web (`#situation=<id>`) et dans les liens
   * publiés vers elle. Il ne change plus (liste figée par adresse.test.ts, reprise dans le README).
   */
  id: string
  titre: string
  /** Une phrase qui résume la situation. */
  resume: string
  /** Mots-clés affichés sur la carte : « Micro », « SASU », « Couple »… */
  etiquettes: string[]
  /** Questions auxquelles le montage aide à répondre, chacune avec la zone de la page qui y répond. */
  questions: QuestionDUneSituation[]
  /** Ce que le montage illustre, et où le voir dans le simulateur. */
  illustre: string[]
  /** Conditions à remplir pour que le montage soit possible. */
  conditions: string[]
  /** Points d'attention et risques. */
  pointsDAttention: string[]
  sources: SourceOfficielle[]
  /** Acteurs, relations et flux de l'année ; la session porte le titre du montage. */
  contenu: () => ContenuDuMontage
}

/** La session à charger pour un montage : une année, nommée d'après le montage. */
export function sessionDUnMontage(montage: MontageType): SessionState {
  return sessionDuMontage(montage.titre, montage.contenu())
}

// --- Sources officielles communes ---

const SOURCES = {
  cotisationsMicro: { libelle: "Cotisations sociales du micro-entrepreneur (service-public.fr)", url: "https://entreprendre.service-public.gouv.fr/vosdroits/F36232" },
  abattementMicro: { libelle: "Régime micro-fiscal et abattement forfaitaire (service-public.fr)", url: "https://entreprendre.service-public.gouv.fr/vosdroits/F23267" },
  plafondsMicro: { libelle: "Seuils de chiffre d'affaires de la micro-entreprise (service-public.fr)", url: "https://entreprendre.service-public.gouv.fr/vosdroits/F32353" },
  versementLiberatoire: { libelle: "Conditions du versement libératoire (impots.gouv.fr)", url: "https://www.impots.gouv.fr/professionnel/questions/en-tant-que-micro-entrepreneur-sous-quelles-conditions-puis-je-opter-pour-l" },
  franchiseTva: { libelle: "Franchise en base de TVA (service-public.fr)", url: "https://entreprendre.service-public.gouv.fr/vosdroits/F21746" },
  impotSocietes: { libelle: `Impôt sur les sociétés, taux réduit de ${pourcent(IS.tauxReduit)} (service-public.fr)`, url: "https://entreprendre.service-public.gouv.fr/vosdroits/F23575" },
  dividendes: { libelle: "Imposition des dividendes (service-public.fr)", url: "https://entreprendre.service-public.gouv.fr/vosdroits/F32963" },
  zfuTe: { libelle: "Exonération d'impôt sur les bénéfices en zone franche urbaine, ZFU-TE (BOFiP)", url: "https://bofip.impots.gouv.fr/bofip/5903-PGP.html/identifiant=BOI-BIC-CHAMP-80-10-30-20250702" },
  qpv: { libelle: "Exonérations d'impôt dans les quartiers prioritaires de la ville, régime QPV (economie.gouv.fr)", url: "https://www.economie.gouv.fr/entreprises/trouver-des-aides-et-des-financements/les-aides-limplantation-geographique/quelles-exonerations-dimpot-dans-les-quartiers-prioritaires-de" },
  carteDesZones: { libelle: "Carte officielle des quartiers prioritaires et des zones franches urbaines (sig.ville.gouv.fr)", url: "https://sig.ville.gouv.fr/" },
  cotisationsSas: { libelle: "Cotisations sociales d'une SAS (service-public.fr)", url: "https://entreprendre.service-public.gouv.fr/vosdroits/F36007" },
  protectionDirigeant: { libelle: "Protection sociale du dirigeant (service-public.fr)", url: "https://entreprendre.service-public.gouv.fr/vosdroits/F38152" },
  trimestres: { libelle: "Valider des trimestres de retraite (lassuranceretraite.fr)", url: "https://www.lassuranceretraite.fr/portail-info/home/actif/ma-carriere/cotisation-carriere.html" },
  conjoint: { libelle: "Statuts du conjoint du chef d'entreprise (service-public.fr)", url: "https://entreprendre.service-public.gouv.fr/vosdroits/F32266" },
  concubins: { libelle: "Déclaration de revenus d'un couple en union libre (service-public.fr)", url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F362" },
  anneeDuMariage: { libelle: "Déclarer ses revenus l'année du mariage ou du Pacs (impots.gouv.fr)", url: "https://www.impots.gouv.fr/particulier/questions/comment-declarer-nos-revenus-lannee-du-mariage-ou-pacs" },
  cumulSalarie: { libelle: "Cumuler un emploi salarié et une micro-entreprise (service-public.fr)", url: "https://entreprendre.service-public.gouv.fr/vosdroits/F23264" },
  affiliesCipav: { libelle: "Professions affiliées à la CIPAV, dont les ostéopathes (lacipav.fr)", url: "https://www.lacipav.fr/qui-est-assure-a-la-cipav" },
  tauxMicroCipav: { libelle: "Taux des cotisations des micro-entrepreneurs, dont les affiliés de la CIPAV : article D613-4 du code de la sécurité sociale (legifrance.gouv.fr)", url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000046714712" },
  exonerationTvaSoins: { libelle: "Soins exonérés de TVA, dont ceux des ostéopathes et des professions paramédicales réglementées : article 261, 4, 1° du code général des impôts (legifrance.gouv.fr)", url: "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000051764761" },
  exonerationTvaBofip: { libelle: "Exonération de TVA des professions médicales et paramédicales, et ses limites (bofip.impots.gouv.fr)", url: "https://bofip.impots.gouv.fr/bofip/1139-PGP.html/identifiant=BOI-TVA-CHAMP-30-10-20-10-20250409" },
  devenirPam: { libelle: "S'installer comme praticien ou auxiliaire médical : micro-entreprise impossible (urssaf.fr)", url: "https://www.urssaf.fr/accueil/independant/creer-activite-independant/devenir-PAM.html" },
  cotisationsAuxiliaire: { libelle: "Cotisations de l'auxiliaire médical conventionné et leur prise en charge par l'Assurance maladie (urssaf.fr)", url: "https://www.urssaf.fr/accueil/independant/praticien-auxiliaire-medical/cotisations-auxiliaire-medical.html" },
  cotisationsCarpimko: { libelle: "Cotisations de la CARPIMKO selon les revenus, dont l'ASV (carpimko.com)", url: "https://www.carpimko.com/je-suis-en-activite/cotisations/selon-mes-revenus" },
  invaliditeCarpimko: { libelle: "Cotisation invalidité-décès de la CARPIMKO (carpimko.com)", url: "https://www.carpimko.com/je-suis-en-activite/ma-prevoyance/cotisation-invalidite-deces" },
  societesExerciceLiberal: { libelle: "Réforme des sociétés d'exercice libéral, ordonnance n° 2023-77 (service-public.fr)", url: "https://entreprendre.service-public.gouv.fr/actualites/A16510" },
  revenusLocatifs: { libelle: "Revenus locatifs d'une location non meublée : micro-foncier, régime réel et déficit foncier (service-public.fr)", url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F1991" }
} satisfies Record<string, SourceOfficielle>

// Phrases reprises d'un montage à l'autre.
const RESERVE_LEGALE = "La réserve légale et la prévoyance ne sont pas déduites ; seuls les frais saisis dans la grille le sont : les montants sont des ordres de grandeur."
const PLAFOND_MICRO = `Chiffre d'affaires sous le plafond des prestations de services (${euros(MICRO.plafonds.services)} pour ${ANNEE_DES_MONTAGES}) ; dépassé deux années de suite, il fait sortir du régime.`
// Les conditions d'accès au taux réduit (10 millions d'euros, 75 % du capital) ne sont pas dans les règles : le simulateur ne les vérifie pas.
const TAUX_REDUIT_IS = `Taux réduit d'impôt sur les sociétés (${pourcent(IS.tauxReduit)} jusqu'à ${euros(IS.plafondTauxReduit)} de bénéfice) : chiffre d'affaires d'au plus 10 millions d'euros, capital entièrement libéré et détenu à 75 % au moins par des personnes physiques.`
/** Condition de revenu du versement libératoire, suivie d'une précision propre au montage (« ici 24 000 € saisis »). */
const plafondDuVersementLiberatoire = (precision = "") => `Versement libératoire : revenu fiscal de référence ${ANNEE_DES_MONTAGES - 2} du foyer d'au plus ${euros(MICRO.versementLiberatoire.plafondRfrParPart)} par part pour ${ANNEE_DES_MONTAGES}${precision}.`
/** Premier taux non nul du barème de l'impôt sur le revenu. */
const PREMIER_TAUX_DU_BAREME = REGLES.IR.bareme.find(tranche => tranche.taux > 0)?.taux ?? 0
/** Capital social de l'EURL du montage : il fixe la part des dividendes qui échappe aux cotisations. */
const CAPITAL_DE_L_EURL = 5000
const COMPARATEUR_MICRO = "Le comparateur place la micro-entreprise avec et sans versement libératoire côte à côte, face à l'entreprise individuelle au réel, l'EURL et la SASU."

/**
 * Charges courantes d'une micro-entreprise, en euros : CFE de l'année pleine payée en décembre (base minimale d'une petite
 * commune, selon la tranche de chiffre d'affaires), assurance responsabilité civile professionnelle payée en janvier et
 * compte bancaire dédié, chaque mois. Leur total reste proche des frais supposés de la micro dans le comparateur.
 */
interface ChargesDeLaMicro {
  cfe: number
  assurance: number
  banqueMensuelle: number
}

/** Les charges de la micro-entreprise dans la grille : non déductibles, elles réduisent seulement le net du foyer. */
function fluxDesCharges(entityId: string, { cfe, assurance, banqueMensuelle }: ChargesDeLaMicro): FluxDuMontage[] {
  return [
    { entityId, type: "expense", amount: banqueMensuelle, label: "Banque", cle: "banque" },
    { entityId, type: "expense", amount: assurance, label: "Assurance RC Pro", cle: "assurance", mois: 0 },
    { entityId, type: "expense", amount: cfe, label: "CFE", cle: "cfe", mois: 11 }
  ]
}

/** La phrase qui documente les charges supposées d'un montage. */
const hypothesesDeCharges = (activite: string, { cfe, assurance, banqueMensuelle }: ChargesDeLaMicro) =>
  `Charges supposées de ${activite}, non déductibles en micro-entreprise : CFE de ${euros(cfe)} en décembre (elle dépend de la commune et n'est pas due l'année de création), assurance responsabilité civile professionnelle de ${euros(assurance)} par an et compte bancaire dédié à ${euros(banqueMensuelle)} par mois.`

const CHARGES = {
  sophie: { cfe: 300, assurance: 360, banqueMensuelle: 10 },
  lucas: { cfe: 150, assurance: 240, banqueMensuelle: 5 },
  claire: { cfe: 250, assurance: 300, banqueMensuelle: 10 },
  emma: { cfe: 200, assurance: 240, banqueMensuelle: 5 },
  lea: { cfe: 350, assurance: 250, banqueMensuelle: 10 },
  ines: { cfe: 250, assurance: 240, banqueMensuelle: 10 }
} satisfies Record<string, ChargesDeLaMicro>

/** Chiffre d'affaires mensuel de la micro-entreprise d'Inès : sous le seuil de la franchise en base de TVA des services. */
const CA_MENSUEL_D_INES = 3100
/**
 * Le studio loué nu d'Inès, en euros (ADR 024) : loyer et charges de copropriété non récupérables chaque mois, intérêts
 * de l'emprunt chaque mois, assurance du propriétaire non occupant en janvier, travaux en mars, taxe foncière en octobre.
 */
const STUDIO_D_INES = { loyerMensuel: 650, coproprieteMensuelle: 70, interetsMensuels: 200, assurance: 150, travaux: 8000, taxeFonciere: 800 }
const FONCIERS = REGLES.revenusFonciers
/** Revenu fiscal de référence d'Inès deux ans avant, saisi sur sa micro-entreprise : au-dessus du plafond du versement libératoire. */
const RFR_D_INES = 32000
/** Ses montants de l'année : loyers, charges déductibles au réel (travaux compris), intérêts, et le résultat au réel. */
const ANNEE_DU_STUDIO = (() => {
  const { loyerMensuel, coproprieteMensuelle, interetsMensuels, assurance, travaux, taxeFonciere } = STUDIO_D_INES
  const loyers = loyerMensuel * 12
  const charges = coproprieteMensuelle * 12 + assurance + travaux + taxeFonciere
  const interets = interetsMensuels * 12
  return { loyers, charges, interets, resultat: loyers - charges - interets }
})()

/** Loyer mensuel du cabinet partagé de l'ostéopathe, en euros : une charge non déductible en micro-entreprise. */
const LOYER_DU_CABINET_DE_LEA = 400

/**
 * Charges courantes d'une société, en euros : celles d'une micro-entreprise, plus l'expert-comptable payé chaque mois.
 * Leur total reste proche des frais supposés d'une SASU dans le comparateur.
 */
interface ChargesDeLaSociete extends ChargesDeLaMicro {
  expertComptableMensuel: number
}

/** Les charges de la société dans la grille : déductibles, elles réduisent son bénéfice et son impôt sur les sociétés. */
function fluxDesChargesDeLaSociete(entityId: string, { expertComptableMensuel, ...charges }: ChargesDeLaSociete): FluxDuMontage[] {
  return [
    { entityId, type: "deductible_expense", amount: expertComptableMensuel, label: "Expert-comptable", cle: "expert-comptable" },
    ...fluxDesCharges(entityId, charges).map(flux => ({ ...flux, type: "deductible_expense" as const }))
  ]
}

/** La phrase qui documente les charges supposées d'une société. */
const hypothesesDeChargesDeLaSociete = (activite: string, { expertComptableMensuel, cfe, assurance, banqueMensuelle }: ChargesDeLaSociete) =>
  `Charges supposées de ${activite}, déductibles de son bénéfice : expert-comptable à ${euros(expertComptableMensuel)} par mois, CFE de ${euros(cfe)} en décembre (elle dépend de la commune et n'est pas due l'année de création), assurance responsabilité civile professionnelle de ${euros(assurance)} par an et compte bancaire professionnel à ${euros(banqueMensuelle)} par mois.`

const CHARGES_DE_MARC: ChargesDeLaSociete = { expertComptableMensuel: 170, cfe: 400, assurance: 360, banqueMensuelle: 20 }

/**
 * Charges du cabinet de kinésithérapie, en euros, déductibles au réel : celles d'une société (comptable, CFE, assurance,
 * banque), plus le loyer et le petit matériel chaque mois, et les visites à domicile en voiture personnelle (5 CV),
 * converties au barème kilométrique.
 */
const CHARGES_DE_JULIEN = {
  courantes: { expertComptableMensuel: 120, cfe: 500, assurance: 300, banqueMensuelle: 15 } satisfies ChargesDeLaSociete,
  loyerMensuel: 900,
  materielMensuel: 150,
  kmParAn: 4000
}

// --- Les montages ---

const microSeule: MontageType = {
  id: "micro-bnc-seule",
  titre: "Micro-entreprise seule (BNC)",
  resume: "Sophie, célibataire, facture 3 000 € de prestations intellectuelles par mois en micro-entreprise, au versement libératoire.",
  etiquettes: ["Micro", "BNC", "Versement libératoire"],
  questions: [
    { texte: "Combien me reste-t-il après cotisations et impôt ?", reponse: ANCRES.bilan },
    { texte: "Le versement libératoire est-il avantageux pour moi ?", reponse: ANCRES.titreDuComparateur },
    { texte: "À partir de quel chiffre d'affaires une société devient-elle intéressante ?", reponse: ANCRES.titreDuComparateur }
  ],
  illustre: [
    `Les cotisations calculées en pourcentage du chiffre d'affaires (${pourcent(MICRO.cotisations.servicesBnc)} pour une activité libérale non réglementée en ${ANNEE_DES_MONTAGES}, plus ${pourcent(MICRO.formationProfessionnelle.servicesBnc)} de contribution à la formation professionnelle), sans charges déductibles.`,
    `L'impôt payé avec les cotisations au versement libératoire (${pourcent(MICRO.versementLiberatoire.taux.servicesBnc)} du chiffre d'affaires en BNC), au lieu du barème après l'abattement forfaitaire de ${pourcent(MICRO.abattement.servicesBnc)}.`,
    COMPARATEUR_MICRO
  ],
  conditions: [
    plafondDuVersementLiberatoire(` (ici ${euros(24000)} saisis, pour une part)`),
    "Option à demander avant le 30 septembre pour l'année suivante, ou jusqu'au dernier jour du 3e mois après la création.",
    PLAFOND_MICRO
  ],
  pointsDAttention: [
    "À 36 000 € de chiffre d'affaires, l'activité reste sous le seuil de franchise en base de TVA des services : au-delà, la TVA peut devenir due (le simulateur ne la calcule pas, les montants sont hors taxe).",
    "Les dépenses professionnelles ne se déduisent pas : avec beaucoup de frais, le régime réel peut devenir plus intéressant.",
    `Le versement libératoire n'est pas toujours gagnant : il l'est surtout quand le foyer serait imposé à ${pourcent(PREMIER_TAUX_DU_BAREME)} ou plus au barème.`,
    hypothesesDeCharges("l'activité", CHARGES.sophie)
  ],
  sources: [SOURCES.cotisationsMicro, SOURCES.abattementMicro, SOURCES.versementLiberatoire, SOURCES.plafondsMicro, SOURCES.franchiseTva],
  contenu: () => ({
    entities: [personne("p-sophie", "Sophie"), microEntreprise("m-sophie", "Conseil de Sophie", { opteVFL: true, rfrN2: 24000 })],
    relationships: [relation("p-sophie", "m-sophie", "Titulaire")],
    flux: [{ entityId: "m-sophie", type: "ca_micro_services_bnc", amount: 3000, label: "Prestations" }, ...fluxDesCharges("m-sophie", CHARGES.sophie)]
  })
}

/** Une SASU de conseil : 7 000 € facturés et 500 € de frais par mois, présidée par une personne seule. */
function sasuDeConseil(prenom: string, idPersonne: string, idSociete: string, remunerationMensuelle: number, dividendes: number, avecRetraite: boolean): ContenuDuMontage {
  return {
    entities: [personne(idPersonne, prenom), societe(idSociete, `SASU de ${prenom}`, "SASU", 1000)],
    relationships: exercant(idPersonne, idSociete, "SASU"),
    flux: [
      { entityId: idSociete, type: "ca_services", amount: 7000, label: "Facturation" },
      { entityId: idSociete, type: "deductible_expense", amount: 500, label: "Frais" },
      ...(remunerationMensuelle > 0 ? [{ entityId: idSociete, type: "director_remuneration" as const, amount: remunerationMensuelle, label: "Rémunération" }] : []),
      { entityId: idSociete, type: "dividends_payment", amount: dividendes, label: "Dividendes", mois: 11 }
    ],
    comparateur: comparateurAuMeilleurNet(idSociete, avecRetraite)
  }
}

const sasuSansSalaire: MontageType = {
  id: "sasu-sans-salaire",
  titre: "SASU sans salaire, tout en dividendes",
  resume: "Thomas préside seul une SASU qui facture 84 000 € par an ; il ne se verse aucune rémunération et distribue tout le bénéfice en dividendes.",
  etiquettes: ["SASU", "Dividendes", "Retraite"],
  questions: [
    { texte: "Que reste-t-il si je ne me paie qu'en dividendes ?", reponse: ANCRES.bilan },
    { texte: "Combien coûte la validation de 4 trimestres de retraite ?", reponse: ANCRES.reglageDeLaSociete },
    { texte: "Les dividendes sont-ils mieux imposés au prélèvement forfaitaire ou au barème ?", reponse: ANCRES.titreDesResultats }
  ],
  illustre: [
    `Sans rémunération, le président ne paie pas de cotisations sociales : le bénéfice supporte l'impôt sur les sociétés, puis les dividendes le prélèvement forfaitaire de ${pourcent(DIVIDENDES.tauxIrForfaitaire + DIVIDENDES.prelevementsSociaux)} (${pourcent(DIVIDENDES.tauxIrForfaitaire)} d'impôt et ${pourcent(DIVIDENDES.prelevementsSociaux)} de prélèvements sociaux) ou, sur option, le barème après un abattement de ${pourcent(DIVIDENDES.abattementBareme)}.`,
    "Le comparateur est réglé au meilleur net parmi les rémunérations qui valident 4 trimestres de retraite : il montre ce que coûte cette exigence, à comparer avec la situation « SASU avec un salaire qui valide 4 trimestres ».",
    "« Rémunération ou dividendes ? » trace le net du foyer pour chaque rémunération possible.",
    `${euros(84000)} de chiffre d'affaires dépassent de peu le plafond de la micro-entreprise (${euros(MICRO.plafonds.services)}) : le comparateur la signale hors plafond et ne la désigne pas comme meilleur choix.`
  ],
  conditions: [TAUX_REDUIT_IS, "Les dividendes ne se versent qu'après l'approbation des comptes, sur un bénéfice distribuable."],
  pointsDAttention: [
    "Sans rémunération, aucun trimestre de retraite n'est validé, et le président n'a pas d'indemnités journalières en cas d'arrêt.",
    "Le président de SASU, assimilé salarié, ne cotise pas à l'assurance chômage, même avec une rémunération.",
    RESERVE_LEGALE
  ],
  sources: [SOURCES.impotSocietes, SOURCES.dividendes, SOURCES.cotisationsSas, SOURCES.trimestres],
  contenu: () => sasuDeConseil("Thomas", "p-thomas", "s-thomas", 0, 62750, true)
}

const sasuAvecSalaire: MontageType = {
  id: "sasu-salaire-4-trimestres",
  titre: "SASU avec un salaire qui valide 4 trimestres",
  resume: "Antoine préside une SASU qui facture 84 000 € par an ; il se verse 1 000 € nets par mois, puis le reste du bénéfice en dividendes.",
  etiquettes: ["SASU", "Rémunération", "Dividendes", "Retraite"],
  questions: [
    { texte: "Combien faut-il se verser pour valider 4 trimestres de retraite ?", reponse: ANCRES.reglageDeLaSociete },
    { texte: "Que coûte ce salaire par rapport aux dividendes seuls ?", reponse: ANCRES.titreDeLOptimisation },
    { texte: "Où se situe le meilleur partage entre rémunération et dividendes ?", reponse: ANCRES.titreDeLOptimisation }
  ],
  illustre: [
    `Une rémunération modeste, assez haute pour valider 4 trimestres (150 heures au SMIC par trimestre, soit ${euros(REGLES.protectionSociale.revenuParTrimestre)} soumis à cotisations en ${ANNEE_DES_MONTAGES}, 4 au plus par an), et le reste du bénéfice en dividendes.`,
    "Les cotisations du président, assimilé salarié : parts salariale et patronale, sans assurance chômage.",
    "La rémunération est une charge de la société : elle réduit l'impôt sur les sociétés. Le comparateur, au meilleur net sans condition, montre si un autre partage rapporterait plus."
  ],
  conditions: [TAUX_REDUIT_IS, "La rémunération du président est fixée par les associés ou selon les statuts."],
  pointsDAttention: [
    "Valider des trimestres ne dit rien du montant de la future pension : il dépend aussi des salaires cotisés et de la retraite complémentaire.",
    "Les cotisations sur la rémunération d'un président sont élevées : elles financent aussi une protection maladie, invalidité et décès.",
    RESERVE_LEGALE
  ],
  sources: [SOURCES.trimestres, SOURCES.cotisationsSas, SOURCES.impotSocietes, SOURCES.dividendes],
  contenu: () => sasuDeConseil("Antoine", "p-antoine", "s-antoine", 1000, 47000, false)
}

/** Création de la SASU de Karim : avant 2026, donc sous le régime ZFU-TE, encore en exonération totale en 2026. */
const CREATION_EN_ZONE = "2024-01"

/** Les régimes d'exonération en zone des règles de l'année, d'où viennent la durée, les taux et le plafond cités (ADR 017). */
function regimeDeZoneCite(id: string) {
  const regime = REGLES.exonerationsDeZone.regimes.find(r => r.id === id)
  if (!regime) throw new Error(`Régime d'exonération en zone inconnu des règles ${ANNEE_DES_MONTAGES} : ${id}`)
  return regime
}
const ZFU_TE = regimeDeZoneCite("zfuTe")
const QPV = regimeDeZoneCite("qpv")
const moisDesRegles = (mois: string) => {
  const lu = lireMois(mois)
  return lu ? libelleDuMois(lu) : mois
}

const sasuEnZoneFrancheUrbaine: MontageType = {
  id: "sasu-en-zone-franche-urbaine",
  titre: "SASU en zone franche urbaine (ZFU-TE)",
  resume: `Karim préside seul une SASU créée en ${moisDesRegles(CREATION_EN_ZONE)} dans une zone franche urbaine ; elle facture 84 000 € par an, et son bénéfice est exonéré d'impôt sur les sociétés jusqu'à ${euros(ZFU_TE.plafondAnnuel ?? 0)} par an.`,
  etiquettes: ["SASU", "Zone franche", "Dividendes"],
  questions: [
    { texte: "Combien d'impôt sur les sociétés l'implantation en zone franche urbaine fait-elle économiser ?", reponse: ANCRES.titreDesResultats },
    { texte: "Jusqu'à quand l'exonération dure-t-elle, et que devient-elle ensuite ?", reponse: ANCRES.titreDesResultats },
    { texte: "Une activité créée depuis 2026 dans un quartier prioritaire y a-t-elle droit ?", reponse: ANCRES.titreDesResultats }
  ],
  illustre: [
    "Dans la fiche de la société, section « Aides liées au lieu d'implantation », la case « Activité implantée en zone franche urbaine (ZFU-TE) ou en quartier prioritaire (QPV) » est cochée : le régime et le taux de chaque année se déduisent de la date de création.",
    `Régime ZFU-TE : le bénéfice est exonéré d'impôt en totalité pendant ${ZFU_TE.moisExonerationTotale} mois, puis à ${ZFU_TE.partsExonereesEnsuite.map(part => pourcent(part)).join(", ")} par périodes de douze mois, dans la limite de ${euros(ZFU_TE.plafondAnnuel ?? 0)} par an. Sur 78 000 € de bénéfice, 50 000 € sont exonérés et 28 000 € imposés : la carte de la société le dit, avec le calendrier.`,
    "Mêmes chiffres que « SASU sans salaire, tout en dividendes », la zone en plus : l'économie d'impôt sur les sociétés se lit en chargeant l'une puis l'autre.",
    "Le comparateur applique l'exonération à chaque statut : en entreprise individuelle ou en micro-entreprise, le bénéfice exonéré sort de l'impôt sur le revenu, pas des cotisations sociales."
  ],
  conditions: [
    `Régime ZFU-TE : activité créée ou implantée dans la zone au plus tard en ${moisDesRegles(ZFU_TE.creationJusquA)}. Une activité créée ou installée dans un quartier prioritaire à partir de ${moisDesRegles(QPV.creationDepuis)} relève du régime QPV, sans plafond annuel, réservé aux activités commerciales, artisanales et aux professions de santé : le simulateur choisit le régime d'après la date de création, ou celle de l'installation dans la zone quand elle la suit (fiche de l'activité).`,
    `Conditions que le simulateur ne vérifie pas : ${ZFU_TE.conditionsNonVerifiees}.`,
    "L'adresse de l'activité se vérifie sur la carte officielle des quartiers prioritaires et des zones franches urbaines.",
    TAUX_REDUIT_IS
  ],
  pointsDAttention: [
    "L'exonération ne porte que sur l'impôt sur les bénéfices : les dividendes restent imposés chez l'associé, et les cotisations sociales ne changent pas.",
    "Seul le bénéfice réalisé dans la zone est exonéré : la part du chiffre d'affaires réalisée dans la zone se règle dans la fiche de la société (100 % ici).",
    `Ce que le calcul suppose, faute de texte officiel pour le confirmer : ${hypothesesDuRegime(ZFU_TE, "SASU").join(" ")}`,
    RESERVE_LEGALE
  ],
  sources: [SOURCES.zfuTe, SOURCES.qpv, SOURCES.carteDesZones, SOURCES.impotSocietes, SOURCES.dividendes],
  contenu: () => {
    // Les chiffres de « SASU sans salaire » : 78 000 € de bénéfice, dont 50 000 € exonérés ; 28 000 € imposés à 15 %, soit 4 200 € ; le reste en dividendes.
    const contenu = sasuDeConseil("Karim", "p-karim", "s-karim", 0, 73800, false)
    return { ...contenu, entities: contenu.entities.map(e => (e.type === "company" ? { ...e, dateDeCreation: CREATION_EN_ZONE, implantationEnZone: {} } : e)) }
  }
}

const eurlIS: MontageType = {
  id: "eurl-is-remuneration-gerant",
  titre: "EURL à l'IS avec rémunération du gérant",
  resume: "Nicolas, gérant associé unique d'une EURL à l'impôt sur les sociétés, se verse 2 500 € nets par mois et laisse le reste du bénéfice dans la société.",
  etiquettes: ["EURL", "Rémunération", "TNS"],
  questions: [
    { texte: "Combien coûtent les cotisations d'un gérant non salarié ?", reponse: ANCRES.titreDesResultats },
    { texte: "Pourquoi les dividendes d'EURL sont-ils peu distribués ?", reponse: ANCRES.titreDeLOptimisation },
    { texte: "EURL ou SASU pour la même activité ?", reponse: ANCRES.titreDuComparateur }
  ],
  illustre: [
    "Les cotisations du travailleur non salarié, calculées sur sa rémunération : en général moins lourdes que celles d'un président de SASU pour le même net.",
    `Les dividendes du gérant majoritaire supportent les cotisations sociales pour leur part au-delà de ${pourcent(REGLES.EURL.seuilDividendesPartDuCapital)} du capital social : avec ${euros(CAPITAL_DE_L_EURL)} de capital, seuls ${euros(CAPITAL_DE_L_EURL * REGLES.EURL.seuilDividendesPartDuCapital)} de dividendes y échappent.`,
    "Le bénéfice non distribué reste dans la société, après l'impôt sur les sociétés. Le comparateur, réglé au meilleur net avec 4 trimestres de retraite, distribue tout le bénéfice dans chaque statut : il ne compare donc pas exactement la situation saisie."
  ],
  conditions: [TAUX_REDUIT_IS, "Gérant associé unique : il relève du régime des travailleurs non salariés."],
  pointsDAttention: [
    "Le gérant cotise sur des assiettes minimales même sans rémunération.",
    "Le bénéfice laissé dans la société n'est pas un revenu du foyer tant qu'il n'est pas distribué.",
    RESERVE_LEGALE
  ],
  sources: [SOURCES.protectionDirigeant, SOURCES.impotSocietes, SOURCES.dividendes],
  contenu: () => ({
    entities: [personne("p-nicolas", "Nicolas"), societe("e-nicolas", "EURL de Nicolas", "EURL", CAPITAL_DE_L_EURL)],
    relationships: [relation("p-nicolas", "e-nicolas", "Gérant")],
    flux: [
      { entityId: "e-nicolas", type: "ca_services", amount: 7000, label: "Facturation" },
      { entityId: "e-nicolas", type: "deductible_expense", amount: 500, label: "Frais" },
      { entityId: "e-nicolas", type: "director_remuneration", amount: 2500, label: "Rémunération" },
      { entityId: "e-nicolas", type: "dividends_payment", amount: 500, label: "Dividendes", mois: 11 }
    ],
    comparateur: comparateurAuMeilleurNet("e-nicolas", true)
  })
}

const CHARGES_DE_THOMAS: ChargesDeLaSociete = { expertComptableMensuel: 150, cfe: 400, assurance: 360, banqueMensuelle: 20 }

const sasuEtConjointSalarieAilleurs: MontageType = {
  id: "sasu-et-conjoint-salarie-ailleurs",
  titre: "SASU avec un conjoint salarié ailleurs",
  resume: "Thomas préside une SASU qui facture 8 000 € par mois ; Nadia, son épouse, est salariée d'un autre employeur à 2 700 € nets par mois.",
  etiquettes: ["SASU", "Salarié", "Couple", "Marié"],
  questions: [
    { texte: "Combien reste-t-il au foyer, avec le salaire du conjoint ?", reponse: ANCRES.bilan },
    { texte: "Le salaire du conjoint change-t-il le meilleur partage entre rémunération et dividendes ?", reponse: ANCRES.titreDeLOptimisation },
    { texte: "Prélèvement forfaitaire ou barème pour les dividendes ?", reponse: ANCRES.titreDesResultats }
  ],
  illustre: [
    "Le salaire de Nadia et les revenus que Thomas tire de sa SASU sont imposés ensemble : un foyer fiscal marié, sur deux parts.",
    "Le salaire du conjoint relève le taux marginal du foyer : il pèse sur le choix entre rémunération et dividendes, et entre prélèvement forfaitaire et barème, que le simulateur fait pour le foyer entier.",
    "Le comparateur cherche le partage au meilleur net du foyer, avec 4 trimestres de retraite pour Thomas.",
    "Pour décrire votre propre foyer : ajoutez une personne, reliez-la à vous par « Marié(e) » ou « PACSé(e) », puis saisissez son salaire net dans la grille (le brut est facultatif)."
  ],
  conditions: [
    "Mariés ou pacsés : une déclaration commune pour le foyer, sauf option pour l'imposition distincte l'année du mariage ou du Pacs.",
    "Le conjoint est salarié d'un employeur sans lien avec la SASU : son salaire ne coûte rien à la société.",
    TAUX_REDUIT_IS
  ],
  pointsDAttention: [
    "Le salaire saisi est le net imposable, celui de la déclaration de revenus ; la déduction forfaitaire de 10 % pour frais professionnels s'applique, ou les frais réels saisis sur la fiche de Nadia.",
    "En union libre, chacun déclare seul : remplacez la relation « Marié(e) » par « En couple » pour voir deux foyers distincts.",
    hypothesesDeChargesDeLaSociete("la SASU de Thomas", CHARGES_DE_THOMAS),
    RESERVE_LEGALE
  ],
  sources: [SOURCES.anneeDuMariage, SOURCES.cotisationsSas, SOURCES.impotSocietes, SOURCES.dividendes, SOURCES.trimestres],
  contenu: () => ({
    entities: [personne("p-thomas", "Thomas"), personne("p-nadia", "Nadia", true), societe("s-thomas", "SASU de Thomas", "SASU", 1000)],
    relationships: [relation("p-thomas", "p-nadia", "Marié(e)"), ...exercant("p-thomas", "s-thomas", "SASU")],
    flux: [
      { entityId: "s-thomas", type: "ca_services", amount: 8000, label: "Facturation" },
      ...fluxDesChargesDeLaSociete("s-thomas", CHARGES_DE_THOMAS),
      { entityId: "s-thomas", type: "director_remuneration", amount: 2000, label: "Rémunération" },
      { entityId: "s-thomas", type: "dividends_payment", amount: 42000, label: "Dividendes", mois: 11 },
      { entityId: "p-nadia", type: "salary", amount: 2700, grossAmount: 3460, label: "Salaire" }
    ],
    comparateur: comparateurAuMeilleurNet("s-thomas", true)
  })
}

const microEtSasuDuConjoint: MontageType = {
  id: "micro-et-sasu-du-conjoint",
  titre: "Micro-entreprise et SASU du conjoint",
  resume: "Claire, en micro-entreprise BNC (2 500 € par mois), est mariée à Marc, président d'une SASU qui lui verse 2 000 € nets par mois et des dividendes.",
  etiquettes: ["Micro", "SASU", "Couple", "Marié"],
  questions: [
    { texte: "Combien reste-t-il au foyer, une fois tout payé ?", reponse: ANCRES.bilan },
    { texte: "Le versement libératoire vaut-il le coup avec les revenus du conjoint ?", reponse: ANCRES.titreDuComparateur },
    { texte: "Quelle activité gagnerait à changer de statut ?", reponse: ANCRES.titreDuComparateur }
  ],
  illustre: [
    "Un foyer fiscal unique pour deux activités : les revenus du couple marié sont imposés ensemble, sur deux parts.",
    "Le versement libératoire de Claire dépend du revenu fiscal de référence du foyer, et non du sien seul : le comparateur dit s'il serait avantageux.",
    "Chaque activité se compare séparément : choisissez l'activité dans le comparateur."
  ],
  conditions: [
    "Mariés ou pacsés : une déclaration commune pour le foyer.",
    plafondDuVersementLiberatoire(),
    PLAFOND_MICRO
  ],
  pointsDAttention: [
    "Si Claire travaille aussi pour la SASU de Marc, elle doit choisir un statut (associée ou salariée) : le statut de conjoint collaborateur n'existe pas en SAS.",
    hypothesesDeCharges("la micro-entreprise de Claire", CHARGES.claire),
    hypothesesDeChargesDeLaSociete("la SASU de Marc", CHARGES_DE_MARC),
    RESERVE_LEGALE
  ],
  sources: [SOURCES.anneeDuMariage, SOURCES.versementLiberatoire, SOURCES.cotisationsMicro, SOURCES.dividendes, SOURCES.conjoint],
  contenu: () => ({
    entities: [personne("p-claire", "Claire"), personne("p-marc", "Marc", true), microEntreprise("m-claire", "Micro-entreprise de Claire", { opteVFL: false, rfrN2: 52000 }), societe("s-marc", "SASU de Marc", "SASU", 1000)],
    relationships: [relation("p-claire", "p-marc", "Marié(e)"), relation("p-claire", "m-claire", "Titulaire"), ...exercant("p-marc", "s-marc", "SASU")],
    flux: [
      { entityId: "m-claire", type: "ca_micro_services_bnc", amount: 2500, label: "Prestations" },
      ...fluxDesCharges("m-claire", CHARGES.claire),
      { entityId: "s-marc", type: "ca_services", amount: 6000, label: "Facturation" },
      ...fluxDesChargesDeLaSociete("s-marc", CHARGES_DE_MARC),
      { entityId: "s-marc", type: "director_remuneration", amount: 2000, label: "Rémunération" },
      { entityId: "s-marc", type: "dividends_payment", amount: 23000, label: "Dividendes", mois: 11 }
    ],
    comparateur: { activiteComparee: "m-claire", reglagesParActivite: {} }
  })
}

const conjointSalarie: MontageType = {
  id: "conjoint-salarie-sasu",
  titre: "Conjoint salarié de la SASU",
  resume: "Paul préside une SASU qui facture 9 000 € par mois ; Julie, son épouse, y est salariée à 1 500 € nets par mois.",
  etiquettes: ["SASU", "Salarié", "Couple", "Marié"],
  questions: [
    { texte: "Que coûte à la société le salaire du conjoint ?", reponse: ANCRES.titreDesResultats },
    { texte: "Que gagne le foyer à salarier le conjoint plutôt qu'à verser des dividendes ?", reponse: ANCRES.bilan },
    { texte: "Quels droits ouvre ce salaire ?", reponse: ANCRES.titreDesResultats }
  ],
  illustre: [
    "La relation « Salarié » fait supporter à la SASU le coût employeur du salaire de Julie, réduction générale des cotisations patronales comprise.",
    "Le salaire réduit le bénéfice, donc l'impôt sur les sociétés et les dividendes de Paul ; le foyer, marié, est imposé sur l'ensemble.",
    "Contrairement au président, la salariée cotise à l'assurance chômage."
  ],
  conditions: [
    "Le conjoint salarié travaille réellement et régulièrement dans l'entreprise, avec un contrat de travail, sous l'autorité du dirigeant.",
    "Son salaire respecte le SMIC ou la convention collective, et correspond au travail fourni.",
    "Le statut de conjoint collaborateur n'est pas ouvert en SAS : restent les statuts de salarié ou d'associé."
  ],
  pointsDAttention: [
    "Un emploi fictif ou un salaire sans rapport avec le travail fourni peut être remis en cause.",
    "Le simulateur traite la salariée comme non cadre, sans prévoyance ni complémentaire santé d'entreprise.",
    RESERVE_LEGALE
  ],
  sources: [SOURCES.conjoint, SOURCES.cotisationsSas, SOURCES.impotSocietes, SOURCES.dividendes],
  contenu: () => ({
    entities: [personne("p-paul", "Paul"), personne("p-julie", "Julie", true), societe("s-paul", "SASU de Paul", "SASU", 1000)],
    relationships: [relation("p-paul", "p-julie", "Marié(e)"), ...exercant("p-paul", "s-paul", "SASU"), relation("p-julie", "s-paul", "Salarié")],
    flux: [
      { entityId: "s-paul", type: "ca_services", amount: 9000, label: "Facturation" },
      { entityId: "s-paul", type: "deductible_expense", amount: 500, label: "Frais" },
      { entityId: "s-paul", type: "director_remuneration", amount: 2000, label: "Rémunération" },
      { entityId: "p-julie", type: "salary", amount: 1500, label: "Salaire" },
      { entityId: "s-paul", type: "dividends_payment", amount: 30000, label: "Dividendes", mois: 11 }
    ]
  })
}

const unionLibre: MontageType = {
  id: "couple-union-libre",
  titre: "Couple en union libre, puis marié ou pacsé",
  resume: "Hugo, salarié à 3 500 € nets par mois, vit en union libre avec Emma, en micro-entreprise BNC à 1 000 € par mois : que changerait un mariage ou un Pacs ?",
  etiquettes: ["Micro", "Salarié", "Couple", "Union libre"],
  questions: [
    { texte: "Le mariage ou le Pacs réduirait-il notre impôt ?", reponse: ANCRES.comparaisonDuCouple },
    { texte: "Combien chacun paie-t-il aujourd'hui ?", reponse: ANCRES.titreDesResultats },
    { texte: "Le versement libératoire reste-t-il possible après un mariage ?", reponse: ANCRES.comparaisonDuCouple }
  ],
  illustre: [
    "En union libre, chacun déclare ses revenus seul : deux foyers fiscaux.",
    "Le comparateur calcule l'impôt du couple s'il était marié ou pacsé : avec des revenus très inégaux, l'imposition commune réduit souvent l'impôt total.",
    "Pour voir le foyer commun, remplacez la relation « En couple » par « Marié(e) » ou « PACSé(e) »."
  ],
  conditions: [
    "Mariés ou pacsés : une déclaration commune, sauf option pour l'imposition distincte l'année du mariage ou du Pacs seulement.",
    "Versement libératoire : le revenu fiscal de référence est celui du foyer ; après un mariage, il inclut les revenus du conjoint."
  ],
  pointsDAttention: [
    "Se marier ou se pacser a d'autres effets que fiscaux (patrimoine, succession, protection du conjoint) : l'impôt n'est qu'un critère.",
    "Le gain fiscal dépend de l'écart de revenus : il peut être nul quand les deux revenus sont proches.",
    hypothesesDeCharges("la micro-entreprise d'Emma", CHARGES.emma)
  ],
  sources: [SOURCES.concubins, SOURCES.anneeDuMariage, SOURCES.versementLiberatoire, SOURCES.abattementMicro],
  contenu: () => ({
    entities: [personne("p-hugo", "Hugo"), personne("p-emma", "Emma", true), microEntreprise("m-emma", "Micro-entreprise d'Emma", { opteVFL: false, rfrN2: 8000 })],
    relationships: [relation("p-hugo", "p-emma", "En couple"), relation("p-emma", "m-emma", "Titulaire")],
    flux: [
      { entityId: "p-hugo", type: "salary", amount: 3500, grossAmount: 4500, label: "Salaire" },
      { entityId: "m-emma", type: "ca_micro_services_bnc", amount: 1000, label: "Prestations" },
      ...fluxDesCharges("m-emma", CHARGES.emma)
    ]
  })
}

const salariePlusMicro: MontageType = {
  id: "salarie-et-micro",
  titre: "Salarié avec une micro-entreprise à côté",
  resume: "Lucas, salarié à 2 200 € nets par mois, réalise aussi 800 € de missions par mois en micro-entreprise BNC.",
  etiquettes: ["Micro", "Salarié", "Cumul"],
  questions: [
    { texte: "Combien me rapporte vraiment mon activité à côté ?", reponse: ANCRES.titreDesResultats },
    { texte: "Le versement libératoire est-il intéressant avec mon salaire ?", reponse: ANCRES.titreDuComparateur },
    { texte: "Quelles cotisations paie la micro-entreprise ?", reponse: ANCRES.titreDesResultats }
  ],
  illustre: [
    "Le salaire et le bénéfice de la micro-entreprise s'additionnent dans le même foyer fiscal : l'activité à côté est imposée au taux marginal du foyer.",
    "Les cotisations de la micro-entreprise restent dues en pourcentage du chiffre d'affaires, même avec un salaire qui couvre déjà la protection sociale.",
    COMPARATEUR_MICRO
  ],
  conditions: [
    "Le contrat de travail ne comporte pas de clause d'exclusivité, l'activité ne concurrence pas l'employeur et s'exerce hors du temps de travail.",
    plafondDuVersementLiberatoire(` (ici ${euros(25000)} saisis)`)
  ],
  pointsDAttention: [
    "Même sans clause, le salarié reste tenu à une obligation de loyauté envers son employeur.",
    "Le versement libératoire ne s'applique qu'à l'activité de la micro-entreprise ; le salaire reste imposé au barème.",
    hypothesesDeCharges("l'activité à côté", CHARGES.lucas)
  ],
  sources: [SOURCES.cumulSalarie, SOURCES.cotisationsMicro, SOURCES.versementLiberatoire, SOURCES.abattementMicro],
  contenu: () => ({
    entities: [personne("p-lucas", "Lucas"), microEntreprise("m-lucas", "Missions de Lucas", { opteVFL: false, rfrN2: 25000 })],
    relationships: [relation("p-lucas", "m-lucas", "Titulaire")],
    flux: [
      { entityId: "p-lucas", type: "salary", amount: 2200, grossAmount: 2820, label: "Salaire" },
      { entityId: "m-lucas", type: "ca_micro_services_bnc", amount: 800, label: "Missions" },
      ...fluxDesCharges("m-lucas", CHARGES.lucas)
    ]
  })
}

const microEtStudioLoue: MontageType = {
  id: "micro-et-studio-loue",
  titre: "Micro-entreprise et studio loué nu",
  resume: `Inès, graphiste célibataire, facture ${euros(CA_MENSUEL_D_INES)} par mois en micro-entreprise et loue nu un studio ${euros(STUDIO_D_INES.loyerMensuel)} par mois, au régime réel, l'année où elle y fait ${euros(STUDIO_D_INES.travaux)} de travaux.`,
  etiquettes: ["Micro", "BNC", "Bien loué", "Déficit foncier"],
  questions: [
    { texte: "Les travaux de mon appartement loué font-ils baisser l'impôt de mon activité ?", reponse: ANCRES.titreDesResultats },
    { texte: "Micro-foncier ou régime réel pour mes loyers ?", reponse: ANCRES.titreDesResultats },
    { texte: "Combien me reste-t-il, loyers compris ?", reponse: ANCRES.bilan }
  ],
  illustre: [
    "Le studio est un bien loué, relié à Inès par la relation « Propriétaire » : ses loyers, ses charges et les intérêts de son emprunt ont leur carte, et ce qu'il donne entre dans le foyer d'Inès.",
    `Au régime réel, les intérêts s'imputent d'abord sur les loyers, puis les charges et les travaux : il reste un déficit foncier de ${euros(-ANNEE_DU_STUDIO.resultat)}, retiré du revenu imposable du foyer (dans la limite de ${euros(FONCIERS.deficit.plafond)} par an), donc du bénéfice de la micro-entreprise. L'impôt baisse, et aucun prélèvement social n'est dû sur les loyers.`,
    `Sans l'option (décochez « Opter pour le régime réel » dans la fiche du studio), le micro-foncier imposerait ${pourcent(1 - FONCIERS.microFoncier.abattement)} des loyers, soit ${euros(ANNEE_DU_STUDIO.loyers * (1 - FONCIERS.microFoncier.abattement))}, sans compter les travaux ; la carte du studio dit alors ce que donnerait le réel.`
  ],
  conditions: [
    `Location nue (non meublée) d'un logement. Option pour le régime réel, irrévocable trois ans ; au-delà de ${euros(FONCIERS.microFoncier.seuil)} de loyers par an pour le foyer, le réel s'applique d'office.`,
    "Travaux d'entretien, de réparation ou d'amélioration, payés dans l'année : ceux de construction ou d'agrandissement ne se déduisent pas.",
    PLAFOND_MICRO
  ],
  pointsDAttention: [
    `Pour garder la déduction du déficit, le studio doit rester loué jusqu'au 31 décembre ${ANNEE_DES_MONTAGES + 3}.`,
    `Le versement libératoire est fermé à Inès : son revenu fiscal de référence ${ANNEE_DES_MONTAGES - 2} (${euros(RFR_D_INES)} saisis) dépasse ${euros(MICRO.versementLiberatoire.plafondRfrParPart)} pour une part. Avec lui, le bénéfice de la micro-entreprise ne serait plus au barème : le déficit foncier n'aurait plus de revenu à réduire cette année (il se reporterait sur le revenu global des six années suivantes, ce que le simulateur ne modélise pas).`,
    "Les intérêts de l'emprunt ne font pas de déficit sur le revenu global : ce qu'ils dépasseraient des loyers se reporterait sur les revenus fonciers des dix années suivantes. Le remboursement du capital n'est pas compté : la mensualité réelle est plus haute que les intérêts.",
    `Montants supposés du studio : charges de copropriété non récupérables de ${euros(STUDIO_D_INES.coproprieteMensuelle)} par mois, intérêts de ${euros(STUDIO_D_INES.interetsMensuels)} par mois, assurance du propriétaire non occupant de ${euros(STUDIO_D_INES.assurance)} en janvier, travaux de ${euros(STUDIO_D_INES.travaux)} en mars, taxe foncière de ${euros(STUDIO_D_INES.taxeFonciere)} en octobre.`,
    hypothesesDeCharges("l'activité", CHARGES.ines)
  ],
  sources: [SOURCES.revenusLocatifs, SOURCES.cotisationsMicro, SOURCES.abattementMicro, SOURCES.plafondsMicro],
  contenu: () => ({
    entities: [personne("p-ines", "Inès"), microEntreprise("m-ines", "Graphisme d'Inès", { opteVFL: false, rfrN2: RFR_D_INES }), bienLoue("b-ines", "Studio d'Inès", true)],
    relationships: [relation("p-ines", "m-ines", "Titulaire"), relation("p-ines", "b-ines", "Propriétaire")],
    flux: [
      { entityId: "m-ines", type: "ca_micro_services_bnc", amount: CA_MENSUEL_D_INES, label: "Prestations" },
      ...fluxDesCharges("m-ines", CHARGES.ines),
      { entityId: "b-ines", type: "loyers", amount: STUDIO_D_INES.loyerMensuel, label: "Loyer" },
      { entityId: "b-ines", type: "interets_emprunt", amount: STUDIO_D_INES.interetsMensuels, label: "Intérêts de l'emprunt" },
      { entityId: "b-ines", type: "charges_foncieres", amount: STUDIO_D_INES.coproprieteMensuelle, label: "Charges de copropriété", cle: "copropriete" },
      { entityId: "b-ines", type: "charges_foncieres", amount: STUDIO_D_INES.assurance, label: "Assurance du propriétaire", cle: "assurance", mois: 0 },
      { entityId: "b-ines", type: "charges_foncieres", amount: STUDIO_D_INES.travaux, label: "Travaux", cle: "travaux", mois: 2 },
      { entityId: "b-ines", type: "charges_foncieres", amount: STUDIO_D_INES.taxeFonciere, label: "Taxe foncière", cle: "taxe-fonciere", mois: 9 }
    ]
  })
}

const osteopatheMicro: MontageType = {
  id: "osteopathe-micro",
  titre: "Ostéopathe en micro-entreprise",
  resume: "Léa, ostéopathe célibataire, encaisse 3 100 € d'honoraires par mois en micro-entreprise, sans versement libératoire, et loue un cabinet partagé 400 € par mois.",
  etiquettes: ["Micro", "BNC", "Profession libérale", "CIPAV"],
  questions: [
    { texte: "Combien me reste-t-il après cotisations et impôt comme ostéopathe ?", reponse: ANCRES.bilan },
    { texte: "Pourquoi mes cotisations ne sont-elles pas celles des autres libéraux en micro-entreprise ?", reponse: ANCRES.titreDesResultats },
    { texte: "Le versement libératoire, ou le régime réel avec mon loyer, serait-il plus intéressant ?", reponse: ANCRES.titreDuComparateur }
  ],
  illustre: [
    `L'ostéopathe relève de la CIPAV : la profession choisie sur la fiche de l'activité fixe ses cotisations à ${pourcent(CIPAV.microEntreprise.cotisations)} du chiffre d'affaires en ${ANNEE_DES_MONTAGES}, au lieu de ${pourcent(MICRO.cotisations.servicesBnc)} pour une activité libérale non réglementée, plus ${pourcent(MICRO.formationProfessionnelle.servicesBnc)} de contribution à la formation professionnelle.`,
    `Sans versement libératoire, le bénéfice imposé au barème est le chiffre d'affaires après l'abattement forfaitaire de ${pourcent(MICRO.abattement.servicesBnc)} : le loyer et les autres charges réelles ne se déduisent pas.`,
    "Le comparateur place la micro-entreprise, avec et sans versement libératoire, face à l'entreprise individuelle au réel, où le loyer se déduit. Ses colonnes EURL et SASU portent un avertissement : l'ostéopathe exerce en principe en société d'exercice libéral, que le simulateur ne modélise pas."
  ],
  conditions: [
    "Usage légal du titre d'ostéopathe, profession affiliée à la CIPAV : c'est aussi lui qui exonère les soins de TVA.",
    PLAFOND_MICRO,
    plafondDuVersementLiberatoire(` (ici ${euros(22000)} saisis, pour une part)`)
  ],
  pointsDAttention: [
    `Les soins d'ostéopathie sont ${SOINS_EXONERES_DE_TVA} La franchise en base ne les concerne pas : au-delà de ${euros(REGLES.TVA.services.franchiseBase)} d'honoraires dans l'année (seuil de la franchise pour les prestations de services en ${ANNEE_DES_MONTAGES}), la micro-entreprise n'a toujours pas de TVA à facturer sur ses soins, et le simulateur ne signale aucun dépassement.`,
    "L'ostéopathe n'est pas conventionné avec l'Assurance maladie : aucune part de ses cotisations n'est prise en charge, contrairement à un auxiliaire médical conventionné.",
    `Loyer du cabinet partagé supposé de ${euros(LOYER_DU_CABINET_DE_LEA)} par mois, non déductible en micro-entreprise. ${hypothesesDeCharges("l'activité", CHARGES.lea)}`,
    "Choisir une autre profession, ou « Non réglementée », sur la fiche de l'activité change les cotisations : la profession compte autant que le statut."
  ],
  sources: [SOURCES.affiliesCipav, SOURCES.tauxMicroCipav, SOURCES.abattementMicro, SOURCES.versementLiberatoire, SOURCES.plafondsMicro, SOURCES.exonerationTvaSoins, SOURCES.exonerationTvaBofip, SOURCES.societesExerciceLiberal],
  contenu: () => ({
    entities: [personne("p-lea", "Léa"), { ...microEntreprise("m-lea", "Cabinet d'ostéopathie de Léa", { opteVFL: false, rfrN2: 22000 }), profession: "osteopathe" }],
    relationships: [relation("p-lea", "m-lea", "Titulaire")],
    flux: [
      { entityId: "m-lea", type: "ca_micro_services_bnc", amount: 3100, label: "Honoraires" },
      { entityId: "m-lea", type: "expense", amount: LOYER_DU_CABINET_DE_LEA, label: "Loyer du cabinet", cle: "loyer" },
      ...fluxDesCharges("m-lea", CHARGES.lea)
    ]
  })
}

const kinesitherapeuteEI: MontageType = {
  id: "kinesitherapeute-ei",
  titre: "Kinésithérapeute conventionné en entreprise individuelle",
  resume: "Julien, masseur-kinésithérapeute conventionné, célibataire, encaisse 6 500 € d'honoraires par mois en entreprise individuelle au réel et déduit le loyer, le matériel et les déplacements de son cabinet.",
  etiquettes: ["EI", "Réel", "Profession libérale", "CARPIMKO", "Santé"],
  questions: [
    { texte: "Combien me reste-t-il après les cotisations de la CARPIMKO et l'impôt ?", reponse: ANCRES.bilan },
    { texte: "Que prend en charge l'Assurance maladie sur mes cotisations ?", reponse: ANCRES.titreDesResultats },
    { texte: "Pourquoi pas la micro-entreprise, et une société serait-elle plus intéressante ?", reponse: ANCRES.titreDuComparateur }
  ],
  illustre: [
    "La micro-entreprise est fermée aux praticiens et auxiliaires médicaux : l'entreprise individuelle au réel est le statut le plus simple du kinésithérapeute, et ses charges réelles (loyer, matériel, comptable, déplacements au barème kilométrique) se déduisent de son bénéfice.",
    `Les cotisations, ligne par ligne sur la carte de l'activité : maladie, allocations familiales et CSG-CRDS à l'Urssaf, retraite de base des professions libérales, complémentaire de la CARPIMKO (${pourcent(CARPIMKO.retraiteComplementaire.taux)} du revenu), invalidité-décès forfaitaire de ${euros(CARPIMKO.invaliditeDeces.forfait)}, avantage social vieillesse (ASV) et contribution aux unions régionales des professionnels de santé (${pourcent(LIBERAUX.curps.taux)}).`,
    `Conventionné sur toutes ses recettes (part réglable sur la fiche de l'activité), il voit l'Assurance maladie prendre en charge sa cotisation maladie, sauf ${pourcent(CARPIMKO.priseEnChargeMaladie.resteALaChargeDuPraticien)} du revenu, et la plus grande part de l'ASV (${euros(CARPIMKO.asv.forfaitAssuranceMaladie)} de forfait sur ${euros(CARPIMKO.asv.forfaitAssuranceMaladie + CARPIMKO.asv.forfaitPraticien)}).`,
    "Le comparateur ne propose pas de micro-entreprise, en disant pourquoi, et ne désigne ni l'EURL ni la SASU classiques : le kinésithérapeute exerce en principe en société d'exercice libéral (SELARL, SELAS), dont la rémunération n'est pas encore modélisée. Leurs colonnes restent indicatives."
  ],
  conditions: [
    "Conventionnement avec l'Assurance maladie et respect des tarifs de la convention : la prise en charge ne porte que sur les recettes conventionnées, hors dépassements.",
    "Bénéfice non commercial au régime réel (déclaration contrôlée) : une comptabilité des recettes et des dépenses, et une déclaration de résultat chaque année.",
    "Exercice en nom propre : l'entreprise individuelle ne demande ni capital ni statuts."
  ],
  pointsDAttention: [
    `La CARPIMKO calcule la complémentaire et l'ASV sur le revenu de l'année précédente : cette situation ne porte que sur ${ANNEE_DES_MONTAGES}, elles y sont calculées sur le revenu ${ANNEE_DES_MONTAGES}, ce que la carte de l'activité signale. Ajoutez l'année ${ANNEE_DES_MONTAGES - 1} pour un calcul exact.`,
    "Les deux premières années d'activité, les cotisations se calculent sur une assiette forfaitaire que le simulateur ne modélise pas : la situation décrit un cabinet installé.",
    `Les soins des masseurs-kinésithérapeutes sont ${SOINS_EXONERES_DE_TVA}`,
    `${hypothesesDeChargesDeLaSociete("l'entreprise individuelle de Julien", CHARGES_DE_JULIEN.courantes)} S'y ajoutent un loyer de ${euros(CHARGES_DE_JULIEN.loyerMensuel)} et ${euros(CHARGES_DE_JULIEN.materielMensuel)} de petit matériel par mois, et ${CHARGES_DE_JULIEN.kmParAn.toLocaleString("fr-FR")} km de visites à domicile par an avec une voiture de 5 CV (barème kilométrique des revenus de ${ANNEE_DES_MONTAGES - 1}, repris tant que celui de ${ANNEE_DES_MONTAGES} n'est pas publié).`
  ],
  sources: [SOURCES.devenirPam, SOURCES.cotisationsAuxiliaire, SOURCES.cotisationsCarpimko, SOURCES.invaliditeCarpimko, SOURCES.societesExerciceLiberal, SOURCES.exonerationTvaSoins],
  contenu: () => ({
    entities: [
      personne("p-julien", "Julien"),
      { ...societe("ei-julien", "Cabinet de kinésithérapie de Julien", "EI", 0), profession: "masseur-kinesitherapeute", deplacementsProfessionnels: { kmParAn: CHARGES_DE_JULIEN.kmParAn, puissanceFiscale: "5", electrique: false } }
    ],
    relationships: [relation("p-julien", "ei-julien", "Titulaire")],
    flux: [
      { entityId: "ei-julien", type: "ca_services", amount: 6500, label: "Honoraires" },
      { entityId: "ei-julien", type: "deductible_expense", amount: CHARGES_DE_JULIEN.loyerMensuel, label: "Loyer du cabinet", cle: "loyer" },
      { entityId: "ei-julien", type: "deductible_expense", amount: CHARGES_DE_JULIEN.materielMensuel, label: "Petit matériel", cle: "materiel" },
      ...fluxDesChargesDeLaSociete("ei-julien", CHARGES_DE_JULIEN.courantes)
    ],
    comparateur: comparateurAuMeilleurNet("ei-julien", true)
  })
}

/**
 * Les montages types, dans l'ordre de la bibliothèque : du plus simple au plus composé, puis les dispositifs qui ne
 * concernent que peu de monde (zone franche urbaine, ADR 017).
 */
export const MONTAGES_TYPES: MontageType[] = [microSeule, osteopatheMicro, kinesitherapeuteEI, sasuSansSalaire, sasuAvecSalaire, eurlIS, salariePlusMicro, microEtStudioLoue, sasuEtConjointSalarieAilleurs, microEtSasuDuConjoint, conjointSalarie, unionLibre, sasuEnZoneFrancheUrbaine]
