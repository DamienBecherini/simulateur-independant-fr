// src/types.ts
import { z } from "zod"
import { ANNEE_COURANTE } from "./backend/regles/index.js"

// ===================================================================================
// == 1. DÉFINITION DES SCHÉMAS DE VALIDATION (LA SOURCE DE VÉRITÉ)
// ===================================================================================

/** Puissances fiscales d'une voiture que distingue le barème kilométrique : « 3 » pour 3 CV et moins, « 7 » pour 7 CV et plus. */
export const PUISSANCES_FISCALES = ["3", "4", "5", "6", "7"] as const
export type PuissanceFiscale = (typeof PUISSANCES_FISCALES)[number]

/**
 * Les caisses de libéraux réglementés que le simulateur calcule (voir l'ADR 015) : la seule liste, d'où se déduit le
 * type `CaisseLiberale`. Chaque particularité d'une caisse vit dans une table typée par caisse (calcul des cotisations,
 * micro-entreprise, couverture, textes) : ajouter une caisse ici sans ses règles ni ses entrées est une erreur de
 * compilation, jamais un calcul fait comme pour une autre caisse.
 */
export const CAISSES_LIBERALES = ["CIPAV", "CARPIMKO"] as const
export type CaisseLiberale = (typeof CAISSES_LIBERALES)[number]

/**
 * Les statuts juridiques d'une activité au réel (`Company.legalStatus`) : la seule liste, d'où se déduisent les types
 * `StatutJuridique`, `StatutSociete` et `StatutCompare`. La micro-entreprise n'en fait pas partie : c'est un autre type
 * d'acteur. Chaque particularité d'un statut vit dans une table typée par statut (calcul du moteur, protection sociale,
 * relations permises, libellés…) : ajouter un statut ici sans ses entrées est une erreur de compilation à chaque endroit
 * à compléter, jamais un calcul fait comme pour un autre statut (voir le guide du développeur, « Ajouter un statut »).
 */
export const STATUTS_JURIDIQUES = ["SASU", "EURL", "EI"] as const
export type StatutJuridique = (typeof STATUTS_JURIDIQUES)[number]

/**
 * Imposition du bénéfice de chaque statut au réel. « IS » : une société à l'impôt sur les sociétés, qui verse une
 * rémunération et des dividendes et garde des réserves ; « IR » : une entreprise individuelle, dont le bénéfice est le
 * revenu du titulaire. Décide de `StatutSociete` et de `estSocieteIS` : partout où seule compte cette distinction (flux
 * proposés, capital social, arbitrage rémunération / dividendes), un nouveau statut suit la ligne qu'on lui donne ici.
 */
export const IMPOSITION_DES_STATUTS = { SASU: "IS", EURL: "IS", EI: "IR" } as const satisfies Record<StatutJuridique, "IS" | "IR">

/** Sociétés à l'impôt sur les sociétés, où l'on arbitre entre rémunération et dividendes : déduit d'`IMPOSITION_DES_STATUTS`. */
export type StatutSociete = { [S in StatutJuridique]: (typeof IMPOSITION_DES_STATUTS)[S] extends "IS" ? S : never }[StatutJuridique]

/** Vrai pour une société à l'impôt sur les sociétés (SASU, EURL), d'après `IMPOSITION_DES_STATUTS`. */
export function estSocieteIS(statut: StatutCompare): statut is StatutSociete {
  return estStatutJuridique(statut) && IMPOSITION_DES_STATUTS[statut] === "IS"
}

/** Vrai pour un statut au réel de `STATUTS_JURIDIQUES` (faux pour la micro-entreprise, avec ou sans versement libératoire). */
export function estStatutJuridique(statut: string): statut is StatutJuridique {
  return (STATUTS_JURIDIQUES as readonly string[]).includes(statut)
}

/** Les sociétés à l'IS, dans l'ordre de `STATUTS_JURIDIQUES` (SASU, puis EURL). */
export const STATUTS_SOCIETE = STATUTS_JURIDIQUES.filter(estSocieteIS)

const AvatarSchema = z.object({
  type: z.enum(["initials", "icon"]),
  value: z.string(),
  color: z.string().startsWith("#").length(7)
})

/** La voiture d'un déplacement : sa puissance fiscale, qui choisit la ligne du barème kilométrique, et si elle est 100 % électrique (+ 20 %). */
const champsVehicule = {
  puissanceFiscale: z.enum(PUISSANCES_FISCALES).default("5"),
  electrique: z.boolean().default(false)
}

/**
 * Un trajet domicile-travail d'une personne vers l'un de ses lieux de travail (plusieurs employeurs, un salaire et une
 * rémunération de dirigeant…) : un aller-retour par jour travaillé sur ce lieu, avec une voiture personnelle.
 */
const TrajetSchema = z.object({
  /** Nom libre du lieu de travail ou de l'employeur, pour distinguer les trajets entre eux. */
  libelle: z.string().default(""),
  /** Distance d'un aller simple entre le domicile et le lieu de travail, en kilomètres. */
  kmParTrajet: z.number().min(0).default(0),
  joursTravailles: z.number().min(0).max(366).default(0),
  ...champsVehicule,
  /** Distance au-delà de 40 km par trajet justifiée (précarité de l'emploi, emploi du conjoint, santé…) : retenue entière. */
  distanceJustifiee: z.boolean().default(false)
})

const CHAMPS_D_UN_TRAJET = ["kmParTrajet", "joursTravailles", "puissanceFiscale", "electrique", "distanceJustifiee"]

/**
 * Frais réels enregistrés avant les trajets multiples : un seul trajet, à plat à côté des autres frais. Ils deviennent
 * une liste d'un trajet sans changer le numéro de format des fichiers, puisque chaque lecture passe par ce schéma.
 */
function versListeDeTrajets(valeur: unknown): unknown {
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur) || "trajets" in valeur) return valeur
  const ancien = valeur as Record<string, unknown>
  const trajet = Object.fromEntries(CHAMPS_D_UN_TRAJET.filter(champ => champ in ancien).map(champ => [champ, ancien[champ]]))
  return { autresFrais: ancien.autresFrais, trajets: [trajet] }
}

/**
 * Frais réels d'une personne sur ses revenus imposés comme des salaires (salaires, allocations chômage, rémunérations de
 * dirigeant) : trajets domicile-travail convertis au barème kilométrique, et autres frais réels. Facultatifs : sans eux,
 * seule la déduction forfaitaire de 10 % s'applique. L'option vaut pour tous ces revenus à la fois, quel que soit le
 * nombre d'employeurs : un trajet par lieu de travail. Communs à toutes les années de la session, comme les acteurs.
 */
const FraisReelsSchema = z.preprocess(
  versListeDeTrajets,
  z.object({
    trajets: z.array(TrajetSchema).default([]),
    /** Autres frais réels de l'année, en euros (repas, formation, double résidence…). */
    autresFrais: z.number().min(0).default(0)
  })
)

/**
 * Déplacements professionnels d'une activité avec une voiture personnelle, convertis au barème kilométrique : une charge
 * réelle de l'activité, déductible au réel, jamais en micro-entreprise. Facultatifs, communs à toutes les années.
 */
const DeplacementsProfessionnelsSchema = z.object({
  kmParAn: z.number().min(0).default(0),
  ...champsVehicule
})

/**
 * Mois de création d'une activité, « AAAA-MM » (début d'activité déclaré, ou immatriculation) : il borne l'ACRE,
 * l'exonération de CFE et le prorata des plafonds de la micro-entreprise. Facultatif : sans lui, ces dispositifs gardent
 * leur traitement d'une année entière. Une valeur mal formée est écartée seule, sans faire perdre l'activité.
 */
const DateDeCreationSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .optional()
  .catch(undefined)

/**
 * Profession libérale réglementée d'une activité BNC (micro-entreprise, entreprise individuelle au réel, gérant d'EURL) :
 * l'identifiant d'une profession des règles de l'année, dont la caisse et les particularités se déduisent (voir l'ADR 015).
 * Facultative : absente, l'activité est non réglementée et calculée comme avant. Une profession inconnue des règles est
 * écartée par le nettoyage, qui le signale ; une valeur qui n'est pas un texte est écartée seule.
 */
const ProfessionSchema = z.string().min(1).optional().catch(undefined)

/**
 * Part des recettes conventionnées, nettes de dépassements d'honoraires, d'une profession conventionnable (0 à 1) :
 * la prise en charge par l'Assurance maladie ne porte que sur elle. Absente : 1 (tout est conventionné). Une valeur hors
 * limites est écartée seule.
 */
const PartConventionneeSchema = z.number().min(0).max(1).optional().catch(undefined)

/**
 * Activité implantée en zone franche urbaine (ZFU-TE) ou en quartier prioritaire (QPV) : son bénéfice est exonéré
 * d'impôt, en tout ou partie, pendant ses premières années dans la zone (voir l'ADR 017). La présence du champ vaut la
 * case cochée ; le régime et le taux de l'année se déduisent du début d'activité dans la zone (la date de création, ou
 * `installation`), jamais enregistrés. Facultatif : absent, rien ne change. Une valeur mal formée est écartée seule, sans
 * faire perdre l'activité.
 */
const ImplantationEnZoneSchema = z
  .object({
    /** Part du chiffre d'affaires hors taxes réalisée dans la zone (0 à 1). Absente ou hors limites : 1. */
    partDuChiffreDAffaires: z.number().min(0).max(1).optional().catch(undefined),
    /**
     * Mois d'installation dans la zone, « AAAA-MM », quand l'activité s'y est installée après sa création (transfert,
     * déménagement : ADR 017, addendum du 2026-11-29). Absent : dès la création. Antérieur à la création, il est ignoré.
     */
    installation: DateDeCreationSchema
  })
  .optional()
  .catch(undefined)

export const PersonSchema = z.object({
  id: z.string(),
  type: z.literal("person"),
  name: z.string().min(1, "Le nom ne peut être vide").default("Nouvelle Personne"),
  fiscalParts: z.number().positive().default(1),
  fraisReels: FraisReelsSchema.optional(),
  /**
   * Plafond de déduction de ses versements d'épargne retraite pour une année, en euros : la ligne « Plafond pour les
   * cotisations versées en N » de son avis d'impôt (voir l'ADR 021). Facultatif : absent, le simulateur retient le
   * minimum légal. Les années suivantes, le plafond se calcule sur l'année d'avant. Une valeur invalide est écartée
   * seule, sans faire perdre la personne.
   */
  plafondEpargneRetraite: z.number().min(0).optional().catch(undefined),
  /**
   * Année pour laquelle vaut `plafondEpargneRetraite`, enregistrée avec lui à la saisie (la première année simulée de la
   * session à ce moment-là) : il ne glisse pas sur une autre année quand la session en gagne une avant la sienne.
   * Absente (fichier d'avant cet enregistrement), il vaut pour la première année simulée de la session.
   */
  anneeDuPlafondEpargneRetraite: z.number().int().optional().catch(undefined),
  /**
   * Déficits fonciers des années précédentes pas encore imputés (case 4BD de la déclaration), pour l'année simulée indiquée : la première de la
   * session à la saisie (ADR 024). Les années suivantes, le simulateur les reporte lui-même. Supposés nés l'année d'avant.
   */
  deficitsFonciers: z.object({ montant: z.number().min(0), annee: z.number().int() }).optional().catch(undefined),
  avatar: AvatarSchema,
  locked: z.boolean().default(false)
})

/**
 * Capital social d'une SASU ou d'une EURL quand l'utilisateur ne l'a pas saisi : société créée dans l'interface ou par
 * une IA, fichier d'avant le champ, activité convertie depuis une micro-entreprise ou une EI dans le comparateur. Ce
 * n'est pas une règle fiscale (la loi n'impose aucun minimum, 1 € suffit) mais un choix de modélisation : un montant
 * courant pour une petite société, qui fixe la part des dividendes d'EURL échappant aux cotisations (10 % du capital
 * en 2026) et le plafond de la réserve légale. L'utilisateur le remplace par le sien dans la fiche de la société.
 */
export const CAPITAL_SOCIAL_PAR_DEFAUT = 1000

