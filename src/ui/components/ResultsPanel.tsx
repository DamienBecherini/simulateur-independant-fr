// src/ui/components/ResultsPanel.tsx

import type { ActivityResult, BienLoueResult, FoyerFiscalResult, FraisProfessionnelsResult, PersonResult, SalarieDeLActivite, SimulationReport, VersementLiberatoireInfo } from "@/types"
import { ANCRES } from "@/lib/ancres"
import { libelleDuBilan } from "@/lib/lignes-du-bilan"
import { libelleDeduction } from "@/lib/export-commun"
import { detailDesCotisations, precisionDeLImpotSurLesSocietes, precisionDesCotisations } from "@/lib/detail-des-cotisations"
import { LIMITES, TITRE_DES_LIMITES } from "@/lib/limites-du-modele"
import { statutEtProfession } from "@/lib/professions"
import { lectureDesReserves } from "@/lib/reserves"
import { cn } from "@/lib/utils"
import { createContext, useContext, useId, useState, type ReactNode } from "react"
import { cleDeLActivite, cleDuFoyer, porteurDeLaPremiereAlerte } from "@/lib/resume"
import { blocEpargneRetraite, ligneDEpargneRetraiteDeLActivite, mentionDeLEpargneDansLeNet, precisionDuRevenuFiscalDeReference, resteApresDepenses, type BlocEpargneRetraite } from "@/lib/epargne-retraite"
import { TITRE_DE_LA_MISE_EN_COMMUN } from "@/backend/logic/epargne-retraite"
import { blocDesHautsRevenus, precisionsDesHautsRevenus, type BlocDesHautsRevenus as BlocDesHautsRevenusEnClair } from "@/backend/logic/hauts-revenus-en-clair"
import { HYPOTHESE_DES_PENSIONS, LIBELLE_ABATTEMENT_PENSIONS, precisionDeLAbattementDesPensions } from "@/backend/logic/pensions"
import { HYPOTHESE_DU_CAPITAL, lignesDuBien, lignesFoncieresDuFoyer, origineDesPrelevementsSociaux } from "@/backend/logic/revenus-fonciers-en-clair"
import { AlerteCourte } from "./AlerteCourte"
import { PastilleDuCalcul, ResultatDuCalcul } from "./CalculEnCours"
import { useAffichageResume } from "../hooks/useAffichage"
import { classeDuDetail, useDetailDesCartes } from "../hooks/useDetailsDesCartes"
import { BoutonDuDetailDesCartes, FournisseurDesDetails } from "./DetailsDesCartes"
import { Depliable } from "./Depliable"
import { BoutonAjouterUnConjoint, type AjoutDuConjoint } from "./AjouterUnConjoint"
import { ReplieEnResume } from "./ReplieEnResume"
import { euros, pourcentDeNombre } from "@/backend/logic/format"
import { libelleDuMois, lireMois } from "@/backend/logic/mois-civil"

type ResultsPanelProps = {
  report: SimulationReport | null
  error: string | null
  /** Affiché juste sous le bilan (affichage « Résumé » : la synthèse des années). */
  apresLeBilan?: ReactNode
  /** Raccourci « Ajouter un conjoint » sur la carte d'un foyer d'une seule personne ; absent, aucun bouton. */
  conjoint?: AjoutDuConjoint
  /** La simulation tourne depuis un moment : « Calcul en cours… » près du titre, résultats précédents grisés. */
  lent?: boolean
}

/** Part de ce que l'activité verse aux personnes par rapport à son chiffre d'affaires (ex. « 62 % du CA »). */
function shareOfRevenue(activity: ActivityResult): string | null {
  if (activity.chiffreAffaires <= 0) return null
  const share = activity.revenuVerse / activity.chiffreAffaires
  return `${share.toLocaleString("fr-FR", { style: "percent", maximumFractionDigits: 0 })} du CA`
}

/** Les destinations de l'argent, dans l'ordre de la barre de répartition ; libellés courts pour le net et les prélèvements. */
const bilanShares = [
  { key: "net", label: "Net dans la poche", color: "bg-emerald-500" },
  { key: "conserve", label: libelleDuBilan("resultatConserve"), color: "bg-sky-500" },
  { key: "prelevements", label: "Prélèvements", color: "bg-rose-500" },
  { key: "nonRattache", label: libelleDuBilan("nonRattache"), color: "bg-slate-400" }
] as const

/**
 * Bilan de la simulation : part des revenus qui part en cotisations et impôts, part conservée
 * dans les sociétés, part qui reste dans la poche. C'est le repère à comparer d'un scénario à l'autre.
 */
