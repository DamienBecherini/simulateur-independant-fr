// src/backend/logic/calculsAE.ts

import { euros, pourcentDeNombre } from "./format.js"
import type { ReglesFiscales, TauxMicro } from "./regles.js"

export interface EntreesMicro {
  caVente: number
  caServicesBic: number
  caServicesBnc: number
  beneficieACRE: boolean
  /**
   * Avec l'ACRE et une date de création connue : le chiffre d'affaires des seuls mois couverts par l'aide, et sa réduction.
   * Absents, la réduction de l'année (reductionACRE) porte sur tout le chiffre d'affaires.
   */
  caSousACRE?: ChiffreAffairesMicro
  reductionACRE?: number
  /** Part des plafonds du régime qui s'applique : moins de 1 l'année de création (prorata des jours d'activité). */
  prorataPlafonds?: number
  opteVFL: boolean
  /**
   * Les prestations BNC sont des soins exonérés de TVA (article 261, 4, 1° du CGI ; voir `soinsExoneresDeTVA` dans
   * les professions) : elles ne comptent pas pour la franchise en base.
   */
  soinsExoneresDeTVA?: boolean
  /** Le titulaire a d'autres micro-entreprises : les plafonds et la franchise de TVA se jugent sur leur ensemble. */
  entreprise?: EntrepriseDuTitulaire
}

/**
 * Les micro-entreprises d'un même titulaire ne forment qu'une entreprise individuelle : ses seuils s'apprécient sur le
 * chiffre d'affaires de toutes (service-public.fr, F33339 : « un seuil global » pour « l'ensemble des activités
 * exercées par l'entreprise », pour le régime micro comme pour la franchise de TVA).
 */
export interface EntrepriseDuTitulaire {
  /** Chiffre d'affaires réuni, celui de cette micro-entreprise compris. */
  chiffreAffaires: ChiffreAffairesMicro
  /** Le même, sans les soins exonérés de TVA de celles dont la profession en dispense. */
  chiffreAffairesSoumisALaTVA: ChiffreAffairesMicro
  /** Noms des micro-entreprises réunies, citées dans les avertissements. */
  activites: string[]
}

/** Chiffre d'affaires d'une micro-entreprise, par nature d'activité. */
export type ChiffreAffairesMicro = Pick<EntreesMicro, "caVente" | "caServicesBic" | "caServicesBnc">

export interface ResultatMicro {
  chiffreAffaires: number
  /** Cotisations sociales, contribution à la formation professionnelle comprise. */
  cotisationsSociales: number
  /** Contribution à la formation professionnelle, comprise dans les cotisations sociales : l'ACRE ne la réduit pas. */
  formationProfessionnelle: number
  /** Revenu soumis au barème de l'IR (nul si le versement libératoire est choisi). */
  revenuImposable: number
  /** Chiffre d'affaires après abattement, versement libératoire ou non : il entre dans le revenu fiscal de référence. */
  revenuApresAbattement: number
  /** Impôt sur le revenu payé avec les cotisations, en pourcentage du chiffre d'affaires. */
  versementLiberatoire: number
  warnings: string[]
}

type ReglesMicro = ReglesFiscales["microEntreprise"]

/** Applique un taux par nature d'activité au chiffre d'affaires correspondant. */
export function appliquerTaux({ caVente, caServicesBic, caServicesBnc }: ChiffreAffairesMicro, taux: TauxMicro): number {
  return caVente * taux.venteBic + caServicesBic * taux.servicesBic + caServicesBnc * taux.servicesBnc
}

/**
 * Chiffre d'affaires au-delà des plafonds du régime : prestations de services au-delà du plafond des services,
 * ou chiffre d'affaires total au-delà de celui de la vente. Le régime est conservé si cela n'arrive qu'une année ;
 * deux années de suite, il prend fin au 1er janvier suivant (pas de seuil qui fasse sortir immédiatement). L'année de
 * création, les plafonds sont réduits au prorata des jours d'activité (`prorata`, voir dispositifs.ts).
 */
export function depassePlafondMicro(ca: ChiffreAffairesMicro, regles: ReglesFiscales, prorata = 1): boolean {
  return depassements(ca, plafondsAuProrata(regles.microEntreprise.plafonds, prorata)).length > 0
}

/** Un montant au-delà de sa limite : les prestations de services, ou le chiffre d'affaires total. */
interface Depassement {
  nature: "prestations de services" | "chiffre d'affaires total"
  montant: number
  limite: number
}

