// src/ui/components/RemunerationOptimizer.tsx
// Arbitrage rémunération / dividendes : courbe du net du foyer selon la rémunération du dirigeant, en SASU ou en EURL,
// avec la meilleure rémunération et la meilleure parmi celles qui valident 4 trimestres de retraite.

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { flushSync } from "react-dom"
import { Button } from "@/components/ui/button"
import { echelle, graduations, indiceLePlusProche, montantCourt, positionInfoBulle } from "@/lib/graphique"
import { cn } from "@/lib/utils"
import { ligneAlternee } from "../lignes-alternees"
import { STATUTS_SOCIETE, type ComparaisonOptions, type OptimisationRemuneration, type PointRemuneration, type SessionState, type StatutSociete } from "@/types"
import { exporterCourbeCsv } from "../exports-texte"
import { vueDeLAnnee } from "@/backend/logic/annees"
import { BoutonExportCsv } from "./BoutonExportCsv"
import { PastilleDuCalcul, ResultatDuCalcul } from "./CalculEnCours"
import { Depliable } from "./Depliable"
import { ZoneDefilante } from "./ZoneDefilante"
import { euros } from "@/backend/logic/format"
import { ANCRES } from "@/lib/ancres"
import { Check } from "lucide-react"


const trimestres = (n: number) => `${n} trimestre${n > 1 ? "s" : ""} de retraite`

/** Largeur du graphique imprimé : une feuille A4 (210 mm) moins ses marges et le cadre de la section, en pixels CSS. */
const LARGEUR_IMPRIMEE = 660

/**
 * Largeur réelle du conteneur, pour dessiner le graphique à l'échelle 1 : le texte garde sa taille sur téléphone.
 * À l'impression, la page est mise en forme sans que le code ne s'exécute : le graphique est redessiné à la largeur
 * de la feuille dès l'annonce de l'impression (beforeprint), de façon synchrone, pour ne pas y être réduit.
 * La première mesure est faite avant que la page ne soit peinte (useLayoutEffect) : sans elle, le graphique paraîtrait
 * un instant à sa largeur par défaut et élargirait la page sur téléphone, le temps que ResizeObserver se manifeste.
 */
function useLargeur(defaut: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [largeur, setLargeur] = useState(defaut)
  const [impression, setImpression] = useState(false)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    // Une largeur nulle est celle d'une vue masquée (affichage « Trois vues ») : le graphique garde sa dernière largeur.
    const mesurer = (mesure: number) => mesure > 0 && setLargeur(Math.round(mesure))
    mesurer(element.clientWidth)
    if (typeof ResizeObserver === "undefined") return
    const observateur = new ResizeObserver(([entree]) => mesurer(entree.contentRect.width))
    observateur.observe(element)
    return () => observateur.disconnect()
  }, [])
  // Branché pendant l'affichage même (et non après, comme un useEffect) : une impression ou un export demandé dès
  // l'apparition de la courbe la trouve déjà prête à se redessiner.
  useLayoutEffect(() => {
    const avant = () => flushSync(() => setImpression(true))
    const apres = () => setImpression(false)
    window.addEventListener("beforeprint", avant)
    window.addEventListener("afterprint", apres)
    return () => {
      window.removeEventListener("beforeprint", avant)
      window.removeEventListener("afterprint", apres)
    }
  }, [])
  return { ref, largeur: impression ? LARGEUR_IMPRIMEE : largeur }
}

