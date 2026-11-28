// src/web/calculs/calculs-delegues.test.ts
// Les calculs de la démo web confiés au worker : mêmes résultats que dans la page, erreurs rendues, et repli dans la
// page quand le worker manque ou tombe en panne. Le worker est imité : ses messages sont copiés comme entre deux fils
// d'exécution (structuredClone), et il répond quand le test le décide.

import { afterEach, describe, expect, it, vi } from "vitest"
import { calculsDuPont } from "@/backend/logic/calculs-du-pont"
import { personne, relation, societe } from "@/backend/logic/testing/session-de-test"
import { grilleVide, type ComparaisonOptions, type SessionState } from "@/types"
import { calculsDansLaPage, calculsDelegues, type Travailleur } from "./calculs-delegues"
import { executer, type DemandeDeCalcul, type ReponseDeCalcul } from "./protocole"

const grille = grilleVide()
grille[0].flows.push({ id: "ca", label: "CA", amount: 60000, entityId: "s1", type: "ca_services" })
/** Alice, présidente d'une SASU : 60 000 € de CA en 2026. */
const sasu: SessionState = { name: "SASU", entities: [personne("alice"), societe("s1")], relationships: [relation("alice", "s1", "Président")], annees: [{ annee: 2026, monthlyData: grille }] }
const options: ComparaisonOptions = { activityId: "s1", remunerationNette: 0, repartition: { mode: "dividendes", partDistribuee: 1 }, partBncPrestations: 1 }

/** Un worker imité : il garde les demandes reçues, et `repondre` les traite, dans l'ordre voulu. */
function travailleurImite() {
  const ecouteurs = { message: [] as ((evenement: { data: ReponseDeCalcul }) => void)[], panne: [] as (() => void)[] }
  const recues: DemandeDeCalcul[] = []
  const travailleur: Travailleur & { repondre: (ordre?: "inverse") => void; tomberEnPanne: () => void } = {
    postMessage: vi.fn((demande: DemandeDeCalcul) => void recues.push(structuredClone(demande))),
    addEventListener: ((type: "message" | "error" | "messageerror", ecouteur: never) => {
      if (type === "message") ecouteurs.message.push(ecouteur)
      else ecouteurs.panne.push(ecouteur)
    }) as Travailleur["addEventListener"],
    terminate: vi.fn(),
    repondre: ordre => {
      const demandes = recues.splice(0)
      if (ordre === "inverse") demandes.reverse()
      for (const demande of demandes) {
        const reponse = structuredClone(executer(demande, calculsDuPont))
        ecouteurs.message.forEach(ecouteur => ecouteur({ data: reponse }))
      }
    },
    tomberEnPanne: () => ecouteurs.panne.forEach(ecouteur => ecouteur())
  }
  return travailleur
}

afterEach(() => vi.restoreAllMocks())

describe("calculs confiés au worker", () => {
  it("rendent les résultats du moteur, copiés d'un fil à l'autre", async () => {
    const travailleur = travailleurImite()
    const calculs = calculsDelegues(() => travailleur, calculsDuPont)
    const simulation = calculs.simulerLesAnnees(sasu)
    const comparaison = calculs.compareStatuts(sasu, options, 2026)
    const aLEnvers = calculs.chiffreDAffairesPourUnNet(sasu, options, 30000, 2026)
    travailleur.repondre()
    expect(await simulation).toEqual(calculsDuPont.simulerLesAnnees(sasu))
    expect(await comparaison).toEqual(calculsDuPont.compareStatuts(sasu, options, 2026))
    expect(await aLEnvers).toEqual(calculsDuPont.chiffreDAffairesPourUnNet(sasu, options, 30000, 2026))
    expect(travailleur.postMessage).toHaveBeenCalledTimes(3)
  })

  it("rendent chaque réponse à sa demande, même dans le désordre", async () => {
    const travailleur = travailleurImite()
    const calculs = calculsDelegues(() => travailleur, calculsDuPont)
    const optimisation = calculs.optimiserRemuneration(sasu, options, "SASU", 2026)
    const strategies = calculs.comparerStrategies(sasu, "s1")
    travailleur.repondre("inverse")
    expect(await optimisation).toEqual(calculsDuPont.optimiserRemuneration(sasu, options, "SASU", 2026))
    expect(await strategies).toEqual(calculsDuPont.comparerStrategies(sasu, "s1"))
  })

  it("rompent la promesse avec le nom et le message de l'erreur levée dans le worker", async () => {
    const travailleur = travailleurImite()
    const calculs = calculsDelegues(() => travailleur, calculsDuPont)
    const refuse = calculs.compareStatuts(sasu, options, 2026.5)
    travailleur.repondre()
    await expect(refuse).rejects.toMatchObject({ name: "EntreeIpcInvalide", message: "compareStatuts : paramètres invalides." })
  })

  it("créent le worker une seule fois, au premier calcul, et ignorent une réponse sans demande", async () => {
    const travailleur = travailleurImite()
    const creer = vi.fn(() => travailleur)
    const calculs = calculsDelegues(creer, calculsDuPont)
    expect(creer).not.toHaveBeenCalled()
    const premier = calculs.simulerLesAnnees(sasu)
    const second = calculs.simulerLesAnnees(sasu)
    travailleur.repondre()
    travailleur.postMessage({ id: 1, canal: "simulerLesAnnees", parametres: [sasu] })
    travailleur.repondre()
    expect(await premier).toEqual(await second)
    expect(creer).toHaveBeenCalledTimes(1)
  })
})