function BilanCard({ report }: { report: SimulationReport }) {
  const { bilan } = report
  const base = bilan.revenusAvantPrelevements
  const percent = (amount: number) => (base > 0 ? (amount / base).toLocaleString("fr-FR", { style: "percent", maximumFractionDigits: 1 }) : null)
  const amounts = { net: report.totalNetApresImpots, conserve: bilan.resultatConserve, prelevements: bilan.totalPrelevements, nonRattache: bilan.nonRattache }
  const epargneRetraite = mentionDeLEpargneDansLeNet(report.foyers.reduce((cumul, foyer) => cumul + (foyer.versementsEpargneRetraite ?? 0), 0))
  const origin = [`chiffre d'affaires ${euros(bilan.chiffreAffaires)}`, bilan.charges > 0 ? `charges ${euros(bilan.charges)}` : null, bilan.revenusDirects > 0 ? `salaires et autres revenus ${euros(bilan.revenusDirects + bilan.cotisationsSalariales)}` : null].filter(Boolean).join(" · ")

  return (
    <div id={ANCRES.bilan} className="rounded-lg border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-900/50">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <div>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">Net dans la poche</p>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
            {euros(amounts.net)}
            {percent(amounts.net) ? <span className="ml-2 text-base font-semibold text-emerald-700 dark:text-emerald-400">{percent(amounts.net)} des revenus</span> : null}
          </p>
          {/* Les versements d'épargne retraite restent dans le net : la somme est au foyer, mais bloquée (ADR 021). */}
          {epargneRetraite ? <p className="text-xs text-slate-600 dark:text-slate-400">{epargneRetraite}</p> : null}
        </div>
        <div className="text-right">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">Taux global de prélèvement</p>
          <p className="text-2xl font-bold tabular-nums text-rose-700 dark:text-rose-400">{percent(amounts.prelevements) ?? "—"}</p>
        </div>
      </div>

      {base > 0 ? (
        <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" role="img" aria-label="Répartition des revenus avant prélèvements">
          {bilanShares.map(share => (amounts[share.key] > 0 ? <div key={share.key} className={share.color} style={{ width: `${(amounts[share.key] / base) * 100}%` }} title={`${share.label} : ${percent(amounts[share.key])}`} /> : null))}
        </div>
      ) : null}

      <ReplieEnResume titre="Détail du calcul" id="detail-du-calcul" className="mt-3 text-sm">
        {/* Deux listes de définitions côte à côte : un <dl> n'accepte qu'un niveau de <div> autour de ses paires. */}
        <div className="mt-3 grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
          <dl className="space-y-1">
            {/* Les libellés de la table commune aux exports (`LIGNES_DU_BILAN`). */}
            <Row label={libelleDuBilan("revenusAvantPrelevements")} value={euros(base)} hint={origin} />
            <Row label={libelleDuBilan("cotisationsSociales")} value={`− ${euros(bilan.cotisationsSociales)}`} />
            {bilan.cotisationsSalariales > 0 ? <Row label={libelleDuBilan("cotisationsSalariales")} value={`− ${euros(bilan.cotisationsSalariales)}`} /> : null}
            {bilan.impotSocietes > 0 ? <Row label={libelleDuBilan("impotSocietes")} value={`− ${euros(bilan.impotSocietes)}`} /> : null}
            <Row label={libelleDuBilan("impotSurLeRevenu")} value={`− ${euros(bilan.impotSurLeRevenu)}`} />
            {/* Les deux contributions sur les hauts revenus en une ligne ; les exports les séparent (ADR 022). */}
            {bilan.contributionExceptionnelle + bilan.contributionDifferentielle > 0 ? <Row label="Contributions sur les hauts revenus" value={`− ${euros(bilan.contributionExceptionnelle + bilan.contributionDifferentielle)}`} hint={detailDesContributions(bilan)} /> : null}
            {bilan.prelevementsSociaux > 0 ? <Row label={libelleDuBilan("prelevementsSociaux")} value={`− ${euros(bilan.prelevementsSociaux)}`} /> : null}
          </dl>
          <dl className="space-y-1">
            {bilanShares.map(share =>
              amounts[share.key] !== 0 || share.key === "net" || share.key === "prelevements" ? (
                <Row key={share.key} label={share.key === "conserve" && amounts.conserve < 0 ? "Déficit des sociétés" : share.label} value={euros(amounts[share.key])} hint={percent(amounts[share.key])} strong={share.key === "net"} pastille={share.color} />
              ) : null
            )}
          </dl>
        </div>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">Les revenus avant prélèvements sont le chiffre d'affaires moins les charges, plus les salaires et autres revenus saisis sur les personnes. Les cotisations d'un salaire ne sont comptées que si son brut est saisi, et seulement pour leur part salariale, sauf pour un salarié d'une activité de la simulation : ses cotisations patronales sont alors comptées avec celles de l'activité.</p>
        {bilan.resultatConserve > 0 ? (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Le bénéfice conservé dans une société a payé l'impôt sur les sociétés, mais pas encore l'impôt personnel : il sera imposé le jour où il sera versé (dividendes, vente ou liquidation). Le taux de prélèvement affiché est donc provisoire pour cette part, et un scénario qui conserve davantage paraît moins taxé sans que cet argent soit disponible.
          </p>
        ) : null}
      </ReplieEnResume>
    </div>
  )
}

const dividendOptionLabels: Record<NonNullable<FoyerFiscalResult["optionDividendes"]>, string> = {
  pfu: "Dividendes imposés au prélèvement forfaitaire, plus favorable ici que le barème.",
  bareme: "Dividendes imposés au barème après abattement, plus favorable ici que le prélèvement forfaitaire."
}

