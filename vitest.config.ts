// vitest.config.ts

import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

// Version de l'application, comme dans vite.config.ts (voir src/lib/version.ts).
const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf-8")) as { version: string }

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(version)
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url))
    }
  },
  test: {
    // Deux projets : la logique pure tourne sous Node, les composants React dans un DOM simulé (jsdom).
    projects: [
      {
        extends: true,
        test: {
          name: "logique",
          environment: "node",
          include: ["src/**/*.test.ts"]
        }
      },
      {
        extends: true,
        test: {
          name: "interface",
          environment: "jsdom",
          include: ["src/**/*.test.tsx"],
          setupFiles: ["src/ui/testing/setup.ts"]
        }
      },
      {
        extends: true,
        test: {
          name: "scripts",
          environment: "node",
          include: ["scripts/**/*.test.mjs"]
        }
      }
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      reportsDirectory: "coverage",
      // La couverture ne porte que sur la logique pure : moteur fiscal, utilitaires de l'interface, pont de la démo web
      // et scripts des retours des utilisateurs.
      // Les composants sont vérifiés par leurs tests, sans seuil chiffré.
      // Le serveur MCP et la boîte aux propositions aussi ; pas leurs points d'entrée (serveur.ts, empaquetage), vérifiés
      // par les tests de bout en bout, comme le service worker de la démo web (e2e-web/installable.web.ts) et son worker de calcul
      // (e2e-web/calculs-dans-un-worker.web.ts) ; ni le point
      // d'entrée de `npm run simuler`, lancé par scripts/simuler.test.mjs dans un autre processus ; ni celui de
      // `npm run essai:store`, qui installe un paquet et s'essaie sur un vrai poste (sa logique est testée).
      include: ["src/backend/logic/**/*.ts", "src/backend/mcp/**/*.ts", "src/backend/boite-aux-propositions.ts", "src/backend/copie-du-serveur-mcp.ts", "src/backend/fichiers-surs.ts", "src/backend/donnees-de-l-application.ts", "src/backend/securite-des-fenetres.ts", "src/backend/util.ts","src/lib/**/*.ts", "src/web/**/*.ts", "scripts/**/*.mjs"],
      exclude: ["**/*.test.ts", "**/*.test.mjs", "src/backend/logic/testing/**", "src/web/*.tsx", "src/backend/mcp/serveur.ts", "src/web/pwa/service-worker.ts", "src/web/calculs/travailleur.ts","scripts/empaqueter-serveur-mcp.mjs", "scripts/construire-paquet-store.mjs", "scripts/essai-paquet-store.mjs", "scripts/simuler.mjs"],
      // Seuils bloquants, fixés à la dizaine inférieure de la couverture réellement atteinte.
      thresholds: {
        statements: 90,
        branches: 90,
        functions: 90,
        lines: 90
      }
    }
  }
})
