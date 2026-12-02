// src/backend/logic/outils/comparaison.ts
// Comparateur de statuts, son calcul à l'envers (chiffre d'affaires pour un net visé) et arbitrage rémunération /
// dividendes, avec les réglages du comparateur de la session :
// l'outil compare ce que l'utilisateur voit à l'écran, sauf réglages passés en paramètres pour essayer une variante.

import { z } from "zod"
import { EPARGNE_RETRAITE_DU_COMPARATEUR, estEntrepriseOuMicro, MODES_REPARTITION, RAISONS_DE_NON_RETENUE, STATUTS_SOCIETE, type ChiffreDAffairesDUnStatut, type ComparaisonOptions, type ComparaisonResult, type Entity, type PointRemuneration, type ScenarioStatut, type SessionState } from "../../../types.js"
import { vueDeLAnnee } from "../annees.js"
import { enTexteBrut } from "../format.js"
import { avecLaRemunerationDeLaGrille, optionsDuComparateur } from "../options-du-comparateur.js"
import type { SituationActuelle } from "../comparateur.js"
import { arbitrageDeLAnnee, chiffreDAffairesPourUnNetDeLAnnee, comparerStatutsDeLAnnee } from "../simulation-pluriannuelle.js"
import { anneeDeLaSession, arrondir, ErreurOutil, nomDe, trouverActeur } from "./commun.js"
import { AnneeSchema, EpargneRetraiteDuComparateurSchema, IdentifiantSchema, MontantSchema } from "./limites.js"
import { definirOutil, resultatSeul } from "./outil.js"
import { arrondirTout } from "./resultats.js"

/** L'activité demandée, ou celle ouverte dans le comparateur, ou la première de la session. */
function activiteDemandee(session: SessionState, activiteId: string | undefined): Entity {
  if (activiteId !== undefined) {
    const acteur = trouverActeur(session, activiteId)
    if (acteur.type === "person") throw new ErreurOutil(`« ${acteur.name} » est une personne : le comparateur porte sur une activité (société, EI ou micro-entreprise).`)
    if (acteur.type === "portage") throw new ErreurOutil(`« ${acteur.name} » est déjà en portage salarial : le comparateur ne convertit pas encore une activité en portage dans les autres statuts. Son résultat : simuler ou expliquer_resultat.`)
    if (acteur.type === "bien-loue") throw new ErreurOutil(`« ${acteur.name} » est un bien loué : le comparateur porte sur une activité (société, EI ou micro-entreprise), et le bien reste le même dans chaque colonne. Son résultat : expliquer_resultat.`)
    return acteur
  }
  const activites = session.entities.filter(estEntrepriseOuMicro)
  const activite = activites.find(a => a.id === session.comparateur?.activiteComparee) ?? activites[0]
  if (!activite) throw new ErreurOutil("La simulation ne contient aucune activité à comparer : proposez-en une avec proposer_acteur.")
  return activite
}

const ParametresVariante = {
  activiteId: IdentifiantSchema.optional().describe("Identifiant de l'activité ; par défaut, celle du comparateur de l'application."),
  annee: AnneeSchema.optional().describe("Année ; par défaut, la plus récente de la simulation.")
}

/** Les réglages enregistrés de l'activité pour l'année, comme le comparateur de l'application les affiche. */
function optionsEnregistrees(session: SessionState, activiteId: string | undefined, annee: number | undefined): { options: ComparaisonOptions; annee: number; activite: Entity } {
  const anneeRetenue = anneeDeLaSession(session, annee)
  const activite = activiteDemandee(session, activiteId)
  const options = optionsDuComparateur(vueDeLAnnee(session, anneeRetenue), activite.id, session.comparateur?.reglagesParActivite[activite.id])
  return { options, annee: anneeRetenue, activite }
}

// ===================================================================================
// == comparer_statuts
// ===================================================================================

