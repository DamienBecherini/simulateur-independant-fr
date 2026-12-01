// src/lib/export-markdown.ts
// Rapport Markdown de la simulation, à lire tel quel ou à confier à une IA pour l'analyser : hypothèses et limites,
// acteurs et relations, flux saisis, résultats, comparateur de statuts et avertissements.

import { estSocieteIS, type ComparaisonOptions, type ComparaisonResult, type Company, type DeplacementsProfessionnels, type Entity, type FoyerFiscalResult, type FraisProfessionnelsResult, type MicroEntreprise, type ModeRepartition, type Person, type Relationship, type ScenarioStatut, type SimulationAnnuelle, type SimulationPluriannuelle, type SimulationReport } from "@/types"
import { conditionsDuPortageEnPhrase, defaultFraisFonctionnement, libellesEpargneRetraite, libellesRepartition, posteFraisLabels, quatreTrimestresExiges, statutsFrais } from "./comparateur-options"
import { dateDeCreationLisible, dispositifsDesAnnees, exonerationsDeZone, fluxParActeur, fraisProfessionnelsDesPersonnes, hypothesesDesExonerationsDeZone, issueDuVersementLiberatoire, libelleDeduction, libellePuissance, libelleRetenue, libelleVoiture, MOIS, lignesDesCotisations, natureActeur, nomDeLActeur, nomDuFoyer, origineDuRfr, pensionsDesPersonnes, reservesDeLAnnee, reservesDesAnnees, rfrDesAnnees, type LigneDeFlux } from "./export-commun"
import { HYPOTHESE_DES_PENSIONS, LIBELLE_ABATTEMENT_PENSIONS, precisionDeLAbattementDesPensions } from "@/backend/logic/pensions"
import { HYPOTHESE_DU_CAPITAL, regimeEnClair } from "@/backend/logic/revenus-fonciers-en-clair"
import { totalDesDeficits } from "@/backend/logic/revenus-fonciers"
import { epargneRetraiteDesFoyers, INTRODUCTION_DE_L_EPARGNE_RETRAITE } from "./epargne-retraite"
import { TITRE_DE_LA_MISE_EN_COMMUN } from "@/backend/logic/epargne-retraite"
import { blocDesHautsRevenus } from "@/backend/logic/hauts-revenus-en-clair"
import { libelleDuMois } from "@/backend/logic/mois-civil"
import { debutDansLaZone } from "@/backend/logic/exoneration-de-zone"
import { LIMITES, TITRE_DES_LIMITES } from "./limites-du-modele"
import { numeroterNotes } from "./notes"
import { raisonDeNonRetenue } from "./resume"
import { lignesDuBilanMontrees } from "./lignes-du-bilan"
import { libelleDuComparateur, lignesDuComparateurMontrees, type LigneDuComparateur } from "./lignes-du-comparateur"
import { professionDeLaFiche, statutEtProfession } from "./professions"
import { reglesDeLAnneeAffichee } from "./regles-affichees"
import { enTexteBrut, eurosEnTexteBrut, pourcentDeNombre } from "@/backend/logic/format"
import { CHAMPS_DU_FOYER, champsDuFoyerMontres, nombreDuFoyer, type ChampDuFoyer } from "@/backend/logic/champs-du-foyer"

/** Comparaison calculée à l'export pour l'activité choisie dans le comparateur, ou la raison de son absence. */
export type ComparaisonDuRapport = { nomActivite: string; options: ComparaisonOptions; resultat: ComparaisonResult } | { nomActivite: string; erreur: string }

export interface DonneesDuRapport {
  session: SimulationAnnuelle
  report: SimulationReport | null
  /** `null` quand la simulation ne contient aucune activité à comparer. */
  comparaison: ComparaisonDuRapport | null
  date: Date
  /** Toutes les années de la session : leur synthèse suit les résultats quand il y en a au moins deux. */
  pluriannuelle?: SimulationPluriannuelle | null
}

export { LIMITES }

// --- Mise en forme ---

const pourcentage = (ratio: number) => pourcentDeNombre(Math.round(ratio * 1000) / 10, 1)