/** Une ligne « libellé — montant » d'une carte de résultats ; `gain` met le seul montant en vert (un impôt économisé). */
function Row({ label, value, hint, strong = false, gain = false, pastille, className }: { label: string; value: string; hint?: string | null; strong?: boolean; gain?: boolean; pastille?: string; className?: string }) {
  return (
    <div className={cn("flex justify-between gap-2", className)}>
      {/* Largeur minimale : une précision longue, en face, n'écrase pas le libellé à un mot par ligne. */}
      <dt className={cn("flex min-w-[40%] items-start gap-2", strong ? "font-medium text-slate-800 dark:text-slate-100" : "text-slate-600 dark:text-slate-400")}>
        {/* Pastille de la couleur de la part dans la barre de répartition. */}
        {pastille ? <span aria-hidden="true" className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", pastille)} /> : null}
        {label}
      </dt>
      <dd className={`text-right tabular-nums ${strong || gain ? "font-semibold text-emerald-700 dark:text-emerald-400" : "font-medium"}`}>
        <span className="whitespace-nowrap">{value}</span>
        {hint ? <span className="block text-xs font-normal text-slate-600 dark:text-slate-400">{hint}</span> : null}
      </dd>
    </div>
  )
}

/** Les conditions non vérifiées d'une exonération en zone : l'avertissement entier, sa phrase d'annonce, le texte officiel. */
type ConditionsNonVerifiees = NonNullable<NonNullable<ActivityResult["exonerationDeZone"]>["conditionsNonVerifiees"]>

const LIEN_D_AVERTISSEMENT = "rounded-sm font-medium underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring print:hidden"

/**
 * L'avertissement des conditions non vérifiées, réduit à sa phrase d'annonce : la liste des conditions prenait la moitié
 * de la carte. « Voir les conditions » déplie le texte entier et le lien vers le texte officiel. À l'impression (export
 * PDF), le texte entier est toujours là, sans bouton.
 */
function ConditionsDepliables({ resume, avertissement, source }: ConditionsNonVerifiees) {
  const [ouvert, setOuvert] = useState(false)
  const id = useId()
  return (
    <>
      <span className={ouvert ? "hidden" : "print:hidden"}>{resume}. </span>
      <span id={id} className={ouvert ? undefined : "hidden print:inline"}>
        {avertissement}{" "}
        <a href={source} target="_blank" rel="noreferrer" className={LIEN_D_AVERTISSEMENT}>
          Texte officiel
        </a>
        <span className="print:hidden"> · </span>
      </span>
      <button type="button" aria-expanded={ouvert} aria-controls={id} onClick={() => setOuvert(etat => !etat)} className={LIEN_D_AVERTISSEMENT}>
        {ouvert ? "Masquer les conditions" : "Voir les conditions"}
      </button>
    </>
  )
}

/** Ce qui porte la première alerte des résultats (voir porteurDeLaPremiereAlerte) : le lien « Alertes » de la barre de résumé y mène. */
const PremiereAlerteContext = createContext<string | null>(null)

interface CardProps {
  /** Clé de la carte, pour y mener si elle porte la première alerte. */
  cle: string
  title: string
  subtitle: string
  warnings: string[]
  /** Celui des avertissements qui s'affiche replié, avec ses conditions à déplier. */
  conditions?: ConditionsNonVerifiees
  className?: string
  children: ReactNode
}

function Card({ cle, title, subtitle, warnings, conditions, className, children }: CardProps) {
  const premiereAlerte = useContext(PremiereAlerteContext) === cle
  return (
    <article className={cn("rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900/80", className)}>
      <header className="mb-2 border-b border-slate-100 pb-2 dark:border-slate-800">
        <p className="font-semibold text-slate-900 dark:text-slate-50">{title}</p>
        <p className="text-xs text-slate-600 dark:text-slate-400">{subtitle}</p>
      </header>
      {children}
      {warnings.length > 0 ? (
        <ul id={premiereAlerte ? ANCRES.premiereAlerte : undefined} className="mt-3 list-inside list-disc text-sm text-amber-800 dark:text-amber-200/90">
          {warnings.map((warning, i) => (
            <li key={i}>{conditions && warning === conditions.avertissement ? <ConditionsDepliables {...conditions} /> : <AlerteCourte texte={warning} />}</li>
          ))}
        </ul>
      ) : null}
    </article>
  )
}

const incomeLabels: Record<keyof PersonResult["detail"], string> = {
  salaires: "Salaires",
  allocationsChomage: "Allocations chômage",
  autresRevenus: "Autres revenus",
  remunerationsDirigeant: "Rémunération de dirigeant",
  dividendes: "Dividendes",
  benefices: "Bénéfices d'activité",
  salairesPortage: "Salaire en portage salarial",
  pensionsDeRetraite: "Pensions de retraite",
  autresPensions: "Autres pensions"
}

/** Revenus d'un membre du foyer, ventilés par nature ; seules les lignes non nulles sont affichées. */
function PersonIncome({ person, showName }: { person: PersonResult; showName: boolean }) {
  const lines = (Object.keys(incomeLabels) as (keyof PersonResult["detail"])[]).filter(key => (person.detail[key] ?? 0) !== 0)
  if (lines.length === 0) return showName ? <p className="text-sm text-slate-600 dark:text-slate-400">{person.name} : aucun revenu</p> : null

  return (
    <div>
      {showName ? <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{person.name}</p> : null}
      <dl className="space-y-1 text-sm">
        {lines.map(key => (
          <Row key={key} label={incomeLabels[key]} value={euros(person.detail[key] ?? 0)} />
        ))}
        {person.abattementPensions ? <Row label={LIBELLE_ABATTEMENT_PENSIONS} value={`− ${euros(person.abattementPensions.montant)}`} hint={precisionDeLAbattementDesPensions(person.abattementPensions)} /> : null}
        {person.fraisProfessionnels ? <FraisProfessionnelsRow frais={person.fraisProfessionnels} /> : null}
      </dl>
    </div>
  )
}

/** Déduction pour frais professionnels d'une personne qui a saisi des frais réels : celle retenue, et l'autre pour comparer. */
function FraisProfessionnelsRow({ frais }: { frais: FraisProfessionnelsResult }) {
  const retenus = frais.retenue === "reels"
  const deduction = libelleDeduction(frais)
  return (
    <>
      <Row
        label={retenus ? "Frais réels retenus" : `${deduction} retenue`}
        value={`− ${euros(frais.deduction)}`}
        hint={retenus ? `plutôt que ${euros(frais.deductionForfaitaire)} de ${deduction.toLowerCase()}` : `plutôt que ${euros(frais.fraisReels)} de frais réels`}
      />
      {frais.distanceRetenue > 0 ? <Row label={retenus ? "dont trajets domicile-travail" : "trajets domicile-travail"} value={euros(frais.fraisDeTrajet)} hint={`${frais.distanceRetenue.toLocaleString("fr-FR")} km au barème`} /> : null}
    </>
  )
}

/** Taux de prélèvement et part nette d'un foyer : affichés quand la simulation compte plusieurs foyers. */
function FoyerRates({ foyer }: { foyer: FoyerFiscalResult }) {
  const base = foyer.revenusAvantPrelevements
  if (base <= 0) return null
  const percent = (amount: number) => (amount / base).toLocaleString("fr-FR", { style: "percent", maximumFractionDigits: 1 })

  return (
    <dl className="mt-3 space-y-1 border-t border-slate-100 pt-2 text-sm dark:border-slate-800">
      <Row label="Revenus avant prélèvements" value={euros(base)} />
      <Row label="Prélèvements du foyer" value={euros(foyer.totalPrelevements)} hint={percent(foyer.totalPrelevements)} />
      {foyer.resultatConserve !== 0 ? <Row label="Sa part conservée en société" value={euros(foyer.resultatConserve)} hint={percent(foyer.resultatConserve)} /> : null}
      <Row label="Net dans la poche" value={euros(foyer.netApresImpots)} hint={percent(foyer.netApresImpots)} strong />
    </dl>
  )
}

/**
 * L'impôt sur le revenu du foyer. Le versement libératoire, payé avec les cotisations, a sa propre ligne : « 792 € sur
 * 0 € imposables au barème » laissait croire à une erreur. La ligne du barème ne reste que s'il y a un impôt ou une base.
 */
function LignesDeLImpot({ foyer }: { foyer: FoyerFiscalResult }) {
  const versementLiberatoire = foyer.versementLiberatoire ?? 0
  const auBareme = foyer.impotSurLeRevenu - versementLiberatoire
  const ligneDuBareme = <Row label="Impôt sur le revenu" value={`− ${euros(auBareme)}`} hint={`sur ${euros(foyer.revenuImposableGlobal)} imposables au barème`} />
  if (versementLiberatoire === 0) return ligneDuBareme
  return (
    <>
      <Row label="Impôt payé avec les cotisations (versement libératoire)" value={`− ${euros(versementLiberatoire)}`} />
      {auBareme !== 0 || foyer.revenuImposableGlobal > 0 ? ligneDuBareme : null}
    </>
  )
}

/** « CEHR 11 500 € et CDHR 31 700 € » : la précision de la ligne du bilan qui réunit les deux contributions. */
function detailDesContributions(bilan: SimulationReport["bilan"]): string {
  const cdhr = bilan.contributionDifferentielle > 0 ? ` et CDHR ${euros(bilan.contributionDifferentielle)}` : ""
  return `CEHR ${euros(bilan.contributionExceptionnelle)}${cdhr}`
}

/**
 * Les contributions sur les hauts revenus d'un foyer au-dessus du seuil (ADR 022) : la contribution exceptionnelle,
 * toujours, et la contribution différentielle quand elle est due. Leur calcul est dans le bloc « Hauts revenus ».
 */
function LignesDesHautsRevenus({ foyer, annee }: { foyer: FoyerFiscalResult; annee: number }) {
  const precisions = precisionsDesHautsRevenus(foyer, annee)
  if (!precisions) return null
  return (
    <>
      <Row label="Contribution exceptionnelle sur les hauts revenus" value={`− ${euros(foyer.contributionExceptionnelle ?? 0)}`} hint={precisions.exceptionnelle} />
      {precisions.differentielle ? <Row label="Contribution différentielle sur les hauts revenus" value={`− ${euros(foyer.contributionDifferentielle ?? 0)}`} hint={precisions.differentielle} /> : null}
    </>
  )
}

/** Le bloc « Hauts revenus » du détail d'un foyer : le calcul des deux contributions et ses hypothèses. */
function BlocDesHautsRevenus({ bloc, className }: { bloc: BlocDesHautsRevenusEnClair; className?: string }) {
  return (
    <section aria-label="Hauts revenus" className={cn("mt-3 space-y-2 border-t border-slate-100 pt-2 dark:border-slate-800", className)}>
      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Hauts revenus</p>
      <dl className="space-y-1 text-sm">
        {bloc.lignes.map(ligne => (
          <Row key={ligne.libelle} label={ligne.libelle} value={ligne.valeur} hint={ligne.precision} />
        ))}
      </dl>
      {bloc.hypotheses.length > 0 ? <p className="text-xs text-slate-600 dark:text-slate-400">{bloc.hypotheses.join(" ")}</p> : null}
    </section>
  )
}

/** Membres d'un foyer, dans l'ordre du foyer. */
function membresDuFoyer(foyer: FoyerFiscalResult, persons: PersonResult[]): PersonResult[] {
  return foyer.personIds.map(id => persons.find(p => p.entityId === id)).filter((p): p is PersonResult => p !== undefined)
}

const NOTE_BLEUE = "rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-950 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100"

/**
 * Le bloc « Épargne retraite (PER) » d'un foyer qui a versé dans l'année (ADR 021). L'impôt économisé reste toujours
 * visible ; les autres lignes et la consigne de la case 6QR sont du détail : `cache` les masque quand il est fermé, et
 * `sansLImpotEconomise` retire cette ligne quand la carte la montre déjà plus haut (affichage « Résumé »).
 */
function BlocDeLEpargneRetraite({ bloc, cache, sansLImpotEconomise = false, className }: { bloc: BlocEpargneRetraite; cache?: { ligne: string | undefined; bloc: string | undefined }; sansLImpotEconomise?: boolean; className?: string }) {
  const lignes = bloc.lignes.filter(ligne => !(sansLImpotEconomise && ligne.nature === "economie"))
  return (
    <section aria-label="Épargne retraite (PER)" className={cn("mt-3 space-y-2 border-t border-slate-100 pt-2 dark:border-slate-800", className)}>
      <p className="text-sm font-semibold text-blue-800 dark:text-blue-200">Épargne retraite (PER)</p>
      <dl className="space-y-1 text-sm">
        {/* Clé par rang : deux personnes peuvent porter le même nom, et leurs libellés seraient alors identiques. */}
        {lignes.map((ligne, rang) => (
          <Row key={rang} label={ligne.libelle} value={ligne.valeur} hint={ligne.precision} gain={ligne.nature === "economie"} className={ligne.nature === "economie" ? undefined : cache?.ligne} />
        ))}
      </dl>
      {bloc.consigne ? (
        <p role="note" className={cn(NOTE_BLEUE, cache?.bloc)}>
          <strong className="font-semibold">{TITRE_DE_LA_MISE_EN_COMMUN}</strong> {bloc.consigne}
        </p>
      ) : null}
    </section>
  )
}

/** Lignes et compléments d'une carte de foyer ; `cache`, les classes des lignes de détail dans l'affichage classique. */
function piecesDuFoyer(foyer: FoyerFiscalResult, members: PersonResult[], showRates: boolean, cache: string | undefined, annee: number) {
  const reste = resteApresDepenses(foyer)
  const fonciers = lignesFoncieresDuFoyer(foyer, annee)
  return {
    epargneRetraite: blocEpargneRetraite(foyer, annee, id => members.find(m => m.entityId === id)?.name ?? id),
    revenus: (
      <div className="mb-2 space-y-2 border-b border-slate-100 pb-2 empty:hidden dark:border-slate-800">
        {members.map(person => (
          <PersonIncome key={person.entityId} person={person} showName={members.length > 1} />
        ))}
      </div>
    ),
    encaisse: <Row label="Total encaissé" value={euros(foyer.revenusEncaisses)} className={cache} />,
    impot: (
      <>
        {fonciers.lignes.map(ligne => (
          <Row key={ligne.libelle} label={ligne.libelle} value={ligne.valeur} hint={ligne.precision} />
        ))}
        <LignesDeLImpot foyer={foyer} />
        <LignesDesHautsRevenus foyer={foyer} annee={annee} />
      </>
    ),
    hautsRevenus: blocDesHautsRevenus(foyer, annee),
    prelevementsSociaux: foyer.prelevementsSociaux > 0 ? <Row label="Prélèvements sociaux" value={`− ${euros(foyer.prelevementsSociaux)}`} hint={origineDesPrelevementsSociaux(foyer)} className={cache} /> : null,
    rfr: <Row label="Revenu fiscal de référence" value={euros(foyer.revenuFiscalDeReference)} hint={precisionDuRevenuFiscalDeReference(foyer)} />,
    reste: reste ? <Row label={reste.libelle} value={euros(reste.montant)} hint={reste.precision} className={cache} /> : null,
    complements: (
      <>
        {showRates ? <FoyerRates foyer={foyer} /> : null}
        {foyer.optionDividendes ? <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{dividendOptionLabels[foyer.optionDividendes]}</p> : null}
        {members.some(m => m.abattementPensions) ? <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{HYPOTHESE_DES_PENSIONS}</p> : null}
        {fonciers.informations.map(information => (
          <p key={information} className="mt-3 text-sm text-slate-600 dark:text-slate-400">
            {information}
          </p>
        ))}
      </>
    )
  }
}

interface FoyerCardProps {
  foyer: FoyerFiscalResult
  persons: PersonResult[]
  /** Année du rapport : le bloc de l'épargne retraite la nomme (« Versé en 2026 »). */
  annee: number
  showRates: boolean
  /** Nombre de foyers : le bouton du détail les ouvre ou les ferme tous. */
  nombre: number
  conjoint?: AjoutDuConjoint
}

/** La personne seule d'un foyer à qui le raccourci peut ajouter un conjoint, s'il y en a une. */
function seulSansConjoint(members: PersonResult[], conjoint: AjoutDuConjoint | undefined): PersonResult | null {
  if (!conjoint) return null
  const declarants = members.filter(m => conjoint.personnes.has(m.entityId))
  return declarants.length === 1 ? declarants[0] : null
}

function FoyerCard({ foyer, persons, annee, showRates, nombre, conjoint }: FoyerCardProps) {
  const resume = useAffichageResume()
  const { ouvert } = useDetailDesCartes()
  const idDuDetail = useId()
  const members = membresDuFoyer(foyer, persons)
  const parts = foyer.totalParts.toLocaleString("fr-FR")
  // Affichage classique : chaque ligne de détail se masque à sa place ; ailleurs, tout le détail, sous le bouton.
  const p = piecesDuFoyer(foyer, members, showRates, resume ? undefined : classeDuDetail(ouvert, "flex"), annee)
  const bouton = <BoutonDuDetailDesCartes nombre={nombre} controle={idDuDetail} className="mt-2" />
  const seul = seulSansConjoint(members, conjoint)
  const ajoutDuConjoint = seul && conjoint ? <BoutonAjouterUnConjoint personneId={seul.entityId} nomDeLaPersonne={seul.name} ajout={conjoint} /> : null

  return (
    <Card cle={cleDuFoyer(foyer.personIds)} title={members.map(m => m.name).join(", ")} subtitle={`Foyer fiscal · ${parts} ${foyer.totalParts > 1 ? "parts" : "part"}`} warnings={foyer.warnings}>
      {resume ? (
        // Affichage « Résumé » : l'impôt et le revenu fiscal de référence d'abord. Le net du foyer n'est pas répété :
        // il est dans le bilan, et dans le taux du foyer quand il y en a plusieurs.
        <>
          <dl className="space-y-1 text-sm">
            {p.impot}
            {p.rfr}
            {/* L'impôt économisé par un versement PER reste visible ; le reste du bloc est dans le détail. */}
            {foyer.versementsEpargneRetraite ? <Row label="Impôt économisé (versement PER)" value={euros(foyer.impotEconomiseEpargneRetraite ?? 0)} gain /> : null}
          </dl>
          {bouton}
          <div id={idDuDetail} className={cn("text-sm", classeDuDetail(ouvert))}>
            <div className="mt-2">{p.revenus}</div>
            <dl className="space-y-1 text-sm">
              {p.encaisse}
              {p.prelevementsSociaux}
              {p.reste}
            </dl>
            {p.epargneRetraite ? <BlocDeLEpargneRetraite bloc={p.epargneRetraite} sansLImpotEconomise /> : null}
            {p.hautsRevenus ? <BlocDesHautsRevenus bloc={p.hautsRevenus} /> : null}
            {p.complements}
          </div>
          {ajoutDuConjoint}
        </>
      ) : (
        <>
          <div id={idDuDetail}>
            <div className={classeDuDetail(ouvert)}>{p.revenus}</div>
            <dl className="space-y-1 text-sm">
              {p.encaisse}
              {p.impot}
              {p.prelevementsSociaux}
              <Row label="Net après impôts" value={euros(foyer.netApresImpots)} hint={mentionDeLEpargneDansLeNet(foyer.versementsEpargneRetraite)} strong className={classeDuDetail(ouvert, "flex")} />
              {p.rfr}
              {p.reste}
            </dl>
            {p.epargneRetraite ? <BlocDeLEpargneRetraite bloc={p.epargneRetraite} cache={{ ligne: classeDuDetail(ouvert, "flex"), bloc: classeDuDetail(ouvert) }} /> : null}
            {p.hautsRevenus ? <BlocDesHautsRevenus bloc={p.hautsRevenus} className={classeDuDetail(ouvert)} /> : null}
            <div className={classeDuDetail(ouvert)}>{p.complements}</div>
          </div>
          {bouton}
          {ajoutDuConjoint}
        </>
      )}
    </Card>
  )
}

/** Seuil d'accès au versement libératoire d'une micro-entreprise, et situation du foyer par rapport à ce seuil. */
function VersementLiberatoireNote({ info }: { info: VersementLiberatoireInfo }) {
  const parts = info.partsFiscales.toLocaleString("fr-FR")
  const origine = info.origineRfr === "calcule" ? "calculé par la simulation" : "saisi dans la fiche"
  const rfr = `le vôtre, de ${euros(info.rfrN2 ?? 0)}, ${origine},`
  const status = info.eligible === null ? `revenu fiscal de référence ${info.anneeRfr} inconnu : ajoutez l'année ${info.anneeRfr} à la simulation ou renseignez-le dans la fiche de la micro-entreprise` : `${rfr} ${info.eligible ? "y donne accès" : "le dépasse"}`

  return (
    <div className="mt-3 border-t border-slate-100 pt-2 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
      <p>
        <span className="font-medium text-slate-700 dark:text-slate-200">Versement libératoire</span> {info.applique ? "(appliqué)" : "(non appliqué)"} : seuil de {euros(info.plafondRfr)} de revenu fiscal de référence {info.anneeRfr} pour {parts} {info.partsFiscales > 1 ? "parts" : "part"} ;{" "}
        <span className={info.eligible === false ? "text-rose-700 dark:text-rose-400" : info.eligible ? "text-emerald-700 dark:text-emerald-400" : undefined}>{status}</span>.
      </p>
    </div>
  )
}

/** Coût employeur des salariés d'une activité : salaires bruts, plus cotisations patronales, moins la réduction générale. */
function EmployerCost({ salaries, className }: { salaries: SalarieDeLActivite[]; className?: string }) {
  const sum = (value: (salarie: SalarieDeLActivite) => number) => salaries.reduce((total, salarie) => total + value(salarie), 0)
  const hint = `${euros(sum(s => s.brut))} bruts + ${euros(sum(s => s.totalPatronal))} de cotisations patronales − ${euros(sum(s => s.reductionGenerale))} de réduction générale`
  return <Row label={salaries.length > 1 ? `Coût employeur des ${salaries.length} salariés` : "Coût employeur du salarié"} value={euros(sum(s => s.coutEmployeur))} hint={hint} className={className} />
}

/** Déplacements professionnels convertis au barème kilométrique, déjà compris dans les charges ou les dépenses. */
function DeplacementsRow({ deplacements, className }: { deplacements: NonNullable<ActivityResult["fraisDeDeplacement"]>; className?: string }) {
  const kilometres = `${deplacements.kilometres.toLocaleString("fr-FR")} km au barème kilométrique`
  return <Row label="dont déplacements professionnels" value={euros(deplacements.montant)} hint={deplacements.deductible ? `${kilometres}, déductibles` : `${kilometres}, non déductibles`} className={className} />
}

/**
 * Dispositifs limités dans le temps qui jouent cette année (sortie du régime micro, ACRE, plafonds au prorata) : une
 * information sur le calcul, toujours visible, distincte des avertissements.
 */
function NotesDesDispositifs({ notes, className }: { notes: string[] | undefined; className?: string }) {
  if (!notes?.length) return null
  return (
    <ul aria-label="Dispositifs de l'année" className={cn("mb-2 space-y-1 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-950 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100", className)}>
      {notes.map(note => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  )
}

/**
 * Statut affiché sous le nom : celui de l'année, la sortie du régime micro quand elle a eu lieu, et l'année de création
 * quand elle ne compte pas douze mois (« créée en avril 2026, 9 mois d'activité »).
 */
function statutAffiche(activity: ActivityResult): string {
  const statut = statutEtProfession(activity)
  const sortie = activity.sortieDuRegimeMicro ? ` · sortie du régime micro au 1er janvier ${activity.sortieDuRegimeMicro.depuis}` : ""
  const creation = activity.anneeDeCreation ? lireMois(activity.anneeDeCreation.creation) : null
  const creee = creation && activity.anneeDeCreation ? ` · créée en ${libelleDuMois(creation)}, ${activity.anneeDeCreation.mois} mois d'activité` : ""
  return `${statut}${sortie}${creee}`
}

/**
 * Les cotisations sociales de l'activité ligne à ligne, toutes celles que le moteur calcule (avec, pour une profession
 * libérale réglementée, ce que l'Assurance maladie prend en charge) : leur somme est exactement le total affiché.
 */
function DetailDesCotisations({ activity, className }: { activity: ActivityResult; className?: string }) {
  return (
    <>
      {detailDesCotisations(activity).map(ligne => (
        <Row key={ligne.libelle} label={ligne.libelle} value={euros(ligne.montant)} hint={ligne.precision} className={className} />
      ))}
    </>
  )
}

function ActivityCard({ activity, annee, nombre }: { activity: ActivityResult; annee: number; nombre: number }) {
  const resume = useAffichageResume()
  const { ouvert } = useDetailDesCartes()
  const idDuDetail = useId()
  const verse = <Row label="Versé avant impôt sur le revenu" value={euros(activity.revenuVerse)} hint={shareOfRevenue(activity)} strong />
  const versementLiberatoire = activity.versementLiberatoire ? <VersementLiberatoireNote info={activity.versementLiberatoire} /> : null
  const bouton = <BoutonDuDetailDesCartes nombre={nombre} controle={idDuDetail} className="mt-2" />

  return (
    <Card cle={cleDeLActivite(activity.entityId)} title={activity.name} subtitle={statutAffiche(activity)} warnings={activity.warnings} conditions={activity.exonerationDeZone?.conditionsNonVerifiees}>
      <NotesDesDispositifs notes={activity.dispositifs} />
      {resume ? (
        // Affichage « Résumé » : ce que l'activité verse d'abord, le calcul replié.
        <>
          <dl className="text-sm">
            {verse}
            <ReservesALaFin activity={activity} />
          </dl>
          {bouton}
          <div id={idDuDetail} className={classeDuDetail(ouvert)}>
            <dl className="mt-2 space-y-1 text-sm">
              <LignesDeLActivite activity={activity} annee={annee} />
            </dl>
            {versementLiberatoire}
          </div>
        </>
      ) : (
        // Affichage classique : le calcul ligne à ligne, chaque ligne masquée à sa place quand le détail est fermé.
        <>
          <div id={idDuDetail}>
            <dl className="space-y-1 text-sm">
              <LignesDeLActivite activity={activity} annee={annee} className={classeDuDetail(ouvert, "flex")} />
              {verse}
              <ReservesALaFin activity={activity} />
            </dl>
            <div className={classeDuDetail(ouvert)}>{versementLiberatoire}</div>
          </div>
          {bouton}
        </>
      )}
    </Card>
  )
}

/** Activité implantée en zone : le bénéfice exonéré d'impôt cette année, quand il y en a un (voir l'ADR 017). */
function BeneficeExonereRow({ exoneration, className }: { exoneration: ActivityResult["exonerationDeZone"]; className?: string }) {
  if (!exoneration || exoneration.beneficeExonere <= 0) return null
  const taux = pourcentDeNombre(exoneration.partExoneree * 100, 1)
  const precision = `${exoneration.nom ?? "zone"}, exonéré à ${taux}${exoneration.plafondAtteint ? ", plafond atteint" : ""}`
  return <Row label="Bénéfice exonéré d'impôt" value={euros(exoneration.beneficeExonere)} hint={precision} className={className} />
}

/**
 * Ce que le titulaire de l'entreprise individuelle ou le gérant de l'EURL déduit de son bénéfice ou de sa rémunération,
 * au-delà de ses plafonds d'épargne retraite (ADR 021) : une ligne d'information, comme le bénéfice exonéré, sans signe
 * moins, car elle ne change pas ce que l'activité verse.
 */
function EpargneRetraiteRow({ deduction, annee, className }: { deduction: ActivityResult["epargneRetraite"]; annee: number; className?: string }) {
  if (!deduction) return null
  const ligne = ligneDEpargneRetraiteDeLActivite(deduction, annee)
  return <Row label={ligne.libelle} value={ligne.valeur} hint={ligne.precision} className={className} />
}

/** Du chiffre d'affaires au résultat conservé : le calcul de ce que l'activité verse. */
function LignesDeLActivite({ activity, annee, className }: { activity: ActivityResult; annee: number; className?: string }) {
  const isMicro = activity.type === "micro-entreprise"
  return (
    <>
      <Row label="Chiffre d'affaires" value={euros(activity.chiffreAffaires)} className={className} />
      {activity.charges > 0 ? <Row label={isMicro ? "Dépenses (non déductibles)" : "Charges déductibles"} value={`− ${euros(activity.charges)}`} className={className} /> : null}
      {activity.fraisDeDeplacement ? <DeplacementsRow deplacements={activity.fraisDeDeplacement} className={className} /> : null}
      <Row label="Cotisations sociales" value={`− ${euros(activity.cotisationsSociales)}`} hint={precisionDesCotisations(activity)} className={className} />
      <DetailDesCotisations activity={activity} className={className} />
      {activity.cotisationsPresident ? <Row label="Coût de la rémunération du président" value={euros(activity.cotisationsPresident.coutEmployeur)} hint={`dont ${euros(activity.cotisationsPresident.brut)} bruts`} className={className} /> : null}
      {activity.salaries?.length ? <EmployerCost salaries={activity.salaries} className={className} /> : null}
      <BeneficeExonereRow exoneration={activity.exonerationDeZone} className={className} />
      <EpargneRetraiteRow deduction={activity.epargneRetraite} annee={annee} className={className} />
      {activity.impotSocietes > 0 ? <Row label="Impôt sur les sociétés" value={`− ${euros(activity.impotSocietes)}`} hint={precisionDeLImpotSurLesSocietes(activity)} className={className} /> : null}
      {activity.reserves ? <MouvementsDesReserves activity={activity} className={className} /> : null}
    </>
  )
}

/**
 * Société à l'IS : ce que ses réserves gagnent ou perdent dans l'année (bénéfice gardé, dividendes pris sur les
 * réserves, déficit) et le déficit des années précédentes déduit avant l'IS (voir l'ADR 014).
 */
function MouvementsDesReserves({ activity, className }: { activity: ActivityResult; className?: string }) {
  const lecture = lectureDesReserves(activity)
  if (!lecture) return null
  const { ajoutees, reserveLegaleDotee, prisesSurLesReserves, deficit, deficitImpute } = lecture
  return (
    <>
      {deficitImpute >= 0.5 ? <Row label="Déficit des années précédentes déduit" value={euros(deficitImpute)} hint="avant l'impôt sur les sociétés" className={className} /> : null}
      {deficit >= 0.5 ? <Row label="Déficit de la société" value={`− ${euros(deficit)}`} hint="pris sur les réserves, déduit des bénéfices suivants" className={className} /> : null}
      {ajoutees >= 0.5 ? <Row label="Ajouté aux réserves" value={euros(ajoutees)} hint={reserveLegaleDotee >= 0.5 ? `dont ${euros(reserveLegaleDotee)} de réserve légale` : null} className={className} /> : null}
      {prisesSurLesReserves >= 0.5 ? <Row label="Dividendes pris sur les réserves" value={`− ${euros(prisesSurLesReserves)}`} className={className} /> : null}
    </>
  )
}

/** Société à l'IS : ses réserves distribuables au 31 décembre, cumulées depuis le début de la simulation. */
function ReservesALaFin({ activity }: { activity: ActivityResult }) {
  const lecture = lectureDesReserves(activity)
  if (!lecture?.aSignaler) return null
  const label = lecture.aLaFin < 0 ? "Pertes à combler au 31 décembre" : "Réserves au 31 décembre"
  return <Row label={label} value={euros(Math.abs(lecture.aLaFin))} hint={lecture.reserveLegale >= 0.5 ? `plus ${euros(lecture.reserveLegale)} de réserve légale` : null} />
}

/**
 * Ce que le simulateur suppose et ne calcule pas (appel provisionnel, prévoyance, crédits d'impôt, autres caisses…),
 * replié sous le titre des résultats : la liste du rapport Markdown et du README.
 */
function HypothesesEtLimites() {
  return (
    <Depliable titre={TITRE_DES_LIMITES} id="hypotheses-et-limites" className="mt-1 text-sm text-slate-600 dark:text-slate-400">
      <ul className="mt-2 list-inside list-disc space-y-1">
        {LIMITES.map(limite => (
          <li key={limite}>{limite}</li>
        ))}
      </ul>
    </Depliable>
  )
}

/** Titre des résultats, année et règles appliquées, et avertissements propres à l'année (règles reprises d'une autre année). */
function EnTeteDesResultats({ report, lent }: { report: SimulationReport | null; lent: boolean }) {
  return (
    <>
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 id={ANCRES.titreDesResultats} className="text-2xl font-semibold text-slate-800 dark:text-slate-100">
            Résultats de simulation
          </h2>
          <PastilleDuCalcul lent={lent} />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Recalculés à chaque modification{report ? `, année ${report.annee} avec les règles fiscales ${report.anneeDesRegles}` : ""}. Estimations simplifiées, non validées par un expert-comptable.
        </p>
        <HypothesesEtLimites />
      </div>

      {report?.avertissements.length ? (
        <ul id={ANCRES.premiereAlerte} className="list-inside list-disc rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          {report.avertissements.map(avertissement => (
            <li key={avertissement}>
              <AlerteCourte texte={avertissement} />
            </li>
          ))}
        </ul>
      ) : null}
    </>
  )
}