const ScenarioSchema = z.object({
  statut: z.string(),
  libelle: z.string(),
  actuel: z.boolean(),
  telleQueSaisie: z.boolean(),
  netApresImpots: z.number(),
  totalPrelevements: z.number(),
  cotisationsSociales: z.number(),
  impotSocietes: z.number(),
  impotSurLeRevenu: z.number(),
  prelevementsSociaux: z.number(),
  resultatConserveActivite: z.number(),
  ecartDeFrais: z.number(),
  nonRetenue: z.enum(RAISONS_DE_NON_RETENUE).nullable().describe("Pourquoi la colonne n'est jamais désignée meilleur statut ; null si elle peut l'être."),
  horsPlafond: z.boolean(),
  remunerationDemandee: z.number().nullable().describe("SASU, EURL : la rémunération demandée, quand elle dépassait ce que la société peut verser sans déficit ; remunerationRetenue est alors ce maximum."),
  remunerationNonCouverte: z.boolean().describe("SASU, EURL : la grille verse une rémunération supérieure au bénéfice ; colonne jamais désignée meilleur statut."),
  perteConservee: z.number().describe("SASU, EURL : perte de l'année restée dans la société (0 sans perte). Le meilleur statut se désigne sur netApresImpots moins cette perte."),
  protectionSociale: z.object({ etoiles: z.number(), trimestres: z.number(), resume: z.string() }),
  remunerationRetenue: z.number().nullable(),
  epargneRetraite: z
    .object({ verse: z.number(), surSesPlafonds: z.number(), surLePlafondDuConjoint: z.number(), duRevenuProfessionnel: z.number(), cadre: z.enum(["benefice", "remuneration"]).nullable(), impotEconomise: z.number() })
    .nullable()
    .describe("Versements PER du dirigeant dans la colonne, compris dans le net : où ils se déduisent, et l'impôt économisé par le foyer ; null sans versement."),
  avertissements: z.array(z.string())
})

const resumeDuScenario = (s: ScenarioStatut): z.infer<typeof ScenarioSchema> => ({
  statut: s.statut,
  libelle: s.libelle,
  actuel: s.actuel,
  telleQueSaisie: s.telleQueSaisie,
  ...arrondirTout({ netApresImpots: s.netApresImpots, totalPrelevements: s.totalPrelevements, cotisationsSociales: s.cotisationsSociales, impotSocietes: s.impotSocietes, impotSurLeRevenu: s.impotSurLeRevenu, prelevementsSociaux: s.prelevementsSociaux, resultatConserveActivite: s.resultatConserveActivite, ecartDeFrais: s.ecartDeFrais.total }),
  nonRetenue: s.nonRetenue,
  horsPlafond: s.horsPlafond,
  remunerationDemandee: s.remunerationPlafonnee ? arrondir(s.remunerationPlafonnee.demandee) : null,
  remunerationNonCouverte: s.remunerationNonCouverte === true,
  perteConservee: arrondir(s.perteConservee ?? 0),
  protectionSociale: s.protectionSociale,
  remunerationRetenue: s.remunerationOptimale ? arrondir(s.remunerationOptimale.remunerationNette) : s.partage ? arrondir(s.partage.remunerationNette) : null,
  epargneRetraite: s.epargneRetraite
    ? {
        ...arrondirTout({ verse: s.epargneRetraite.verse, surSesPlafonds: s.epargneRetraite.surSesPlafonds, surLePlafondDuConjoint: s.epargneRetraite.surLePlafondDuConjoint, duRevenuProfessionnel: s.epargneRetraite.duRevenuProfessionnel?.montant ?? 0, impotEconomise: s.epargneRetraite.impotEconomise }),
        cadre: s.epargneRetraite.duRevenuProfessionnel?.cadre ?? null
      }
    : null,
  avertissements: s.warnings
})

/** Meilleur statut sous la situation saisie : l'écart, sa raison et la phrase du verdict de l'application. */
const SousLaSituationSchema = z.object({ ecart: z.number(), raison: z.enum(["trimestres", "statutActuelNonRetenu", "reglages"]), explication: z.string() })