export const CompanySchema = z.object({
  id: z.string(),
  type: z.literal("company"),
  name: z.string().min(1, "Le nom ne peut être vide").default("Nouvelle Société"),
  legalStatus: z.enum(STATUTS_JURIDIQUES),
  // Sert au calcul des dividendes d'EURL soumis aux cotisations sociales (part dépassant 10 % du capital).
  capitalSocial: z.number().min(0).default(CAPITAL_SOCIAL_PAR_DEFAUT),
  /**
   * Société à l'IS : réserves distribuables au 1er janvier de la première année de la session (bénéfices des années
   * d'avant gardés dans la société, réserve légale non comprise). Les années suivantes, le moteur les reporte lui-même
   * (voir l'ADR 014). Absent : aucune.
   */
  reservesInitiales: z.number().min(0).optional(),
  dateDeCreation: DateDeCreationSchema,
  implantationEnZone: ImplantationEnZoneSchema,
  profession: ProfessionSchema,
  partConventionnee: PartConventionneeSchema,
  deplacementsProfessionnels: DeplacementsProfessionnelsSchema.optional(),
  avatar: AvatarSchema,
  locked: z.boolean().default(false)
})

export const MicroEntrepriseSchema = z.object({
  id: z.string(),
  type: z.literal("micro-entreprise"),
  name: z.string().min(1, "Le nom ne peut être vide").default("Nouvelle Micro-Entreprise"),
  beneficieACRE: z.boolean().default(false),
  opteVFL: z.boolean().default(false),
  // Revenu fiscal de référence du foyer de l'année N-2 : il conditionne l'accès au versement libératoire.
  rfrN2: z.number().min(0).optional(),
  dateDeCreation: DateDeCreationSchema,
  /**
   * Chiffre d'affaires au-delà des plafonds du régime l'année qui précède la première année de la session : un nouveau
   * dépassement cette première année fait sortir du régime au 1er janvier suivant. Absent : non.
   */
  horsPlafondAnneePrecedente: z.boolean().optional(),
  implantationEnZone: ImplantationEnZoneSchema,
  profession: ProfessionSchema,
  partConventionnee: PartConventionneeSchema,
  deplacementsProfessionnels: DeplacementsProfessionnelsSchema.optional(),
  avatar: AvatarSchema,
  locked: z.boolean().default(false)
})

/** Effectif de la société de portage, dont dépendent plusieurs cotisations patronales (voir l'ADR 016). */
const EFFECTIFS_PORTAGE = ["moinsDe11", "de11a49", "50EtPlus"] as const
export type EffectifPortage = (typeof EFFECTIFS_PORTAGE)[number]

/** Contrat de travail du salarié porté : la réserve financière d'un CDI reste sur son compte d'activité (voir l'ADR 016). */
const CONTRATS_PORTAGE = ["CDI", "CDD"] as const

/** Un réglage de la société de portage : facultatif, et écarté seul s'il sort de ses bornes. */
const conditionBornee = (min: number, max: number) => z.number().min(min).max(max).optional().catch(undefined)

/**
 * Conditions de la société de portage (voir l'ADR 016) : ce qui varie d'une société à l'autre, au schéma fixe. Chaque
 * champ est facultatif : absent, il prend la valeur typique (`conditionsPortageParDefaut`, conditions-du-portage.ts).
 * Une valeur hors bornes est écartée seule ; un plancher supérieur au plafond fait écarter les deux. Le droit et la
 * convention de branche (indemnité d'apport d'affaires, réserve, minima, taux de cotisation) ne s'y trouvent jamais :
 * ils sont dans les règles de l'année.
 */
export const ConditionsPortageSchema = z
  .object({
    /** Frais de gestion, en part du chiffre d'affaires HT encaissé. */
    tauxFraisDeGestion: conditionBornee(0, 0.3),
    /** Frais de gestion minimaux d'un mois avec chiffre d'affaires, en euros. */
    plancherMensuel: conditionBornee(0, 5000),
    /** Frais de gestion maximaux d'un mois avec chiffre d'affaires, en euros. */
    plafondMensuel: conditionBornee(0, 50000),
    /** Frais fixes ajoutés aux frais de gestion de chaque mois avec chiffre d'affaires, en euros. */
    fraisFixesMensuels: conditionBornee(0, 2000),
    contrat: z.enum(CONTRATS_PORTAGE).optional().catch(undefined),
    effectif: z.enum(EFFECTIFS_PORTAGE).optional().catch(undefined),
    /** Versement mobilité de la commune de l'établissement, en part du brut (dû à partir de 11 salariés). */
    tauxVersementMobilite: conditionBornee(0, 0.032),
    /** La société reverse au salarié la réduction générale des cotisations patronales (dans son salaire). */
    reductionGeneraleReversee: z.boolean().optional().catch(undefined),
    /** Mutuelle : part du salarié, en euros par mois avec salaire, retenue sur son net. */
    mutuelleMensuelle: conditionBornee(0, 1000)
  })
  .transform(conditions => {
    const { plancherMensuel, plafondMensuel } = conditions
    if (plancherMensuel !== undefined && plafondMensuel !== undefined && plancherMensuel > plafondMensuel) return { ...conditions, plancherMensuel: undefined, plafondMensuel: undefined }
    return conditions
  })

/**
 * Activité en portage salarial (voir l'ADR 016) : une personne, reliée par « Titulaire » (le salarié porté), facture des
 * prestations de services par une société de portage, qui lui verse un salaire après ses frais de gestion. Ses flux :
 * le chiffre d'affaires de prestations (`ca_services`) et les frais professionnels remboursés (`deductible_expense`).
 */
const PortageSchema = z.object({
  id: z.string(),
  type: z.literal("portage"),
  name: z.string().min(1, "Le nom ne peut être vide").default("Nouvelle activité en portage"),
  conditions: ConditionsPortageSchema.optional().catch(undefined),
  avatar: AvatarSchema,
  locked: z.boolean().default(false)
})

/**
 * Bien loué nu (voir l'ADR 024) : un logement ou un local, relié à son ou ses propriétaires par « Propriétaire ». Ce
 * n'est pas une activité : ses loyers et ses charges font un revenu foncier, imposé dans le foyer de chaque propriétaire,
 * au micro-foncier ou au réel. Ses flux : `loyers`, `charges_foncieres`, `interets_emprunt`, `travaux_energetiques`.
 */
const BienLoueSchema = z.object({
  id: z.string(),
  type: z.literal("bien-loue"),
  name: z.string().min(1, "Le nom ne peut être vide").default("Nouveau bien loué"),
  /**
   * Option pour le régime réel, cochée dans la fiche du bien : elle vaut pour tous les biens loués nus du foyer de son
   * propriétaire, et engage trois ans. Absente : micro-foncier tant que les loyers du foyer ne dépassent pas le seuil.
   */
  optionReel: z.boolean().optional().catch(undefined),
  avatar: AvatarSchema,
  locked: z.boolean().default(false)
})

export const EntitySchema = z.union([PersonSchema, CompanySchema, MicroEntrepriseSchema, PortageSchema, BienLoueSchema])

export const RelationshipSchema = z.object({
  id: z.string(),
  fromId: z.string(),
  toId: z.string(),
  // « En couple » (union libre) est informatif : chaque concubin reste un foyer fiscal distinct.
  // « Salarié » va de la personne vers l'activité qui l'emploie : celle-ci supporte le coût employeur de ses salaires.
  // « Propriétaire » va de la personne vers le bien loué qu'elle possède, seule ou avec d'autres (ADR 024).
  type: z.enum(["Marié(e)", "PACSé(e)", "En couple", "Enfant", "Président", "Gérant", "Associé", "Titulaire", "Salarié", "Propriétaire"])
})

export const FinancialFlowSchema = z.object({
  id: z.string(),
  label: z.string(),
  amount: z.number().default(0),
  // Salaire brut, facultatif et propre aux flux de type « salary » : `amount` reste le net,
  // et l'écart entre les deux compte comme cotisations salariales.
  grossAmount: z.number().min(0).optional(),
  entityId: z.string(),
  type: z.enum([
    // Person
    "are",
    "salary",
    "other_taxable_income",
    // Pensions, au montant net imposable, avec leur abattement de 10 % (ADR 023) : de retraite, et les autres
    // (invalidité, pension alimentaire reçue), séparées parce que le plafond pourrait un jour ne viser que la retraite.
    "pension_retraite",
    "autre_pension",
    // Versement sur un plan d'épargne retraite (PER) : une sortie d'argent, déductible du revenu imposable (ADR 021).
    "versement_per",
    // Company
    "ca_services",
    "ca_vente",
    "deductible_expense",
    "director_remuneration",
    "dividends_payment",
    // Bien loué nu (ADR 024) : loyers charges non comprises, charges déductibles au réel, intérêts d'emprunt (imputés
    // d'abord sur les loyers), travaux de rénovation énergétique (qui majorent le plafond du déficit).
    "loyers",
    "charges_foncieres",
    "interets_emprunt",
    "travaux_energetiques",
    // Micro-entreprise
    "ca_micro_services_bic",
    "ca_micro_services_bnc",
    "ca_micro_vente",
    // Types temporaires pour la grille de test
    "income",
    "expense"
  ])
})

export const MonthlyGridDataSchema = z
  .array(
    z.object({
      month: z.number().int().min(0).max(11),
      flows: z.array(FinancialFlowSchema)
    })
  )
  .length(12, "La grille mensuelle doit contenir exactement 12 mois")

/**
 * Année d'une nouvelle session : l'année en cours du simulateur, c'est-à-dire la plus récente dont un fichier de
 * règles existe (src/backend/regles/index.ts). Elle n'est écrite nulle part ailleurs : elle avance avec les fichiers.
 */
export const ANNEE_PAR_DEFAUT = ANNEE_COURANTE

/** Douze mois sans flux. */
export function grilleVide(): z.infer<typeof MonthlyGridDataSchema> {
  return Array.from({ length: 12 }, (_, month) => ({ month, flows: [] }))
}

/** Une année simulée : son numéro et sa grille mensuelle. Les acteurs et les relations sont ceux de la session. */
const AnneeSimuleeSchema = z.object({
  annee: z.number().int().min(1900).max(2200),
  monthlyData: MonthlyGridDataSchema
})

/** Modes de partage du bénéfice d'une société à l'IS dans le comparateur (voir `ModeRepartition`). */
export const MODES_REPARTITION = ["meilleurNet", "dividendes", "remuneration", "personnalisee", "grille"] as const

/**
 * Versements d'épargne retraite du dirigeant de l'activité comparée, dans chaque colonne du comparateur (ADR 021,
 * livraison 3) : ceux de la simulation, aucun, ou le maximum que son statut permet de déduire.
 */
export const EPARGNE_RETRAITE_DU_COMPARATEUR = ["simulation", "aucun", "maximum"] as const
export type EpargneRetraiteDuComparateur = (typeof EPARGNE_RETRAITE_DU_COMPARATEUR)[number]

export const RepartitionBeneficeSchema = z.object({
  mode: z.enum(MODES_REPARTITION),
  /** Répartition personnalisée : part du bénéfice distribuable versée en dividendes (0 à 1), le reste étant conservé. */
  partDistribuee: z.number().min(0).max(1),
  /** Au meilleur net : ne retenir que les rémunérations qui valident 4 trimestres de retraite. Absent : non. */
  avecRetraite: z.boolean().optional(),
  /**
   * Au meilleur net, le choix des 4 trimestres d'une colonne de société quand il lui est propre (« SASU avec 4
   * trimestres, EURL au meilleur net ») ; sans choix pour un statut, `avecRetraite` vaut pour lui.
   */
  retraiteEn: z.partialRecord(z.enum(STATUTS_SOCIETE), z.boolean()).optional()
})

/** Postes de frais de fonctionnement d'une activité, hors cotisations et impôts. */
export const POSTES_FRAIS = ["expertComptable", "banque", "logiciel", "assurance", "cfe"] as const
/**
 * Statuts pour lesquels on saisit des frais : la micro-entreprise a les mêmes, avec ou sans versement libératoire.
 * Liste écrite à part de `STATUTS_JURIDIQUES` : chaque statut y est une clé obligatoire des fichiers enregistrés. Un
 * nouveau statut s'y ajoute (avec ses frais par défaut) ou reprend les frais d'un autre ; `FRAIS_DES_COLONNES`
 * (frais-de-fonctionnement.ts) oblige à choisir.
 */
export const STATUTS_FRAIS = ["SASU", "EURL", "EI", "micro"] as const

const FraisDUnStatutSchema = z.object(Object.fromEntries(POSTES_FRAIS.map(poste => [poste, z.number().min(0)])) as Record<(typeof POSTES_FRAIS)[number], z.ZodNumber>)

/** Frais de fonctionnement annuels par statut, en euros. */
export const FraisFonctionnementSchema = z.object(Object.fromEntries(STATUTS_FRAIS.map(statut => [statut, FraisDUnStatutSchema])) as Record<(typeof STATUTS_FRAIS)[number], typeof FraisDUnStatutSchema>)