export function ChoixDuStatut({ statut, onChange }: { statut: StatutSociete; onChange: (statut: StatutSociete) => void }) {
  return (
    <div className="inline-flex rounded-md border border-slate-300 bg-background p-0.5 dark:border-slate-600" role="group" aria-label="Société étudiée">
      {STATUTS_SOCIETE.map(s => (
        <button key={s} type="button" aria-pressed={s === statut} onClick={() => onChange(s)} className={cn("min-h-9 min-w-16 rounded px-3 text-sm font-medium pointer-coarse:min-h-11", s === statut ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 print:hidden")}>
          {s}
        </button>
      ))}
    </div>
  )
}

interface ResumeProps {
  resultat: OptimisationRemuneration
  remunerationActuelle: number
  /** Ce que change le bouton : « au comparateur » (les deux colonnes), ou « à la colonne SASU » au meilleur net. */
  cible: string
  onAppliquer: (remunerationNette: number) => void
}

/** Couleurs des repères de la courbe, reprises par le point du titre de chaque carte. */
const COULEUR_DU_MEILLEUR = { repere: "fill-emerald-600", point: "bg-emerald-600" }
const COULEUR_DES_4_TRIMESTRES = { repere: "fill-violet-600 dark:fill-violet-500", point: "bg-violet-600 dark:bg-violet-500" }

interface CarteDuPointProps {
  /** Titre court de la carte (« Meilleur net ») ; `nom`, plus complet, la nomme pour un lecteur d'écran. */
  titre: string
  nom: string
  point: PointRemuneration
  couleur: string
  /** Ce que coûte ce choix, écrit en clair (le net perdu pour valider 4 trimestres). */
  note?: string
  appliquee: boolean
  cible: string
  onAppliquer: () => void
}

/**
 * Une rémunération à retenir, en carte : le net du foyer en grand, puis la rémunération et les dividendes, les montants
 * à reporter dans la grille ; les trimestres validés ; un bouton pour la reporter dans le comparateur, ou la mention
 * qu'elle y est.
 */
function CarteDuPoint({ titre, nom, point, couleur, note, appliquee, cible, onAppliquer }: CarteDuPointProps) {
  return (
    <li aria-label={nom} className={cn("flex flex-col gap-2 rounded-lg border p-4", appliquee ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30" : "border-slate-200 dark:border-slate-700")}>
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
        <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", couleur)} />
        {titre}
      </p>
      <p>
        <span className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">{euros(point.netApresImpots)}</span> <span className="text-sm text-slate-600 dark:text-slate-300">dans la poche du foyer</span>
      </p>
      {/* Le libellé va à la ligne plutôt que de pousser le montant hors de la carte (interface agrandie). */}
      <dl className="grid max-w-72 grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 text-sm">
        <dt className="text-slate-600 dark:text-slate-300">Rémunération nette</dt>
        <dd className="text-right font-medium tabular-nums">{euros(point.remunerationNette)}</dd>
        <dt className="text-slate-600 dark:text-slate-300">Dividendes</dt>
        <dd className="text-right font-medium tabular-nums">{euros(point.dividendes)}</dd>
      </dl>
      <p>
        <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">{trimestres(point.trimestres)}</span>
      </p>
      {note ? <p className="text-sm text-slate-700 dark:text-slate-200">{note}</p> : null}
      <div className="mt-auto pt-1 print:hidden">
        {appliquee ? (
          <p className="flex min-h-9 items-center gap-1.5 text-sm font-medium text-emerald-800 dark:text-emerald-300">
            <Check aria-hidden="true" className="size-4" />
            Appliqué {cible}
          </p>
        ) : (
          <Button variant="outline" size="sm" className="min-h-9" onClick={onAppliquer}>
            Appliquer {cible}
          </Button>
        )}
      </div>
    </li>
  )
}

/**
 * Les deux rémunérations à retenir, en cartes côte à côte au-dessus de la courbe : la réponse avant l'explication. Le
 * coût de 4 trimestres de retraite est écrit dans la seconde carte. Une seule carte quand le meilleur net les valide
 * déjà ; à la place de la seconde, une phrase quand aucune rémunération ne les valide.
 */
function Resume({ resultat, remunerationActuelle, cible, onAppliquer }: ResumeProps) {
  const { meilleur, meilleurAvecRetraite, statut } = resultat
  if (!meilleur) return null
  const memePoint = meilleurAvecRetraite?.remunerationNette === meilleur.remunerationNette
  const carte = (titre: string, nom: string, point: PointRemuneration, couleur: string, note?: string) => (
    <CarteDuPoint titre={titre} nom={nom} point={point} couleur={couleur} note={note} appliquee={remunerationActuelle === point.remunerationNette} cible={cible} onAppliquer={() => onAppliquer(point.remunerationNette)} />
  )

  // Côte à côte selon la largeur de la section, pas celle de l'écran : interface agrandie, elle est plus étroite qu'il n'y paraît.
  return (
    <div className="@container">
      <ul className="grid gap-3 @xl:grid-cols-2">
      {memePoint ? carte("Meilleur net, 4 trimestres validés", "Meilleur net, 4 trimestres validés", meilleur, COULEUR_DU_MEILLEUR.point) : carte("Meilleur net", "Meilleur net", meilleur, COULEUR_DU_MEILLEUR.point)}
      {meilleurAvecRetraite && !memePoint ? carte("Avec 4 trimestres", "Meilleur net avec 4 trimestres", meilleurAvecRetraite, COULEUR_DES_4_TRIMESTRES.point, `${euros(meilleur.netApresImpots - meilleurAvecRetraite.netApresImpots)} de moins par an pour valider une année de retraite.`) : null}
      {!meilleurAvecRetraite ? <li className="flex items-center rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600 dark:border-slate-600 dark:text-slate-300">Aucune rémunération possible en {statut} ne valide 4 trimestres de retraite.</li> : null}
      </ul>
    </div>
  )
}

const MARGES = { haut: 28, droite: 16, bas: 36, gauche: 60 }
const HAUTEUR = 260

interface CourbeProps {
  resultat: OptimisationRemuneration
  remunerationActuelle: number
}

/**
 * Courbe du net du foyer selon la rémunération, qui se lit point par point : au survol de la souris, aux flèches du
 * clavier, ou au doigt. Un écran tactile n'a pas de survol : un toucher choisit le point le plus proche, un doigt qui
 * glisse le long de la courbe la parcourt (`touch-pan-y` : la page ne défile alors que de haut en bas), et le point
 * reste affiché jusqu'au toucher suivant, ailleurs sur la page.
 */
function Courbe({ resultat, remunerationActuelle }: CourbeProps) {
  const { ref, largeur } = useLargeur(640)
  const [survol, setSurvol] = useState<number | null>(null)
  const { points, meilleur, meilleurAvecRetraite, remunerationMaximale } = resultat

  const nets = points.map(p => p.netApresImpots)
  const ticksY = graduations(Math.min(...nets), Math.max(...nets), 4)
  const ticksX = graduations(0, remunerationMaximale, largeur < 480 ? 3 : 5).filter(t => t <= remunerationMaximale)
  const x = echelle([0, Math.max(1, remunerationMaximale)], [MARGES.gauche, largeur - MARGES.droite])
  const y = echelle([ticksY[0], ticksY[ticksY.length - 1]], [HAUTEUR - MARGES.bas, MARGES.haut])
  const trace = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.remunerationNette).toFixed(1)},${y(p.netApresImpots).toFixed(1)}`).join(" ")
  const seuilRetraite = points.find(p => p.trimestres >= 4)?.remunerationNette

  const choisir = (remuneration: number) => setSurvol(indiceLePlusProche(points.map(p => p.remunerationNette), remuneration))
  const surPointeur = (e: PointerEvent<SVGRectElement>) => {
    const cadre = e.currentTarget.getBoundingClientRect()
    choisir(((e.clientX - cadre.left) / cadre.width) * remunerationMaximale)
  }
  const surClavier = (e: KeyboardEvent<HTMLDivElement>) => {
    const pas = { ArrowLeft: -1, ArrowRight: 1, Home: -points.length, End: points.length }[e.key]
    if (pas === undefined) return
    e.preventDefault()
    setSurvol(i => Math.min(points.length - 1, Math.max(0, (i ?? points.indexOf(meilleur!)) + pas)))
  }
  const pointSurvole = survol === null ? null : points[survol]
  const ouvert = survol !== null
  useEffect(() => {
    if (!ouvert) return
    const fermer = (e: Event) => {
      if (!(e.target instanceof Node && ref.current?.contains(e.target))) setSurvol(null)
    }
    document.addEventListener("pointerdown", fermer)
    return () => document.removeEventListener("pointerdown", fermer)
  }, [ouvert, ref])

  return (
    <div ref={ref} className="relative">
      <div tabIndex={0} role="group" aria-label={`Net du foyer selon la rémunération nette en ${resultat.statut}. Flèches gauche et droite pour parcourir la courbe.`} onKeyDown={surClavier} onBlur={() => setSurvol(null)} className="rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
        {/* La viewBox laisse le graphique se réduire à la largeur de la feuille à l'impression, sans le recadrer. */}
        <svg width={largeur} height={HAUTEUR} viewBox={`0 0 ${largeur} ${HAUTEUR}`} className="block overflow-visible text-xs print:h-auto print:w-full" aria-hidden>
          {seuilRetraite !== undefined && seuilRetraite > 0 ? (
            <g>
              <rect x={MARGES.gauche} y={MARGES.haut} width={x(seuilRetraite) - MARGES.gauche} height={HAUTEUR - MARGES.haut - MARGES.bas} className="fill-slate-500/10" />
              <text x={MARGES.gauche + 6} y={HAUTEUR - MARGES.bas - 8} className="fill-slate-600 dark:fill-slate-300">
                Moins de 4 trimestres
              </text>
            </g>
          ) : null}

          {ticksY.map(t => (
            <g key={t}>
              <line x1={MARGES.gauche} x2={largeur - MARGES.droite} y1={y(t)} y2={y(t)} className="stroke-slate-200 dark:stroke-slate-700" strokeWidth={1} />
              <text x={MARGES.gauche - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-slate-600 tabular-nums dark:fill-slate-300">
                {montantCourt(t)}
              </text>
            </g>
          ))}
          {ticksX.map(t => (
            <text key={t} x={x(t)} y={HAUTEUR - MARGES.bas + 18} textAnchor="middle" className="fill-slate-600 tabular-nums dark:fill-slate-300">
              {montantCourt(t)}
            </text>
          ))}
          <text x={largeur - MARGES.droite} y={HAUTEUR - 4} textAnchor="end" className="fill-slate-600 dark:fill-slate-300">
            Rémunération nette annuelle
          </text>

          {remunerationActuelle <= remunerationMaximale ? <line x1={x(remunerationActuelle)} x2={x(remunerationActuelle)} y1={MARGES.haut} y2={HAUTEUR - MARGES.bas} className="stroke-slate-400 dark:stroke-slate-500" strokeWidth={1} /> : null}

          <path d={trace} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="stroke-blue-600 dark:stroke-blue-500" />

          {pointSurvole ? <line x1={x(pointSurvole.remunerationNette)} x2={x(pointSurvole.remunerationNette)} y1={MARGES.haut} y2={HAUTEUR - MARGES.bas} className="stroke-slate-500" strokeWidth={1} /> : null}

          {meilleurAvecRetraite && meilleurAvecRetraite !== meilleur ? <Repere point={meilleurAvecRetraite} x={x} y={y} classe={COULEUR_DES_4_TRIMESTRES.repere} libelle="4 trimestres" largeur={largeur} /> : null}
          {meilleur ? <Repere point={meilleur} x={x} y={y} classe={COULEUR_DU_MEILLEUR.repere} libelle="Meilleur net" largeur={largeur} /> : null}

          <rect x={MARGES.gauche} y={MARGES.haut} width={Math.max(0, largeur - MARGES.gauche - MARGES.droite)} height={HAUTEUR - MARGES.haut - MARGES.bas} fill="transparent" className="cursor-crosshair touch-pan-y" onPointerDown={surPointeur} onPointerMove={surPointeur} onPointerLeave={e => e.pointerType === "mouse" && setSurvol(null)} />
        </svg>
      </div>
      {pointSurvole ? <InfoBulle point={pointSurvole} gauche={x(pointSurvole.remunerationNette)} largeur={largeur} /> : null}
      <p className="mt-1 text-xs text-slate-600 pointer-fine:hidden dark:text-slate-400 print:hidden">Touchez la courbe, ou faites-y glisser le doigt, pour lire ses valeurs.</p>
    </div>
  )
}

interface RepereProps {
  point: PointRemuneration
  x: (v: number) => number
  y: (v: number) => number
  classe: string
  libelle: string
  largeur: number
}

/** Point remarquable de la courbe : pastille avec un anneau de la couleur du fond, et son libellé. */
function Repere({ point, x, y, classe, libelle, largeur }: RepereProps) {
  const cx = x(point.remunerationNette)
  const aDroite = cx < largeur - 120
  return (
    <g>
      <circle cx={cx} cy={y(point.netApresImpots)} r={6} strokeWidth={2} className={cn("stroke-white dark:stroke-gray-950", classe)} />
      <text x={aDroite ? cx + 10 : cx - 10} y={y(point.netApresImpots) - 10} textAnchor={aDroite ? "start" : "end"} className="fill-slate-800 font-semibold dark:fill-slate-100">
        {libelle}
      </text>
    </g>
  )
}

const LARGEUR_INFOBULLE = 208

function InfoBulle({ point, gauche, largeur }: { point: PointRemuneration; gauche: number; largeur: number }) {
  return (
    <div role="status" className="pointer-events-none print:hidden absolute top-2 z-10 rounded-md border border-slate-200 bg-white p-3 text-sm shadow-md dark:border-slate-700 dark:bg-gray-900" style={{ left: positionInfoBulle(gauche, largeur, LARGEUR_INFOBULLE), width: LARGEUR_INFOBULLE }}>
      <p className="text-base font-semibold tabular-nums">{euros(point.netApresImpots)}</p>
      <p className="text-slate-600 dark:text-slate-300">dans la poche du foyer</p>
      <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 tabular-nums">
        <dt className="text-slate-600 dark:text-slate-300">Rémunération</dt>
        <dd className="text-right">{euros(point.remunerationNette)}</dd>
        <dt className="text-slate-600 dark:text-slate-300">Dividendes</dt>
        <dd className="text-right">{euros(point.dividendes)}</dd>
        <dt className="text-slate-600 dark:text-slate-300">Retraite</dt>
        <dd className="text-right">{point.trimestres} trim.</dd>
      </dl>
    </div>
  )
}

/** Les valeurs de la courbe, pour qui ne peut pas la lire : une quinzaine de points, et les deux rémunérations retenues. */
function TableDesValeurs({ resultat, onExporter }: { resultat: OptimisationRemuneration; onExporter: () => void }) {
  const { points, meilleur, meilleurAvecRetraite } = resultat
  const pas = Math.max(1, Math.ceil(points.length / 15))
  const lignes = points.filter((p, i) => i % pas === 0 || i === points.length - 1 || p === meilleur || p === meilleurAvecRetraite)
  return (
    <Depliable titre="Valeurs de la courbe" id="valeurs-de-la-courbe" className="text-sm text-slate-700 dark:text-slate-200">
      {/* L'export contient tous les points de la courbe, pas seulement ceux du tableau. */}
      <div className="mt-3 flex justify-end">
        <BoutonExportCsv contenu="toutes les valeurs de la courbe" onClick={onExporter} />
      </div>
      <ZoneDefilante libelle="Tableau des valeurs de la courbe" className="mt-3">
        <table className="w-full min-w-[36rem] text-sm tabular-nums" aria-label={`Net du foyer selon la rémunération en ${resultat.statut}`}>
          <thead>
            <tr className="text-right text-slate-600 dark:text-slate-300">
              <th scope="col" className="py-1 pr-3 font-medium">Rémunération nette</th>
              <th scope="col" className="py-1 pr-3 font-medium">Dividendes</th>
              <th scope="col" className="py-1 pr-3 font-medium">Net du foyer</th>
              <th scope="col" className="py-1 pr-3 font-medium">Cotisations</th>
              <th scope="col" className="py-1 pr-3 font-medium">Impôts</th>
              <th scope="col" className="py-1 font-medium">Trimestres</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((p, rang) => (
              <tr key={p.remunerationNette} className={cn("border-t border-slate-200 text-right dark:border-slate-700", p === meilleur && "font-semibold", ligneAlternee(rang))}>
                <td className="py-1 pr-3">{euros(p.remunerationNette)}</td>
                <td className="py-1 pr-3">{euros(p.dividendes)}</td>
                <td className="py-1 pr-3">{euros(p.netApresImpots)}</td>
                <td className="py-1 pr-3">{euros(p.cotisationsSociales)}</td>
                <td className="py-1 pr-3">{euros(p.impotSocietes + p.impotSurLeRevenu + p.contributionsHautsRevenus + p.prelevementsSociaux)}</td>
                <td className="py-1">{p.trimestres}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ZoneDefilante>
    </Depliable>
  )
}

interface RemunerationOptimizerProps {
  session: SessionState
  /** Année optimisée : celle qui est affichée. */
  annee: number
  options: ComparaisonOptions
  /** Rémunération du comparateur dans ce statut, marquée sur la courbe ; par défaut, celle des réglages. */
  remunerationAppliquee?: number
  activityName: string
  /** Statut étudié, choisi au-dessus de la section (« Approfondir une société »), et son optimisation (useOptimisation). */
  statut: StatutSociete
  resultat: OptimisationRemuneration | null
  erreur: string | null
  /** L'arbitrage tourne depuis un moment : « Calcul en cours… » près du titre, courbe précédente grisée. */
  lent?: boolean
  onAppliquer: (remunerationNette: number) => void
}

/**
 * L'arbitrage à afficher : le dernier reçu. Pendant le calcul d'un autre statut, il reste affiché (`aJour` faux, pour le
 * pâlir) : la section garde sa hauteur, et la page ne remonte pas (près du bas de la page, le navigateur devait
 * remonter quand elle rétrécissait, et ne redescendait pas).
 */
function useDernierArbitrage(resultat: OptimisationRemuneration | null, statut: StatutSociete) {
  const [affiche, setAffiche] = useState(resultat)
  if (resultat && resultat !== affiche) setAffiche(resultat)
  return { affiche, aJour: affiche?.statut === statut }
}

export function RemunerationOptimizer({ session, annee, options, remunerationAppliquee = options.remunerationNette, activityName, statut, resultat, erreur, lent = false, onAppliquer }: RemunerationOptimizerProps) {
  const { affiche, aJour } = useDernierArbitrage(resultat, statut)

  return (
    <section className="space-y-4 rounded-lg border border-slate-200 bg-background p-4 dark:border-slate-700" aria-labelledby={ANCRES.titreDeLOptimisation}>
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {/* La barre de résumé mène à ce titre (« Rémunération optimale ») : il peut recevoir le focus. */}
          <h5 id={ANCRES.titreDeLOptimisation} tabIndex={-1} className="text-lg font-semibold text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-slate-100">
            Rémunération ou dividendes ?
          </h5>
          <PastilleDuCalcul lent={lent} />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          « {activityName} » en {statut}, en {annee} : chaque rémunération nette, le reste du bénéfice étant versé en dividendes. Le trait vertical marque la rémunération du comparateur.
        </p>
      </div>

      {erreur ? <p className="text-sm text-red-700 dark:text-red-300">{erreur}</p> : null}
      {affiche && aJour && affiche.warnings.length > 0 ? <p className="text-sm text-slate-600 dark:text-slate-300">{affiche.warnings.join(" ")}</p> : null}
      {affiche && affiche.points.length > 0 ? (
        // Un arbitrage d'un autre statut ne s'applique pas (inert) ; celui du statut, en cours de recalcul, reste utilisable.
        <ResultatDuCalcul lent={!aJour || lent} inert={!aJour} className="space-y-4">
          {/* Au meilleur net, un bouton ne change que la colonne de son statut (ses 4 trimestres) ; sinon, la rémunération des deux. */}
          <Resume resultat={affiche} remunerationActuelle={remunerationAppliquee} cible={options.repartition.mode === "meilleurNet" ? `à la colonne ${affiche.statut}` : "au comparateur"} onAppliquer={onAppliquer} />
          <Courbe resultat={affiche} remunerationActuelle={remunerationAppliquee} />
          <TableDesValeurs resultat={affiche} onExporter={() => exporterCourbeCsv(vueDeLAnnee(session, annee), affiche, activityName)} />
        </ResultatDuCalcul>
      ) : null}
    </section>
  )
}