/**
 * La règle commune aux plafonds du régime et aux seuils de la franchise de TVA : les prestations de services comparées
 * à la limite des services, le chiffre d'affaires total à celle de la vente.
 */
function depassements(ca: ChiffreAffairesMicro, limites: { services: number; vente: number }): Depassement[] {
  const services = ca.caServicesBic + ca.caServicesBnc
  const liste: Depassement[] = [
    { nature: "prestations de services", montant: services, limite: limites.services },
    { nature: "chiffre d'affaires total", montant: ca.caVente + services, limite: limites.vente }
  ]
  return liste.filter(d => d.montant > d.limite)
}

/** « prestations de services 80 000 € pour un plafond de 77 700 € ; … ». */
function enClair(liste: Depassement[], limite: "plafond" | "seuil"): string {
  return liste.map(d => `${d.nature} ${euros(d.montant)} pour un ${limite} de ${euros(d.limite)}`).join(" ; ")
}

/** Les plafonds du régime, réduits au prorata des jours d'activité l'année de la création (`prorata`, voir dispositifs.ts). */
export function plafondsAuProrata(plafonds: ReglesMicro["plafonds"], prorata: number): ReglesMicro["plafonds"] {
  return { services: plafonds.services * prorata, vente: plafonds.vente * prorata }
}

/**
 * Une activité mixte doit respecter deux plafonds : le chiffre d'affaires total sous le plafond
 * de la vente, et sa part de prestations de services sous le plafond des services.
 */
function verifierPlafonds(ca: ChiffreAffairesMicro, plafonds: ReglesMicro["plafonds"]): string[] {
  const liste = depassements(ca, plafonds)
  if (liste.length === 0) return []
  return [`Plafond du régime micro dépassé (${enClair(liste, "plafond")}) : le régime n'est conservé que si le dépassement ne se répète pas deux années de suite.`]
}

/**
 * Franchise en base de TVA : comme pour les plafonds, les prestations de services sont comparées au seuil des services
 * et le chiffre d'affaires total à celui de la vente. Le seuil majoré fait perdre la franchise immédiatement,
 * le seuil de base seulement l'année suivante. La TVA n'est pas calculée : les montants saisis sont hors taxe.
 * Les soins exonérés ne comptent pas (BOI-TVA-DECLA-40-10-10, § 230) : pour une profession dont les soins le sont, les
 * prestations BNC sont tenues pour des soins, et seules les ventes et les prestations BIC sont comparées aux seuils
 * (`ca` les exclut déjà). L'année de création, les deux seuils sont réduits au prorata des jours d'activité, comme les
 * plafonds du régime (article 293 B du CGI ; BOI-TVA-DECLA-40-10-10, § 285 à 295) : le seuil majoré pour l'année, le
 * seuil de base pour juger de la franchise au 1er janvier suivant.
 */
function verifierFranchiseTVA(ca: ChiffreAffairesMicro, seuilsDeLAnnee: ReglesFiscales["TVA"], prorata: number): string[] {
  const auProrata = (s: ReglesFiscales["TVA"]["vente"]) => ({ ...s, franchiseBase: s.franchiseBase * prorata, seuilMajore: s.seuilMajore * prorata })
  const seuils = prorata < 1 ? { ...seuilsDeLAnnee, vente: auProrata(seuilsDeLAnnee.vente), services: auProrata(seuilsDeLAnnee.services) } : seuilsDeLAnnee
  const depasse = (seuil: "franchiseBase" | "seuilMajore") => enClair(depassements(ca, { services: seuils.services[seuil], vente: seuils.vente[seuil] }), "seuil")
  const nonCalculee = "Le simulateur ne calcule pas la TVA : il considère les montants saisis comme hors taxe."
  const creation = prorata < 1 ? " Année de création : seuils réduits au prorata des jours d'activité." : ""
  const majore = depasse("seuilMajore")
  if (majore) return [`Franchise en base de TVA perdue (${majore}) : la TVA est due dès le jour du dépassement.${creation} ${nonCalculee}`]
  const base = depasse("franchiseBase")
  if (base) return [`Seuil de franchise en base de TVA dépassé (${base}) : la TVA sera due à partir du 1er janvier suivant.${creation} ${nonCalculee}`]
  return []
}

/**
 * Plafonds du régime et franchise de TVA : sur le chiffre d'affaires de la micro-entreprise ou, quand son titulaire en
 * a d'autres, sur celui de toutes, ce que l'avertissement précise alors.
 */