/**
 * Réglages du comparateur choisis par l'utilisateur pour une activité (voir l'ADR 009). Chaque champ est facultatif :
 * absent, le comparateur propose sa valeur par défaut, tirée de la grille de l'année affichée.
 */
export const ReglagesComparateurSchema = z.object({
  repartition: RepartitionBeneficeSchema.optional(),
  /** Rémunération nette annuelle saisie, par année (« 2026 ») : une autre année repart de sa grille. */
  remunerationParAnnee: z.record(z.string().regex(/^\d{4}$/), z.number().min(0)).optional(),
  /** Part BNC des prestations quand l'activité devient une micro-entreprise (0 à 1). */
  partBncPrestations: z.number().min(0).max(1).optional(),
  fraisFonctionnement: FraisFonctionnementSchema.optional(),
  /** Statut de société étudié dans « Rémunération ou dividendes ? » et la barre de partage du bénéfice. */
  statutEtudie: z.enum(STATUTS_SOCIETE).optional(),
  /** « Sur toutes les années » : part du bénéfice distribuable gardée chaque année, puis distribuée la dernière (0 à 1). */
  partMiseEnReserve: z.number().min(0).max(1).optional(),
  /** Versements d'épargne retraite du dirigeant dans les colonnes ; absent : ceux de la simulation. */
  epargneRetraite: z.enum(EPARGNE_RETRAITE_DU_COMPARATEUR).optional(),
  /**
   * Conditions de la société de portage de la colonne « Portage salarial » (voir l'ADR 016) : seules celles que
   * l'utilisateur a changées ; les autres prennent leur valeur typique. Valables pour toutes les années.
   */
  portage: ConditionsPortageSchema.optional()
})

/** Comparateur de statuts : l'activité comparée et les réglages choisis pour chaque activité, par identifiant. */
const ComparateurSchema = z.object({
  activiteComparee: z.string().optional(),
  reglagesParActivite: z.record(z.string(), ReglagesComparateurSchema).default({})
})

export const SessionStateSchema = z.object({
  /**
   * Version de l'application qui a écrit le fichier (session en cours, export) ou enregistré la sauvegarde nommée.
   * Une information, jamais une condition de lecture : c'est `formatVersion` qui décide des conversions.
   */
  appVersion: z.string().optional(),
  name: z.string().default("Nouvelle Simulation"),
  // Acteurs et relations communs à toutes les années de la session (voir l'ADR 008).
  entities: z.array(EntitySchema).default([]),
  relationships: z.array(RelationshipSchema).default([]),
  // Les années, de la plus ancienne à la plus récente, sans doublon (le nettoyage les trie) ; au moins une.
  annees: z.array(AnneeSimuleeSchema).min(1, "Une session contient au moins une année").default(() => [{ annee: ANNEE_PAR_DEFAUT, monthlyData: grilleVide() }]),
  // Facultatif : une session d'avant cet ajout se lit telle quelle, sans changer de format (voir l'ADR 009).
  comparateur: ComparateurSchema.optional()
})

export const SaveSlotSchema = SessionStateSchema.extend({
  id: z.string(),
  lastModified: z.number()
})

/** Affichage de la page choisi par l'utilisateur pendant la bêta : « Trois vues » (par défaut), « Résumé » ou l'affichage d'origine. */
const AffichageSchema = z.enum(["resume", "classique", "vues"])

/** Longueur maximale de l'identifiant d'une section repliable mémorisée. */
export const LONGUEUR_MAXIMALE_ID_SECTION = 200

/**
 * Préférences de l'utilisateur, propres à son poste (ou à son navigateur pour la démo web) : elles ne voyagent pas avec
 * les fichiers de simulation. Chaque champ invalide est écarté seul (`catch`), sans faire perdre les autres préférences.
 */
export const UserPreferencesSchema = z.object({
  slotOrder: z.array(z.string()).default([]).catch([]),
  // La clé (type de flux) est une string, la valeur (couleur) est une string
  flowTypeColors: z.record(z.string(), z.string()).optional().catch(undefined),
  // Une valeur inconnue (affichage retiré, comme « panneaux ») est ignorée sans invalider les autres préférences.
  affichage: AffichageSchema.optional().catch(undefined),
  /**
   * Sauvegarde nommée chargée : « Sauvegarder » la met à jour, même après un redémarrage. C'est un état du poste, pas
   * une donnée de la simulation : un fichier exporté ou partagé ne doit pas désigner une sauvegarde d'un autre poste.
   */
  loadedSlotId: z.string().optional().catch(undefined),
  /** Zoom de l'interface demandé (1 = 100 %), entre le zoom minimal et le zoom maximal de src/lib/zoom.ts. */
  zoom: z.number().min(0.5).max(2).optional().catch(undefined),
  /** Sections repliables ouvertes (vrai) ou fermées (faux) par l'utilisateur, par identifiant de section. */
  sectionsOuvertes: z.record(z.string().max(LONGUEUR_MAXIMALE_ID_SECTION), z.boolean()).optional().catch(undefined),
  /** Encart « Que voulez-vous savoir ? » fermé par l'utilisateur : il ne revient plus, même sur une simulation vide. */
  questionsFermees: z.boolean().optional().catch(undefined),
  /** Une case de la grille touchée sur un écran tactile : l'aide « Touchez une case pour saisir un montant. » ne revient plus. */
  grilleTouchee: z.boolean().optional().catch(undefined),
  /**
   * L'utilisateur laisse l'IA modifier directement la simulation : ses propositions valides et à jour s'appliquent dès
   * leur arrivée, sans relecture (voir l'ADR 011, addendum du 2026-10-14). Désactivé par défaut ; seule la case de la
   * fenêtre de relecture l'active. Le serveur MCP le lit, sans jamais l'écrire, pour le dire au modèle.
   */
  iaModifieDirectement: z.boolean().optional().catch(undefined),
  /** « Donner mon avis » retiré de la barre d'outils par l'utilisateur ; la fenêtre reste accessible depuis les paramètres. */
  boutonDAvisMasque: z.boolean().optional().catch(undefined)
})

// ===================================================================================
// == 2. DÉDUCTION DES TYPES TYPESCRIPT (PLUS DE MAINTENANCE MANUELLE)
// ===================================================================================

export type Avatar = z.infer<typeof AvatarSchema>
export type Trajet = z.infer<typeof TrajetSchema>
export type FraisReels = z.infer<typeof FraisReelsSchema>
export type DeplacementsProfessionnels = z.infer<typeof DeplacementsProfessionnelsSchema>
export type Person = z.infer<typeof PersonSchema>
export type Company = z.infer<typeof CompanySchema>
export type MicroEntreprise = z.infer<typeof MicroEntrepriseSchema>
export type ConditionsPortage = z.infer<typeof ConditionsPortageSchema>
export type Portage = z.infer<typeof PortageSchema>
export type BienLoue = z.infer<typeof BienLoueSchema>
export type Entity = z.infer<typeof EntitySchema>
export type Relationship = z.infer<typeof RelationshipSchema>
export type FinancialFlow = z.infer<typeof FinancialFlowSchema>
export type MonthlyGridData = z.infer<typeof MonthlyGridDataSchema>
export type AnneeSimulee = z.infer<typeof AnneeSimuleeSchema>
export type RepartitionBenefice = z.infer<typeof RepartitionBeneficeSchema>
export type PosteFrais = (typeof POSTES_FRAIS)[number]
export type StatutFrais = (typeof STATUTS_FRAIS)[number]
export type FraisFonctionnement = z.infer<typeof FraisFonctionnementSchema>
export type ReglagesComparateur = z.infer<typeof ReglagesComparateurSchema>
export type Comparateur = z.infer<typeof ComparateurSchema>
export type SessionState = z.infer<typeof SessionStateSchema>
export type SaveSlot = z.infer<typeof SaveSlotSchema>
export type UserPreferences = z.infer<typeof UserPreferencesSchema>
export type Affichage = z.infer<typeof AffichageSchema>

/**
 * Vrai pour une activité qu'on crée et qu'on exploite soi-même : société, entreprise individuelle ou micro-entreprise.
 * Elles seules ont une date de création, une profession réglementée et des déplacements professionnels ; faux pour
 * une personne et pour une activité en portage salarial, dont l'employeur est la société de portage.
 */
export function estEntrepriseOuMicro(entity: Entity): entity is Company | MicroEntreprise {
  return entity.type === "company" || entity.type === "micro-entreprise"
}

// ===================================================================================
// == 3. TYPES NON LIÉS À LA VALIDATION (API, ÉTATS VOLATILES, ETC.)
// ===================================================================================

/** Ce que le moteur calcule pour une année : les acteurs et les relations de la session, la grille de l'année. */
export interface DonneesDeLAnnee {
  entities: Entity[]
  relationships: Relationship[]
  monthlyData: MonthlyGridData
}

/** Une année de la session vue comme une simulation d'un an, avec le nom de la session (exports, comparateur). */
export interface SimulationAnnuelle extends DonneesDeLAnnee {
  name: string
  annee: number
}

/** Résultat annuel d'une activité (société, entreprise individuelle ou micro-entreprise), avant impôt sur le revenu. */
export interface ActivityResult {
  entityId: string
  name: string
  type: Exclude<Entity["type"], "person">
  /** Statut affiché : « SASU », « EURL », « EI au réel » ou « Micro-entreprise ». */
  statut: string
  chiffreAffaires: number
  /** Charges déductibles (société, EI) ou dépenses non déductibles (micro-entreprise). */
  charges: number
  cotisationsSociales: number
  impotSocietes: number
  /** Ce que l'activité verse aux personnes sur l'année, avant impôt sur le revenu. */
  revenuVerse: number
  /** Bénéfice après IS laissé dans la société (toujours nul hors société à l'IS). */
  resultatConserve: number
  /** Personnes qui reçoivent les revenus de l'activité : dirigeant et associés d'une société, titulaire d'une entreprise individuelle. */
  beneficiaireIds: string[]
  /** Micro-entreprise seulement : accès au versement libératoire selon le revenu fiscal de référence du foyer. */
  versementLiberatoire?: VersementLiberatoireInfo
  /** Micro-entreprise seulement : contribution à la formation professionnelle, comprise dans les cotisations sociales. */
  formationProfessionnelle?: number
  /** EURL et entreprise individuelle au réel : détail des cotisations du travailleur non salarié. */
  cotisationsTNS?: DetailCotisationsTNS
  /** SASU : détail des cotisations du président, assimilé salarié, sur sa rémunération. */
  cotisationsPresident?: DetailCotisationsSalarie
  /** Salariés de l'activité (relation « Salarié ») : leurs salaires bruts sont dans les charges, les cotisations patronales dans les cotisations sociales. */
  salaries?: SalarieDeLActivite[]
  /**
   * Déplacements professionnels au barème kilométrique, compris dans les charges : déductibles en société et en
   * entreprise individuelle, simple dépense en micro-entreprise.
   */
  fraisDeDeplacement?: { kilometres: number; montant: number; deductible: boolean }
  /** Société à l'IS : partage de son bénéfice, montants non arrondis. */
  partage?: PartageDuBenefice
  /** Société à l'IS : ses réserves, du 1er janvier au 31 décembre, montants non arrondis. */
  reserves?: ReservesDeLaSociete
  /**
   * Société à l'IS : la plus haute rémunération nette que le dirigeant peut recevoir sans déficit sur l'année, à 100 €
   * près (0 quand l'activité est déjà déficitaire sans rémunération). Les réserves ne comptent pas (voir l'ADR 019).
   * Calculée pour les résultats de l'année, où la fenêtre de saisie l'affiche ; absente des colonnes du comparateur.
   */
  limiteDeRemuneration?: number
  /** Micro-entreprise passée au régime réel (deux années de suite au-delà des plafonds) : simulée en EI au réel. */
  sortieDuRegimeMicro?: SortieDuRegimeMicro
  /** Activité en portage salarial : le calcul pas à pas, du chiffre d'affaires au net (voir l'ADR 016). */
  portage?: DetailPortage
  /** Micro-entreprise à l'ACRE dont la date de création est connue : l'aide de l'année, mois par mois. */
  acre?: ACREDeLAnnee
  /** Dispositifs limités dans le temps qui jouent cette année (sortie du régime micro, ACRE, plafonds au prorata, exonération de zone, année de création). */
  dispositifs?: string[]
  /**
   * L'année de création de l'activité, quand elle ne compte pas douze mois : son mois de création (« AAAA-MM ») et ses
   * mois d'activité (voir l'ADR 020). Absente une année entière. Au réel, les limites réduites que le détail de la carte
   * rappelle : le plafond de la sécurité sociale des cotisations (absent pour un président dont le plafond est aussi
   * partagé entre plusieurs mandats, que la carte dit à part), et la limite du taux réduit d'impôt sur les sociétés.
   */
  anneeDeCreation?: { creation: string; mois: number; plafondSecuriteSociale?: number; plafondTauxReduitIS?: number }
  /** Activité déclarée implantée en zone (ZFU-TE, QPV) : son exonération d'impôt sur les bénéfices cette année (voir l'ADR 017). */
  exonerationDeZone?: ExonerationDeZoneDeLActivite
  /** Profession libérale réglementée de l'activité (voir l'ADR 015). */
  profession?: ProfessionDeLActivite
  /**
   * Entreprise individuelle au réel et EURL : la part des versements d'épargne retraite de son titulaire ou de son
   * gérant déduite du bénéfice ou de la rémunération (article 154 bis du CGI, voir l'ADR 021). Absente quand rien ne
   * dépasse les plafonds du revenu global. Les cotisations sociales n'en dépendent pas.
   */
  epargneRetraite?: DeductionDuRevenuProfessionnel
  warnings: string[]
}