function sousLaSituationSaisie({ sousLaSituationSaisie: sous }: ComparaisonResult): z.infer<typeof SousLaSituationSchema> | null {
  return sous ? { ecart: arrondir(sous.ecart), raison: sous.raison, explication: enTexteBrut(sous.explication) } : null
}

export const comparerStatuts = definirOutil({
  nom: "comparer_statuts",
  titre: "Comparer les statuts d'une activité",
  description: [
    "Simule une activité dans chaque statut (SASU, EURL, EI au réel, micro avec et sans versement libératoire, portage salarial), le reste inchangé, et désigne le meilleur net après impôts du foyer.",
    "Réglages enregistrés du comparateur ; les paramètres essaient une variante sans l'enregistrer (proposer_reglages_comparateur l'enregistre).",
    "La colonne telleQueSaisie est la situation saisie (net de simuler : situationNet). Les autres n'ajoutent aux charges que l'écart de frais de fonctionnement supposés avec le statut actuel (ecartDeFrais, négatif s'il en coûte moins). Hors partage grille, une société n'est telleQueSaisie qu'au meilleur net, quand l'arbitrage s'en écarte de moins de 100 € (pas de gain à annoncer). Si le meilleur statut fait moins bien que la situation saisie, sousLaSituationNet dit de combien et pourquoi : reprenez-le. En partage grille, chaque société reprend la rémunération de la grille. Sans chiffre d'affaires, meilleur est null.",
    "Montants annuels en euros, arrondis, pour tous les foyers ; resultatConserveActivite porte sur l'activité seule ; remunerationRetenue est la rémunération nette annuelle du dirigeant.",
    "Pas de colonne micro pour un auxiliaire médical (CARPIMKO) : la raison est dans les avertissements."
  ].join(" "),
  lecture: true,
  parametres: z.strictObject({
    ...ParametresVariante,
    mode: z.enum(MODES_REPARTITION).optional().describe("Partage du bénéfice en SASU et EURL : meilleurNet (rémunération au meilleur net, reste en dividendes), dividendes (rémunération saisie, reste en dividendes), remuneration (tout), personnalisee (rémunération saisie et part distribuée), grille (montants saisis)."),
    remunerationNette: MontantSchema.optional().describe("Rémunération nette annuelle du dirigeant, en euros (modes dividendes et personnalisee) ; plafonnée à ce que la société peut verser."),
    partDistribuee: z.number().min(0).max(1).optional().describe("Mode personnalisee : part du bénéfice distribuable versée en dividendes, de 0 à 1."),
    avecRetraite: z.boolean().optional().describe("Mode meilleurNet : exiger 4 trimestres de retraite."),
    partBncPrestations: z.number().min(0).max(1).optional().describe("Part BNC des prestations si l'activité devient une micro-entreprise, de 0 à 1."),
    epargneRetraite: EpargneRetraiteDuComparateurSchema.optional()
  }),
  resultat: z.object({ annee: z.number(), activiteId: z.string(), activite: z.string(), reglages: z.object({ mode: z.string(), remunerationNette: z.number(), partDistribuee: z.number(), avecRetraite: z.boolean(), retraiteEn: z.partialRecord(z.enum(STATUTS_SOCIETE), z.boolean()).optional().describe("Choix des 4 trimestres propre à une colonne de société, qui l'emporte sur avecRetraite."), partBncPrestations: z.number(), epargneRetraite: z.enum(EPARGNE_RETRAITE_DU_COMPARATEUR) }), meilleur: z.string().nullable(), situationNet: z.number().nullable(), sousLaSituationNet: SousLaSituationSchema.nullable(), scenarios: z.array(ScenarioSchema), couples: z.array(z.object({ personnes: z.array(z.string()), netActuel: z.number(), netMaries: z.number() })), notes: z.array(z.string()) }),
  executer: (session, { activiteId, annee, mode, remunerationNette, partDistribuee, avecRetraite, partBncPrestations, epargneRetraite }) => {
    const enregistrees = optionsEnregistrees(session, activiteId, annee)
    const base = enregistrees.options
    const repartition = { ...base.repartition, ...(mode ? { mode } : {}), ...(partDistribuee === undefined ? {} : { partDistribuee }), ...(avecRetraite === undefined ? {} : { avecRetraite, retraiteEn: undefined }) }
    // En mode grille, toutes les sociétés reprennent la rémunération de la grille, comme dans le comparateur.
    const options = avecLaRemunerationDeLaGrille({ ...base, repartition, remunerationNette: remunerationNette ?? base.remunerationNette, partBncPrestations: partBncPrestations ?? base.partBncPrestations, epargneRetraite: epargneRetraite ?? base.epargneRetraite }, vueDeLAnnee(session, enregistrees.annee))
    const comparaison = comparerStatutsDeLAnnee(session, options, enregistrees.annee)
    return resultatSeul({
      annee: enregistrees.annee,
      activiteId: enregistrees.activite.id,
      activite: enregistrees.activite.name,
      reglages: { mode: repartition.mode, remunerationNette: arrondir(options.remunerationNette), partDistribuee: repartition.partDistribuee, avecRetraite: repartition.avecRetraite ?? false, ...(repartition.retraiteEn ? { retraiteEn: repartition.retraiteEn } : {}), partBncPrestations: options.partBncPrestations, epargneRetraite: options.epargneRetraite ?? "simulation" },
      meilleur: comparaison.meilleur,
      situationNet: comparaison.situationSaisie ? arrondir(comparaison.situationSaisie.netApresImpots) : null,
      sousLaSituationNet: sousLaSituationSaisie(comparaison),
      scenarios: comparaison.scenarios.map(resumeDuScenario),
      couples: comparaison.couples.map(c => ({ personnes: c.personIds.map(id => nomDe(session, id)), netActuel: arrondir(c.netApresImpotsActuel), netMaries: arrondir(c.netApresImpotsMaries) })),
      notes: [...comparaison.warnings, ...(comparaison.noteCFE ? [comparaison.noteCFE] : [])]
    })
  }
})