/** Texte saisi par l'utilisateur, protégé pour qu'il ne casse ni un tableau ni la mise en forme. */
export function echapper(texte: string): string {
  // Chaque suite d'espaces qui contient un retour à la ligne devient une espace (une seule expression `\s+`, sans retour
  // arrière sur un texte très long), puis les caractères de Markdown sont protégés.
  return texte.replace(/\s+/g, espaces => (/[\r\n]/.test(espaces) ? " " : espaces)).replace(/([\\`*_[\]<>|#])/g, String.raw`\$1`)
}

function tableau(entete: string[], lignes: string[][], alignesADroite: number[] = []): string {
  const separateur = entete.map((_, i) => (alignesADroite.includes(i) ? "---:" : "---"))
  return [entete, separateur, ...lignes].map(cellules => `| ${cellules.join(" | ")} |`).join("\n")
}

const colonnesNumeriques = (de: number, a: number) => Array.from({ length: a - de + 1 }, (_, i) => de + i)

const kilometres = (km: number) => `${km.toLocaleString("fr-FR").replace(/\s/g, " ")} km`

const ouiNon = (valeur: boolean) => (valeur ? "oui" : "non")

// --- Acteurs et relations ---

/** Frais réels saisis sur une personne, en bref : le détail des trajets suit le tableau des acteurs. */
function detailDesFraisReels(person: Person): string {
  if (!person.fraisReels) return ""
  const { trajets, autresFrais } = person.fraisReels
  return ` ; frais réels saisis : ${trajets.length} trajet${trajets.length > 1 ? "s" : ""} domicile-travail, autres frais ${eurosEnTexteBrut(autresFrais)}`
}

/** Déplacements professionnels d'une activité, saisis en kilomètres par an. */
function detailDesDeplacements(deplacements: DeplacementsProfessionnels | undefined): string {
  return deplacements ? ` ; déplacements professionnels : ${kilometres(deplacements.kmParAn)} par an, ${libelleVoiture(deplacements)}` : ""
}

/** Plafond d'épargne retraite saisi dans la fiche d'une personne, avec l'année pour laquelle il vaut (la première de la simulation, sans année enregistrée). */
function detailDuPlafondEpargneRetraite(person: Person): string {
  if (person.plafondEpargneRetraite === undefined) return ""
  const pour = person.anneeDuPlafondEpargneRetraite === undefined ? "la première année" : String(person.anneeDuPlafondEpargneRetraite)
  return ` ; plafond d'épargne retraite saisi pour ${pour} : ${eurosEnTexteBrut(person.plafondEpargneRetraite)}`
}

function detailDeLActeur(entity: Entity, annee: number): string {
  if (entity.type === "person") return `${entity.fiscalParts.toLocaleString("fr-FR")} part${entity.fiscalParts > 1 ? "s" : ""} fiscale${entity.fiscalParts > 1 ? "s" : ""}${detailDuPlafondEpargneRetraite(entity)}${detailDesFraisReels(entity)}`
  if (entity.type === "portage") return "Prestations facturées par une société de portage, qui verse le salaire"
  if (entity.type === "bien-loue") return entity.optionReel ? "Location nue, option pour le régime réel" : "Location nue, micro-foncier si les loyers du foyer le permettent"
  const creee = detailCommunDesActivites(entity, annee)
  if (entity.type === "company") return `${natureDeLaSociete(entity)}${creee}`
  return `${detailDeLaMicroEntreprise(entity)}${creee}${entity.horsPlafondAnneePrecedente ? " ; au-delà des plafonds l'année d'avant la simulation" : ""}`
}

/** Ce que les activités ont en commun : date de création, profession, déplacements professionnels. */
function detailCommunDesActivites(entity: Company | MicroEntreprise, annee: number): string {
  const creation = dateDeCreationLisible(entity)
  const profession = professionDeLaFiche(entity, reglesDeLAnneeAffichee(annee))
  return `${creation ? ` ; créée en ${creation}` : ""}${profession ? ` ; profession : ${profession}` : ""}${detailDesDeplacements(entity.deplacementsProfessionnels)}${detailDeLImplantation(entity)}`
}

/**
 * Activité déclarée implantée en zone franche urbaine ou en quartier prioritaire (ADR 017), son installation dans la zone
 * quand elle a suivi la création, et la part de son chiffre d'affaires qui y est réalisée.
 */
function detailDeLImplantation(entity: Company | MicroEntreprise): string {
  const zone = entity.implantationEnZone
  if (!zone) return ""
  const part = zone.partDuChiffreDAffaires ?? 1
  const installation = debutDansLaZone(entity)?.installation
  return ` ; implantée en zone franche urbaine (ZFU-TE) ou en quartier prioritaire (QPV)${installation ? `, installée dans la zone en ${libelleDuMois(installation)}` : ""}${part < 1 ? `, pour ${pourcentage(part)} de son chiffre d'affaires` : ""}`
}

/** Société à l'IS (capital, réserves de départ) ou entreprise individuelle au régime réel. */
function natureDeLaSociete(entity: Company): string {
  if (!estSocieteIS(entity.legalStatus)) return "Entreprise individuelle au régime réel"
  const reserves = entity.reservesInitiales ? `, réserves au début de la simulation ${eurosEnTexteBrut(entity.reservesInitiales)}` : ""
  return `Société à l'impôt sur les sociétés, capital social ${eurosEnTexteBrut(entity.capitalSocial)}${reserves}`
}

/** ACRE, versement libératoire et revenu fiscal de référence d'une micro-entreprise. */
function detailDeLaMicroEntreprise(entity: MicroEntreprise): string {
  const rfr = entity.rfrN2 === undefined ? "non renseigné" : eurosEnTexteBrut(entity.rfrN2)
  return `ACRE : ${entity.beneficieACRE ? "oui" : "non"} ; versement libératoire demandé : ${entity.opteVFL ? "oui" : "non"} ; revenu fiscal de référence N-2 : ${rfr}`
}

/** Trajets domicile-travail saisis sur les personnes, un par ligne ; rien quand aucune n'en a. */
function trajetsDesPersonnes(session: SimulationAnnuelle): string {
  const lignes = session.entities.flatMap(e => (e.type === "person" ? (e.fraisReels?.trajets ?? []).map((t, i) => [echapper(e.name), echapper(t.libelle) || `Trajet ${i + 1}`, kilometres(t.kmParTrajet), String(t.joursTravailles), libellePuissance(t.puissanceFiscale), ouiNon(t.electrique), ouiNon(t.distanceJustifiee)]) : []))
  if (lignes.length === 0) return ""
  const distanceMax = reglesDeLAnneeAffichee(session.annee).baremeKilometrique.domicileTravail.distanceMaxParTrajet
  const entete = ["Personne", "Trajet", "Aller simple", "Jours travaillés", "Puissance fiscale", "Électrique", `Distance au-delà de ${kilometres(distanceMax)} justifiée`]
  return `\n\n### Trajets domicile-travail\n\nUn aller-retour par jour travaillé, avec une voiture personnelle, pour les frais réels.\n\n${tableau(entete, lignes, [2, 3])}`
}

function sectionActeurs(session: SimulationAnnuelle): string {
  if (session.entities.length === 0) return "## Acteurs\n\nAucun acteur saisi."
  const lignes = session.entities.map(e => [echapper(e.name), natureActeur(e), detailDeLActeur(e, session.annee)])
  return `## Acteurs\n\n${tableau(["Nom", "Nature", "Détails"], lignes)}${trajetsDesPersonnes(session)}`
}

const relationsDeCouple: Partial<Record<Relationship["type"], string>> = { "Marié(e)": "mariés", "PACSé(e)": "pacsés", "En couple": "en couple (union libre, deux foyers fiscaux distincts)" }

function phraseDeRelation(session: SimulationAnnuelle, relation: Relationship): string {
  const de = echapper(nomDeLActeur(session, relation.fromId))
  const vers = echapper(nomDeLActeur(session, relation.toId))
  const couple = relationsDeCouple[relation.type]
  if (couple) return `${de} et ${vers} : ${couple}`
  if (relation.type === "Enfant") return `${vers} : enfant à charge de ${de}`
  // Rôle d'une personne dans une activité : la relation peut avoir été créée depuis l'une ou l'autre.
  const deEstUnePersonne = session.entities.find(e => e.id === relation.fromId)?.type === "person"
  const [personne, activite] = deEstUnePersonne ? [de, vers] : [vers, de]
  return `${personne} : ${relation.type.toLowerCase()} de « ${activite} »`
}

function sectionRelations(session: SimulationAnnuelle): string {
  if (session.relationships.length === 0) return "## Relations\n\nAucune relation saisie."
  return `## Relations\n\n${session.relationships.map(r => `- ${phraseDeRelation(session, r)}`).join("\n")}`
}

// --- Flux saisis ---

/** Répartition d'un flux sur l'année : « 12 × 3 000 € » s'il est constant, sinon les mois concernés. */
export function repartition(mois: number[]): string {
  if (mois.every(m => m === mois[0]) && mois[0] !== 0) return `12 × ${eurosEnTexteBrut(mois[0])}`
  const remplis = mois.map((m, i) => [MOIS[i].toLowerCase(), m] as const).filter(([, m]) => m !== 0)
  return remplis.length === 0 ? "—" : remplis.map(([nom, m]) => `${nom} ${eurosEnTexteBrut(m)}`).join(", ")
}

const ligneDeFlux = (l: LigneDeFlux) => [l.libelle, l.sortie ? "Sortie" : "Entrée", eurosEnTexteBrut(l.total), repartition(l.mois)]

function sectionFlux(session: SimulationAnnuelle): string {
  const acteurs = fluxParActeur(session)
  if (acteurs.length === 0) return "## Flux saisis\n\nAucun flux saisi dans la grille."
  const blocs = acteurs.map(({ entity, lignes }) => `### ${echapper(entity.name)} (${natureActeur(entity)})\n\n${tableau(["Flux", "Sens", "Total annuel", "Répartition"], lignes.map(ligneDeFlux), [2])}`)
  return `## Flux saisis\n\nMontants saisis dans la grille mensuelle, additionnés sur l'année.\n\n${blocs.join("\n\n")}`
}

// --- Résultats ---

function sousSectionBilan(report: SimulationReport): string {
  // Les lignes de la table commune (`LIGNES_DU_BILAN`) que le rapport montre : toutes.
  const lignes = lignesDuBilanMontrees("markdown", report).map(({ ligne, valeur }) => {
    const texte = ligne.taux ? (valeur === null ? "—" : pourcentage(valeur)) : eurosEnTexteBrut(valeur ?? 0)
    return ligne.fort ? [`**${ligne.libelle}**`, `**${texte}**`] : [ligne.libelle, texte]
  })
  return `### Bilan\n\n${tableau(["Indicateur", "Montant"], lignes, [1])}`
}

function sousSectionActivites(session: SimulationAnnuelle, report: SimulationReport): string {
  if (report.activities.length === 0) return "### Par activité\n\nAucune activité."
  const lignes = report.activities.map(a => [echapper(a.name), statutEtProfession(a), eurosEnTexteBrut(a.chiffreAffaires), eurosEnTexteBrut(a.charges), eurosEnTexteBrut(a.cotisationsSociales), eurosEnTexteBrut(a.impotSocietes), eurosEnTexteBrut(a.revenuVerse), eurosEnTexteBrut(a.resultatConserve), a.beneficiaireIds.map(id => echapper(nomDeLActeur(session, id))).join(", ") || "—"])
  return `### Par activité\n\n${tableau(["Activité", "Statut", "Chiffre d'affaires", "Charges", "Cotisations sociales", "Impôt sur les sociétés", "Versé aux personnes", "Conservé", "Bénéficiaires"], lignes, colonnesNumeriques(2, 7))}`
}

const imposition = { pfu: "prélèvement forfaitaire unique", bareme: "barème progressif" }

/** Les foyers, avec les champs de la table commune (`CHAMPS_DU_FOYER`) que le rapport montre ; le net en gras. */
function sousSectionFoyers(session: SimulationAnnuelle, report: SimulationReport): string {
  if (report.foyers.length === 0) return "### Par foyer fiscal\n\nAucun foyer fiscal."
  const champs = champsDuFoyerMontres("markdown", report.foyers)
  const cellule = (f: FoyerFiscalResult, champ: ChampDuFoyer): string => {
    if (champ === "optionDividendes") return f.optionDividendes ? imposition[f.optionDividendes] : "—"
    if (champ === "totalParts") return f.totalParts.toLocaleString("fr-FR")
    const montant = eurosEnTexteBrut(nombreDuFoyer(f, champ))
    return champ === "netApresImpots" ? `**${montant}**` : montant
  }
  const lignes = report.foyers.map(f => [echapper(nomDuFoyer(session, f)), ...champs.map(champ => cellule(f, champ))])
  // Tout s'aligne à droite, sauf le nom du foyer et le texte de l'imposition des dividendes.
  const aDroite = champs.flatMap((champ, i) => (champ === "optionDividendes" ? [] : [i + 1]))
  return `### Par foyer fiscal\n\n${tableau(["Foyer (membres)", ...champs.map(champ => CHAMPS_DU_FOYER[champ].libelle)], lignes, aDroite)}`
}

function sectionResultats(session: SimulationAnnuelle, report: SimulationReport | null): string {
  if (!report) return "## Résultats\n\nRésultats indisponibles : la simulation n'a pas pu être calculée."
  const sousSections = [
    sousSectionBilan(report),
    sousSectionActivites(session, report),
    sousSectionCaisses(report),
    sousSectionReserves(report),
    sousSectionDeplacements(report),
    sousSectionVersementLiberatoire(report),
    sousSectionDispositifs(report),
    sousSectionExonerationsDeZone(report),
    sousSectionFoyers(session, report),
    sousSectionHautsRevenus(session, report),
    sousSectionEpargneRetraite(session, report),
    sousSectionPensions(report),
    sousSectionBiensLoues(session, report),
    sousSectionFraisProfessionnels(report)
  ].filter(Boolean)
  return `## Résultats ${report.annee} (règles fiscales ${report.anneeDesRegles})\n\nMontants annuels, avant les éventuelles dépenses personnelles.\n\n${sousSections.join("\n\n")}`
}

/** Les cotisations sociales de chaque activité, ligne à ligne : celles de l'écran, à l'euro, dont la somme est le total ; rien sans détail. */
function sousSectionCaisses(report: SimulationReport): string {
  const lignes = lignesDesCotisations(report).map(l => [echapper(l.activite), l.profession ?? "—", l.cotisation, eurosEnTexteBrut(l.montant), l.precision ? enTexteBrut(l.precision) : "—"])
  if (lignes.length === 0) return ""
  return `### Détail des cotisations\n\nLes cotisations sociales de chaque activité, ligne à ligne, comme à l'écran : leur somme est le total des cotisations sociales de l'activité.\n\n${tableau(["Activité", "Profession", "Cotisation", "Montant", "Précision"], lignes, [3])}`
}

/** Réserves des sociétés à l'IS : ce qui s'y ajoute ou en sort dans l'année, et ce qu'il en reste ; rien sans réserves. */
function sousSectionReserves(report: SimulationReport): string {
  const lignes = reservesDeLAnnee(report).map(({ activite, lecture: l }) => [echapper(activite), eurosEnTexteBrut(l.ajoutees), eurosEnTexteBrut(l.reserveLegaleDotee), eurosEnTexteBrut(l.prisesSurLesReserves), eurosEnTexteBrut(l.deficit), eurosEnTexteBrut(l.deficitImpute), `**${eurosEnTexteBrut(l.aLaFin)}**`, eurosEnTexteBrut(l.reserveLegale)])
  if (lignes.length === 0) return ""
  const entete = ["Société", "Ajouté aux réserves", "Dont réserve légale", "Dividendes pris sur les réserves", "Déficit de l'année", "Déficit antérieur déduit avant l'IS", "Réserves au 31 décembre", "Réserve légale"]
  return `### Réserves des sociétés\n\nBénéfices gardés dans la société d'une année sur l'autre : l'impôt sur les sociétés est payé, l'impôt du foyer le sera quand ils seront distribués.\n\n${tableau(entete, lignes, [1, 2, 3, 4, 5, 6, 7])}`
}

/** Dispositifs limités dans le temps de l'année (sortie du régime micro, ACRE…) ; rien quand aucun ne joue. */
function sousSectionDispositifs(report: SimulationReport): string {
  const notes = report.activities.flatMap(a => (a.dispositifs ?? []).map(note => `- ${echapper(a.name)} : ${echapper(note)}`))
  return notes.length > 0 ? `### Dispositifs dans le temps\n\n${notes.join("\n")}` : ""
}

/**
 * Bénéfices exonérés d'impôt en zone franche urbaine ou en quartier prioritaire (ADR 017), et ce que le calcul suppose :
 * les hypothèses que la fiche de l'activité montre à qui coche la case. Rien quand aucun bénéfice n'est exonéré.
 */
function sousSectionExonerationsDeZone(report: SimulationReport): string {
  const lignes = exonerationsDeZone(report).map(({ activite, regime, exoneration: e }) => [echapper(activite), regime, pourcentage(e.partExoneree), pourcentage(e.partDansLaZone), `**${eurosEnTexteBrut(e.beneficeExonere)}**`, e.plafond === undefined ? "aucun" : `${eurosEnTexteBrut(e.plafond)}${e.plafondAtteint ? " (atteint)" : ""}`])
  if (lignes.length === 0) return ""
  const hypotheses = hypothesesDesExonerationsDeZone(report).map(h => `- ${echapper(h)}`)
  const blocHypotheses = hypotheses.length > 0 ? `\n\nCe que ce calcul suppose :\n\n${hypotheses.join("\n")}` : ""
  const entete = ["Activité", "Régime", "Part du bénéfice exonérée", "Part du chiffre d'affaires dans la zone", "Bénéfice exonéré d'impôt", "Plafond de l'année"]
  return `### Exonération d'impôt en zone\n\nBénéfice exonéré d'impôt sur les bénéfices pour une activité implantée en zone franche urbaine (ZFU-TE) ou en quartier prioritaire (QPV), d'après sa date de création. Les conditions d'accès au régime ne sont pas vérifiées : voir les avertissements.\n\n${tableau(entete, lignes, [2, 3, 4, 5])}${blocHypotheses}`
}

/** Déplacements professionnels des activités au barème kilométrique, compris dans leurs charges ; rien sans déplacements. */
function sousSectionDeplacements(report: SimulationReport): string {
  const lignes = report.activities.flatMap(({ name, fraisDeDeplacement: d }) => (d ? [[echapper(name), kilometres(d.kilometres), eurosEnTexteBrut(d.montant), d.deductible ? "déductible" : "non déductible (micro-entreprise)"]] : []))
  if (lignes.length === 0) return ""
  return `### Déplacements professionnels\n\nAu barème kilométrique, compris dans les charges de l'activité.\n\n${tableau(["Activité", "Distance", "Montant", "Traitement"], lignes, [1, 2])}`
}

/** Micro-entreprises : le revenu fiscal de référence N-2 comparé au seuil du versement libératoire, et l'issue. */
function sousSectionVersementLiberatoire(report: SimulationReport): string {
  const lignes = report.activities.flatMap(({ name, versementLiberatoire: v }) => (v ? [[echapper(name), String(v.anneeRfr), v.rfrN2 === null ? "—" : eurosEnTexteBrut(v.rfrN2), origineDuRfr(v), `${eurosEnTexteBrut(v.plafondRfr)} (${v.partsFiscales.toLocaleString("fr-FR")} part${v.partsFiscales > 1 ? "s" : ""})`, issueDuVersementLiberatoire(v)]] : []))
  if (lignes.length === 0) return ""
  return `### Versement libératoire\n\n${tableau(["Micro-entreprise", "Année du revenu fiscal de référence", "Revenu fiscal de référence", "Origine", "Seuil", "Issue"], lignes, [2, 4])}`
}

/** Trajets au barème kilométrique d'une personne, voiture par voiture : « 5 CV : 6 800 km, 3 720 € ». */
function trajetsAuBareme(frais: FraisProfessionnelsResult): string {
  return frais.voitures.map(v => `${libelleVoiture(v)} : ${kilometres(v.distance)}, ${eurosEnTexteBrut(v.montant)}`).join(" ; ") || "—"
}

/**
 * Épargne retraite (PER) des foyers qui ont versé dans l'année : les lignes du bloc de leur carte, et la consigne de la
 * case 6QR d'un couple dont les plafonds sont mis en commun ; rien quand aucun foyer n'a versé.
 */
function sousSectionEpargneRetraite(session: SimulationAnnuelle, report: SimulationReport): string {
  const foyers = epargneRetraiteDesFoyers(report, id => nomDeLActeur(session, id))
  if (foyers.length === 0) return ""
  const lignes = foyers.flatMap(({ foyer, bloc }) => bloc.lignes.map(ligne => [echapper(nomDuFoyer(session, foyer)), echapper(ligne.libelle), ligne.nature === "economie" ? `**${enTexteBrut(ligne.valeur)}**` : enTexteBrut(ligne.valeur), ligne.precision ? echapper(enTexteBrut(ligne.precision)) : "—"]))
  const consignes = foyers.flatMap(({ foyer, bloc }) => (bloc.consigne ? [`- ${echapper(nomDuFoyer(session, foyer))} : **${TITRE_DE_LA_MISE_EN_COMMUN}** ${echapper(enTexteBrut(bloc.consigne))}`] : []))
  const blocConsignes = consignes.length > 0 ? `\n\n${consignes.join("\n")}` : ""
  return `### Épargne retraite (PER)\n\n${INTRODUCTION_DE_L_EPARGNE_RETRAITE}\n\n${tableau(["Foyer (membres)", "Ligne", "Montant", "Précision"], lignes, [2])}${blocConsignes}`
}

/**
 * Contributions sur les hauts revenus des foyers au-dessus du seuil (ADR 022) : les lignes du bloc « Hauts revenus » de
 * leur carte, puis les hypothèses du calcul ; rien quand aucun foyer ne dépasse le seuil.
 */
function sousSectionHautsRevenus(session: SimulationAnnuelle, report: SimulationReport): string {
  const foyers = report.foyers.flatMap(foyer => {
    const bloc = blocDesHautsRevenus(foyer, report.annee)
    return bloc ? [{ nom: echapper(nomDuFoyer(session, foyer)), bloc }] : []
  })
  if (foyers.length === 0) return ""
  const lignes = foyers.flatMap(({ nom, bloc }) => bloc.lignes.map(ligne => [nom, echapper(ligne.libelle), enTexteBrut(ligne.valeur), ligne.precision ? echapper(enTexteBrut(ligne.precision)) : "—"]))
  const hypotheses = foyers.flatMap(({ nom, bloc }) => bloc.hypotheses.map(hypothese => `- ${nom} : ${echapper(hypothese)}`))
  const blocHypotheses = hypotheses.length > 0 ? `\n\nCe que ce calcul suppose :\n\n${hypotheses.join("\n")}` : ""
  return `### Hauts revenus\n\nContribution exceptionnelle (CEHR) et contribution différentielle (CDHR) des foyers dont le revenu fiscal de référence dépasse le seuil.\n\n${tableau(["Foyer (membres)", "Ligne", "Montant", "Précision"], lignes, [2])}${blocHypotheses}`
}

/** Les biens loués nus et les revenus fonciers de chaque foyer (ADR 024) ; rien sans bien loué. */
function sousSectionBiensLoues(session: SimulationAnnuelle, report: SimulationReport): string {
  const biens = report.biens ?? []
  if (biens.length === 0) return ""
  const nom = (id: string) => report.persons.find(p => p.entityId === id)?.name ?? id
  const lignesDesBiens = biens.map(b => [echapper(b.name), echapper(b.proprietaireIds.map(nom).join(", ") || "aucun"), REGIME_DU_BIEN[b.regime], eurosEnTexteBrut(b.loyers), eurosEnTexteBrut(b.charges), eurosEnTexteBrut(b.interets), eurosEnTexteBrut(b.travauxEnergetiques), eurosEnTexteBrut(b.resultatAuReel)])
  const foyers = report.foyers.flatMap(f => (f.revenusFonciers ? [{ f, r: f.revenusFonciers }] : []))
  const lignesDesFoyers = foyers.map(({ f, r }) => [echapper(nomDuFoyer(session, f)), echapper(enTexteBrut(regimeEnClair(r))), eurosEnTexteBrut(r.revenuImposable), eurosEnTexteBrut(r.deficitsAnterieursImputes), eurosEnTexteBrut(r.deficitImpute), eurosEnTexteBrut(totalDesDeficits(r.deficitsRestants)), eurosEnTexteBrut(r.csgDeductible), eurosEnTexteBrut(r.prelevementsSociaux)])
  const parFoyer = foyers.length > 0 ? `\n\n${tableau(["Foyer (membres)", "Régime", "Revenu foncier imposable", "Déficits antérieurs imputés", "Déficit imputé sur le revenu global", "Déficits à reporter", "CSG déductible de l'année précédente", "Prélèvements sociaux"], lignesDesFoyers, [2, 3, 4, 5, 6, 7])}` : ""
  return `### Biens loués\n\nLocation nue : loyers charges non comprises, et le résultat au réel (loyers moins charges, intérêts et travaux). Le régime, le déficit et les prélèvements sociaux sont ceux du foyer du propriétaire. ${echapper(HYPOTHESE_DU_CAPITAL)}\n\n${tableau(["Bien", "Propriétaires", "Régime", "Loyers", "Charges", "Intérêts d'emprunt", "Travaux de rénovation énergétique", "Résultat au réel"], lignesDesBiens, [3, 4, 5, 6, 7])}${parFoyer}`
}

/** Libellé du régime d'un bien dans les exports. */
const REGIME_DU_BIEN: Record<NonNullable<SimulationReport["biens"]>[number]["regime"], string> = { micro: "micro-foncier", reel: "réel", mixte: "selon le foyer" }

/** Pensions des personnes qui en ont, et leur part de l'abattement de 10 % du foyer (ADR 023) ; rien sans pension. */
function sousSectionPensions(report: SimulationReport): string {
  const personnes = pensionsDesPersonnes(report)
  if (personnes.length === 0) return ""
  const lignes = personnes.map(({ name, pensionsDeRetraite, autresPensions, abattement }) => [echapper(name), eurosEnTexteBrut(pensionsDeRetraite), eurosEnTexteBrut(autresPensions), `− ${eurosEnTexteBrut(abattement.montant)}`, echapper(enTexteBrut(precisionDeLAbattementDesPensions(abattement)))])
  const entete = ["Personne", "Pensions de retraite", "Autres pensions", LIBELLE_ABATTEMENT_PENSIONS, "Précision"]
  return `### Pensions\n\nPensions de retraite, d'invalidité et pensions alimentaires reçues, au montant net imposable, et leur abattement de 10 % : au moins un minimum par personne, au plus un plafond pour le foyer.\n\n${tableau(entete, lignes, [1, 2, 3])}\n\n${echapper(HYPOTHESE_DES_PENSIONS)}`
}

/** Frais réels des personnes qui en ont saisi, face à la déduction forfaitaire ; rien quand aucune n'en a. */
function sousSectionFraisProfessionnels(report: SimulationReport): string {
  const personnes = fraisProfessionnelsDesPersonnes(report)
  if (personnes.length === 0) return ""
  const lignes = personnes.map(({ name, frais: f }) => [echapper(name), eurosEnTexteBrut(f.revenusSalariaux), eurosEnTexteBrut(f.deductionForfaitaire), eurosEnTexteBrut(f.fraisReels), `**${libelleRetenue(f)}** : ${eurosEnTexteBrut(f.deduction)}`, String(f.nombreDeTrajets), kilometres(f.distanceRetenue), trajetsAuBareme(f), eurosEnTexteBrut(f.autresFrais)])
  // Toutes les personnes d'un rapport ont les règles de la même année : la première donne le taux.
  const deduction = libelleDeduction(personnes[0].frais)
  const entete = ["Personne", "Revenus imposés comme des salaires", deduction, "Frais réels", "Retenue", "Trajets", "Distance retenue", "Trajets au barème, par voiture", "Autres frais"]
  return `### Frais professionnels\n\nSur les revenus imposés comme des salaires, la plus favorable de la ${deduction.toLowerCase()} et des frais réels.\n\n${tableau(entete, lignes, [1, 2, 3, 5, 6, 8])}`
}

// --- Toutes les années ---

/** Synthèse des années de la session, une ligne par année, puis le revenu fiscal de référence de chaque foyer et les dispositifs. */
function sectionToutesLesAnnees(session: SimulationAnnuelle, pluriannuelle: SimulationPluriannuelle | null | undefined): string {
  if (!pluriannuelle || pluriannuelle.annees.length < 2) return ""
  const lignes = pluriannuelle.annees.map(({ annee, report: r, erreur }) => (r ? [String(annee), String(r.anneeDesRegles), eurosEnTexteBrut(r.totalNetApresImpots), eurosEnTexteBrut(r.bilan.totalPrelevements), eurosEnTexteBrut(r.bilan.revenusAvantPrelevements)] : [String(annee), "—", `non calculée : ${echapper(erreur ?? "erreur inconnue")}`, "—", "—"]))
  const synthese = tableau(["Année", "Règles fiscales", "Net après impôts", "Total des prélèvements", "Revenus avant prélèvements"], lignes, [2, 3, 4])
  const rfr = rfrDesAnnees(session, pluriannuelle).map(({ annee, foyer, rfr }) => [String(annee), echapper(foyer), eurosEnTexteBrut(rfr)])
  const blocRfr = rfr.length > 0 ? `\n\n### Revenu fiscal de référence, année par année\n\n${tableau(["Année", "Foyer (membres)", "Revenu fiscal de référence"], rfr, [2])}` : ""
  const reserves = reservesDesAnnees(pluriannuelle).map(({ annee, activite, lecture }) => [String(annee), echapper(activite), eurosEnTexteBrut(lecture.aLaFin), eurosEnTexteBrut(lecture.reserveLegale)])
  const blocReserves = reserves.length > 0 ? `\n\n### Réserves des sociétés, année par année\n\n${tableau(["Année", "Société", "Réserves au 31 décembre", "Réserve légale"], reserves, [2, 3])}` : ""
  const dispositifs = dispositifsDesAnnees(pluriannuelle).map(({ annee, activite, note }) => `- ${annee}, ${echapper(activite)} : ${echapper(note)}`)
  const blocDispositifs = dispositifs.length > 0 ? `\n\n### Dispositifs dans le temps, année par année\n\n${dispositifs.join("\n")}` : ""
  return `## Toutes les années\n\nUne ligne par année de la session, avec les mêmes acteurs et la grille de chaque année.\n\n${synthese}${blocRfr}${blocReserves}${blocDispositifs}`
}

// --- Comparateur ---

function totalDesFrais(options: ComparaisonOptions): string {
  const frais = options.fraisFonctionnement ?? defaultFraisFonctionnement()
  const postes = Object.keys(posteFraisLabels) as (keyof typeof posteFraisLabels)[]
  const libelles = { SASU: "SASU", EURL: "EURL", EI: "EI au réel", micro: "micro-entreprise" }
  return statutsFrais.map(statut => `${libelles[statut]} ${eurosEnTexteBrut(postes.reduce((somme, poste) => somme + frais[statut][poste], 0))}`).join(", ")
}

/** Ce qu'on précise après la rémunération retenue d'une colonne : 4 trimestres hors d'atteinte, ou ce qu'ils coûtent en net. */
function precisionDeLaRemuneration({ retraiteHorsDAtteinte, coutDesQuatreTrimestres }: NonNullable<ScenarioStatut["remunerationOptimale"]>): string {
  if (retraiteHorsDAtteinte) return " (4 trimestres hors d'atteinte)"
  return coutDesQuatreTrimestres ? ` (4 trimestres : −${eurosEnTexteBrut(coutDesQuatreTrimestres)} de net)` : ""
}

/**
 * Au meilleur net, la rémunération retenue dans chaque colonne de société, avec ce que coûtent les 4 trimestres de
 * retraite : « SASU 12 300 € (4 trimestres : −1 234 € de net), EURL 9 800 € ».
 */
function remunerationsRetenues(scenarios: ScenarioStatut[]): string {
  const retenues = scenarios.flatMap(s => (s.remunerationOptimale ? [`${s.libelle} ${eurosEnTexteBrut(s.remunerationOptimale.remunerationNette)}${precisionDeLaRemuneration(s.remunerationOptimale)}`] : []))
  return retenues.length > 0 ? ` ; rémunération nette retenue : ${retenues.join(", ")}` : ""
}

/** La répartition choisie du bénéfice des sociétés, en une phrase. */
function descriptionRepartition(options: ComparaisonOptions, scenarios: ScenarioStatut[]): string {
  const { mode, partDistribuee } = options.repartition
  const exiges = quatreTrimestresExiges(options.repartition)
  const trimestres = exiges === true ? " parmi celles qui valident 4 trimestres de retraite" : exiges ? ` (${exiges}, parmi celles qui valident 4 trimestres de retraite)` : ""
  const remuneration = eurosEnTexteBrut(options.remunerationNette)
  const descriptions: Record<ModeRepartition, string> = {
    meilleurNet: `dans chaque statut, la rémunération nette au meilleur net du foyer${trimestres}, tout le bénéfice restant versé en dividendes${remunerationsRetenues(scenarios)}`,
    dividendes: `rémunération nette de ${remuneration}, tout le bénéfice restant versé en dividendes`,
    remuneration: "la plus haute rémunération que la société peut verser, sans dividendes",
    personnalisee: `rémunération nette de ${remuneration}, ${pourcentage(partDistribuee)} du bénéfice distribuable versé en dividendes, le reste conservé dans la société`,
    grille: `rémunération nette de ${remuneration}, dividendes saisis dans la grille`
  }
  return `${libellesRepartition[mode]} (${descriptions[mode]})`
}

function reglagesUtilises(options: ComparaisonOptions, scenarios: ScenarioStatut[]): string {
  return [
    `- Bénéfice de la société en SASU et EURL : ${descriptionRepartition(options, scenarios)}`,
    `- Épargne retraite (PER) : ${libellesEpargneRetraite[options.epargneRetraite ?? "simulation"]}`,
    `- En micro-entreprise, part des prestations de services en BNC : ${pourcentage(options.partBncPrestations)} (le reste en BIC)`,
    `- Frais de fonctionnement supposés : ${options.fraisFonctionnement ? totalDesFrais(options) : "aucun"} ; la grille contient déjà les frais réels du statut actuel, chaque autre statut ne reçoit que l'écart avec lui (aucun frais supposé en portage salarial, la société de portage s'en chargeant)`,
    `- Portage salarial, conditions de la société de portage : ${enTexteBrut(conditionsDuPortageEnPhrase(options.portage))}`
  ].join("\n")
}

function tableauDeComparaison(resultat: ComparaisonResult, nomActivite: string): string {
  const { scenarios } = resultat
  const signe = (montant: number) => eurosEnTexteBrut(montant).replace(/^(?!-)/, "+")
  const entete = (s: ScenarioStatut) => {
    const mentions = [s.telleQueSaisie ? "actuel" : null, s.statut === resultat.meilleur ? "meilleur net" : null, s.horsPlafond ? "non retenue : plafond dépassé" : null, s.regimeMicroFerme ? "plus accessible" : null, s.horsPlafond || s.regimeMicroFerme ? null : raisonDeNonRetenue(s)].filter(Boolean)
    return mentions.length > 0 ? `${s.libelle} (${mentions.join(", ")})` : s.libelle
  }
  // Les lignes de la table commune (`LIGNES_DU_COMPARATEUR`) que le rapport montre.
  const texte = (ligne: LigneDuComparateur, s: ScenarioStatut): string => {
    if (ligne.nature === "protection") return `${s.protectionSociale.etoiles}/5, ${s.protectionSociale.trimestres} trim. de retraite`
    const valeur = ligne.valeur(s, resultat)
    if (valeur === null) return "—"
    if (ligne.nature === "taux") return pourcentage(valeur)
    if (ligne.nature === "ecart" || (ligne.nature === "frais" && valeur !== 0)) return signe(valeur)
    return ligne.nature === "frais" ? "—" : eurosEnTexteBrut(valeur)
  }
  const lignes = lignesDuComparateurMontrees("markdown", resultat).map(ligne => {
    const libelle = libelleDuComparateur(ligne, echapper(nomActivite))
    return ligne.fort ? [`**${libelle}**`, ...scenarios.map(s => `**${texte(ligne, s)}**`)] : [libelle, ...scenarios.map(s => texte(ligne, s))]
  })
  return tableau(["Indicateur", ...scenarios.map(entete)], lignes, colonnesNumeriques(1, scenarios.length))
}

function notesDeComparaison(resultat: ComparaisonResult): string {
  const { notes } = numeroterNotes(resultat.scenarios.map(s => ({ id: s.statut, libelle: s.libelle, avertissements: s.warnings })))
  if (notes.length === 0) return ""
  return `\n\nNotes :\n\n${notes.map(n => `${n.numero}. ${n.colonnes.join(", ")} : ${echapper(n.texte)}`).join("\n")}`
}

function couplesEnUnionLibre(session: SimulationAnnuelle, resultat: ComparaisonResult): string {
  if (resultat.couples.length === 0) return ""
  const phrases = resultat.couples.map(c => `- ${c.personIds.map(id => echapper(nomDeLActeur(session, id))).join(" et ")} : impôt sur le revenu de ${eurosEnTexteBrut(c.impotSurLeRevenuActuel)} en union libre, ${eurosEnTexteBrut(c.impotSurLeRevenuMaries)} avec une imposition commune ; net après impôts de ${eurosEnTexteBrut(c.netApresImpotsActuel)}, contre ${eurosEnTexteBrut(c.netApresImpotsMaries)} mariés ou pacsés.`)
  return `\n\n### Et si le couple était marié ou pacsé ?\n\n${phrases.join("\n")}`
}

function sectionComparateur(session: SimulationAnnuelle, comparaison: ComparaisonDuRapport | null): string {
  if (!comparaison) return "## Comparateur de statuts\n\nAucune activité à comparer."
  const titre = `## Comparateur de statuts : « ${echapper(comparaison.nomActivite)} »`
  if ("erreur" in comparaison) return `${titre}\n\nComparaison indisponible : ${echapper(comparaison.erreur)}`
  const { options, resultat } = comparaison
  const intro = "L'activité est simulée dans chaque statut, le reste de la simulation restant identique. Les montants portent sur toute la simulation, sauf la ligne « Conservé », propre à l'activité. Comparaison calculée à l'export avec les réglages du comparateur :"
  const tableauOuAbsence = resultat.scenarios.length > 0 ? tableauDeComparaison(resultat, comparaison.nomActivite) + notesDeComparaison(resultat) : "Aucun statut comparé."
  const cfe = resultat.noteCFE ? `\n- ${echapper(resultat.noteCFE)}` : ""
  const saisie = resultat.situationSaisie ? `\n- Votre situation telle que saisie (${resultat.situationSaisie.libelle}) : ${eurosEnTexteBrut(resultat.situationSaisie.netApresImpots)} de net, comme dans les résultats${resultat.situationSaisie.perteConservee ? `, et ${eurosEnTexteBrut(resultat.situationSaisie.perteConservee)} de perte restée dans l'activité, déduite pour comparer` : ""}${resultat.situationSaisie.beneficeGarde ? ` ; ${eurosEnTexteBrut(resultat.situationSaisie.beneficeGarde)} gardés en plus dans l'activité, non comptés dans le net` : ""}` : ""
  // Un meilleur statut sous la situation saisie : la raison de l'écart, comme dans le verdict de l'application.
  const sous = resultat.sousLaSituationSaisie ? `\n- ${enTexteBrut(resultat.sousLaSituationSaisie.explication)}` : ""
  return `${titre}\n\n${intro}\n\n${reglagesUtilises(options, resultat.scenarios)}${cfe}${saisie}${sous}\n\n${tableauOuAbsence}${couplesEnUnionLibre(session, resultat)}`
}

// --- Avertissements ---

function sectionAvertissements(session: SimulationAnnuelle, report: SimulationReport | null, comparaison: ComparaisonDuRapport | null): string {
  const avertissements = [
    ...(report?.avertissements.map(echapper) ?? []),
    ...(report?.activities.flatMap(a => a.warnings.map(w => `${echapper(a.name)} : ${echapper(w)}`)) ?? []),
    ...(report?.foyers.flatMap(f => f.warnings.map(w => `Foyer ${echapper(nomDuFoyer(session, f))} : ${echapper(w)}`)) ?? []),
    ...(comparaison && "resultat" in comparaison ? comparaison.resultat.warnings.map(w => `Comparateur : ${echapper(w)}`) : [])
  ]
  return `## Avertissements\n\n${avertissements.length > 0 ? avertissements.map(a => `- ${a}`).join("\n") : "Aucun avertissement."}`
}

/** Le rapport complet, en Markdown. */
export function rapportMarkdown({ session, report, comparaison, date, pluriannuelle }: DonneesDuRapport): string {
  const dateTexte = date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })
  const regles = report ? `, année ${report.annee}, règles fiscales ${report.anneeDesRegles}` : `, année ${session.annee}`
  const entete = [
    `# Simulation « ${echapper(session.name)} »`,
    `Rapport exporté le ${dateTexte} depuis le Simulateur de revenus pour indépendants${regles}.`,
    "> Ce document décrit une simulation de revenus d'indépendants en France. Il se lit tel quel ou se confie à une IA (un assistant conversationnel) pour l'analyser : les montants sont annuels et en euros, sauf mention contraire.",
    `## ${TITRE_DES_LIMITES}\n\n${LIMITES.map(l => `- ${l}`).join("\n")}`
  ]
  const sections = [sectionActeurs(session), sectionRelations(session), sectionFlux(session), sectionResultats(session, report), sectionToutesLesAnnees(session, pluriannuelle), sectionComparateur(session, comparaison), sectionAvertissements(session, report, comparaison)].filter(Boolean)
  return enTexteBrut(`${[...entete, ...sections].join("\n\n")}\n`)
}