/**
 * Versements d'épargne retraite d'une personne déduits du bénéfice de son entreprise individuelle au réel ou de sa
 * rémunération de gérant d'EURL (article 154 bis du CGI, voir l'ADR 021) : ce qui dépasse ses plafonds du revenu global,
 * dans la limite de l'année. Montants à l'euro.
 */
export interface DeductionDuRevenuProfessionnel {
  /** L'activité dont le bénéfice ou la rémunération est diminué. */
  activiteId: string
  personId: string
  cadre: "benefice" | "remuneration"
  /** Montant déduit. */
  montant: number
  /** Limite de la déduction pour l'année. */
  limite: number
  /** Ce qui fixe cette limite : une part du revenu ci-dessous, ou son minimum légal, une part du plafond de la sécurité sociale. */
  baseDeLaLimite: "revenu" | "minimum"
  /**
   * Revenu sur lequel la limite est calculée : le bénéfice imposable avant versement, ou la rémunération imposable du
   * gérant après la déduction pour frais professionnels, avant versement (hypothèse 2 de l'ADR 021).
   */
  revenuDeLaLimite: number
  /** Bénéfice imposable, ou rémunération imposable avant la déduction pour frais, dont le versement se déduit. */
  revenuAvantDeduction: number
  /** Plafond de la sécurité sociale retenu pour la limite : celui de la période d'activité, réduit l'année de création (ADR 020). */
  plafondSecuriteSociale: number
}

/**
 * Ce qu'une société à l'IS garde d'une année sur l'autre (voir l'ADR 014) : ses réserves distribuables (bénéfices
 * gardés ; négatives, des pertes à combler), sa réserve légale et son déficit reportable sur l'impôt sur les sociétés.
 */
export interface EtatDeLaSociete {
  reserves: number
  reserveLegale: number
  deficitReportable: number
}

/** Les réserves d'une société à l'IS sur une année, du 1er janvier au 31 décembre. */
export interface ReservesDeLaSociete {
  /** Au 1er janvier. */
  auDebut: EtatDeLaSociete
  /** Au 31 décembre : ce que l'année suivante reçoit. */
  aLaFin: EtatDeLaSociete
  /** Déficit des années précédentes déduit du bénéfice imposable à l'IS de l'année. */
  deficitImpute: number
  /** Part du bénéfice de l'année affectée à la réserve légale. */
  dotationReserveLegale: number
  /** Bénéfice distribuable de l'année : bénéfice après IS, moins la dotation à la réserve légale et les pertes antérieures. */
  beneficeDistribuableDeLAnnee: number
  /** Tout ce que la société peut distribuer dans l'année : son bénéfice distribuable et ses réserves. */
  distribuable: number
  /** Part des dividendes de l'année prise sur les réserves des années précédentes. */
  dividendesPrisSurLesReserves: number
}

/** Sortie du régime micro : au 1er janvier de `depuis`, après deux années de suite au-delà des plafonds. */
export interface SortieDuRegimeMicro {
  depuis: number
  depassements: [number, number]
}

/** ACRE d'une micro-entreprise sur une année : la réduction, sa période (« AAAA-MM ») et les mois de l'année couverts. */
/**
 * Exonération d'impôt sur les bénéfices d'une activité implantée en zone, pour une année (voir l'ADR 017). Présente dès
 * que la case de la fiche est cochée et que l'activité existe cette année-là, même quand rien n'est exonéré : la raison
 * est alors dans `sansExoneration`.
 */
export interface ExonerationDeZoneDeLActivite {
  /** Identifiant et sigle du régime des règles de l'année (« zfuTe », « ZFU-TE ») ; absents quand aucun régime ne s'applique. */
  regime?: string
  nom?: string
  /** Part du bénéfice de l'année exonérée (0 à 1), d'après les mois écoulés depuis la création. */
  partExoneree: number
  /** Part du chiffre d'affaires réalisée dans la zone (0 à 1). */
  partDansLaZone: number
  /** Bénéfice exonéré d'impôt cette année, arrondi à l'euro. */
  beneficeExonere: number
  /** Bénéfice exonéré maximal de l'année, pour un régime plafonné. */
  plafond?: number
  plafondAtteint: boolean
  /** Dernier mois exonéré en totalité, et dernier mois exonéré en partie, « AAAA-MM ». */
  finExonerationTotale?: string
  fin?: string
  /** Pourquoi rien n'est exonéré, le cas échéant. */
  sansExoneration?: "sansDateDeCreation" | "sansRegime" | "terminee" | "versementLiberatoire"
  /**
   * Ce que le calcul suppose sans texte officiel pour le confirmer (règles de l'année) : à montrer à l'utilisateur. Seules
   * figurent les hypothèses qui concernent le statut de l'activité.
   */
  hypotheses: string[]
  /**
   * Exonération appliquée : les conditions du régime, que le simulateur ne vérifie pas. `avertissement` figure tel quel
   * parmi les avertissements de l'activité ; sa carte n'en montre que `resume` et déplie le reste, avec le texte officiel.
   */
  conditionsNonVerifiees?: { resume: string; avertissement: string; source: string }
}

interface ACREDeLAnnee {
  /** Part des cotisations retirée : 0,5 ou 0,25 selon la date de création. */
  reduction: number
  debut: string
  fin: string
  /** Mois de l'année couverts par l'aide (0 pour janvier). */
  mois: number[]
  /** Cotisations économisées sur l'année. */
  economie: number
}

/** Les cotisations du régime général, une par ligne du détail : celles du barème, puis la CSG et la CRDS. */
export type CotisationSalarie =
  | "maladie"
  | "vieillessePlafonnee"
  | "vieillesseDeplafonnee"
  | "allocationsFamiliales"
  | "accidentsDuTravail"
  | "contributionSolidariteAutonomie"
  | "fnal"
  | "retraiteComplementaire"
  | "contributionEquilibreGeneral"
  | "contributionEquilibreTechnique"
  | "assuranceChomage"
  | "ags"
  | "dialogueSocial"
  | "formationProfessionnelle"
  | "taxeApprentissage"
  | "csgDeductible"
  | "csgNonDeductibleEtCrds"

/**
 * Les cotisations d'un salarié porté qui s'ajoutent à celles d'un salarié (voir l'ADR 016) : celles du cadre (APEC,
 * prévoyance), celles qui dépendent de l'effectif de la société de portage (participation à l'effort de construction,
 * versement mobilité), la contribution conventionnelle à la formation professionnelle, et les prélèvements sur la
 * prévoyance patronale : CSG et CRDS du salarié, forfait social de l'employeur à partir de 11 salariés.
 */
export type CotisationPortage = CotisationPortageAuBareme | "csgCrdsPrevoyance" | "forfaitSocialPrevoyance"

/** Les cotisations propres au salarié porté qui ont leur barème par tranches (les autres se calculent sur la prévoyance). */
export type CotisationPortageAuBareme = "apec" | "prevoyanceCadres" | "formationConventionnelle" | "effortConstruction" | "versementMobilite"

/** Bulletin de paie annuel simplifié d'un président de SASU (assimilé salarié), d'un salarié ou d'un salarié porté. */
export interface DetailCotisationsSalarie {
  /**
   * Le président, assimilé salarié, ne cotise pas à l'assurance chômage et n'a pas droit à la réduction générale. Le
   * salarié porté (« porte ») est un cadre : ses cotisations propres sont dans `cotisationsDuPortage`.
   */
  statut: "president" | "salarie" | "porte"
  brut: number
  /** Brut moins les cotisations salariales, CSG et CRDS comprises. */
  net: number
  cotisations: Record<CotisationSalarie, { salariale: number; patronale: number }>
  /** Cotisations salariales, CSG et CRDS comprises. */
  totalSalarial: number
  /** Cotisations patronales, avant la réduction générale. */
  totalPatronal: number
  /** Réduction générale dégressive unique des cotisations patronales (salariés seulement). */
  reductionGenerale: number
  /** Brut, plus les cotisations patronales, moins la réduction générale : ce que paie l'employeur. */
  coutEmployeur: number
  /** CSG non déductible et CRDS (celles sur la prévoyance patronale du salarié porté comprises) : elles s'ajoutent au net pour le revenu imposable. */
  partNonDeductible: number
  /** Salarié porté : ses cotisations propres, comprises dans les totaux (voir `CotisationPortage`). */
  cotisationsDuPortage?: Record<CotisationPortage, { salariale: number; patronale: number }>
}

/** Conditions de la société de portage retenues pour le calcul : celles saisies, les autres à leur valeur typique. */
export interface ConditionsPortageRetenues {
  tauxFraisDeGestion: number
  plancherMensuel: number | null
  plafondMensuel: number | null
  fraisFixesMensuels: number
  contrat: (typeof CONTRATS_PORTAGE)[number]
  effectif: EffectifPortage
  tauxVersementMobilite: number
  reductionGeneraleReversee: boolean
  mutuelleMensuelle: number
}

/**
 * Activité en portage salarial sur une année, pas à pas (voir l'ADR 016) : le chiffre d'affaires, moins les frais de
 * gestion et les frais professionnels remboursés, est l'enveloppe ; elle paie la masse salariale brute et ses
 * cotisations patronales. Montants annuels, non arrondis.
 */
export interface DetailPortage {
  conditions: ConditionsPortageRetenues
  /** Les conditions non saisies, qui prennent leur valeur typique : à remplacer par celles de la société. */
  valeursTypiques: (keyof ConditionsPortageRetenues)[]
  /** Mois avec chiffre d'affaires : les seuls avec frais de gestion et salaire (les autres sont sans mission). */
  moisAvecChiffreDAffaires: number
  chiffreAffaires: number
  fraisDeGestion: number
  /** Frais professionnels remboursés sur justificatifs : ni cotisés ni imposés. */
  fraisProfessionnels: number
  /** Chiffre d'affaires moins frais de gestion et frais professionnels (0 si négatif). */
  enveloppe: number
  /** Masse salariale brute : salaire de base, indemnité d'apport d'affaires et réserve (ou indemnité de précarité). */
  masseSalariale: number
  salaireDeBase: number
  indemniteApportDAffaires: number
  /** CDI : réserve financière, gardée sur le compte d'activité ; CDD : indemnité de précarité, versée. Montant brut. */
  reserve: number
  /** Bulletin de paie de toute la masse salariale. */
  bulletin: DetailCotisationsSalarie
  /** Brut versé dans l'année : toute la masse salariale en CDD, sans la réserve en CDI. */
  brutVerse: number
  /** Part salariale de la mutuelle, retenue sur le net. */
  mutuelle: number
  /** Net versé dans l'année, après les cotisations salariales et la mutuelle. */
  netVerse: number
  /** Salaire imposable avant la déduction pour frais professionnels : net versé, plus CSG non déductible et CRDS. */
  netImposable: number
  /** CDI : la réserve, nette de ses cotisations, gardée sur le compte d'activité. */
  reserveConservee: number
  /** Ce que l'enveloppe ne peut pas payer à l'euro près (saut des cotisations au plafond) : reste sur le compte d'activité. */
  reliquat: number
  /** Réduction générale des cotisations patronales que la société garde quand elle ne la reverse pas. */
  reductionGeneraleGardee: number
  /** Salaire de base mensuel moyen des mois avec chiffre d'affaires, comparé au minimum conventionnel. */
  salaireDeBaseMensuel: number
}