// ===================================================================================
// == chiffre_affaires_pour_net_vise
// ===================================================================================

const ColonneALEnversSchema = z.object({
  statut: z.string(),
  libelle: z.string(),
  telleQueSaisie: z.boolean(),
  chiffreDAffaires: z.number().nullable(),
  chiffreDAffairesMensuel: z.number().nullable(),
  netApresImpots: z.number().nullable(),
  horsDePortee: z.enum(["plafondMicro", "regimeMicroFerme", "partageSelonLaGrille", "auDelaDeLaBorne", "portageSansPrestations"]).nullable()
})

const resumeDeLaColonne = (c: ChiffreDAffairesDUnStatut): z.infer<typeof ColonneALEnversSchema> => ({
  statut: c.statut,
  libelle: c.libelle,
  telleQueSaisie: c.telleQueSaisie,
  chiffreDAffaires: c.chiffreDAffaires,
  chiffreDAffairesMensuel: c.chiffreDAffaires === null ? null : arrondir(c.chiffreDAffaires / 12),
  netApresImpots: c.netApresImpots === null ? null : arrondir(c.netApresImpots),
  horsDePortee: c.horsDePortee ?? null
})

export const chiffreAffairesPourNetVise = definirOutil({
  nom: "chiffre_affaires_pour_net_vise",
  titre: "Chiffre d'affaires pour un net visé",
  description: [
    "Calcul à l'envers de comparer_statuts : pour un net après impôts visé (tous les foyers, comme situationNet), le chiffre d'affaires annuel de l'activité qu'il faut dans chaque statut, avec les réglages enregistrés du comparateur, à l'euro près.",
    "Le chiffre d'affaires saisi est mis à l'échelle (mêmes mois, mêmes natures), le reste de la simulation inchangé. 0 : net déjà atteint sans chiffre d'affaires. null : horsDePortee dit pourquoi (plafondMicro, regimeMicroFerme, partageSelonLaGrille où la grille fixe rémunération et dividendes : essayez mode meilleurNet, auDelaDeLaBorne, portageSansPrestations)."
  ].join(" "),
  lecture: true,
  parametres: z.strictObject({
    netVise: MontantSchema.min(1, "Net visé : au moins 1 €.").describe("Net annuel visé du foyer, en euros."),
    ...ParametresVariante,
    mode: z.enum(MODES_REPARTITION).optional().describe("Partage du bénéfice en SASU et EURL, comme dans comparer_statuts ; par défaut, celui enregistré.")
  }),
  resultat: z.object({ annee: z.number(), activiteId: z.string(), activite: z.string(), netVise: z.number(), chiffreDAffairesSaisi: z.number(), colonnes: z.array(ColonneALEnversSchema), notes: z.array(z.string()) }),
  executer: (session, { netVise, activiteId, annee, mode }) => {
    const enregistrees = optionsEnregistrees(session, activiteId, annee)
    const options = mode ? { ...enregistrees.options, repartition: { ...enregistrees.options.repartition, mode } } : enregistrees.options
    const calcul = chiffreDAffairesPourUnNetDeLAnnee(session, options, netVise, enregistrees.annee)
    return resultatSeul({
      annee: enregistrees.annee,
      activiteId: enregistrees.activite.id,
      activite: enregistrees.activite.name,
      netVise: calcul.netVise,
      chiffreDAffairesSaisi: calcul.chiffreDAffairesSaisi,
      colonnes: calcul.colonnes.map(resumeDeLaColonne),
      notes: calcul.warnings
    })
  }
})

