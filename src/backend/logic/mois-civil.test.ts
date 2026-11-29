// src/backend/logic/mois-civil.test.ts

import { describe, expect, it } from "vitest"
import { ecrireMois, libelleDuMois, lireMois, moisDuRang, rangDuMois } from "./mois-civil.js"

describe("mois de création", () => {
  it("lit et écrit « AAAA-MM »", () => {
    expect(lireMois("2026-09")).toEqual({ annee: 2026, mois: 9 })
    expect(ecrireMois({ annee: 2026, mois: 9 })).toBe("2026-09")
    expect(libelleDuMois({ annee: 2027, mois: 6 })).toBe("juin 2027")
    expect(libelleDuMois({ annee: 2027, mois: 6 }, false)).toBe("juin")
  })

  it("écarte une valeur absente ou mal formée", () => {
    for (const valeur of [undefined, "", "2026-13", "2026-00", "2026-9", "septembre 2026"]) expect(lireMois(valeur), String(valeur)).toBeNull()
  })

  it("compte les mois comme des nombres : décembre suivi de janvier de l'année suivante", () => {
    expect(rangDuMois({ annee: 2027, mois: 1 }) - rangDuMois({ annee: 2026, mois: 12 })).toBe(1)
    expect(moisDuRang(rangDuMois({ annee: 2026, mois: 12 }) + 1)).toEqual({ annee: 2027, mois: 1 })
    expect(moisDuRang(rangDuMois({ annee: 2026, mois: 3 }))).toEqual({ annee: 2026, mois: 3 })
  })
})