/** Un salarié d'une activité de la simulation, avec son bulletin de paie annuel. */
export interface SalarieDeLActivite extends DetailCotisationsSalarie {
  personId: string
}

/** Les cotisations et contributions sociales d'un travailleur non salarié, une par ligne du détail. */
export type CotisationTNS =
  | "maladieMaternite"
  | "indemnitesJournalieres"
  | "retraiteDeBase"
  | "retraiteComplementaire"
  | "invaliditeDeces"
  | "allocationsFamiliales"
  | "csgDeductible"
  | "csgNonDeductibleEtCrds"
  | "formationProfessionnelle"

/**
 * Ce que la caisse d'une profession libérale réglementée change aux cotisations d'un travailleur non salarié (voir
 * l'ADR 015) : les lignes communes portent alors ses barèmes, et s'y ajoutent l'ASV et la CURPS.
 */
export interface DetailCaisseLiberale {
  caisse: CaisseLiberale
  profession: string
  libelleProfession: string
  /** Part des revenus conventionnés, nets de dépassements (0 pour une profession qui ne peut pas être conventionnée). */
  partConventionnee: number
  /** Avantage social vieillesse à la charge du praticien, compris dans le total. */
  asv: number
  /** Contribution aux unions régionales des professionnels de santé, comprise dans le total. */
  curps: number
  /** Ce que l'Assurance maladie paie pour un praticien conventionné, hors du total : sa maladie et son ASV. */
  priseEnCharge: { maladie: number; asv: number }
  /**
   * CARPIMKO : l'année et l'assiette sur lesquelles la retraite complémentaire et l'ASV sont calculées, celles de
   * l'année précédente quand elle est dans la session, sinon celles de l'année simulée.
   */
  baseDesCotisationsDeLAnneePrecedente?: { annee: number; assiette: number; anneePrecedenteConnue: boolean }
}

/** Profession libérale réglementée d'une activité, telle que les règles de l'année la décrivent. */
export interface ProfessionDeLActivite {
  id: string
  libelle: string
  /** Sa caisse, si le simulateur la calcule ; `null` pour « autre profession réglementée ». */
  caisse: CaisseLiberale | null
  /** Micro-entreprise d'un affilié de la CIPAV : son taux global de cotisations sur le chiffre d'affaires BNC. */
  tauxMicro?: number
}

/** Cotisations annuelles d'un travailleur non salarié (gérant d'EURL, entrepreneur individuel au réel). */
export interface DetailCotisationsTNS {
  /** Revenu professionnel avant cotisations : bénéfice de l'entreprise individuelle, ou rémunération du gérant cotisations comprises et dividendes au-delà de 10 % du capital. */
  revenuAvantCotisations: number
  /** Assiette unique des cotisations et de la CSG-CRDS : le revenu avant cotisations après l'abattement forfaitaire. */
  assiette: number
  cotisations: Record<CotisationTNS, number>
  total: number
  /** CSG non déductible et CRDS : elles ne réduisent pas le revenu imposable. */
  partNonDeductible: number
  /** Profession libérale réglementée d'une caisse que le simulateur calcule : sa caisse, l'ASV et la CURPS. */
  caisse?: DetailCaisseLiberale
}

export interface VersementLiberatoireInfo {
  /** Seuil de revenu fiscal de référence N-2 pour le foyer du titulaire : seuil par part x nombre de parts. */
  plafondRfr: number
  partsFiscales: number
  /** Revenu fiscal de référence N-2 retenu (calculé ou saisi), ou `null` s'il n'est pas connu. */
  rfrN2: number | null
  /** Année N-2 dont le revenu fiscal de référence est comparé au seuil. */
  anneeRfr: number
  /**
   * D'où vient le revenu fiscal de référence retenu : calculé par la simulation quand l'année N-2 en fait partie,
   * sinon saisi dans la fiche de la micro-entreprise ; `null` s'il n'est pas connu.
   */
  origineRfr: "calcule" | "saisi" | null
  /** `null` tant que le revenu fiscal de référence n'est pas renseigné. */
  eligible: boolean | null
  /** L'option est demandée et applicable : l'impôt est payé en pourcentage du chiffre d'affaires. */
  applique: boolean
}

/** Revenus annuels d'une personne, avant impôt sur le revenu. */
export interface PersonResult {
  entityId: string
  name: string
  /** Salaires, allocations chômage et autres revenus saisis sur la personne. */
  revenusDirects: number
  /** Rémunérations, bénéfices et dividendes reçus de ses activités, nets de cotisations. */
  revenusActivites: number
  /** Les mêmes revenus, ventilés par nature. */
  detail: {
    salaires: number
    allocationsChomage: number
    autresRevenus: number
    remunerationsDirigeant: number
    /** Dividendes reçus, nets des cotisations sociales éventuelles (EURL). */
    dividendes: number
    /** Bénéfices de micro-entreprise ou d'entreprise individuelle, nets de cotisations. */
    benefices: number
    /** Salaires nets versés par ses activités en portage salarial ; absent sans portage. */
    salairesPortage?: number
    /** Pensions de retraite, au montant net imposable ; absent sans pension. */
    pensionsDeRetraite?: number
    /** Pensions d'invalidité et pensions alimentaires reçues ; absent sans elles. */
    autresPensions?: number
  }
  /** Sa part de l'abattement de 10 % des pensions du foyer ; absent sans pension. */
  abattementPensions?: AbattementPensionsResult
  /** Écart entre le brut et le net des salaires dont le brut est renseigné. */
  cotisationsSalariales: number
  depenses: number
  /** Personne qui a saisi des frais réels et perçoit des revenus imposés comme des salaires : la déduction retenue. */
  fraisProfessionnels?: FraisProfessionnelsResult
}

/**
 * Part d'une personne dans l'abattement de 10 % des pensions de son foyer (article 158, 5, a du CGI ; ADR 023) : 10 % de
 * ses pensions, au moins le minimum par titulaire sans dépasser ses pensions, puis, pour le foyer, au plus le plafond,
 * partagé entre les membres au prorata de leur abattement (pour l'affichage : l'impôt ne dépend que du total).
 */
export interface AbattementPensionsResult {
  /** Ses pensions de l'année, de retraite et autres. */
  pensions: number
  /** Sa part de l'abattement, déduite du revenu imposable. */
  montant: number
  /** Ce qui fixe le montant : 10 % des pensions, le minimum, la pension elle-même (sous le minimum), le plafond du foyer. */
  retenu: "taux" | "minimum" | "pension" | "plafond"
  /** Titulaires de pensions dans le foyer : à plusieurs, le plafond est partagé. */
  titulaires: number
  /** Règles de l'année, pour les textes qui les citent. */
  taux: number
  minimum: number
  plafond: number
}

/**
 * Déduction pour frais professionnels sur les revenus imposés comme des salaires d'une personne : la plus favorable entre
 * la déduction forfaitaire de 10 % (bornée) et les frais réels, sans dépasser ces revenus.
 */
export interface FraisProfessionnelsResult {
  /** Salaires, allocations chômage et rémunérations de dirigeant imposables. */
  revenusSalariaux: number
  /** Taux de la déduction forfaitaire de l'année (0,1 pour 10 %), pour les textes qui la nomment. */
  tauxDeductionForfaitaire: number
  deductionForfaitaire: number
  fraisReels: number
  /** Part des frais réels qui vient des trajets domicile-travail, au barème kilométrique. */
  fraisDeTrajet: number
  /** Distance annuelle des trajets retenue (aller-retour, chaque trajet limité à 40 km sauf justification). */
  distanceRetenue: number
  /** Trajets domicile-travail saisis. */
  nombreDeTrajets: number
  /** Trajets regroupés par voiture : distance retenue et montant au barème kilométrique de chacune. */
  voitures: { puissanceFiscale: PuissanceFiscale; electrique: boolean; distance: number; montant: number }[]
  /** Autres frais réels saisis (repas, formation, double résidence…). */
  autresFrais: number
  retenue: "forfait" | "reels"
  /** Montant déduit du revenu imposable. */
  deduction: number
}

/**
 * Plafond d'épargne retraite reporté : la part inutilisée du plafond des versements d'une année, utilisable quelques
 * années encore (article 163 quatervicies du CGI, voir l'ADR 021).
 */
export interface PlafondReporte {
  /** Année des versements auxquels ce plafond s'appliquait. */
  annee: number
  montant: number
  /** Dernière année où il peut encore servir. */
  utilisableJusquEn: number
}

/**
 * D'où vient le plafond d'épargne retraite d'une personne pour l'année : saisi dans sa fiche (première année de la
 * session), calculé sur ses revenus de l'année précédente quand elle est dans la session, ou le minimum légal, faute de
 * saisie la première année ou faute d'année précédente ensuite.
 */
export type OrigineDuPlafondEpargneRetraite = "saisi" | "calcule" | "minimumFauteDeSaisie" | "minimumFauteDAnneePrecedente"

/** Épargne retraite d'une personne sur l'année : ses versements, ses plafonds, et ce que l'année laisse à la suivante. */
export interface EpargneRetraiteDeLaPersonne {
  personId: string
  /** Versements de l'année sur un plan d'épargne retraite, à l'euro. */
  verse: number
  /** Plafond des versements de l'année, hors plafonds reportés. Saisi, il les contient déjà. */
  plafond: number
  originePlafond: OrigineDuPlafondEpargneRetraite
  /**
   * Minimum légal retenu faute de saisie la première année simulée, alors que la fiche porte un plafond pour une autre
   * année : celle-ci. Absente sinon.
   */
  plafondSaisiPour?: number
  /** Plafonds inutilisés des années précédentes de la session, encore utilisables cette année, du plus ancien au plus récent. */
  plafondsReportes: PlafondReporte[]
  /** Part de ses versements imputée sur son plafond de l'année, puis sur ses plafonds reportés. */
  imputeSurSesPlafonds: number
  /** Part imputée sur ce qui restait à son conjoint : les plafonds d'un couple marié ou pacsé sont mis en commun. */
  imputeSurLeConjoint: number
  /** Ce que son conjoint a pris sur ses plafonds à elle, pour ses propres versements. */
  preteAuConjoint: number
  /**
   * Part au-delà de ses plafonds déduite du bénéfice de son entreprise individuelle au réel ou de sa rémunération de
   * gérant d'EURL (article 154 bis du CGI). Absente sans activité qui le permette, ou sans rien qui dépasse.
   */
  deduitDuRevenuProfessionnel?: DeductionDuRevenuProfessionnel
  /** Part au-delà des plafonds et de cette limite : ni déduite, ni reportée. */
  nonDeduit: number
  /** Ce qui reste de ses plafonds après les versements du foyer, utilisable les années suivantes, du plus ancien au plus récent. */
  plafondsRestants: PlafondReporte[]
  /**
   * Reste du plafond saisi pour la première année de la session, tant qu'il pourrait encore servir : le simulateur ne
   * le reporte pas, faute de connaître l'année d'origine de chaque part (ADR 021, hypothèse 1).
   */
  resteNonReporte?: PlafondReporte
  /** Revenus d'activité professionnelle de l'année, dont dépend le plafond des versements de l'année suivante. */
  revenusProfessionnels: number
  /** Plafond calculé sur ces revenus, pour les versements de l'année suivante, après la réduction ci-dessous. */
  plafondCalcule: number
  /** Ce qui fixe ce plafond avant réduction : la part des revenus, son minimum légal ou son maximum. */
  baseDuPlafondCalcule: "revenus" | "minimum" | "maximum"
  /**
   * Ce que la déduction du bénéfice ou de la rémunération retire de ce plafond : son montant, moins la part de 15 % du
   * revenu au-delà d'un plafond de la sécurité sociale (article 163 quatervicies, I-2-a du CGI). Absente quand elle est nulle.
   */
  reductionDuPlafondCalcule?: number
}