/** Sociétés dont les revenus se partagent entre plusieurs personnes : seule situation où la répartition à parts égales s'applique. */
function NoteDesAssocies({ sharedCompanies }: { sharedCompanies: ActivityResult[] }) {
  if (sharedCompanies.length === 0) return null
  return (
    <ReplieEnResume titre="Sociétés à plusieurs associés" id="societes-a-plusieurs-associes" className="text-sm text-slate-600 dark:text-slate-400">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        {sharedCompanies.map(a => `« ${a.name} »`).join(", ")} : l'impôt sur les sociétés et le bénéfice conservé sont partagés à parts égales entre les associés, comme les dividendes. La répartition réelle du capital n'est pas encore modélisée.
      </p>
    </ReplieEnResume>
  )
}

/** Les cartes des foyers fiscaux ; le bouton du détail de chacune compte toutes les cartes de la page. */
function cartesDesFoyers(report: SimulationReport, conjoint: AjoutDuConjoint | undefined) {
  return report.foyers.map(foyer => <FoyerCard key={foyer.personIds.join("-")} foyer={foyer} persons={report.persons} annee={report.annee} showRates={report.foyers.length > 1} nombre={report.foyers.length + report.activities.length} conjoint={conjoint} />)
}

/** Les cartes des activités. */
function cartesDesActivites(report: SimulationReport) {
  return report.activities.map(activity => <ActivityCard key={activity.entityId} activity={activity} annee={report.annee} nombre={report.foyers.length + report.activities.length} />)
}