describe("repli dans la page", () => {
  it("sans worker : le navigateur n'en a pas, ou refuse de le créer", async () => {
    const avertir = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    expect(await calculsDelegues(() => null, calculsDuPont).simulerLesAnnees(sasu)).toEqual(calculsDuPont.simulerLesAnnees(sasu))
    const refuse = calculsDelegues(() => {
      throw new Error("SecurityError")
    }, calculsDuPont)
    expect(await refuse.comparerStrategies(sasu, "s1")).toEqual(calculsDuPont.comparerStrategies(sasu, "s1"))
    await expect(refuse.chiffreDAffairesPourUnNet(sasu, options, -1, 2026)).rejects.toThrow("chiffreDAffairesPourUnNet : paramètres invalides.")
    expect(avertir).toHaveBeenCalledWith("Démo web : worker de calcul refusé, calculs dans la page.", "SecurityError")
  })

  it("worker en panne : les calculs qu'il n'a pas rendus, puis les suivants, se font dans la page", async () => {
    const avertir = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const travailleur = travailleurImite()
    const calculs = calculsDelegues(() => travailleur, calculsDuPont)
    const enCours = calculs.simulerLesAnnees(sasu)
    const refuse = calculs.compareStatuts(sasu, options, 2026.5)
    travailleur.tomberEnPanne()
    expect(await enCours).toEqual(calculsDuPont.simulerLesAnnees(sasu))
    await expect(refuse).rejects.toThrow("compareStatuts : paramètres invalides.")
    expect(await calculs.comparerStrategies(sasu, "s1")).toEqual(calculsDuPont.comparerStrategies(sasu, "s1"))
    expect(travailleur.terminate).toHaveBeenCalledTimes(1)
    expect(travailleur.postMessage).toHaveBeenCalledTimes(2)
    expect(avertir).toHaveBeenCalledWith("Démo web : worker de calcul indisponible, calculs dans la page.", "erreur du worker")
  })

  it("paramètres que le worker ne peut pas recevoir : ce calcul-là se fait dans la page", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const travailleur = travailleurImite()
    vi.mocked(travailleur.postMessage).mockImplementationOnce(() => {
      throw new Error("DataCloneError")
    })
    const calculs = calculsDelegues(() => travailleur, calculsDuPont)
    expect(await calculs.simulerLesAnnees(sasu)).toEqual(calculsDuPont.simulerLesAnnees(sasu))
    const suivant = calculs.simulerLesAnnees(sasu)
    travailleur.repondre()
    expect(await suivant).toEqual(calculsDuPont.simulerLesAnnees(sasu))
    expect(travailleur.terminate).not.toHaveBeenCalled()
  })

  it("dans la page, une erreur rompt la promesse au lieu d'être levée", async () => {
    const calcul = calculsDansLaPage(calculsDuPont).compareStatuts(sasu, options, 2026.5)
    await expect(calcul).rejects.toThrow("compareStatuts : paramètres invalides.")
  })
})

describe("executer", () => {
  it("rend une valeur levée qui n'est pas une erreur sous le nom Error", () => {
    const calculs = { ...calculsDuPont, simulerLesAnnees: () => { throw "panne" } }
    expect(executer({ id: 7, canal: "simulerLesAnnees", parametres: [] }, calculs)).toEqual({ id: 7, erreur: { nom: "Error", message: "panne" } })
  })
})