/** Épargne retraite d'un foyer : ce qui ne tient pas dans un montant (ceux-ci sont des champs du foyer lui-même). */
export interface EpargneRetraiteDuFoyer {
  /**
   * Taux de la tranche du barème où tombe le revenu imposable du foyer avant la déduction (0,3 pour 30 %). Indicatif :
   * la décote, le quotient familial ou un changement de tranche font que l'impôt économisé n'est pas toujours le
   * versement multiplié par ce taux.
   */
  trancheMarginale: number
  /** Part des revenus d'activité professionnelle qui fait le plafond de l'année suivante (0,1 pour 10 %), pour les textes qui la citent. */
  partDesRevenus: number
  /**
   * Couple marié ou pacsé dont l'un dépasse ses plafonds : ce qui est pris sur ceux de l'autre, et l'impôt en plus si
   * la case 6QR de la déclaration n'était pas cochée. Absent quand personne ne dépasse, ou sans rien à prendre.
   * `deductibleDuRevenuProfessionnel` : celui qui prend sur le plafond de son conjoint pourrait aussi déduire de son
   * bénéfice ou de sa rémunération (article 154 bis), selon le cas ; sans la case, ces versements ne seraient donc pas
   * perdus, et l'impôt en plus, calculé comme s'ils l'étaient, n'est qu'un maximum, que la consigne ne donne pas.
   */
  miseEnCommun?: { montant: number; impotEnPlusSansElle: number; deductibleDuRevenuProfessionnel?: DeductionDuRevenuProfessionnel["cadre"] }
  /**
   * Contribution différentielle sur les hauts revenus que les versements font payer en plus (ADR 022, décision 5) : en
   * réduisant l'impôt sur le revenu, ils éloignent le foyer de l'imposition minimale de 20 %. Déjà retirée de
   * `impotEconomiseEpargneRetraite` ; absente quand elle est nulle.
   */
  contributionDifferentielleEnPlus?: number
  /** Chaque membre du foyer, déclarants puis enfants rattachés, qu'il ait versé ou non. */
  personnes: EpargneRetraiteDeLaPersonne[]
}

/** Situation d'un foyer pour les contributions sur les hauts revenus : une personne seule, ou un couple soumis à imposition commune. */
export type SituationDuFoyer = "seul" | "couple"

/**
 * Le revenu fiscal de référence du foyer les deux années précédentes, pour le lissage de la contribution
 * exceptionnelle (les relations, donc les foyers, sont les mêmes pour toutes les années d'une session) ; `null` quand
 * l'une de ces années n'est pas dans la session ou n'a pas pu être simulée.
 */
export type RevenusPrecedentsDuFoyer = { n1: number; n2: number } | null

/** Une tranche du barème de la contribution exceptionnelle appliquée au revenu fiscal de référence. */
export interface TrancheDeLaContribution {
  aPartirDe: number
  taux: number
  /** Ce qui tombe dans la tranche. */
  base: number
  montant: number
}

/** Contributions sur les hauts revenus d'un foyer (ADR 022), montants arrondis à l'euro. */
export interface HautsRevenusDuFoyer {
  situation: SituationDuFoyer
  contributionExceptionnelle: {
    montant: number
    /** Premier seuil du barème : 250 000 € (personne seule) ou 500 000 € (couple). */
    seuil: number
    /** Le barème appliqué au revenu fiscal de référence, sans lissage : les tranches où il tombe quelque chose. */
    tranches: TrancheDeLaContribution[]
    sansLissage: number
    revenusPrecedents: RevenusPrecedentsDuFoyer
    /** Le lissage s'applique quand le revenu atteint ce multiple de la moyenne des deux années précédentes (1,5). */
    bond: number
    /** Revenu de référence lissé, M + (RFR − M) / 2, quand le lissage s'applique : la contribution en vaut deux fois le barème. */
    baseLissee?: number
  }
  /** `null` une année où elle n'existe pas (revenus 2024). */
  contributionDifferentielle: ContributionDifferentielleDuFoyer | null
}

/** Contribution différentielle sur les hauts revenus d'un foyer (article 224 du CGI). */
export interface ContributionDifferentielleDuFoyer {
  montant: number
  /** Revenu fiscal de référence, moins l'abattement de 40 % des dividendes au barème et les bénéfices exonérés en zone. */
  revenuDeReference: number
  seuil: number
  tauxMinimal: number
  /** Entrée progressive, quand le revenu de référence ne dépasse pas sa fin : son taux sur ce qui dépasse le seuil. */
  decote: { jusquA: number; taux: number } | null
  /** Ce que l'impôt doit atteindre : 0 sous le seuil. */
  impositionMinimale: number
  /** Impôt sur le revenu retenu : barème, prélèvement forfaitaire et versement libératoire (décision 4 de l'ADR 022). */
  impotSurLeRevenu: number
  /** Part du versement libératoire dans `impotSurLeRevenu`, quand il y en a. */
  dontVersementLiberatoire?: number
  /** Contribution exceptionnelle retenue : sans lissage, et depuis 2026 diminuée de la part des éléments retirés du revenu de référence. */
  contributionExceptionnelle: number
  personnesACharge: number
  /** 12 500 € pour un couple, 1 500 € par personne à charge. */
  majorations: number
  /** À payer du 1er au 15 décembre de l'année des revenus : `partDeLAcompte` du montant (0,95). */
  acompte: number
  partDeLAcompte: number
}

export interface FoyerFiscalResult {
  /** Déclarants puis enfants rattachés. */
  personIds: string[]
  totalParts: number
  /** Revenus fonciers de ses biens loués nus (ADR 024) ; absent sans bien loué. */
  revenusFonciers?: RevenusFonciersDuFoyer
  /** Tout ce que le foyer encaisse sur l'année, avant impôt sur le revenu. */
  revenusEncaisses: number
  /** Base soumise au barème, après abattements et après la déduction des versements d'épargne retraite. */
  revenuImposableGlobal: number
  /**
   * Versements d'épargne retraite (PER) déduits du revenu imposable au barème (article 163 quatervicies du CGI, voir
   * l'ADR 021) : `revenuImposableGlobal` en est déjà diminué, et `revenuFiscalDeReference` les contient de nouveau.
   * Absent quand le foyer n'a rien versé.
   */
  deductionEpargneRetraite?: number
  /**
   * Revenu fiscal de référence (article 1417 IV du CGI), tel que le simulateur peut le calculer : revenu imposable au
   * barème, plus les dividendes imposés au prélèvement forfaitaire (montant brut) ou l'abattement de 40 % s'ils sont
   * imposés au barème, plus le chiffre d'affaires après abattement des micro-entreprises au versement libératoire, plus
   * les bénéfices exonérés d'impôt sur le revenu des activités implantées en zone (1°, b du même IV ; voir l'ADR 017),
   * plus les versements d'épargne retraite déduits du revenu global (1°, a du même IV ; voir l'ADR 021).
   */
  revenuFiscalDeReference: number
  /** Bénéfices des activités implantées en zone exonérés d'impôt sur le revenu, compris dans `revenuFiscalDeReference` ; absent quand il n'y en a pas. */
  beneficesExoneres?: number
  /** Impôt au barème, impôt forfaitaire sur les dividendes et versement libératoire. */
  impotSurLeRevenu: number
  /**
   * Part de l'impôt sur le revenu payée avec les cotisations des micro-entreprises au versement libératoire, comprise
   * dans `impotSurLeRevenu` ; absente quand il n'y en a pas.
   */
  versementLiberatoire?: number
  /**
   * Impôt sur le revenu économisé par la déduction des versements d'épargne retraite : l'impôt du foyer recalculé sans
   * elle, moins `impotSurLeRevenu`. Absent quand le foyer n'a rien versé.
   */
  impotEconomiseEpargneRetraite?: number
  /**
   * Contribution exceptionnelle sur les hauts revenus (article 223 sexies du CGI, ADR 022), lissage compris ; absente
   * quand le revenu fiscal de référence ne dépasse pas son premier seuil (250 000 €, 500 000 € pour un couple).
   */
  contributionExceptionnelle?: number
  /**
   * Contribution différentielle sur les hauts revenus (article 224 du CGI, imposition minimale de 20 %), 0 quand
   * l'imposition minimale est atteinte ; absente avec la contribution exceptionnelle, et les années où elle n'existe pas.
   */
  contributionDifferentielle?: number
  /** Le détail des deux contributions, présent avec `contributionExceptionnelle`. */
  hautsRevenus?: HautsRevenusDuFoyer
  /** Prélèvements sociaux sur les dividendes et sur les revenus fonciers (ADR 024). */
  prelevementsSociaux: number
  /** Imposition des dividendes la plus favorable au foyer ; `null` s'il n'en reçoit pas. */
  optionDividendes: "pfu" | "bareme" | null
  /** Ce qui reste au foyer après l'impôt. Les versements d'épargne retraite y sont : la somme lui reste, bloquée. */
  netApresImpots: number
  /**
   * Versements d'épargne retraite (PER) de l'année, compris dans `netApresImpots` : l'argent reste au foyer, bloqué
   * jusqu'à la retraite, et sa sortie sera imposée. Absent quand le foyer n'a rien versé.
   */
  versementsEpargneRetraite?: number
  /**
   * Part du foyer dans ce que produisent ses activités (chiffre d'affaires moins charges), plus ses revenus directs.
   * Dans une société à plusieurs associés, l'impôt sur les sociétés et le bénéfice conservé sont partagés à parts égales.
   */
  revenusAvantPrelevements: number
  /** Cotisations sociales et impôt sur les sociétés attribués au foyer, impôt sur le revenu et prélèvements sociaux. */
  totalPrelevements: number
  /** Part du foyer dans les bénéfices laissés dans les sociétés. */
  resultatConserve: number
  /** Dépenses personnelles saisies : elles ne réduisent pas l'impôt. */
  depenses: number
  /**
   * Épargne retraite de chaque membre du foyer (ADR 021) : plafonds, imputation des versements, et ce que l'année laisse
   * à la suivante. Toujours présent, même sans versement : le plafond de l'année suivante se calcule sur cette année.
   */
  epargneRetraite: EpargneRetraiteDuFoyer
  warnings: string[]
}

/**
 * Vue d'ensemble de la simulation : ce que produisent les activités et les revenus directs, et où cela va.
 * Revenus avant prélèvements = prélèvements + résultat conservé + net après impôts + non rattaché.
 */
export interface SimulationBilan {
  chiffreAffaires: number
  /** Charges et dépenses des activités, hors cotisations et impôts. */
  charges: number
  /** Salaires, allocations et autres revenus saisis sur les personnes. */
  revenusDirects: number
  /** Cotisations salariales des salaires dont le brut est renseigné. */
  cotisationsSalariales: number
  /** Ce que laissent les biens loués nus : loyers moins charges, intérêts et travaux (ADR 024) ; 0 sans bien loué. */
  revenusFonciers: number
  /** Chiffre d'affaires moins charges, plus revenus directs, cotisations salariales et revenus fonciers. */
  revenusAvantPrelevements: number
  /** Cotisations sociales payées par les activités. */
  cotisationsSociales: number
  impotSocietes: number
  impotSurLeRevenu: number
  /** Contributions exceptionnelle et différentielle sur les hauts revenus des foyers (ADR 022) ; 0 sans elles. */
  contributionExceptionnelle: number
  contributionDifferentielle: number
  prelevementsSociaux: number
  /** Cotisations (activités et salaires), impôt sur les sociétés, impôt sur le revenu, contributions sur les hauts revenus et prélèvements sociaux. */
  totalPrelevements: number
  /** Bénéfices laissés dans les sociétés (négatif en cas de déficit). */
  resultatConserve: number
  /** Revenus d'activités qu'aucune relation ne rattache à une personne. */
  nonRattache: number
}

export interface SimulationReport {
  /** Année simulée. */
  annee: number
  /** Année des règles fiscales appliquées : la même, ou la dernière connue pour une année plus récente. */
  anneeDesRegles: number
  /** Avertissements sur l'année elle-même (règles reprises d'une autre année). */
  avertissements: string[]
  bilan: SimulationBilan
  activities: ActivityResult[]
  persons: PersonResult[]
  foyers: FoyerFiscalResult[]
  /** Biens loués nus (ADR 024), chacun avec ses montants de l'année ; absent sans bien loué. */
  biens?: BienLoueResult[]
  /** Somme des nets après impôts de tous les foyers. */
  totalNetApresImpots: number
}

/**
 * Un bien loué nu sur l'année (ADR 024) : ses montants entiers, ses propriétaires, et ce qu'il donne au régime de leur
 * foyer. L'imputation d'un déficit et les prélèvements sociaux se font par foyer (`FoyerFiscalResult.revenusFonciers`).
 */
export interface BienLoueResult {
  entityId: string
  name: string
  proprietaireIds: string[]
  loyers: number
  charges: number
  interets: number
  travauxEnergetiques: number
  /** Loyers moins charges, intérêts et travaux : le résultat au réel, et ce que le bien laisse au foyer sur l'année. */
  resultatAuReel: number
  /** Régime du foyer de ses propriétaires ; « mixte » quand ils sont de foyers aux régimes différents. */
  regime: "micro" | "reel" | "mixte"
  warnings: string[]
}