/** Libellé du régime d'un bien, sous son nom. */
const REGIME_DU_BIEN: Record<BienLoueResult["regime"], string> = { micro: "micro-foncier", reel: "régime réel", mixte: "régime de chaque foyer" }

/**
 * La carte d'un bien loué nu (ADR 024) : ses loyers et ce qu'ils donnent au régime du foyer de son propriétaire. Le
 * déficit s'impute et les prélèvements sociaux se paient dans le foyer : leurs lignes sont sur sa carte.
 */
function BienCard({ bien, report }: { bien: BienLoueResult; report: SimulationReport }) {
  const foyers = report.foyers.filter(f => f.personIds.some(id => bien.proprietaireIds.includes(id)))
  const lignes = lignesDuBien(bien, foyers.length === 1 ? foyers[0].revenusFonciers : undefined)
  const proprietaires = bien.proprietaireIds.map(id => report.persons.find(p => p.entityId === id)?.name ?? id).join(", ")
  return (
    <Card cle={cleDeLActivite(bien.entityId)} title={bien.name} subtitle={`Bien loué (location nue) · ${REGIME_DU_BIEN[bien.regime]}${proprietaires ? ` · ${proprietaires}` : ""}`} warnings={bien.warnings}>
      <dl className="space-y-1 text-sm">
        {lignes.map(ligne => (
          <Row key={ligne.libelle} label={ligne.libelle} value={ligne.valeur} hint={ligne.precision} strong={ligne.forte} />
        ))}
      </dl>
      <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{HYPOTHESE_DU_CAPITAL}</p>
    </Card>
  )
}