function verifierLesSeuils(entrees: EntreesMicro, regles: ReglesFiscales): string[] {
  const { entreprise } = entrees
  const soumisALaTVA = entreprise?.chiffreAffairesSoumisALaTVA ?? { ...entrees, caServicesBnc: entrees.soinsExoneresDeTVA ? 0 : entrees.caServicesBnc }
  const prorata = entrees.prorataPlafonds ?? 1
  const avertissements = [...verifierPlafonds(entreprise?.chiffreAffaires ?? entrees, plafondsAuProrata(regles.microEntreprise.plafonds, prorata)), ...verifierFranchiseTVA(soumisALaTVA, regles.TVA, prorata)]
  if (!entreprise) return avertissements
  const reunies = `Chiffre d'affaires réuni de ${entreprise.activites.map(nom => `« ${nom} »`).join(" et ")}, micro-entreprises du même titulaire.`
  return avertissements.map(avertissement => `${avertissement} ${reunies}`)
}

/**
 * Abattement d'une fraction du chiffre d'affaires : son taux, sans descendre sous le minimum,
 * ni dépasser le chiffre d'affaires de la fraction.
 */
function abattementDeLaFraction(chiffreAffaires: number, taux: number, minimum: number): number {
  if (chiffreAffaires <= 0) return 0
  return Math.min(chiffreAffaires, Math.max(chiffreAffaires * taux, minimum))
}

/** Revenu imposable après abattement forfaitaire, calculé séparément pour chaque nature d'activité exercée. */
function calculerRevenuImposable(entrees: EntreesMicro, abattement: ReglesMicro["abattement"]): number {
  const fractions: [number, number][] = [
    [entrees.caVente, abattement.venteBic],
    [entrees.caServicesBic, abattement.servicesBic],
    [entrees.caServicesBnc, abattement.servicesBnc]
  ]
  return fractions.reduce((revenu, [chiffreAffaires, taux]) => revenu + chiffreAffaires - abattementDeLaFraction(chiffreAffaires, taux, abattement.minimum), 0)
}

/**
 * Seuil de revenu fiscal de référence N-2 qui ouvre le versement libératoire : un montant par part,
 * majoré de 50 % par demi-part (et de 25 % par quart de part), soit ce montant multiplié par le nombre de parts.
 */
export function plafondRfrVersementLiberatoire(partsFiscales: number, regles: ReglesFiscales): number {
  return regles.microEntreprise.versementLiberatoire.plafondRfrParPart * partsFiscales
}

/**
 * Micro-entreprise : cotisations sociales en pourcentage du chiffre d'affaires (réduites avec l'ACRE), plus la
 * contribution à la formation professionnelle (que l'ACRE ne réduit pas), puis soit un revenu imposable après abattement forfaitaire, soit le versement libératoire de l'impôt.
 */
export function calculerMicro(entrees: EntreesMicro, regles: ReglesFiscales): ResultatMicro {
  const micro = regles.microEntreprise
  const warnings = verifierLesSeuils(entrees, regles)

  const cotisationsPleinTaux = appliquerTaux(entrees, micro.cotisations)
  const formationProfessionnelle = appliquerTaux(entrees, micro.formationProfessionnelle)
  const revenuApresAbattement = calculerRevenuImposable(entrees, micro.abattement)
  // Sans date de création, la réduction de l'année porte sur tout le chiffre d'affaires ; avec elle, le moteur donne le
  // chiffre d'affaires des seuls mois couverts (voir dispositifs.ts) et le dit dans une note de l'activité.
  const reductionACRE = entrees.beneficieACRE ? appliquerTaux(entrees.caSousACRE ?? entrees, micro.cotisations) * (entrees.reductionACRE ?? micro.reductionACRE) : 0
  if (entrees.beneficieACRE && !entrees.caSousACRE) {
    warnings.push(`ACRE : cotisations réduites de ${pourcentDeNombre(Math.round(micro.reductionACRE * 100))}. Elles financent aussi vos droits : pendant l'aide, vous validez moins de trimestres de retraite et vos indemnités journalières sont plus faibles.`)
  }

  return {
    chiffreAffaires: entrees.caVente + entrees.caServicesBic + entrees.caServicesBnc,
    cotisationsSociales: cotisationsPleinTaux - reductionACRE + formationProfessionnelle,
    formationProfessionnelle,
    revenuImposable: entrees.opteVFL ? 0 : revenuApresAbattement,
    revenuApresAbattement,
    versementLiberatoire: entrees.opteVFL ? appliquerTaux(entrees, micro.versementLiberatoire.taux) : 0,
    warnings
  }
}