/** Un déficit foncier à reporter, avec l'année où il est né : il se reporte pendant dix ans (ADR 024). */
export interface DeficitFoncier {
  annee: number
  montant: number
}

/**
 * Les revenus fonciers d'un foyer en location nue (ADR 024) : la somme de sa part dans chaque bien, le régime, le revenu
 * imposable ou le déficit, son imputation sur le revenu global et ce qui se reporte, les prélèvements sociaux.
 */
export interface RevenusFonciersDuFoyer {
  regime: "micro" | "reel"
  /** Au réel : par l'option d'un bien, ou parce que les loyers dépassent le seuil du micro-foncier. */
  raisonDuReel?: "option" | "seuil"
  loyers: number
  charges: number
  interets: number
  travauxEnergetiques: number
  /** Loyers moins charges, intérêts et travaux : au micro-foncier, pour comparer avec le régime réel. */
  resultatAuReel: number
  seuilDuMicroFoncier: number
  /** Abattement du micro-foncier (0 au réel), et son taux. */
  tauxDAbattement: number
  abattement: number
  /** Revenu foncier ajouté au revenu imposable (0 en cas de déficit). */
  revenuImposable: number
  /** Déficit imputé sur le revenu global cette année, dans la limite du plafond. */
  deficitImpute: number
  /** Déficit né cette année, à reporter sur les revenus fonciers des années suivantes : intérêts, et ce qui dépasse le plafond. */
  deficitReportable: number
  /** Déficits des années précédentes imputés cette année sur le revenu foncier, les plus anciens d'abord. */
  deficitsAnterieursImputes: number
  /** Déficits qui restent à reporter après cette année, par année d'origine (celui de l'année compris). */
  deficitsRestants: DeficitFoncier[]
  /** CSG déductible payée cette année sur les revenus fonciers de l'année précédente, déduite du revenu global. */
  csgDeductible: number
  /** CSG déductible que les revenus fonciers de cette année donneront l'année suivante. */
  csgDeductibleAnneeSuivante: number
  /** Plafond du déficit imputable cette année (relevé par les travaux de rénovation énergétique) ; 0 au micro-foncier. */
  plafondDuDeficit: number
  tauxDesPrelevementsSociaux: number
  prelevementsSociaux: number
}

/** Résultat d'une année de la session : son rapport, ou l'erreur qui l'a empêchée d'être simulée. */
export interface ResultatAnnee {
  annee: number
  report: SimulationReport | null
  erreur: string | null
}

/** Résultats de toutes les années de la session, de la plus ancienne à la plus récente. */
export interface SimulationPluriannuelle {
  annees: ResultatAnnee[]
}

/**
 * Statuts proposés par le comparateur : chaque statut au réel, la micro-entreprise avec et sans versement libératoire,
 * et le portage salarial (voir l'ADR 016), qui n'est pas un statut juridique mais une colonne comme les autres.
 */
export const STATUTS_COMPARES = [...STATUTS_JURIDIQUES, "micro", "micro-vfl", "portage"] as const
export type StatutCompare = (typeof STATUTS_COMPARES)[number]

/**
 * Partage du bénéfice d'une société à l'IS dans le comparateur :
 * - « meilleurNet » : dans chaque statut, la rémunération au meilleur net du foyer (ou au meilleur net parmi celles
 *   qui valident 4 trimestres de retraite), tout le reste en dividendes : garder du bénéfice n'améliore jamais le net de l'année ;
 * - « dividendes » : la rémunération saisie, tout le reste en dividendes ;
 * - « remuneration » : la plus haute rémunération que la société peut verser, sans dividendes ;
 * - « personnalisee » : la rémunération saisie, et une part du bénéfice distribuable en dividendes, le reste conservé ;
 * - « grille » : la rémunération saisie et les dividendes saisis dans la grille.
 */
export type ModeRepartition = (typeof MODES_REPARTITION)[number]

/** Au meilleur net, la rémunération retenue dans une colonne SASU ou EURL. */
export interface RemunerationOptimale {
  remunerationNette: number
  /** Cette rémunération valide 4 trimestres de retraite, comme demandé. */
  avecRetraite: boolean
  /** 4 trimestres demandés, mais aucune rémunération possible ne les valide : c'est le meilleur net sans condition. */
  retraiteHorsDAtteinte: boolean
  /**
   * Net du foyer perdu en exigeant 4 trimestres de retraite (meilleur net moins meilleur net avec 4 trimestres), en
   * euros arrondis ; absent quand le meilleur net les valide déjà, ou qu'aucune rémunération ne les valide.
   */
  coutDesQuatreTrimestres?: number
}

/**
 * Partage du bénéfice d'une société à l'IS, tiré de la simulation : le bénéfice avant rémunération du dirigeant
 * (chiffre d'affaires moins les charges) est exactement la somme des six postes.
 */
export interface PartageDuBenefice {
  beneficeAvantRemuneration: number
  remunerationNette: number
  /** Cotisations sociales sur la rémunération du dirigeant (salariales et patronales en SASU, du gérant en EURL). */
  cotisationsRemuneration: number
  impotSocietes: number
  /** Dividendes versés, moins les cotisations du gérant d'EURL sur leur part au-delà de 10 % du capital. */
  dividendesNets: number
  cotisationsSurDividendes: number
  /** Bénéfice après IS laissé dans la société (négatif si elle est déficitaire). */
  resultatConserve: number
}

export interface ComparaisonOptions {
  /** Activité à faire changer de statut ; le reste de la simulation ne bouge pas. */
  activityId: string
  /** Rémunération nette annuelle du dirigeant dans les colonnes SASU et EURL. */
  remunerationNette: number
  /** Partage du bénéfice des colonnes SASU et EURL entre rémunération, dividendes et réserves. */
  repartition: RepartitionBenefice
  /** Part BNC des prestations de services quand l'activité devient une micro-entreprise (0 à 1). Ignorée si elle en est déjà une. */
  partBncPrestations: number
  /**
   * Frais de fonctionnement annuels supposés par statut. Ils ne servent qu'à estimer l'écart entre statuts : chaque
   * colonne reçoit les frais de son statut moins ceux du statut actuel, dont les frais réels sont déjà dans la grille.
   */
  fraisFonctionnement?: FraisFonctionnement
  /** Conditions de la société de portage de la colonne « Portage salarial » ; absentes, les valeurs typiques. */
  portage?: ConditionsPortage
  /** Versements d'épargne retraite du dirigeant dans chaque colonne ; absent : ceux de la simulation. */
  epargneRetraite?: EpargneRetraiteDuComparateur
}

/**
 * Épargne retraite du dirigeant de l'activité comparée dans une colonne : ce qu'il verse dans l'année et où cela se
 * déduit. Absente quand il ne verse rien.
 */
export interface EpargneRetraiteDeLaColonne {
  verse: number
  /** Déduit du revenu global sur ses propres plafonds. */
  surSesPlafonds: number
  /** Déduit du revenu global sur ce qui reste du plafond de son conjoint (mise en commun, case 6QR). */
  surLePlafondDuConjoint: number
  /** Déduit du bénéfice ou de la rémunération (article 154 bis), en EI et en EURL. */
  duRevenuProfessionnel?: { montant: number; cadre: DeductionDuRevenuProfessionnel["cadre"] }
  /** Impôt que les versements d'épargne retraite du foyer font économiser. */
  impotEconomise: number
}

/**
 * Écart de frais de fonctionnement supposés entre le statut d'une colonne et le statut actuel de l'activité : positif
 * quand le statut étudié en coûte plus, négatif quand il en coûte moins ; nul pour le statut actuel.
 */
export interface EcartDeFrais {
  /** Total de l'écart, en euros par an, ajouté aux charges de l'activité dans la colonne (retiré s'il est négatif). */
  total: number
  /** Écart de chaque poste qui diffère, CFE de l'année comprise. */
  postes: Partial<Record<PosteFrais, number>>
}

/** La situation telle que la grille la décrit, simulée sans rien y ajouter : son net est celui des résultats de l'année. */
interface SituationSaisie {
  statut: StatutCompare
  libelle: string
  netApresImpots: number
  /** Perte de l'année restée dans la société (ou découvert du compte d'une activité en portage), déduite du net pour mesurer les écarts ; absente sans perte. */
  perteConservee?: number
  /** Bénéfice de l'année gardé dans l'activité, quand il est notable ; il n'entre pas dans la comparaison. */
  beneficeGarde?: number
  /**
   * En société (SASU, EURL) : ce que la grille verse au dirigeant et ce que le foyer en paie. La colonne du même statut
   * simulée avec un autre partage du bénéfice s'y compare poste par poste, pour dire d'où vient son écart.
   */
  repartition?: RepartitionSaisie
}

/** La rémunération et les dividendes saisis pour une société, l'impôt et les prélèvements sociaux de toute la simulation. */
export interface RepartitionSaisie {
  remunerationNette: number
  dividendes: number
  impotSurLeRevenu: number
  /** Contributions sur les hauts revenus (ADR 022) ; 0 sans elles. */
  contributionsHautsRevenus: number
  prelevementsSociaux: number
  /** Bénéfice après IS laissé dans la société. */
  resultatConserve: number
}

/**
 * Pourquoi le meilleur statut fait moins bien que la situation saisie : il valide des trimestres de retraite qu'elle ne
 * valide pas, le statut actuel n'est pas retenu (micro hors plafond, régime fermé, société d'exercice libéral), ou
 * les réglages du comparateur (partage du bénéfice) ne retrouvent pas la situation saisie.
 */
export type RaisonSousLaSituationSaisie = "trimestres" | "statutActuelNonRetenu" | "reglages"

/** Le meilleur statut désigné fait moins bien que la situation saisie : de combien, pourquoi, et la phrase qui le dit. */
export interface SousLaSituationSaisie {
  /** Net en moins par rapport à la situation saisie, positif, arrondi à l'euro. */
  ecart: number
  raison: RaisonSousLaSituationSaisie
  /** « Valider 4 trimestres de retraite vous coûterait environ 756 € par rapport à votre situation telle que saisie. » */
  explication: string
}

/** Une rémunération choisie ramenée à ce que la société peut verser (voir `ScenarioStatut.remunerationPlafonnee`), en euros nets par an. */
export interface RemunerationPlafonnee {
  demandee: number
  retenue: number
}

/** Pourquoi la colonne du portage salarial n'est pas retenue (voir `ScenarioStatut.portageNonRetenu`). */
export type RaisonPortageNonRetenu = "sansPrestations" | "aDecouvert" | "salaries"

/**
 * Pourquoi une colonne du comparateur n'est jamais désignée meilleur statut (voir `ScenarioStatut.nonRetenue`). La
 * liste est fermée : chaque libellé (cellule de l'écran, verdict, exports) vient d'une table qui les porte toutes.
 */
export const RAISONS_DE_NON_RETENUE = ["regimeMicroFerme", "plafondDepasse", "portageSansPrestations", "portageADecouvert", "portageSalaries", "remunerationNonCouverte", "societeExerciceLiberal"] as const
export type RaisonDeNonRetenue = (typeof RAISONS_DE_NON_RETENUE)[number]