/** Les cartes des biens loués. */
function cartesDesBiens(report: SimulationReport) {
  return (report.biens ?? []).map(bien => <BienCard key={bien.entityId} bien={bien} report={report} />)
}

// Le nombre de colonnes suit la largeur de la section (requêtes de conteneur), pas celle de la fenêtre : interface
// agrandie, une fenêtre de 1 024 px zoomée à 200 % n'offre que 512 px, où trois cartes côte à côte seraient illisibles.
const SECTION_DES_CARTES = "@container space-y-3"
const GRILLE_DES_CARTES = "grid gap-4 @min-[34rem]:grid-cols-2 @min-[58rem]:grid-cols-3"
const TITRE_DES_CARTES = "text-lg font-medium text-slate-800 dark:text-slate-100"

interface CartesProps {
  report: SimulationReport
  sharedCompanies: ActivityResult[]
  conjoint?: AjoutDuConjoint
}

/** Affichage « Résumé » : les cartes des foyers et des activités, réduites à leur chiffre clé, dans une seule grille. */
function CartesDuResume({ report, sharedCompanies, conjoint }: CartesProps) {
  if (report.foyers.length + report.activities.length === 0) return null
  return (
    <div className={SECTION_DES_CARTES}>
      <h3 className={TITRE_DES_CARTES}>Par foyer fiscal et par activité</h3>
      <NoteDesAssocies sharedCompanies={sharedCompanies} />
      <div className={GRILLE_DES_CARTES}>
        {cartesDesFoyers(report, conjoint)}
        {cartesDesActivites(report)}
        {cartesDesBiens(report)}
      </div>
    </div>
  )
}

