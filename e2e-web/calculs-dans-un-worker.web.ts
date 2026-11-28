// e2e-web/calculs-dans-un-worker.web.ts
// Les calculs de la démo tournent dans un worker (src/web/calculs/), pas dans la page : la démo compilée le crée et
// s'en sert, sans retomber en silence sur les calculs dans la page (calculs-delegues.ts le dirait dans la console).

import { test, expect } from "@playwright/test"

test("la démo calcule dans son worker, sans repli dans la page", async ({ page }) => {
  const avertissements: string[] = []
  page.on("console", message => {
    if (message.type() === "warning") avertissements.push(message.text())
  })
  const travailleur = page.waitForEvent("worker", { predicate: worker => /travailleur/.test(worker.url()) })
  await page.goto("./")
  await travailleur

  // Le calcul à l'envers, le plus long : sa réponse arrive du worker.
  const section = page.locator("section[aria-labelledby=combien-facturer-titre]")
  await section.getByText("Quel chiffre d'affaires pour un net visé ?").click()
  await section.getByLabel("Net visé du foyer (€ par an)").fill("90000")
  await expect(section.getByRole("table")).toBeVisible()
  await expect(section.locator("[aria-live=polite]")).toHaveText(/^Pour 90\s000\s€ nets par an, il faut au moins/)

  expect(avertissements.filter(texte => texte.includes("Démo web :") && texte.includes("dans la page"))).toEqual([])
})