// ===================================================================================
// == optimiser_remuneration
// ===================================================================================

const PointSchema = z.object({ remunerationNette: z.number(), dividendes: z.number(), netApresImpots: z.number(), cotisationsSociales: z.number(), impotSocietes: z.number(), impotSurLeRevenu: z.number(), prelevementsSociaux: z.number(), trimestres: z.number() })

const resumeDuPoint = (p: PointRemuneration): z.infer<typeof PointSchema> => ({ ...arrondirTout({ remunerationNette: p.remunerationNette, dividendes: p.dividendes, netApresImpots: p.netApresImpots, cotisationsSociales: p.cotisationsSociales, impotSocietes: p.impotSocietes, impotSurLeRevenu: p.impotSurLeRevenu, prelevementsSociaux: p.prelevementsSociaux }), trimestres: p.trimestres })

/** Points de la courbe gardés dans le résultat : assez pour en voir la forme, sans la centaine de points calculés. */
const POINTS_DE_LA_COURBE = 11

/** Quelques points régulièrement espacés de la courbe, le premier et le dernier compris. */
export function echantillon<T>(points: T[], nombre: number): T[] {
  if (points.length <= nombre) return points
  const indices = new Set(Array.from({ length: nombre }, (_, i) => Math.round((i * (points.length - 1)) / (nombre - 1))))
  return [...indices].map(i => points[i])
}

/** La situation actuelle de l'activité, comme un point de la courbe, avec son statut. */
const SituationSchema = PointSchema.extend({ statut: z.string(), remunerationNette: z.number().nullable(), dividendes: z.number().nullable() })

function resumeDeLaSituation({ scenario, remunerationNette, dividendes }: SituationActuelle): z.infer<typeof SituationSchema> {
  const montants = arrondirTout({ netApresImpots: scenario.netApresImpots, cotisationsSociales: scenario.cotisationsSociales, impotSocietes: scenario.impotSocietes, impotSurLeRevenu: scenario.impotSurLeRevenu, prelevementsSociaux: scenario.prelevementsSociaux })
  return { statut: scenario.statut, remunerationNette: remunerationNette === null ? null : arrondir(remunerationNette), dividendes: dividendes === null ? null : arrondir(dividendes), ...montants, trimestres: scenario.protectionSociale.trimestres }
}