/** Affichage classique : les cartes des foyers, puis celles des activités. */
function CartesClassiques({ report, sharedCompanies, conjoint }: CartesProps) {
  return (
    <>
      {report.foyers.length > 0 ? (
        <div className={SECTION_DES_CARTES}>
          <h3 className={TITRE_DES_CARTES}>Par foyer fiscal</h3>
          <NoteDesAssocies sharedCompanies={sharedCompanies} />
          <div className={GRILLE_DES_CARTES}>{cartesDesFoyers(report, conjoint)}</div>
        </div>
      ) : null}

      {report.activities.length > 0 ? (
        <div className={SECTION_DES_CARTES}>
          <h3 className={TITRE_DES_CARTES}>Par activité</h3>
          <div className={GRILLE_DES_CARTES}>{cartesDesActivites(report)}</div>
        </div>
      ) : null}

      {report.biens?.length ? (
        <div className={SECTION_DES_CARTES}>
          <h3 className={TITRE_DES_CARTES}>Par bien loué</h3>
          <div className={GRILLE_DES_CARTES}>{cartesDesBiens(report)}</div>
        </div>
      ) : null}
    </>
  )
}

export function ResultsPanel({ report, error, apresLeBilan, conjoint, lent = false }: ResultsPanelProps) {
  // L'affichage classique a deux grilles de cartes, l'affichage « Résumé » une seule.
  const Cartes = useAffichageResume() ? CartesDuResume : CartesClassiques
  // Sociétés dont les revenus se partagent entre plusieurs personnes : seule situation où la répartition à parts égales s'applique.
  const sharedCompanies = report?.activities.filter(a => a.type === "company" && a.beneficiaireIds.length > 1) ?? []

  return (
    <section className="mt-12 space-y-6">
      <EnTeteDesResultats report={report} lent={lent} />

      {error ? <p className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</p> : null}

      <ResultatDuCalcul lent={lent} className="space-y-6">
        {report && report.foyers.length + report.activities.length === 0 ? <p className="text-sm text-slate-600 dark:text-slate-400">Ajoutez une personne ou une activité pour voir les résultats.</p> : null}

        {report && report.foyers.length + report.activities.length > 0 ? <BilanCard report={report} /> : null}

        {apresLeBilan}

        {/* Le détail des cartes s'ouvre et se ferme pour toutes à la fois, foyers et activités. */}
        {report ? (
          <FournisseurDesDetails>
            <PremiereAlerteContext.Provider value={porteurDeLaPremiereAlerte(report)}>
              <Cartes report={report} sharedCompanies={sharedCompanies} conjoint={conjoint} />
            </PremiereAlerteContext.Provider>
          </FournisseurDesDetails>
        ) : null}
      </ResultatDuCalcul>
    </section>
  )
}