export interface ScenarioStatut {
  statut: StatutCompare
  libelle: string
  /** Statut actuel de l'activité. */
  actuel: boolean
  /**
   * La colonne est la situation telle que saisie, sans rien y ajouter : statut actuel, et en société partage « grille ».
   * Son net est celui des résultats de l'année.
   */
  telleQueSaisie: boolean
  /** Frais de fonctionnement supposés de ce statut moins ceux du statut actuel, ajoutés aux charges de la colonne. */
  ecartDeFrais: EcartDeFrais
  /** Bénéfice laissé dans l'activité comparée (négatif si elle est déficitaire) ; les autres montants portent sur toute la simulation. */
  resultatConserveActivite: number
  /**
   * Pourquoi la colonne n'est jamais désignée meilleur statut ; `null` si elle peut l'être. Le moteur le décide une
   * seule fois (`raisonDeNonRetenue`, colonne-du-comparateur.ts), d'après les champs ci-dessous et la profession de
   * l'activité : rien d'autre ne refait ce choix.
   */
  nonRetenue: RaisonDeNonRetenue | null
  /** Micro-entreprise au-delà des plafonds de chiffre d'affaires : régime tenable deux ans au plus, jamais désigné meilleur net. */
  horsPlafond: boolean
  /** Colonne micro d'une activité sortie du régime micro cette année-là : régime plus accessible, jamais désigné meilleur net. */
  regimeMicroFerme?: SortieDuRegimeMicro
  /**
   * Colonne du portage salarial qui ne peut pas tenir lieu de l'activité, jamais désignée meilleur net : aucune prestation
   * de services à facturer (le portage n'en connaît pas d'autres), ou des salariés, qu'un salarié porté ne peut pas avoir.
   */
  portageNonRetenu?: RaisonPortageNonRetenu
  /**
   * SASU et EURL, rémunération choisie dans les réglages : elle dépassait ce que la société peut verser sans déficit,
   * la colonne retient la plus haute qu'elle peut verser (0 quand l'activité ne dégage pas de bénéfice).
   */
  remunerationPlafonnee?: RemunerationPlafonnee
  /**
   * SASU et EURL, rémunération de la grille : la société la verse alors qu'elle est déficitaire. Ce net ne vient pas de
   * l'activité : la colonne n'est jamais désignée meilleur net.
   */
  remunerationNonCouverte?: true
  /**
   * Perte de l'année restée dans l'activité, en euros positifs : celle d'une société déficitaire, ou le découvert du
   * compte d'une activité en portage ; absente sans perte. Le net du foyer ne la montre pas : elle en est déduite pour
   * comparer les colonnes (voir src/backend/logic/net-compare.ts).
   */
  perteConservee?: number
  /**
   * Bénéfice de l'année gardé dans l'activité (société, ou compte d'une activité en portage), quand il est notable
   * (voir `BENEFICE_GARDE_NOTABLE`) ; absent sinon. Écrit sous le net, il n'entre pas dans la comparaison : il n'est
   * pas dans la poche du foyer.
   */
  beneficeGarde?: number
  protectionSociale: ProtectionSociale
  /** Indicateurs de toute la simulation, l'activité ayant pris ce statut. */
  netApresImpots: number
  revenusAvantPrelevements: number
  totalPrelevements: number
  cotisationsSociales: number
  impotSocietes: number
  impotSurLeRevenu: number
  /** Contributions exceptionnelle et différentielle sur les hauts revenus des foyers (ADR 022), réunies ; 0 sans elles. */
  contributionsHautsRevenus: number
  prelevementsSociaux: number
  resultatConserve: number
  /** Avertissements de l'activité dans ce statut (plafond micro dépassé, société déficitaire…). */
  warnings: string[]
  /** Épargne retraite du dirigeant dans la colonne, selon le réglage du comparateur ; absente sans versement. */
  epargneRetraite?: EpargneRetraiteDeLaColonne
  /** SASU et EURL : partage du bénéfice de l'activité entre rémunération, prélèvements, dividendes et réserves. */
  partage?: PartageDuBenefice
  /** SASU et EURL : réserves de l'activité, du 1er janvier au 31 décembre (voir l'ADR 014). */
  reserves?: ReservesDeLaSociete
  /** SASU et EURL, au meilleur net : la rémunération retenue pour ce statut. */
  remunerationOptimale?: RemunerationOptimale
  /**
   * Au meilleur net, colonne du statut actuel d'une société : la répartition saisie fait aussi bien que l'arbitrage, à
   * un écart négligeable près (`ECART_NEGLIGEABLE`). La colonne reste la situation saisie, sans écart à annoncer.
   */
  saisieAuMeilleurNet?: true
}

/** Note qualitative de protection sociale d'un statut, sur 5 étoiles. */
/** Les garanties comparées d'un statut à l'autre ; les frais de santé, couverts partout, n'en font pas partie. */
export const GARANTIES_SOCIALES = ["retraite", "arretMaladie", "invaliditeDeces", "accidentDuTravail", "chomage"] as const
export type GarantieSociale = (typeof GARANTIES_SOCIALES)[number]

/**
 * Ce qu'un statut garantit : « oui » ; « limite » (couverte, avec une restriction que `precision` dit : après un an
 * d'affiliation, du 4e au 90e jour) ; « faible » (proportionnelle au chiffre d'affaires, sans minimum) ; « non ».
 */
export interface NiveauDeGarantie {
  niveau: "oui" | "limite" | "faible" | "non"
  precision?: string
}

export interface ProtectionSociale {
  etoiles: number
  /** Trimestres de retraite validés sur l'année (4 au maximum). */
  trimestres: number
  resume: string
  /** Chaque garantie, pour le tableau de la protection sociale : elle dépend du régime, pas des montants. */
  garanties: Record<GarantieSociale, NiveauDeGarantie>
}

export interface ComparaisonCouple {
  /** Personnes en union libre, comparées comme si elles étaient mariées ou pacsées. */
  personIds: [string, string]
  netApresImpotsActuel: number
  impotSurLeRevenuActuel: number
  netApresImpotsMaries: number
  impotSurLeRevenuMaries: number
}

export interface ComparaisonResult {
  scenarios: ScenarioStatut[]
  /** Statut au meilleur net après impôts, perte restée dans la société déduite ; `null` sans activité, ou sans chiffre d'affaires à comparer. */
  meilleur: StatutCompare | null
  /** L'activité comparée telle que saisie, référence des écarts : son net est celui des résultats de l'année. */
  situationSaisie?: SituationSaisie
  /**
   * Le meilleur statut fait moins bien que la situation saisie, qui n'est pas une colonne retenue : il reste désigné,
   * et ceci explique l'écart.
   */
  sousLaSituationSaisie?: SousLaSituationSaisie
  /** L'activité comparée n'a aucun chiffre d'affaires cette année : aucun statut n'est désigné. */
  sansChiffreDAffaires?: true
  /** Une entrée par couple en union libre. */
  couples: ComparaisonCouple[]
  warnings: string[]
  /** Au meilleur net : l'arbitrage rémunération / dividendes calculé pour chaque statut de société, à réutiliser tel quel. */
  optimisations?: Partial<Record<StatutSociete, OptimisationRemuneration>>
  /** CFE de l'année exonérée ou réduite d'après la date de création de l'activité comparée : ce qui est retenu. */
  noteCFE?: string
  /** Part de la CFE d'une année pleine comptée cette année (0 ou 0,5), quand elle n'est pas due en entier. */
  partCFE?: number
}

/**
 * Pourquoi aucun chiffre d'affaires ne donne le net visé dans une colonne du comparateur :
 * - « plafondMicro » : il faudrait dépasser les plafonds de la micro-entreprise ;
 * - « regimeMicroFerme » : l'activité est sortie du régime micro cette année-là ;
 * - « partageSelonLaGrille » : la société reprend la rémunération et les dividendes de la grille, son net ne suit pas
 *   le chiffre d'affaires ;
 * - « auDelaDeLaBorne » : même le chiffre d'affaires le plus haut essayé ne suffit pas ;
 * - « portageSansPrestations » : l'activité ne facture que de la vente, que le portage salarial ne permet pas.
 */
export type RaisonHorsDePortee = "plafondMicro" | "regimeMicroFerme" | "partageSelonLaGrille" | "auDelaDeLaBorne" | "portageSansPrestations"

/** Le chiffre d'affaires d'une colonne du comparateur qui donne le net visé. */
export interface ChiffreDAffairesDUnStatut {
  statut: StatutCompare
  libelle: string
  /** La colonne est la situation telle que saisie (voir `ScenarioStatut`). */
  telleQueSaisie: boolean
  /** Chiffre d'affaires annuel de l'activité, en euros entiers ; 0 si le net visé est atteint sans chiffre d'affaires ; `null` hors de portée. */
  chiffreDAffaires: number | null
  /** Net du foyer obtenu avec ce chiffre d'affaires (au moins le net visé) ; `null` hors de portée. */
  netApresImpots: number | null
  horsDePortee?: RaisonHorsDePortee
}

/** « Quel chiffre d'affaires pour un net visé ? » : pour un net du foyer visé, le chiffre d'affaires nécessaire dans chaque colonne du comparateur. */
export interface ChiffreDAffairesPourUnNet {
  netVise: number
  /** Chiffre d'affaires de l'année saisi pour l'activité, référence des écarts. */
  chiffreDAffairesSaisi: number
  colonnes: ChiffreDAffairesDUnStatut[]
  warnings: string[]
}

/** Formats de fichier texte que l'application sait enregistrer ou ouvrir (exports, sauvegardes groupées). */
export type FormatFichierTexte = "csv" | "markdown" | "json"


/** Résultat de toute la simulation pour une rémunération donnée, le reste du bénéfice étant versé en dividendes. */
export interface PointRemuneration {
  remunerationNette: number
  dividendes: number
  netApresImpots: number
  cotisationsSociales: number
  impotSocietes: number
  impotSurLeRevenu: number
  /** Contributions sur les hauts revenus (ADR 022) ; 0 sans elles. */
  contributionsHautsRevenus: number
  prelevementsSociaux: number
  /** Trimestres de retraite validés par le dirigeant (4 au maximum). */
  trimestres: number
}

export interface OptimisationRemuneration {
  statut: StatutSociete
  /** Rémunération nette la plus haute que la société peut verser sans devenir déficitaire. */
  remunerationMaximale: number
  /** Points de la courbe, par rémunération croissante. */
  points: PointRemuneration[]
  /** Rémunération au meilleur net du foyer. */
  meilleur: PointRemuneration | null
  /** Meilleur net parmi les rémunérations qui valident 4 trimestres de retraite ; `null` si aucune n'y parvient. */
  meilleurAvecRetraite: PointRemuneration | null
  warnings: string[]
}

/** Stratégies de distribution comparées sur toutes les années de la session (voir l'ADR 014). */
export type StrategieDeDistribution = "toutDistribuer" | "garderPuisDistribuer" | "lisser"

/** Une année d'une stratégie de distribution, montants arrondis. */
export interface AnneeDUneStrategie {
  annee: number
  /** Dividendes versés par la société cette année. */
  dividendes: number
  /** Net après impôts de tous les foyers de la simulation. */
  netApresImpots: number
  /** Cotisations, impôt sur les sociétés, impôt sur le revenu et prélèvements sociaux de toute la simulation. */
  totalPrelevements: number
  /** Réserves distribuables de la société au 31 décembre. */
  reservesALaFin: number
}

/** Une stratégie de distribution sur toutes les années, montants arrondis. */
export interface ResultatDUneStrategie {
  strategie: StrategieDeDistribution
  libelle: string
  netCumule: number
  prelevementsCumules: number
  /** Réserves distribuables laissées dans la société à la fin de la dernière année : pas encore imposées au nom du foyer. */
  reservesALaFin: number
  annees: AnneeDUneStrategie[]
  warnings: string[]
}

/** Les stratégies de distribution d'une activité devenue SASU ou EURL. */
export interface StrategiesDUnStatut {
  statut: StatutSociete
  strategies: ResultatDUneStrategie[]
  /** Stratégie au meilleur net cumulé ; `null` si elles se valent à l'euro près. */
  meilleure: StrategieDeDistribution | null
}

/** « Sur toutes les années » : les stratégies de distribution de l'activité comparée, en SASU et en EURL. */
export interface StrategiesDeDistribution {
  /** Années simulées, de la plus ancienne à la plus récente. */
  annees: number[]
  /** Part du bénéfice distribuable gardée chaque année dans « Garder puis distribuer » (0 à 1). */
  partMiseEnReserve: number
  statuts: StrategiesDUnStatut[]
  /** Hypothèses et années non simulées. */
  notes: string[]
}

export interface SanitizationReport {
  entitiesRemoved: number
  relationshipsRemoved: number
  flowsRemoved: number
  /** Réglages du comparateur invalides (hors limites, mal formés), écartés un par un. */
  reglagesRemoved: number
  /** Professions inconnues des règles, écartées : l'activité redevient non réglementée (voir l'ADR 015). */
  professionsRemoved: number
  /** Années en double écartées (la première occurrence est gardée), qu'elles aient eu des flux ou non. */
  anneesEcartees: number[]
  /** Points à vérifier après la conversion d'un fichier d'un format précédent. */
  migrationNotes: string[]
}

export type ExportableState = {
  /** Nom de la simulation ; absent des exports d'avant son ajout. */
  name?: string
  entities: Entity[]
  relationships: Relationship[]
  annees: AnneeSimulee[]
  /** Réglages du comparateur, facultatifs. */
  comparateur?: Comparateur
  /** Résultats de chaque année, à titre d'information : ils sont recalculés à l'import. */
  simulation?: SimulationPluriannuelle | null
  simulationError?: string | null
  exportedAt?: string
  /** Version de l'application qui a écrit le fichier, si elle l'indique. */
  appVersion?: string
}

export type NotificationPayload = {
  message: string
  type?: "success" | "info" | "warning" | "error"
}