/** Net d'un point moins celui de la situation actuelle : ce que le foyer gagnerait (ou perdrait, si négatif). */
const ecart = (point: PointRemuneration | null, actuelle: SituationActuelle | null) => (point && actuelle ? arrondir(point.netApresImpots - actuelle.scenario.netApresImpots) : null)

export const optimiserRemuneration = definirOutil({
  nom: "optimiser_remuneration",
  titre: "Arbitrer rémunération et dividendes",
  description: [
    "Pour une activité en SASU ou EURL (statut actuel ou étudié), cherche la rémunération nette du dirigeant au meilleur net après impôts du foyer (le reste du bénéfice en dividendes), et la meilleure qui valide 4 trimestres de retraite.",
    `Rend la rémunération maximale, ces deux points, ${POINTS_DE_LA_COURBE} points de la courbe et situationActuelle (telle que saisie, net de simuler), avec ecartAuMeilleur et ecartAuMeilleurAvecRetraite (le net que le foyer gagnerait). Montants annuels en euros, arrondis ; calcul à 100 € près.`,
    "Dans un autre statut que l'actuel, les points ajoutent aux charges l'écart de frais de fonctionnement supposés (ecartDeFrais, négatif s'il en coûte moins ; noteCFE si la CFE est réduite après une création).",
    "Les points ne distribuent que le bénéfice de l'année, alors que les dividendes saisis peuvent puiser dans les réserves : un écart négatif peut venir de là.",
    "Ne modifie rien : pour retenir une rémunération, proposez un flux director_remuneration mensuel (montant annuel / 12) et ajustez les dividends_payment ; l'aperçu de la proposition donne le net obtenu."
  ].join(" "),
  lecture: true,
  parametres: z.strictObject({ ...ParametresVariante, statut: z.enum(STATUTS_SOCIETE).describe("Statut de société étudié.") }),
  resultat: z.object({
    annee: z.number(),
    activiteId: z.string(),
    activite: z.string(),
    statut: z.string(),
    remunerationMaximale: z.number(),
    ecartDeFrais: z.number(),
    noteCFE: z.string().nullable(),
    situationActuelle: SituationSchema.nullable(),
    meilleur: PointSchema.nullable(),
    meilleurAvecRetraite: PointSchema.nullable(),
    ecartAuMeilleur: z.number().nullable(),
    ecartAuMeilleurAvecRetraite: z.number().nullable(),
    courbe: z.array(PointSchema),
    avertissements: z.array(z.string())
  }),
  executer: (session, { activiteId, annee, statut }) => {
    const { options, annee: anneeRetenue, activite } = optionsEnregistrees(session, activiteId, annee)
    const { optimisation, situationActuelle, ecartDeFrais, noteCFE } = arbitrageDeLAnnee(session, options, statut, anneeRetenue)
    return resultatSeul({
      annee: anneeRetenue,
      activiteId: activite.id,
      activite: activite.name,
      statut,
      remunerationMaximale: arrondir(optimisation.remunerationMaximale),
      ecartDeFrais: arrondir(ecartDeFrais),
      noteCFE: noteCFE ?? null,
      situationActuelle: situationActuelle ? resumeDeLaSituation(situationActuelle) : null,
      meilleur: optimisation.meilleur ? resumeDuPoint(optimisation.meilleur) : null,
      meilleurAvecRetraite: optimisation.meilleurAvecRetraite ? resumeDuPoint(optimisation.meilleurAvecRetraite) : null,
      ecartAuMeilleur: ecart(optimisation.meilleur, situationActuelle),
      ecartAuMeilleurAvecRetraite: ecart(optimisation.meilleurAvecRetraite, situationActuelle),
      courbe: echantillon(optimisation.points, POINTS_DE_LA_COURBE).map(resumeDuPoint),
      avertissements: optimisation.warnings
    })
  }
})
