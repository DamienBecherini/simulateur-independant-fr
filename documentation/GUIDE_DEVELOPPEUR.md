# Guide du développeur

Ce guide permet de maintenir et de faire évoluer le simulateur avec la seule documentation du dépôt et les tests. Il suppose que vous connaissez TypeScript, React et les bases d'Electron, pas la fiscalité française : le [glossaire](#5-glossaire) donne les notions métier et leur nom dans le code.

Chaque procédure de la partie 3 a été suivie réellement dans le dépôt (octobre 2026) : les fichiers, les erreurs et les tests cités sont ceux qu'on rencontre.

Les décisions et leurs raisons sont dans les [ADR](./adr/) ; ce guide y renvoie au lieu de les répéter.

## Sommaire

1. [Prise en main](#1-prise-en-main)
2. [Architecture](#2-architecture)
3. [Procédures pas à pas](#3-procédures-pas-à-pas)
4. [Sources officielles](#4-sources-officielles)
5. [Glossaire](#5-glossaire)

---

## 1. Prise en main

### 1.1 Prérequis et installation

- Node.js 22 ou plus récent, npm, git. Aucun autre outil : Electron et Playwright s'installent par npm.
- Windows, macOS ou Linux. Les commandes ci-dessous sont les mêmes partout.

```sh
git clone https://github.com/DamienBecherini/simulateur-independant-fr.git
cd simulateur-independant-fr
npm install
git config core.hooksPath .githooks   # une fois par clone : refuse un commit sur main (.githooks/README.md)
npm run installer:chromium            # une fois : le Chromium des tests de la démo web
```

### 1.2 Commandes

| Commande | Ce qu'elle fait | Quand |
|---|---|---|
| `npm run dev` | Vite (port 3524) et Electron, rechargement à chaud. Les scénarios de test (bouton « Tests » de la barre d'outils, ou « Scénarios de test » dans les Paramètres) n'existent qu'en mode développement, ici et avec `npm run dev:web`. | Développer l'application de bureau. |
| `npm run dev:web` | La démo web (moteur dans un worker du navigateur) sur http://localhost:3524/simulateur-independant-fr/. | Développer la démo. |
| `npm test` | Tests Vitest (logique sous Node, composants sous jsdom, scripts sous Node), sans couverture. | En continu. |
| `npx vitest run <fichiers>` | Seulement ces fichiers. Ajoutez `--reporter=verbose` pour voir les `console.log` d'un test qui réussit. | Après chaque petite modification. |
| `npm run simuler -- <fichier.json>` | Passe une session dans le moteur et affiche, année par année, les montants clés de chaque activité et de chaque foyer, les avertissements et l'année des règles. Options `--annee`, `--acteur`, `--json` (§ 3.7). | Déboguer un calcul. |
| `npm run caracterisation:figer` | Réécrit les résultats figés du test de caractérisation (`caracterisation/*.json`, voir § 3.15). | Après un changement voulu d'un résultat ; relire le diff avant de commiter. |
| `npm run test:coverage` | Tous les tests, avec la couverture (seuil bloquant : 90 % sur la logique pure : moteur, serveur MCP, `src/lib`, `src/web`, scripts ; liste dans `vitest.config.ts`). Rapport dans `coverage/`. | Avant de commiter. |
| `npx tsc -b` | Types de l'interface, de `src/lib`, de `src/web` et des tests de bout en bout (pas `tsc -p .`, qui ne vérifie rien : `tsconfig.json` ne fait que référencer les projets). | Avant de commiter. |
| `npm run transpile:electron` | Types et compilation de `src/backend` (process principal, moteur, serveur MCP), puis empaquetage du serveur MCP. | Avant de commiter si `src/backend` a changé. |
| `npm run typecheck:tests` | Types des tests de `src/backend` et de `src/backend/logic/testing` (exclus des deux commandes précédentes). | Avant de commiter. |
| `npx eslint .` (ou `npm run lint`) | ESLint, dont la complexité cyclomatique ≤ 12 sur `src/`. | Avant de commiter. |
| `npm run duplication` | Code dupliqué (jscpd, 70 jetons ; tests, règles JSON et `testing/` exclus). Attendu : 0 clone. | Avant de commiter. |
| `npm run code-mort` | Code mort (knip) : fichiers, dépendances et exports que rien n'utilise. Configuration et points d'entrée dans `knip.jsonc` ; attendu : aucune ligne. Un export qui ne sert qu'à son fichier perd son `export` ; un export voulu malgré tout (API du format de fichier, par exemple) se garde avec une raison écrite dans `knip.jsonc`. | Avant de commiter. |
| `npm run test:web` | Compile la démo web et la teste dans Chromium (`e2e-web/`). Port 4173 ; s'il est pris : `PORT_E2E_WEB=4391 npm run test:web`. | Avant de fusionner. |
| `npm run test:web:firefox` | La même série dans Firefox (`playwright.web-firefox.config.ts` ; `npm run installer:firefox` une première fois). Deux fois plus longue que dans Chromium. `npm run test:web:firefox:mise-en-page` n'en lance que les fichiers de mise en page, comme la CI. | Après un changement de mise en page (zoom, tableaux, barres collées, téléphone). |
| `npm run test:e2e` | Compile l'application et la teste avec Playwright + Electron (`e2e/`), fenêtres masquées (`test:e2e:visible` pour les voir). Le paquet `electron` télécharge son exécutable au premier usage, sans script d'installation : `e2e/support/installer-electron.ts` (`globalSetup`) l'installe une fois avant les workers, qui sinon le décompressaient tous en même temps après un `npm ci` et faisaient échouer leur premier test. | Avant de fusionner. |
| `npm run test:all` | Couverture, puis les deux suites de bout en bout. | Avant de fusionner. |
| `npm run test:mutation` | Tests de mutation (Stryker) des modules de `src/backend/logic` (hors sous-dossiers), jugés par les seuls tests du moteur (`vitest.mutation.config.ts` : ni l'interface, ni `src/lib`, ni la démo web, ni les scripts). Plusieurs heures pour tout le moteur : viser un module, `npm run test:mutation -- --mutate src/backend/logic/calculsIR.ts` (quelques minutes au plus). Deux mutants sur trois s'exécutent dès le corps d'un `describe` et rejouent tous les tests liés à leur module ; d'où le délai par mutant élargi de `stryker.config.json` (`timeoutFactor`, `timeoutMS`) : avec celui par défaut, un mutant survivant était arrêté avant la fin de ses tests et compté comme détecté. | Chaque semaine en CI (`mutation.yml` : douze lots de modules, un par machine, 35 à 40 minutes ; score d'ensemble dans le résumé du run, qui échoue sous 80 %, seuil `SEUIL` du workflow ; rapports des lots dans l'artefact `rapport-mutation`) ; à la main sur un module. |
| `npm run build` / `npm run build:web` | Compile l'interface (`dist-react/`) ou la démo (`dist-web/`). | Rarement à la main. |
| `npm run dist:win`, `dist:mac`, `dist:linux`, `dist:store` | Exécutables (electron-builder). | Voir [publication.md](./publication.md). |
| `npm run essai:store` | Sous Windows : installe une copie signée du paquet du Microsoft Store comme le Store l'installe et vérifie le serveur MCP ; `verifier`, `etat`, `nettoyer`. | Avant une soumission : [publier-sur-le-store.md](./microsoft-store/publier-sur-le-store.md#2-essayer-le-paquet-avant-la-première-soumission). |
| `npm run captures` | Captures d'écran du README (`docs/captures/`), de la fiche du Microsoft Store (`documentation/microsoft-store/captures/`, 1366 × 768) et du site damien.becherini.fr (`reports/captures-du-site/`, non versionnées : le dépôt du site les convertit et les range), sur la simulation d'exemple de la démo (`captures/*.captures.ts`). | Après un changement visible, et avant chaque version. |

La CI (`.github/workflows/ci.yml`) lance lint, `code-mort`, `typecheck`, `transpile:electron`, `typecheck:tests`, `test:coverage`, `build` et la duplication à chaque push et pull request (sur `main`, avec `SONAR_TOKEN`, l'analyse SonarQube Cloud à la place de la duplication) ; `e2e.yml` les tests de bout en bout sur `integration`, de l'application Electron (`test:e2e`) et de la démo web (`test:web`, partagée entre trois machines, et sa mise en page dans Firefox, `test:web:firefox:mise-en-page`) ; `demo-web.yml` compile et publie la démo à chaque push sur `main`. Sur `main`, rien n'est retesté de bout en bout : la protection de `main` exige que ces tests aient réussi sur le commit, et `main` avance en avance rapide sur le commit déjà vérifié sur `integration`.

**Vérification complète**, à lancer avant de proposer une fusion : `npm run verifier` (lint, `code-mort`, les trois vérifications de types, `test:coverage`, duplication, `test:web`, `test:web:firefox:mise-en-page`, `test:e2e`). Comptez 6 à 10 minutes sur un poste de 16 cœurs (la suite de la démo web y prend 3 minutes, contre 13 sur une seule machine de la CI) : une erreur s'y voit avant l'aller-retour par `integration`. Firefox s'installe une fois avec `npm run installer:firefox`.

### 1.3 Dossiers

| Dossier | Contenu |
|---|---|
| `src/types.ts` | Schémas Zod des données enregistrées (session, acteurs, flux, sauvegardes, préférences) et types des résultats du moteur. Listes fermées partagées : `STATUTS_JURIDIQUES` (et `IMPOSITION_DES_STATUTS`), `CAISSES_LIBERALES`, `PUISSANCES_FISCALES`, `STATUTS_FRAIS`… |
| `src/backend/regles/` | Les règles fiscales et sociales, un fichier JSON par année (`2024.json`…), la liste `FICHIERS_DE_REGLES` et `ANNEE_COURANTE` (`index.ts`), leurs garde-fous (`regles.test.ts`). |
| `src/backend/logic/` | **Le moteur** : calculs purs, sans Electron, Node, React ni `src/lib`. Malgré son dossier, ce n'est pas un « backend » : il tourne aussi dans la page (démo web, interface) et dans le serveur MCP. Carte au § 2.3. |
| `src/backend/logic/references/` | Cas de référence : le moteur avec les règles réelles d'une année, montants dérivés à la main en commentaire. |
| `src/backend/logic/testing/` | Outils de test du moteur : règles fictives aux chiffres ronds (`regles-de-test.ts`), sessions de test, `casDeReference`. |
| `src/backend/logic/outils/` | Les outils pour les clients d'IA (ADR 010) : catalogue, lecture, propositions. Purs eux aussi. |
| `src/backend/mcp/` | Le serveur MCP local (ADR 011), processus à part lancé par le client d'IA. |
| `src/backend/*.ts` | Le process principal d'Electron (rôle de chaque fichier au § 2.4 ; il importe le moteur et `src/lib`, jamais `src/ui` ni `src/web`) : `main.ts` (point d'entrée, assemblage), `fenetres.ts` (écran de démarrage, fenêtre principale, protections), `canaux-*.ts` (canaux IPC par domaine), `preload.cts` (pont `window.api`), `util.ts` (canaux typés, vérification de l'émetteur), `securite-des-fenetres.ts` (options de sécurité des fenêtres, navigation et adresses externes permises ; les paramètres des canaux se vérifient dans `logic/entrees-ipc.ts`), `donnees-de-l-application.ts` (lecture et écriture des trois fichiers de données), `fichiers-surs.ts` (écriture atomique, copies), `boite-aux-propositions.ts`. |
| `src/lib/` | Logique pure hors moteur, partagée par l'interface et par le process principal (`configuration-mcp.ts`, `adresses-des-retours.ts`, `horodatage.ts`), testée : exports CSV et Markdown (lignes du bilan et du comparateur : `lignes-du-bilan.ts`, `lignes-du-comparateur.ts`, § 3.18), situations types, scénarios de test, professions affichées, avis des utilisateurs, sauvegardes nommées (`session-service.ts`), barres de la grille (`grille-mensuelle.ts`), raccourcis d'annulation (`raccourcis-clavier.ts`)… Les composants affichent ; une décision ou un calcul va ici, avec son test. |
| `src/ui/` | Application React : `App.tsx`, `components/`, `hooks/` (`useSessionManager` : état, annuler et rétablir, sauvegarde différée). |
| `src/components/ui/` | Composants shadcn/ui, copiés tels quels (exclus de SonarQube), plus `couches.ts`, contournement maison d'un défaut de Radix pour Échap. |
| `src/web/` | La démo web : `api-navigateur.ts` remplace le process principal (même `window.api`), `stockage-navigateur.ts` le disque ; `calculs/` fait tourner `calculsDuPont` dans un worker (`travailleur.ts`), avec repli dans la page (`calculs-delegues.ts`) ; `main.tsx` est sa racine de composition (plateforme de la démo : `plateforme-web.ts`) ; `pwa/` la rend installable (ADR 012). |
| `src/globals.d.ts` | `EventPayloadMapping` : le contrat de `window.api`, commun à Electron et à la démo. |
| `e2e/`, `e2e-web/` | Tests de bout en bout (application de bureau, démo web). |
| `caracterisation/` | Résultats complets figés du test de caractérisation (`src/lib/caracterisation.test.ts`, § 3.15) : un fichier JSON par situation type, par scénario de test, et un pour la session maximale. Hors de `src` : ni SonarQube ni la mesure de duplication ne les lisent. |
| `documentation/` | Ce guide, les ADR, la publication, les dossiers de recherche (`recherche/`), la relecture d'octobre 2026. |
| `scripts/` | Empaquetage du serveur MCP, paquet du Microsoft Store et son essai (`essai-paquet-store.mjs`, logique dans `essai-paquet-store-logique.mjs`), commande `npm run simuler` (`simuler.mjs`, logique dans `src/lib/simuler-en-ligne-de-commande.ts`), scripts des retours des utilisateurs (`scripts/retours/`). |

### 1.4 Conventions

- **Français partout** : noms nouveaux, commentaires, messages, tests, commits. Exceptions qui restent en anglais : les clés du format de fichier (`entities`, `relationships`, `monthlyData`, types de flux comme `ca_services`), qu'on ne renomme pas sans migration (§ 3.5), et les noms existants des canaux IPC. Du code ancien est encore en anglais (`runMetaSimulation`, `buildFoyers`, `warnings`) : on ne le renomme qu'à l'occasion d'une branche prévue pour (relecture, C15).
- **Les commentaires disent pourquoi** : la règle appliquée et sa source, le cas limite, la raison d'un choix. Pas d'historique (« MODIFICATION », « nouvelle version »), pas de paraphrase du code.
- **Aucune valeur des règles dans le code ou un texte** : taux, plafonds, seuils et années viennent de `reglesDeLAnnee(annee)` ou de `reglesPubliees(annee)`. Une fonction du moteur reçoit toujours les règles en paramètre, jamais par défaut.
- **Tables exhaustives plutôt que « sinon »** : un traitement par caisse, statut ou type s'écrit dans un `Record<Union, …>` (ou un objet `satisfies Record<…>`), pour que le compilateur réclame chaque nouveau cas.
- **ESLint** sans erreur ; complexité ≤ 12 par fonction (au-delà, découpez en sous-composants ou en fonctions nommées). Les règles du compilateur React (`eslint-plugin-react-hooks` 7 : `set-state-in-effect`, `refs`, `immutability`, `purity`…) sont actives : pour remettre un état à zéro quand une prop change (ouverture d'une fenêtre), comparez-la à la valeur retenue pendant le rendu plutôt que d'appeler `setState` dans un effet ; ne lisez pas `ref.current` dans une fonction appelée pendant le rendu (passez par l'élément de l'événement). Une exception se désactive à la ligne (`eslint-disable-next-line règle -- raison`), jamais dans toute la configuration. **SonarQube Cloud** analyse `main` : évitez ce qu'il classe en bogue (comparaison toujours vraie, `await` sur une valeur qui n'est pas une promesse, expression régulière à retour arrière sur une entrée non bornée, `sort()` sans comparateur sur des nombres…). Les règles acceptées (stylistiques ou faux positifs) sont dans `sonar-project.properties`, sous `sonar.issue.ignore.multicriteria` : pour en accepter une autre, ajoutez un identifiant à cette liste, avec sa règle (`ruleKey`), ses fichiers (`resourceKey`, aussi précis que possible) et un commentaire qui en donne la raison.
- **Tests à côté du code** (`x.ts` → `x.test.ts`), titres en français qui se lisent comme la règle vérifiée. Le moteur se teste avec les règles fictives (`reglesDeTest`) ; les montants réels, dans les cas de référence.
- **Affichage dans les tests de bout en bout de bureau** : sans préférence déposée, `e2e/support/fixtures.ts` lance l'application en « Résumé », la page d'un seul tenant que la plupart des tests parcourent (option `affichageDuTest`). Un test du premier lancement ou de l'affichage par défaut (« Trois vues ») écrit `test.use({ affichageDuTest: null })`. Un test de composant qui monte l'application entière avec le vrai moteur attend ses résultats plus d'une seconde (`findBy…` avec `{ timeout: 10_000 }`) : le recalcul est différé, et plus lent en CI.
- **Branches** : jamais de commit sur `main` (crochet `pre-commit` et règle GitHub). Une branche courte par sujet, partie d'`integration` ; une fois la vérification complète au vert, elle est fusionnée dans `integration` (recette, CI et tests de bout en bout), puis `main` avance en avance rapide sur `integration`.
- **Commits** : `type: Phrase en français qui dit ce qui change` (`fix:`, `feat:`, `refactor:`, `test:`, `docs:`, `chore:`), une ligne, détails éventuels dans le corps. Exemple : `fix: La ligne d'information sous le choix de la profession décrit les règles de l'année affichée`.
- **CHANGELOG.md** : chaque changement visible de l'utilisateur va dans « Non publié » (Ajouté, Modifié, Corrigé) ; ce qui ne se voit pas, sous Maintenance.

---

## 2. Architecture

### 2.1 Couches et sens des dépendances

```mermaid
flowchart TD
  subgraph Donnees["Données"]
    REGLES["Règles datées<br/>src/backend/regles/&lt;année&gt;.json<br/>FICHIERS_DE_REGLES, ANNEE_COURANTE"]
    TYPES["Schémas Zod et types<br/>src/types.ts"]
  end
  subgraph Moteur["Moteur pur — src/backend/logic"]
    PERS["migrations → data-sanitizer<br/>fichiers-de-donnees, sauvegardes-groupees"]
    R["regles.ts<br/>reglesDeLAnnee(N), reglesPubliees(N)"]
    PLURI["simulation-pluriannuelle.ts<br/>toutes les années, héritage N-1 / N-2, réserves"]
    ENG["simulation-engine.ts<br/>runMetaSimulation : une année"]
    CALC["calculs par statut et par ligne<br/>calculsAE / EI / EURL / SASU / Societe / IR,<br/>cotisationsTNS, cotisationsSalarie, cotisations-liberales…"]
    COMP["comparateur → optimisation-remuneration<br/>→ simulation-d-un-statut → conversion-de-statut<br/>strategies-de-distribution"]
    OUT["outils/ : outils pour les clients d'IA"]
  end
  MCP["src/backend/mcp<br/>serveur MCP (stdio)"]
  MAIN["src/backend/main.ts + preload.cts<br/>fenetres, canaux-*<br/>donnees-de-l-application, fichiers-surs"]
  WEB["src/web : main.tsx, api-navigateur.ts<br/>stockage du navigateur, plateforme de la démo"]
  LIB["src/lib<br/>exports, montages, scénarios"]
  UI["src/ui (React) : main.tsx du bureau<br/>plateforme.ts"]

  TYPES --> Moteur
  REGLES --> R --> PLURI --> ENG --> CALC
  PLURI --> COMP --> ENG
  OUT --> PLURI
  OUT --> PERS
  MCP --> OUT
  MAIN --> PERS
  MAIN --> PLURI
  WEB --> PERS
  WEB --> PLURI
  LIB --> Moteur
  MAIN --> LIB
  UI --> LIB
  UI -->|window.api| MAIN
  UI -->|window.api| WEB
  WEB -->|"plateforme (bandeau, installation, liens)"| UI
```

Règles de dépendance :

- `src/backend/logic` n'importe que `src/types.ts`, `src/backend/regles` et Zod : ni `src/lib`, ni `src/ui`, ni `src/web`. Un test (`outils/isolement.test.ts`) vérifie en plus que les outils pour les IA n'atteignent que Zod, les types et le moteur.
- `src/lib` et `src/ui` peuvent importer le moteur ; le moteur ne les importe jamais. `src/lib` est la logique pure hors moteur, partagée par l'interface et par le process principal : elle n'importe ni `src/ui` ni `src/web` (ses tests, eux, empruntent `src/ui/testing` et la simulation d'exemple).
- Le process principal (`src/backend/*.ts`) importe le moteur et `src/lib` (`configuration-mcp.ts`, `adresses-des-retours.ts`, `horodatage.ts`), jamais `src/ui` ni `src/web` ; ses tests peuvent emprunter la simulation d'exemple de la démo.
- `src/web` peut importer `src/ui` ; `src/ui` n'importe jamais `src/web`. Ce qui est propre à la démo (bandeau, bouton d'installation, renvoi vers l'application de bureau, diagnostic d'un avis) arrive à l'interface par le contexte `Plateforme` (`src/ui/plateforme.ts`), fourni par la racine de composition de chaque cible : `src/ui/main.tsx` pour le bureau (`PLATEFORME_DE_BUREAU`), `src/web/main.tsx` pour la démo (`PLATEFORME_WEB`, `src/web/plateforme-web.ts`), que `index.html` charge à la place de la première en mode `web` (plugin `entreeDeLaDemo`, `vite-plugin-demo-installable.ts`). L'application de bureau ne contient ainsi rien de la démo, sans dépendre de l'élimination du code mort. Pour un nouvel élément propre à la démo : un champ de `Plateforme`, rempli dans `plateforme-web.ts`.
- L'interface ne parle au disque que par `window.api` (contrat `EventPayloadMapping`, `src/globals.d.ts`), fourni par Electron (`preload.cts` → canaux déclarés par `canaux-*.ts`, § 2.4) ou par la démo (`creerApiNavigateur`). Un canal Electron se déclare par `ipcMainHandle` (émetteur vérifié ; seule exception, l'enregistrement synchrone à la fermeture, par `ipcMain.on` avec `validateEventFrame`) et vérifie lui-même ses paramètres avec un schéma de `logic/entrees-ipc.ts` : le process principal ne fait pas confiance à la page (ADR 003). Les calculs sont communs aux deux ponts (`logic/calculs-du-pont.ts`), avec la vérification de leurs paramètres : session revalidée, réglages, année et activité par les schémas de `entrees-ipc.ts`.
- **Ces règles entre dossiers sont vérifiées par ESLint** (`no-restricted-imports`, `eslint.config.js`) : un import interdit, par l'alias `@/` ou par un chemin relatif, fait échouer `npm run lint`. La règle lit les `import` et `export … from` statiques, pas les `import()` ni les chaînes de `vi.mock`. Il n'y a plus d'écart connu.
- Le moteur (`src/backend/logic`) n'a plus de cycle d'import : n'en introduisez pas.

### 2.2 Flux de données

```mermaid
flowchart TD
  F["Fichier : sessionState.json, simulationSlots.json,<br/>export importé, stockage du navigateur"] --> MIG["migrations.ts<br/>format 1 → 2 → 3 → 4, notes à l'utilisateur"]
  MIG --> SAN["data-sanitizer.ts<br/>Zod élément par élément, orphelins,<br/>professions inconnues, années"]
  SAN -->|"refus en bloc ou années refusées"| COPIE["copie horodatée + message<br/>(donnees-de-l-application.ts, ADR 005)"]
  SAN --> S["SessionState<br/>acteurs, relations, années (grilles de 12 mois),<br/>réglages du comparateur"]
  SAISIE["Saisie : useSessionManager<br/>(historique, sauvegarde différée)"] --> S
  S -->|"window.api.simulerLesAnnees"| P["simulerLesAnnees<br/>année par année, de la plus ancienne"]
  P --> RA["reglesDeLAnnee(N)<br/>règles de N ; dernières connues + avertissement après ; erreur avant"]
  P --> H["héritage : RFR de N-2 (versement libératoire),<br/>assiette de N-1 (CARPIMKO), régime micro,<br/>réserves et déficits des sociétés (ADR 014),<br/>plafonds d'épargne retraite de N-1 (ADR 021)"]
  RA --> E["runMetaSimulation (une année)<br/>activités → revenus des personnes → foyers (IR) → bilan"]
  H --> E
  E --> RES["SimulationPluriannuelle<br/>un SimulationReport par année"]
  RES --> UI["Interface : ResultsPanel, synthèse des années"]
  RES --> EXP["Exports CSV, Markdown, PDF"]
  S --> C["comparateur / optimiseur / stratégies<br/>(année affichée, ou toutes les années)"]
  C --> E
  RES --> OUT["outils pour les IA → serveur MCP<br/>→ boîte aux propositions → interface"]
```

- **Persistance, application de bureau** : les canaux de la session (`canaux-de-la-session.ts`) délèguent à `donneesDeLApplication` (`src/backend/donnees-de-l-application.ts`) la lecture et l'écriture de `sessionState.json`, `simulationSlots.json` et `userPreferences.json` dans le dossier de données d'Electron. Toute écriture est atomique (`fichiers-surs.ts`) ; un fichier illisible ou en partie refusé est copié avant d'être remplacé (ADR 002, 005). Au premier lancement (aucun `sessionState.json`), la session vierge est écrite dès la lecture, pour le serveur MCP (ADR 005, règle 7).
- **Persistance, démo web** : `src/web/api-navigateur.ts` applique les mêmes règles au `localStorage` (`stockage-navigateur.ts`) ; une session illisible y est remplacée par la simulation d'exemple.
- **Calcul** : dans Electron, l'interface appelle le moteur par IPC (`simulerLesAnnees`, `compareStatuts`, `optimiserRemuneration`, `chiffreDAffairesPourUnNet`, `comparerStrategies`), qui revalide la session ; dans la démo, le même moteur tourne dans la page.
- **Serveur MCP** : il relit `sessionState.json` à chaque appel (jamais ne l'écrit) et dépose les propositions acceptées dans `propositions/`, que le process principal surveille (`canaux-des-clients-d-ia.ts`, `boite-aux-propositions.ts`) et transmet à l'interface (ADR 011).

### 2.3 Où vit quoi : carte du moteur

| Module (`src/backend/logic/`) | Rôle | Appelé par |
|---|---|---|
| `regles.ts` | Types des règles (`ReglesFiscales` pour une année ; `ReglesDeLaPeriode`, type marqué des règles ramenées à la période d'activité, que le compilateur refuse là où l'année entière est attendue ; `ReglesApplicables` pour un calcul qui accepte les deux), `reglesDeLAnnee`, `reglesPubliees`, `reglesDesAnneesConnues`, `reglesDeLAnneeEntiere`. | tout le moteur, `src/lib`, l'interface |
| `simulation-pluriannuelle.ts` | `simulerLesAnnees` (toutes les années, héritages), `comparerStatutsDeLAnnee`, `optimiserRemunerationDeLAnnee`, `arbitrageDeLAnnee`, `chiffreDAffairesPourUnNetDeLAnnee`. | `calculs-du-pont.ts` (bureau et démo), outils pour les IA, tests |
| `simulation-engine.ts` | `runMetaSimulation` : une année. Point d'entrée du moteur : enchaîne les modules ci-dessous (activités, puis personnes, puis foyers, puis bilan) ; seul importé par les appelants. Calcule les activités une seconde fois quand un versement d'épargne retraite se déduit du bénéfice ou de la rémunération (ADR 021, livraison 2). | `simulation-pluriannuelle.ts`, comparateur, cas de référence |
| `routage-des-flux.ts` | Contexte d'une année (`Contexte`, `ContexteDeLAnnee`), totaux annuels de la grille par entité (`total`), bulletins des salariés des activités, personnes reliées à une activité, et inscription de ce que les activités versent sur le compte de chaque personne (`verserRemuneration`, `verserDividendes`, `revenusDe`). | modules du moteur ci-dessous |
| `simulation-au-reel.ts` | Activités au réel par statut (`SIMULATION_PAR_STATUT`) : sociétés à l'IS (`simulerSocieteIS`, `CALCUL_DES_SOCIETES`, réserves au début de la simulation), entreprise individuelle. | `simulation-engine.ts` |
| `simulation-micro.ts` | Micro-entreprise : calcul de l'année, accès au versement libératoire (RFR N-2), ACRE, prorata, retour et sortie du régime. | `simulation-engine.ts` |
| `simulation-portage.ts` | Activité en portage salarial (ADR 016) : frais de gestion mois par mois (`fraisDeGestionDuMois`), enveloppe, masse salariale qui l'épuise (`masseSalarialePourUneEnveloppe`, dichotomie sur le coût employeur), partage entre salaire de base, indemnité d'apport d'affaires et réserve, bulletin du salarié porté (`parametresDuBulletinDuPorte`, puis `calculerBulletinDuPorte` de `cotisationsSalarie.ts`), mutuelle ; le salaire rejoint le foyer du titulaire, la réserve d'un CDI reste « conservée ». Conditions de la société et valeurs typiques : `conditionsPortageRetenues` (`conditions-du-portage.ts`). Bulletin : CSG-CRDS et forfait social sur la prévoyance patronale compris. | `simulation-engine.ts` |
| `details-des-activites.ts` | Commun à toutes les activités : masse salariale, déplacements professionnels, profession réglementée, et leurs champs dans le résultat. | `simulation-au-reel.ts`, `simulation-micro.ts` |
| `revenus-fonciers.ts` | Revenus fonciers d'un foyer en location nue (ADR 024) : régime du foyer, revenu ou déficit, imputation sur le revenu global, report des déficits des années précédentes, prélèvements sociaux, CSG déductible l'année suivante (`revenusFonciersDuFoyer`). Ses textes sont dans `revenus-fonciers-en-clair.ts`. | `impot-du-foyer.ts`, carte, exports, outils des IA |
| `pensions.ts` | Abattement de 10 % des pensions d'un foyer (ADR 023) : minimum par personne, plafond du foyer partagé au prorata (`abattementsDesPensions`), et ses textes (libellé, précision, hypothèse). | `impot-du-foyer.ts`, carte, exports, outils des IA |
| `impot-du-foyer.ts` | Résultat de chaque personne, déduction pour frais professionnels (10 % ou frais réels), abattement des pensions, revenus et impôt de chaque foyer (`calculerFoyer` : barème, dividendes, RFR, déduction des versements d'épargne retraite et impôt économisé, recalculé sans eux) ; ce que chaque personne déduit de son bénéfice ou de sa rémunération (`deductionsDuRevenuProfessionnel`, d'après le premier calcul des activités). | `simulation-engine.ts` |
| `epargne-retraite.ts` | Épargne retraite (PER, ADR 021) : plafond de chaque personne (saisi pour son année, calculé sur l'année précédente ou minimum légal ; `plafondSaisiDeLAnnee`, `avecLePlafondEpargneRetraite`), imputation des versements sur le plafond de l'année puis sur les plafonds reportés, mise en commun des plafonds d'un couple (`excedentsSurLesPlafonds`), limite de l'article 154 bis et activité qui porte la déduction du bénéfice ou de la rémunération (`limiteDuRevenuProfessionnel`, `deductionDuRevenuProfessionnel`), ce qu'elle retire du plafond suivant (`reductionDuPlafondSuivant`), ce que l'année laisse à la suivante (`plafondsLaissesALAnneeSuivante`), avertissements et petites phrases partagées par l'écran, les exports et les outils des IA. Ne connaît ni les flux ni le barème. | `impot-du-foyer.ts`, `simulation-pluriannuelle.ts` ; textes de la carte dans `src/lib/epargne-retraite.ts` |
| `bilan-de-la-simulation.ts` | Bilan de l'année (`calculerBilan`), additionné sur les résultats arrondis. | `simulation-engine.ts` |
| `libelles-des-cotisations.ts` | Le nom de chaque cotisation d'un travailleur non salarié, en une table : l'écran et les exports en font leurs lignes « dont … » (`src/lib/detail-des-cotisations.ts`), les outils pour les IA leurs composantes. | `src/lib`, `outils/resultats.ts` |
| `statuts.ts` | Ce qu'est chaque statut au réel, en tables typées par statut : libellé, régime social du dirigeant (§ 3.4) ; le dirigeant et les rôles permis sont dans `regles-de-structure.ts`. | moteur, outils, `src/lib`, interface |
| `calculsAE.ts` | Micro-entreprise : cotisations, abattement, versement libératoire, plafonds. | moteur |
| `calculsEI.ts`, `calculsEURL.ts`, `calculsSASU.ts`, `calculsSociete.ts` | Entreprise individuelle au réel ; sociétés à l'IS (IS, réserve légale, déficits). | moteur |
| `cotisationsTNS.ts` | Cotisations d'un travailleur non salarié (assiette abattue, lignes) ; revenu pour un net voulu. | EI, EURL |
| `cotisations-liberales.ts`, `professions.ts` | Caisses des libéraux réglementés : tables par caisse, profession → caisse (ADR 015). | `cotisationsTNS.ts`, moteur, `src/lib/professions.ts` |
| `cotisationsSalarie.ts` | Régime général : salarié, président de SASU, salarié porté (`calculerBulletinDuPorte`), réduction générale, brut pour un net. | moteur |
| `calculsIR.ts`, `foyers.ts` | Impôt sur le revenu (quotient familial, décote) ; regroupement des foyers fiscaux. | moteur |
| `frais-kilometriques.ts` | Barème kilométrique, frais réels. | moteur |
| `mois-civil.ts` | Le mois civil « AAAA-MM » (`MoisCivil`, `lireMois`, `ecrireMois`, `libelleDuMois`, rang d'un mois, jours d'activité de l'année de création). Ne dépend de rien. | moteur, `src/lib`, interface |
| `total-de-la-grille.ts` | `totalDeLaGrille` : la somme des flux d'une entité, pour un ou plusieurs types, sur une grille (ou quelques mois). Le calcul d'une année a ses totaux à lui (`aggregateAnnualFlowsByEntity`). | comparateur, réglages, dispositifs, portage |
| `dispositifs.ts` | Micro-entreprise et CFE limitées dans le temps : prorata des plafonds l'année de création, chiffre d'affaires réuni des micro-entreprises d'un même titulaire, ACRE, CFE de création. | moteur |
| `sortie-du-regime-micro.ts` | Sortie du régime micro et retour, sur les années de la session (`regimesMicroDesAnnees`, F32353) ; lit les règles de l'année testée et de la suivante. | `simulation-pluriannuelle.ts`, `simulation-micro.ts`, `simulation-au-reel.ts` |
| `conditions-du-portage.ts` | Conditions d'une société de portage : valeurs typiques, libellés, conditions retenues quand une partie seulement est saisie (ADR 016). | `simulation-portage.ts`, colonne du comparateur, outils, interface |
| `annee-de-creation.ts` | Année de création d'une activité (ADR 020) : sa période (`periodeDeLActivite` : entière, création, avant), les règles ramenées aux mois d'activité (`reglesDeLAnneeDeCreation`, `reglesAvantLaCreation`, `reglesDeLaPeriode`), les notes et les montants saisis avant la création (`saisiAvantLaCreation`, `avertissementsAvantLaCreation`). Les calculs ne changent pas : ils reçoivent ces règles, de type `ReglesDeLaPeriode`. Une fonction qui lit un montant de l'année entière (plafond de la sécurité sociale du PER, notes, profession, zone) demande des `ReglesFiscales` : lui donner des règles de période ne compile pas, il faut passer par `reglesDeLAnneeEntiere`. | `simulation-au-reel.ts`, `simulation-micro.ts`, `routage-des-flux.ts` (salariés), `simulation-engine.ts`, comparateur, grille, `ChampDateDeCreation.tsx` |
| `protection-sociale.ts` | Trimestres de retraite, couverture par régime (note du comparateur ; salarié porté avec l'assurance chômage). | comparateur |
| `conversion-de-statut.ts` | `convertirLActivite` : une activité dans un autre statut (entité, relations, flux), sans rien ajouter, ou en portage salarial avec les conditions du comparateur ; `activiteComparee`, `statutActuel`, `relationDuDirigeant` (Titulaire, Président, Gérant selon le statut). | comparateur, `simulation-pluriannuelle.ts` (micro sortie du régime), stratégies, `changement-de-statut.ts` |
| `changement-de-statut.ts` | `changerLeStatut` : le statut choisi dans la fiche d'une activité, appliqué à toute la session (flux de chaque année convertis comme dans le comparateur, relations modifiées sur place, rémunération et dividendes gardés d'une société à l'IS à l'autre), avec ce qui a été converti ou retiré ; `refusDuChangement` (micro-entreprise interdite à la profession). Les phrases de la confirmation et les libellés des flux sont dans `src/lib/changement-de-statut.ts`. | `src/lib`, interface (fiche d'une activité) |
| `champs-du-foyer.ts` | `CHAMPS_DU_FOYER` : pour chaque champ du résultat d'un foyer (`FoyerFiscalResult`), son libellé, les sorties qui le montrent (CSV, Markdown, ligne de commande), son nom dans l'outil `simuler` des IA, et s'il n'est montré que quand un foyer l'a. Typée par les clés du résultat : un champ ajouté ne compile pas sans son entrée. | `src/lib/export-csv.ts`, `export-markdown.ts`, `simuler-en-ligne-de-commande.ts` ; test d'alignement de l'outil `simuler` |
| `flux-permis.ts` | `FLUX_PERMIS` : les types de flux que porte chaque genre d'acteur (personne, SASU, EURL, EI, micro-entreprise, portage), dans l'ordre où la saisie les propose ; `genreDe`. Seule table : rien d'autre ne redit qui porte quoi. | la saisie (`src/lib/flow-constants.ts`), les outils pour les IA (`outils/commun.ts`) |
| `frais-de-fonctionnement.ts` | Frais supposés que reprend chaque colonne (`FRAIS_DES_COLONNES`) et seul ce qu'elle en reçoit : l'écart avec le statut actuel, poste par poste (`ecartDeFrais`, ADR 009, addendum) ; CFE de l'année selon la date de création (`avecLaCFEDeLAnnee`). | `simulation-d-un-statut.ts`, colonne, `simulation-pluriannuelle.ts`, stratégies |
| `colonne-du-comparateur.ts` | `ColonneEtudiee` (données, activité, réglages, règles, contexte : ce que se passent le comparateur et l'optimiseur) ; `ScenarioStatut` d'une colonne d'après sa simulation, avec son titre (`libelleDeLaColonne`) et si elle est la situation saisie (`estTelleQueSaisie`) ; pour le portage salarial, ses notes et la raison de ne pas la retenir (`portageNonRetenu`) ; `raisonDeNonRetenue`, seul endroit qui décide pourquoi une colonne n'est jamais désignée meilleur statut (`ScenarioStatut.nonRetenue`, liste fermée `RAISONS_DE_NON_RETENUE` : micro hors plafond ou au régime fermé, portage non retenu, rémunération non couverte, société d'exercice libéral). | `simulation-d-un-statut.ts`, comparateur |
| `net-compare.ts` | Ce sur quoi les colonnes se comparent (ADR 019) : `netCompare`, le net du foyer moins la perte restée dans la société (`perteDeLaSociete`, `perteConservee`) ; désigne le meilleur statut et mesure les écarts. `beneficeGarde` : le bénéfice gardé dans la société, écrit sous le net à partir de 1 000 €, jamais compté. | comparateur, `sous-la-situation-saisie.ts`, résumé, tableau, exports |
| `regles-de-structure.ts` | Règles de structure (ADR 018) : qui peut tenir quel rôle selon la forme de l'activité (`REGLES_DE_STRUCTURE`, `genreDeStructure`), rôles proposés (`rolesDisponibles`), refus (`obstacleAuRole`), anomalies signalées (`anomaliesDeStructure`), dirigeants et associés (`personnesQui`, partagé avec la grille), entreprises en nom propre d'un même titulaire, qui n'en forment qu'une en droit (`entreprisesDuTitulaire` ; plafonds du régime micro et franchise de TVA sur leur chiffre d'affaires réuni : `microsReunies`, `chiffreAffairesReuni`, `prorataDeLEntreprise` dans `dispositifs.ts`). | saisie (`src/lib/graph-logic.ts`), outils (`outils/commun.ts`), `routage-des-flux.ts`, conversion et changement de statut, `dispositifs.ts`, grille (`src/lib/grille-mensuelle.ts`) |
| `exoneration-de-zone.ts` | Exonération ZFU-TE ou QPV d'une activité pour l'année (ADR 017) : régime, calendrier et plafond (`regimeDeZone`, `exonerationDeZoneDeLAnnee`, `beneficeExonereEnZone`), début d'activité dans la zone (`debutDansLaZone`), bénéfice exonéré, notes, avertissements et hypothèses selon le statut (`hypothesesDuRegime`). | `simulation-au-reel.ts`, `simulation-micro.ts`, calcul des sociétés, `src/lib/montages`, `ChampImplantationEnZone.tsx` |
| `remuneration-maximale.ts` | `remunerationMaximale` : la plus haute rémunération qui laisse un bénéfice positif ou nul, par dichotomie sur une fonction de bénéfice. | `simulation-d-un-statut.ts`, arbitrage, `simulation-au-reel.ts` (alerte de la grille, et `limiteDeRemuneration` des résultats de l'année, que la fenêtre de saisie affiche par `src/lib/limite-de-remuneration.ts`) |
| `simulation-d-un-statut.ts` | `simulerScenario` : une colonne simulée (rémunération, dividendes selon la répartition, frais, déplacements remboursés en portage) ; une rémunération choisie au-delà de ce que la société peut verser sans déficit y est ramenée à ce maximum (`remunerationPlafonnee`), seule la grille étant reprise telle quelle (`remunerationNonCouverte` : colonne jamais désignée) ; `sessionConvertie`, `beneficeAvantDividendes`, `remunerationMaximale`. | comparateur, optimiseur, stratégies |
| `comparateur.ts` | `comparerStatuts` : colonnes à comparer (celle du statut actuel est le rapport de l'année lui-même, au net des résultats), situation saisie de référence (avec, en société, sa rémunération et ses dividendes : `ecart-de-repartition.ts` s'en sert pour détailler l'écart d'une colonne du même statut), meilleur net (aucun sans chiffre d'affaires), colonne du statut actuel gardée telle que saisie quand l'arbitrage au meilleur net s'en écarte de moins de `ECART_NEGLIGEABLE` (100 €), couples en union libre, note d'une activité sans charge ; `colonneDuComparateur` (ce qu'étudie le comparateur : activité, réglages, CFE) et `colonneDuStatut` (une colonne, calculée comme dans le tableau) ; `situationActuelle`, `remunerationOptimale`. | `simulation-pluriannuelle.ts`, calcul à l'envers |
| `chiffre-d-affaires-pour-un-net.ts` | Calcul à l'envers, « Quel chiffre d'affaires pour un net visé ? » : pour chaque colonne, le chiffre d'affaires de l'activité qui donne le net du foyer visé, à l'euro (`chiffreDAffairesPourUnNet`). La colonne est recalculée par `colonneDuStatut` à chaque essai, le chiffre d'affaires de la grille mis à l'échelle (`avecUnChiffreDAffaires` : mêmes mois, mêmes natures ; réparti sur l'année s'il n'y en a pas) ; paliers doublés depuis 1 000 €, puis fausse position (Illinois) avec dichotomie de secours, 80 essais au plus, borne de 10 millions (`CHIFFRE_D_AFFAIRES_MAXIMAL`, `options-du-comparateur.ts`). Hors de portée : plafond de la micro-entreprise, régime micro fermé, partage « grille », borne. Le net n'étant pas toujours croissant, le résultat atteint le net et un euro de moins ne l'atteint pas, sans garantir qu'aucun chiffre d'affaires plus petit, isolé entre deux paliers, ne l'atteigne. | `simulation-pluriannuelle.ts` (bureau, démo, outil `chiffre_affaires_pour_net_vise`) |
| `sous-la-situation-saisie.ts` | Meilleur statut qui fait moins bien que la situation saisie : écart, raison (trimestres, statut actuel non retenu, réglages) et phrase reprise par le verdict, la barre de résumé, les exports et `comparer_statuts` (ADR 009, addendum du 2026-10-11). | comparateur |
| `optimisation-remuneration.ts` | Rémunération ou dividendes : la courbe du net d'une société à l'IS, la meilleure rémunération (`optimiserRemuneration`, `optimiserLaColonne`). | comparateur (au meilleur net), `simulation-pluriannuelle.ts` |
| `options-du-comparateur.ts`, `strategies-de-distribution.ts` | Réglages par défaut du comparateur ; stratégies de distribution sur plusieurs années. | `simulation-pluriannuelle.ts`, interface, outils |
| `annees.ts` | Années d'une session (`donneesDeLAnnee`, `NOMBRE_MAX_ANNEES`, `erreurDesAnnees`). | partout |
| `migrations.ts`, `data-sanitizer.ts`, `nettoyage-comparateur.ts`, `fichiers-de-donnees.ts`, `sauvegardes-groupees.ts`, `donnees-brutes.ts` | Format de fichier : conversion, nettoyage, lecture et écriture des contenus (`estObjet`, commun, teste un objet JSON encore non validé). | `donnees-de-l-application.ts`, démo, serveur MCP |
| `baremes.ts`, `format.ts` | Barèmes par tranches et progressifs ; formatage. | calculs |
| `memoire.ts` | Mémoire des calculs refaits à l'identique (§ 3.17) : `memoire` (bornée, vidée quand elle est pleine), `identifiant` (l'identité d'un objet, pour une clé), `sansMemoire` (tests). Garde les recherches du brut (`brutPourUnNet`), du revenu du gérant (`revenuAvantCotisationsPourUnNet`) et de la masse salariale du porté, et les règles dérivées (`reglesDeLaPeriode`, `avecUnePartDuPlafond`, `parametresDuBulletinDuPorte`), gelées. | `cotisationsSalarie.ts`, `cotisationsTNS.ts`, `cotisations-liberales.ts`, `annee-de-creation.ts`, `plafond-entre-mandats.ts`, `simulation-portage.ts` |

ADR à lire selon le sujet : persistance 002 et 005 ; IPC 003 ; état de l'interface 004 ; grille 006 ; années de règles 007 ; plusieurs années 008 ; réglages du comparateur 009 ; outils pour les IA 010 et 011 ; démo installable 012 ; Microsoft Store 013 ; réserves 014 ; libéraux réglementés 015 ; portage salarial 016 ; exonération en zone franche ou en quartier prioritaire 017 ; règles de structure (rôles permis, entreprises d'un même titulaire) 018 ; ce que le comparateur compare (perte, bénéfice gardé) 019.

### 2.4 Process principal d'Electron

| Fichier (`src/backend/`) | Rôle |
|---|---|
| `main.ts` | Point d'entrée : reprise de l'ancien dossier de données, création de `donneesDeLApplication`, protections des fenêtres, puis, l'application prête, ouverture des fenêtres et déclaration des canaux. Aucun canal n'y est écrit. |
| `fenetres.ts` | Écran de démarrage et fenêtre principale (`fenetrePrincipale()` pour les canaux), fenêtres discrètes des tests de bout en bout, boutons « précédent » / « suivant » de la souris ; `protegerChaqueFenetre` applique à chaque fenêtre les règles de `securite-des-fenetres.ts` (aucune nouvelle fenêtre, aucune navigation hors de l'interface, aucune `<webview>`). |
| `securite-des-fenetres.ts` | Options de sécurité des fenêtres, navigation permise, adresses ouvertes hors de l'application (pur, testé). |
| `util.ts` | `ipcMainHandle` (canal typé par `EventPayloadMapping`, émetteur vérifié par `validateEventFrame`). |
| `canaux-de-la-session.ts` | Session en cours (dont l'enregistrement synchrone à la fermeture), sauvegardes nommées, préférences. |
| `canaux-de-calcul.ts` | Simulation des années, comparateur, optimiseur, calcul à l'envers (`chiffreDAffairesPourUnNet`), stratégies de distribution, confiés à `calculsDuPont` (`logic/calculs-du-pont.ts`, commun avec la démo web), qui revalide la session et vérifie les paramètres. |
| `canaux-des-fichiers.ts` | Export et import JSON, fichiers texte, PDF, adresses des retours ; textes et erreurs dans `logic/messages-des-fichiers.ts` (pur, testé). |
| `canaux-des-clients-d-ia.ts` | Configuration du serveur MCP local, boîte aux propositions (ADR 011, 013). |
| `ancien-dossier-de-donnees.ts` | Reprise des données d'avant le changement de nom du paquet (version 0.9). |
| `donnees-de-l-application.ts`, `fichiers-surs.ts` | Lecture et écriture des trois fichiers de données, écriture atomique et copies (ADR 002, 005). |
| `boite-aux-propositions.ts`, `copie-du-serveur-mcp.ts` | Propositions déposées par le serveur MCP ; copie du serveur pour la version du Microsoft Store. |
| `preload.cts` | Pont `window.api`, seul lien entre la page et le process principal. |
| `isDev.ts`, `pathResolver.ts` | Mode développement (`NODE_ENV`) ; chemins du preload et de l'interface, en développement et une fois empaquetée. |

Un nouveau canal : sa signature dans `EventPayloadMapping` (`src/globals.d.ts`), son entrée dans `preload.cts` et dans `creerApiNavigateur` (démo web), puis sa déclaration dans le fichier `canaux-*.ts` de son domaine, par `ipcMainHandle` (seule exception : l'enregistrement synchrone à la fermeture), avec un schéma de `logic/entrees-ipc.ts` pour chaque paramètre.

### 2.5 Interface : ancres de la page, calculs différés et animations

- **Ancres** : tout élément vers lequel mène un lien interne ou une adresse (`#bilan`, `#comparateur-verdict`, `#contenu`…) a son identifiant dans le registre `ANCRES` (`src/lib/ancres.ts`), jamais écrit à la main : l'élément prend `id={ANCRES.bilan}`, le lien `href={lienVers(ANCRES.bilan)}`, une question de départ `ancre: ANCRES.…`. Une ancre ajoutée au registre doit dire sa vue dans `VUE_DE_L_ANCRE` (`src/lib/vues.ts`, table exhaustive) ; `App.ancres.test.tsx` vérifie que chacune est rendue, dans sa vue. Les valeurs sont des adresses publiées : ne les renommez pas.
- **Adresse d'une situation type** (démo web) : `#situation=<identifiant>` charge une situation type, avec la confirmation de la fenêtre sur une simulation non enregistrée, puis le fragment est retiré (`history.replaceState`). Lecture et liens dans `src/lib/montages/adresse.ts`, comportement dans `SituationParLAdresse.tsx`, actif seulement si la plateforme fournit `lienVersUneSituation` (`plateforme-web.ts`) : l'application de bureau ne lit pas cette adresse. `destinationDeLAdresse` (`vues.ts`) l'écarte, pour qu'elle ne soit pas prise pour la vue « situation ». Les identifiants (`MontageType.id`) sont publics : liste figée par `adresse.test.ts` et publiée dans [liens-vers-les-situations-types.md](./liens-vers-les-situations-types.md).
- **Calcul différé** : un calcul du moteur relancé après chaque modification passe par `useCalculDiffere` (`src/ui/hooks/useCalculDiffere.ts`) : l'appelant mémorise le calcul avec `useCallback` (ses dépendances sont vérifiées par ESLint chez lui), le hook attend 300 ms, ignore un résultat dépassé et garde le dernier résultat en cas d'échec, sauf `effacerEnCasDEchec` (la simulation des années, `useSimulationDesAnnees`). Son `lent` dit qu'un calcul tourne depuis plus de `DELAI_DE_L_INDICATEUR` (300 ms) : la zone montre alors `PastilleDuCalcul` près de son titre et enveloppe son résultat précédent dans `ResultatDuCalcul` (grisé, `aria-busy`), tous deux dans `components/CalculEnCours.tsx`.
- **Animations** : une liste dont les éléments arrivent ou partent (flux d'un mois, cartes des acteurs, cases de la grille) passe par `useListeAnimee` (`src/ui/hooks/useListeAnimee.ts`, sur `@formkit/auto-animate`) : 200 ms, rien quand le système demande moins d'animations. Le hook rend une ref à poser sur le conteneur et des gestionnaires pour le glisser-déposer de dnd-kit, qui coupent l'animation pendant le geste. Avec `suivreLesHauteurs`, un enfant qui change de hauteur fait glisser ceux du dessous (la grille). Un bloc dont le contenu change de hauteur sans entrer ni sortir passe par `HauteurAnimee` (`src/ui/components/HauteurAnimee.tsx`), qui revient à sa hauteur naturelle au repos. Dans jsdom, qui n'a pas les Web Animations, les deux ne font rien.

---

## 3. Procédures pas à pas

Chaque procédure : les fichiers dans l'ordre, ce qu'on écrit, les tests, la commande de vérification et les pièges rencontrés en la suivant. Toujours sur une branche partie d'`integration`, terminée par la vérification complète (§ 1.2).

### 3.1 Ajouter l'année de règles 2027

**Quand :** dès que les valeurs de 2027 en vigueur au 1er janvier sont publiées (PASS et SMIC en décembre, taux Urssaf en janvier). Convention : ADR 007 (l'année N d'un fichier est celle de l'activité et des revenus).

1. **Créer `src/backend/regles/2027.json`** en copiant `2026.json`. Mettre `"annee": 2027` et `"derniereMiseAJour"` (date du jour, `AAAA-MM-JJ`). Puis reprendre **chaque bloc** : nouvelle valeur, `description` réécrite pour 2027, `source` (adresse directe de la page consultée). Ce qu'on prend pour 2027 :
   - **Impôt sur le revenu (`IR`)** : barème de la loi de finances pour 2028, qui n'existe pas encore. On garde celui de la loi de finances pour 2027 (ou, avant son vote, celui de 2026) et la `description` le dit (« appliqué aux revenus 2027 en attendant la loi de finances pour 2028 »).
   - **Plafond de RFR du versement libératoire** : celui qui ouvre l'option en 2027, apprécié sur les revenus de 2025.
   - **Tout le reste** (cotisations, PASS, SMIC, micro, ACRE, IS, dividendes, TVA, CFE, caisses de libéraux) : valeurs en vigueur pendant 2027 ; un changement en cours d'année garde la valeur du 1er janvier et la `description` cite la nouvelle et sa date.
   - **Barème kilométrique** : publié au printemps de l'année suivante ; reprendre le dernier connu en le disant.
   - **Une valeur introuvable** : reprendre celle de 2026 et écrire `NON SOURCÉ` dans la `description` (§ 4.3). Jamais de chiffre inventé.
2. **L'ajouter à la liste** `FICHIERS_DE_REGLES` de `src/backend/regles/index.ts` (import et entrée). `ANNEE_COURANTE` devient 2027 d'elle-même : nouvelle session, bandeau et manifeste de la démo, descriptions des outils pour les IA (la simulation d'exemple reste en 2026, voir l'étape 5). Le compilateur vérifie alors que le fichier respecte `ReglesFiscales`.
3. **Compléter `src/backend/regles/regles.test.ts`** : import de `2027.json`, constante `regles2027: ReglesFiscales`, entrée de `formesIdentiques` (même forme que 2026, descriptions comprises), entrée de la liste `annees`. Puis les tests nommés par année (CIPAV, retraite de base des libéraux, CARPIMKO, barème kilométrique « de 2024 à 2026 », réduction générale) : ajouter les valeurs de 2027 vérifiées sur les sources.
4. **Lancer les tests.** Ceux qui portent sur l'année en cours (session vierge, « dernières règles connues », année future) la calculent avec `ANNEE_COURANTE` ou `ANNEE_PAR_DEFAUT` (côté `e2e-web/`, `support/annees.ts`) et suivent d'eux-mêmes. Essai refait le 2026-10-10 avec une année 2027 identique à 2026 : **un seul test échoue**, `regles/regles.test.ts` (« chaque fichier du dossier est chargé »), tant que l'étape 3 n'est pas faite ; démo web et application : aucun échec. Avec un PASS, un taux micro et un plafond différents en 2027, s'y ajoutent seulement les cas de l'étape 6. Avant ce travail, le même essai faisait échouer 51 tests unitaires, 30 de la démo web et 1 de l'application. Un nouveau test qui parle de l'année en cours s'écrit de la même façon, jamais avec « 2026 » en dur.
5. **Ne pas toucher** : les cas de référence (`references/`, liés à 2026 par `REGLES_DES_CAS = reglesPubliees(2026)`), les situations types (`ANNEE_DES_MONTAGES = 2026`), la simulation d'exemple de la démo web (`ANNEE_DE_L_EXEMPLE = 2026`, `src/web/session-exemple.ts` : ses montants sont vérifiés par les tests de la démo et les captures du README), les scénarios du bouton « Tests » (années fixes), `ANNEE_DES_SESSIONS_D_UNE_ANNEE` (`migrations.ts`, valeur historique). Un remplacement global de « 2026 » par « 2027 » casserait tout cela. Le test `references/annee-suivante.test.ts` vérifie qu'une année ajoutée ne change aucun cas de 2026.
6. **Cas qui changent légitimement** : `references/dispositifs.reference.test.ts` (et `references/exoneration-de-zone.reference.test.ts`, qui va jusqu'en 2030) simule 2027 et 2028 avec « les dernières règles connues » ; avec un PASS ou un taux micro différent en 2027, 6 de ses cas échouent (essai fait). Re-dériver leurs montants à la main avec les règles de 2027 (et 2027 pour 2028, tant que 2028 n'est pas connue), en gardant la dérivation en commentaire.
7. **Créer les cas de référence de 2027** : un fichier `references/regles-2027.reference.test.ts`, sur le modèle de `regles-2026.reference.test.ts`, avec ses propres règles (`reglesPubliees(2027)`) et une session en 2027 (voir § 3.6 : `simuler` de `cas-de-reference.ts` est figé sur 2026, appelez `runMetaSimulation(session(…), reglesPubliees(2027), { annee: 2027 })`). Au moins : micro BIC et BNC, EI au réel, SASU (président), EURL (gérant), un foyer avec IR.
8. **L'année précédente** : au vote de la loi de finances pour 2027 (en général entre décembre et février), mettre à jour le bloc `IR` de `2026.json` (barème, décote, plafonnement, déduction de 10 %, abattement des pensions, et, si l'article 3 du projet est voté, un plafond propre aux pensions de retraite à calculer dans `pensions.ts` : ADR 023), sa `description` et `derniereMiseAJour`, puis les cas de référence de 2026 dont l'impôt change (ils échouent : re-dériver ces montants seulement). Une année passée ne change plus ensuite, sauf loi rétroactive.
9. **Textes** : `README.md` et `documentation/fonctionnalites.md` (« 2024 à 2026 ») ; `src/lib/limites-du-modele.ts` si une limite cite l'année (puis recopier la section « Limites connues » du README, vérifiée par test) ; `CHANGELOG.md` (Ajouté : règles de 2027).

**Vérification :** `npx vitest run src/backend/regles src/backend/logic/references`, puis la vérification complète, `test:web` et `test:e2e` compris.

**Pièges :** un test qui veut une année « après la dernière connue » ne peut pas l'écrire en dur (2027 cesse d'être future dès que son fichier existe) : il part de `ANNEE_COURANTE + 1` (`PREMIERE_ANNEE_FUTURE` dans `e2e-web/support/annees.ts`). La ligne « année N avec les règles fiscales M » de l'interface s'attend avec `ligneDeLAnnee(N)` du même fichier.

### 3.2 Ajouter un paramètre aux règles

Exemple essayé : un taux `TNS.contributionArtisans.taux`.

1. **Le type** : ajouter le champ dans l'interface concernée de `src/backend/logic/regles.ts`, avec un commentaire (ce qu'il représente, son unité : taux entre 0 et 1, montant en euros, part du PASS).
2. **Le compilateur liste alors ce qui manque** : `npx tsc -b` signale `src/backend/regles/index.ts` (chaque fichier JSON qui n'a pas le champ) ; `npm run typecheck:tests` signale aussi `testing/regles-de-test.ts` et `regles/regles.test.ts`. Vitest seul ne vérifie pas les types : sans ces deux commandes, rien n'échoue.
3. **Chaque fichier d'année** (`2024.json`, `2025.json`, `2026.json`…) : la valeur de cette année-là, avec `description` et `source` dans le bloc. Une année où la règle n'existait pas : la valeur neutre (0) et une `description` qui le dit (ADR 007, règle 5).
4. **Les règles fictives** `src/backend/logic/testing/regles-de-test.ts` : une valeur ronde.
5. **Si c'est un taux, l'ajouter à la liste `taux()` de `regles/regles.test.ts`** (ou `tauxDesLiberaux`). Sinon il n'est pas vérifié entre 0 et 1 : l'essai avec un taux de 1,5 passait tous les tests ; une fois ajouté à la liste, le test « a tous ses taux entre 0 et 1 » échoue comme il faut. Ajouter un test de cohérence d'une année à l'autre si la valeur ne doit jamais baisser.
6. **Le calcul** qui l'utilise, avec les règles reçues en paramètre ; son test unitaire avec `reglesDeTest`.
7. **Un cas de référence** (§ 3.6) si un montant réel change.
8. **Les textes** : si un libellé de l'interface ou un export cite la valeur, le construire à partir des règles de l'année affichée (jamais « 0,29 % » écrit en dur) : `reglesDeLAnneeAffichee(annee)` (`src/lib/regles-affichees.ts`) dans l'interface, `pourcent(taux)` et `euros(montant)` (`src/backend/logic/format.ts`) pour la mise en forme. Un texte qui décrit un résultat peut aussi lire la valeur dans le résultat lui-même (exemple : `tauxDeductionForfaitaire` des frais professionnels, repris par `libelleDeduction`). Les situations types prennent `reglesPubliees(ANNEE_DES_MONTAGES)`. Chaque texte a son test, qui attend la valeur lue dans les règles (`pourcent(regles.…)`) et non un nombre recopié. **Les IA** : si elle doit être visible des clients d'IA, l'ajouter à `regles_de_l_annee` (`outils/lecture.ts`), en surveillant la taille du catalogue (§ 3.9).

**Vérification :** `npx tsc -b && npm run typecheck:tests && npx vitest run src/backend/regles <test du calcul>`.

### 3.3 Ajouter une caisse de libéraux (exemple : CARMF)

**Avant le code** : un dossier de recherche (`documentation/recherche/carmf.md`, sur le modèle de `caisses-des-liberaux.md` : barèmes, sources, cas calculés à la main) et une décision écrite (complément de l'ADR 015 ou nouvelle ADR) pour ce que le modèle ne sait pas faire (secteur 1 ou 2, ASV des médecins, classes d'invalidité-décès).

**Le compilateur guide l'ajout.** Ajoutez `"CARMF"` à `CAISSES_LIBERALES` (`src/types.ts`) et lancez `npx tsc -b`, `npm run transpile:electron` et `npm run typecheck:tests`. L'essai donne exactement ces erreurs, une par endroit à compléter :

| Erreur | Fichier | À écrire |
|---|---|---|
| `Property 'CARMF' is missing` sur chaque fichier JSON | `src/backend/regles/index.ts`, `regles/regles.test.ts` | Le type du bloc `CARMF` dans `ReglesLiberauxReglementes` (`regles.ts`), puis le bloc dans **chaque** fichier d'année, avec `description` et `source` |
| `Property 'CARMF' is missing` dans `CALCUL_PAR_CAISSE` | `logic/cotisations-liberales.ts` | Le calcul propre à la caisse : maladie restant due, complémentaire, ASV, prise en charge |
| Index `'CARMF'` impossible dans `PARTICULARITES_DES_CAISSES` | `logic/professions.ts` | Assiette de l'année précédente ou non ; taux micro propre ou non |
| `Property 'CARMF' is missing` dans `COUVERTURE_TNS` | `logic/protection-sociale.ts` | La couverture sociale, pour le comparateur |
| `Property 'CARMF' is missing` dans `GARANTIES_TNS` | `logic/protection-sociale.ts` | Les garanties de la caisse (retraite, arrêt maladie, invalidité-décès…), pour le tableau de protection sociale du comparateur |
| `TITRES_DES_CAISSES`, `INFORMATION_PAR_CAISSE` | `src/lib/professions.ts` | Le titre du groupe dans la liste et la ligne d'information |
| `Unused '@ts-expect-error'` | `logic/cotisations-liberales.test.ts` | Ce test simule l'ajout d'une caisse avec « CARMF » : remplacez ce nom par une caisse encore absente (« CARCDSF ») |

Puis les tests à l'exécution :

- `regles/regles.test.ts` « a, pour chaque caisse calculée, son bloc de règles et au moins une profession » : ajouter les professions de la caisse (médecin…) dans `professions.liste` de chaque fichier, avec leurs particularités (`microEntreprise`, `conventionnable`, `curps`, `societeExerciceLiberal`, `source`) ; et le test d'ordre de la liste (« santé, puis CIPAV, puis autre ») dans `regles.test.ts` et `src/lib/professions.test.ts`, à mettre à jour avec l'ordre décidé.

**Ce que le compilateur ne voit pas** (écrit caisse par caisse, à compléter à la main) : les règles exposées aux IA (`outils/lecture.ts`, `reglesDesLiberaux`), les textes des outils qui citent la CIPAV ou la CARPIMKO (`outils/comparaison.ts`, `outils/operations.ts`, `outils/resultats.ts`), les limites du modèle (`src/lib/limites-du-modele.ts`, « seules la CIPAV et la CARPIMKO sont calculées », affichées dans l'application, reprises par l'export Markdown, puis recopiées dans la section « Limites connues » du README, vérifiée par test), `documentation/fonctionnalites.md` et le résumé du README.

**Tests à ajouter** : unitaires du calcul (`cotisations-liberales.test.ts`), cas de référence dérivés à la main du dossier de recherche (`references/liberaux.reference.test.ts`), libellés (`src/lib/professions.test.ts`), et si un champ est saisi (secteur), tout ce qu'exige un nouveau champ (§ 3.5).

**Vérification :** les trois commandes de types, puis `npx vitest run src/backend/regles src/backend/logic src/lib/professions.test.ts`, puis la vérification complète.

### 3.4 Ajouter un statut juridique ou un type de flux

**Un type de flux** (fait pour `pension_retraite` et `autre_pension` le 1er décembre 2026, ADR 023). Ajouter la valeur à l'énumération `type` de `FinancialFlowSchema` (`src/types.ts`). Le compilateur réclame alors : `flowTypeLabels` et `flowTypeShortLabels` (`src/lib/flow-constants.ts`), `EST_UNE_SORTIE` (`src/lib/flow-constants.ts` : entrée ou sortie d'argent, pour l'icône de saisie et le côté de la grille), `DEFAULT_FLOW_COLORS` (`src/lib/color-constants.ts`), `SENS_DES_TYPES` (`outils/commun.ts`). Puis `flux-permis.test.ts` échoue tant qu'un genre d'acteur ne porte pas le type dans `FLUX_PERMIS` (`src/backend/logic/flux-permis.ts`, la seule table : la saisie et les propositions des IA la lisent toutes les deux) et que `TYPES_DE_FLUX` (`outils/commun.ts`) ne le liste pas. Enfin `src/web/rien-ne-se-perd.test.ts` échoue tant que `src/lib/testing/session-maximale.ts` ne contient pas un flux du nouveau type (`FLUX_PAR_ACTEUR`).

Le compilateur **ne réclame pas** le reste, et un oubli fait **ignorer le flux en silence** :

- le moteur : `routage-des-flux.ts` (`total`) additionne les types par listes, appelé par `simulation-au-reel.ts`, `simulation-micro.ts` et `impot-du-foyer.ts` (`REVENUS_DIRECTS`, pour l'encaissé, et la base du barème dans `revenusDuFoyer`) ; ajouter le type là où il compte (revenu imposable, encaissé, chiffre d'affaires, charge…), avec un test unitaire et un cas de référence ;
- l'affichage : le détail de la personne (`PersonResult["detail"]`, `incomeLabels` de `ResultsPanel.tsx`) et, si le choix peut hésiter avec un autre type, une aide dans `AIDE_DU_TYPE` (`src/lib/flow-constants.ts`) ;
- la session maximale : ajouter le flux **en fin** de `FLUX_PAR_ACTEUR`, sinon les mois des flux suivants se décalent et la caractérisation change pour d'autres raisons ;
- les outils pour les IA : s'il exige une relation, `RELATIONS_REQUISES` (`outils/commun.ts`) ;
- le format de fichier : une version précédente du simulateur écarte un flux de type inconnu et le compte dans « Flux invalides supprimés ». Le numéro de format n'a pas à changer (§ 3.5) ; dites-le dans le CHANGELOG.

**Un statut juridique** (essai : `"SARL"`). C'est une évolution de plusieurs jours, à découper ; avant le code, une ADR (régime du gérant, majoritaire ou non, imposition) et un dossier de recherche avec des cas calculés à la main.

**Le compilateur guide l'ajout.** Les statuts au réel n'ont qu'une liste, `STATUTS_JURIDIQUES` (`src/types.ts`), d'où se déduisent `legalStatus`, `StatutJuridique`, `StatutCompare` (et `STATUTS_COMPARES`), `GENRES_D_ACTEUR` des outils, et, par la table `IMPOSITION_DES_STATUTS`, `StatutSociete`, `STATUTS_SOCIETE` et `estSocieteIS`. Chaque particularité d'un statut vit dans une table typée par statut : hors des migrations, deux `legalStatus === …` restent, à compléter à la main (voir « Ce que le compilateur ne voit pas »). Ajoutez `"SARL"` à `STATUTS_JURIDIQUES` et lancez `npx tsc -b`, `npm run transpile:electron` et `npm run typecheck:tests`. L'essai, refait le 13 octobre 2026, donnait ces erreurs (23, dans 15 fichiers de code et 2 de tests ; table mise à jour à la main après l'ADR 018, sans nouvel essai), une par endroit à compléter :

| Erreur | Fichier | À écrire |
|---|---|---|
| `does not satisfy the expected type` sur `IMPOSITION_DES_STATUTS` (et deux erreurs qui en découlent dans `StatutSociete` et `estSocieteIS`) | `src/types.ts` | « IS » ou « IR » : décide de `StatutSociete`, donc du capital social, des flux de rémunération et de dividendes, du comparateur au meilleur net et de « Sur toutes les années » |
| `Property 'SARL' is missing` dans `LIBELLES_DES_STATUTS`, `REGIME_DU_DIRIGEANT` | `src/backend/logic/statuts.ts` | Nom affiché, régime social du dirigeant (« non salarié » : la profession lui est proposée) |
| `Property 'SARL' is missing` dans `REGLES_DE_STRUCTURE` | `src/backend/logic/regles-de-structure.ts` | Qui peut y tenir quel rôle (ADR 018) : pour chaque rôle, s'il dirige, s'il vaut associé, son maximum et ses incompatibilités. La saisie, les outils pour les IA et le calcul lisent cette table ; `regles-de-structure.test.ts` en fige le contenu, et `src/lib/regles-de-structure.exhaustif.test.ts` en vérifie les conséquences sur toutes les combinaisons de relations |
| `Property 'SARL' is missing` dans `SIMULATION_PAR_STATUT` | `logic/simulation-au-reel.ts` | Comment le moteur simule une activité de ce statut (`simulerSocieteIS` ou un calcul propre) |
| `Property 'SARL' is missing` dans `PROTECTION_PAR_STATUT` | `logic/protection-sociale.ts` | La protection sociale de la colonne du comparateur |
| `Property 'SARL' is missing` dans `FRAIS_DES_COLONNES` | `logic/frais-de-fonctionnement.ts` | Les frais de fonctionnement que reprend sa colonne : les siens (à ajouter à `STATUTS_FRAIS`, avec des frais par défaut dans `options-du-comparateur.ts`) ou ceux d'un autre statut |
| `Property 'SARL' is missing` dans `FLUX_PERMIS` | `logic/flux-permis.ts` | Les flux que la saisie et une IA peuvent lui donner |
| `Property 'SARL' is missing` (deux fois) | `logic/outils/operations.ts` | Icône et couleur, puis l'acteur créé par `ajouter_acteur` |
| `Property 'SARL' is missing` | `logic/outils/outils-de-proposition.ts` | Le libellé du genre d'acteur |
| `Property 'SARL' is missing` dans `companyDefaults` | `src/lib/entity-factory.ts` | Nom, icône, couleur, capital d'une nouvelle activité |
| `Element implicitly has an 'any' type` (deux fois) | `src/lib/montages/construction.ts` | Icône et couleur des situations types |
| `Property 'SARL' is missing` dans `EN_STATUT` | `src/lib/comparateur-options.ts` | Le statut actuel dans la phrase de l'écart de frais (« en SASU », « en EI au réel »), si la SARL est un `StatutCompare` |
| `Unused '@ts-expect-error'` (deux fois) | `logic/statuts.test.ts` | Ce test simule l'ajout d'une caisse de statut avec « SARL » : remplacez ce nom par un statut encore absent (« SELARL ») |
| `Property 'SARL' is missing` dans `CHOIX_DU_STATUT` | `src/ui/components/ChampsDeLActeur.tsx` | Son nom dans la liste « Statut » de la fiche |
| `Property 'SARL' is missing` dans `OPTIONS_PAR_TYPE` | `src/ui/components/SelectEntityTypeModal.tsx` | Le choix « Ajouter une activité » |

Si la SARL est déclarée « IS », une seconde passe réclame les tables typées par société (`Record<StatutSociete, …>`) :

| Erreur | Fichier | À écrire |
|---|---|---|
| `Property 'SARL' is missing` dans `CALCUL_DES_SOCIETES` | `logic/simulation-au-reel.ts` | Le calcul de la société (celui de l'EURL pour un gérant majoritaire non salarié, celui de la SASU pour un gérant minoritaire assimilé salarié, ou un `calculsSARL.ts` avec son test) |
| `Property 'SARL' is missing` dans `REGIME_EN_SOCIETE_D_EXERCICE_LIBERAL` | `logic/professions.ts` | L'avertissement d'une profession de société d'exercice libéral |
| `Property 'SARL' is missing` dans `AIDE_DU_CAPITAL` | `src/ui/components/ChampsDeLActeur.tsx` | Ce que le capital change pour ce statut |
| `Property 'SARL' is missing` dans un `Record<StatutSociete, number>` | `src/ui/components/ReglagesDuComparateur.test.tsx` | Compléter le test |

Tant qu'une table manque, rien ne passe à l'exécution non plus : le comparateur propose une colonne de chaque statut de `STATUTS_COMPARES`, et l'essai fait échouer une quarantaine de tests (comparateur, cas de référence, stratégies, outils pour les IA) au lieu de calculer la SARL comme un autre statut. `statuts.test.ts` vérifie que chaque table de `statuts.ts` a une ligne par statut.

**Ce que le compilateur ne voit pas** (à compléter à la main) : `enNomPropre` (`regles-de-structure.ts`) et `DIVIDENDES_SANS_ASSOCIE` (`routage-des-flux.ts`), qui testent `legalStatus` et traiteraient le nouveau statut comme une EURL ou une société ; les textes des outils pour les IA qui énumèrent les statuts (« SASU, EURL, EI au réel… » dans `outils/comparaison.ts`, `outils/operations.ts`, `outils/outils-de-proposition.ts`), en surveillant la taille du catalogue (§ 3.9) ; les textes de l'interface qui opposent société et entreprise individuelle d'après `estSocieteIS` (`ChampsFrais.tsx`, export Markdown) ; `migrations.ts`, qui décrit les formats anciens, où le nouveau statut n'existe pas, et ne change pas ; le changement de régime d'une micro-entreprise sortie du régime micro (toujours une EI au réel, `simulation-pluriannuelle.ts`) ; les phrases de la confirmation d'un changement de statut (`src/lib/changement-de-statut.ts`), écrites pour deux cas, société à l'IS ou entreprise individuelle : la conversion elle-même (`changement-de-statut.ts`) suit les tables (`IMPOSITION_DES_STATUTS`, `REGLES_DE_STRUCTURE`) sans rien à écrire. Puis : une activité du nouveau statut dans `src/lib/testing/session-maximale.ts`, le calcul (`calculs<Statut>.ts` et son test), des cas de référence, le README. Une version précédente du simulateur écarte une activité d'un statut inconnu et le signale (§ 3.5).

**Un type d'acteur** (fait le 14 octobre 2026 : `"portage"`, ADR 016). Ce n'est pas un statut de `STATUTS_JURIDIQUES` mais une variante de plus de l'union `EntitySchema` (`src/types.ts`), avec son schéma (`PortageSchema`). Le compilateur réclame alors chaque endroit qui distingue les acteurs par leur `type` : le moteur (`simulerActivite`, `simulation-engine.ts`), `genreDe` et `FLUX_PERMIS` (`flux-permis.ts`), les outils pour les IA (`obstacleAuRole` dans `outils/commun.ts` ; réglages lus par `decrire_simulation`, `outils/lecture.ts` ; `verifierProfession`, `outils/operations.ts`), `src/lib` (`natureActeur` et `dateDeCreationLisible` d'`export-commun.ts`, `detailDeLActeur` de l'export Markdown, `rolesDisponibles`, lu dans `REGLES_DE_STRUCTURE`, `typeCourt`) et l'interface (`ChampsDeLActeur.tsx`, `EntitiesManager.tsx`, `EntityItem.tsx`). Les champs propres aux activités qu'on crée soi-même (date de création, profession, déplacements, statut convertible) passent par `estEntrepriseOuMicro` (`src/types.ts`). **Ce que le compilateur ne voit pas** : les gardes de type écrites `(e): e is Activite => e.type !== "person"`, qui laissent passer le nouveau type sans erreur (`activiteComparee` de `conversion-de-statut.ts`, `comparableActivities`, l'activité par défaut de `comparer_statuts`, l'employeur d'un « Salarié » dans `routage-des-flux.ts`) : cherchez `!== "person"` ; un acteur du nouveau type dans `session-maximale.ts`, avec ses flux ajoutés en fin de `FLUX_PAR_ACTEUR` (un flux inséré au milieu déplace la répartition des autres). Tant qu'un genre n'est pas saisissable dans l'interface, il reste hors de `GENRES_CREABLES` (`outils/commun.ts`) : une IA le lit sans pouvoir le créer.

**Une colonne du comparateur qui n'est pas un statut juridique** (fait le 14 octobre 2026 : `"portage"`, ADR 016). Ajoutez la valeur à `STATUTS_COMPARES` (`src/types.ts`), pas à `STATUTS_JURIDIQUES` : `estSocieteIS` et `estStatutJuridique` la refusent d'eux-mêmes. Le compilateur réclame alors `LIBELLES` (`colonne-du-comparateur.ts`), `FRAIS_DES_COLONNES` (`frais-de-fonctionnement.ts`, `null` pour une colonne sans frais de fonctionnement supposés : elle reçoit moins ceux du statut actuel), `PROTECTION_PAR_STATUT` (`protection-sociale.ts`, avec ce qu'il faut de `DonneesProtection`), `EN_STATUT` (`src/lib/comparateur-options.ts`), et `StatutDUneActivite` (`changement-de-statut.ts`), qui doit l'exclure si la fiche d'une activité ne la propose pas. **Ce que le compilateur ne voit pas** : la conversion de l'activité (`convertirLActivite` et `relationDuDirigeant`, `conversion-de-statut.ts`), qui sans branche propre ferait de la colonne une société au réel ; ses réglages, s'il en a (`ComparaisonOptions`, `ReglagesComparateurSchema`, `optionsDuComparateur`, `retenirLesReglages`, **et le schéma des entrées IPC** `ComparaisonOptionsSchema` d'`entrees-ipc.ts`, qui retire en silence un champ qu'il ne connaît pas : seul un test de bout en bout l'a vu) ; une raison de ne pas la retenir (`meilleurStatut` de `comparateur.ts`, `estNonRetenue` et `raisonDeNonRetenue` de `src/lib/resume.ts`, les exports) ; le calcul à l'envers (`horsDePorteeDEmblee`) ; la description de `comparer_statuts` ; la session maximale (réglages) ; les textes et les tests qui comptent les colonnes (tests unitaires des listes de statuts, `combien-facturer.web.ts`, hauteur de page d'`affichage-resume.web.ts`).

**Une raison de ne jamais désigner une colonne meilleur statut** (fait le 26 novembre 2026 : `"societeExerciceLiberal"`). Ajoutez la valeur à `RAISONS_DE_NON_RETENUE` (`src/types.ts`). Le compilateur réclame alors son motif dans l'explication du verdict (`MOTIFS_DE_NON_RETENUE`, `comparateur.ts`) et ce que dit la cellule (`RAISONS_ECRITES`, `src/lib/resume.ts`), que lisent l'écran, les cartes et le rapport Markdown. **Ce que le compilateur ne voit pas** : le test lui-même, à écrire dans `raisonDeNonRetenue` (`colonne-du-comparateur.ts`, seul endroit qui décide, dans un ordre fixe), et la ligne du CSV (`lignesDesIndicateurs`, `src/lib/export-csv.ts`).

### 3.5 Faire évoluer le format de fichier

Le format est versionné par `formatVersion` (`FORMAT_VERSION_ACTUEL`, `src/backend/logic/migrations.ts`), indépendant de la version de l'application. Arbre de décision (ADR 005, section « Versionnage du format ») :

- **Champ facultatif, avec une valeur par défaut, dont l'absence a un sens** (ADR 009, 014, 015) : **pas de nouveau numéro**. Ajouter le champ au schéma Zod (`.optional()` ou `.default()`, `.catch()` si une valeur invalide doit être écartée seule) ; un fichier ancien se lit tel quel, une version précédente ignore le champ.
- **Nouvelle valeur d'une énumération** (type de flux, statut) : pas de nouveau numéro ; une version précédente écarte l'élément et le signale.
- **Changement de sens d'une donnée existante, déplacement ou renommage de données** (ADR 008 : une grille → des années) : **nouveau numéro et migration**.

Pour un nouveau numéro :

1. `migrations.ts` : `FORMAT_VERSION_ACTUEL = 5` et une fonction `migrerV4VersV5(donnees)` ajoutée à la table `migrations` (clé `4`), sur le modèle de `migrerV3VersV4` (ADR 018 : la relation « Associé » du président d'une SASU). Elle travaille sur des données **brutes**, avant Zod : défensive (`estObjet`, `tableau`), elle convertit ce qui peut l'être et rend des `notes` pour l'utilisateur sur ce qu'il doit vérifier. L'essai d'un numéro changé sans migration fait échouer des dizaines de tests (`migrations[4] is not a function`) : on ne peut pas l'oublier.
2. `src/types.ts` : le nouveau schéma.
3. `migrations.test.ts` : un fichier au format 4 réel (copié d'un export) est converti, ses notes sont justes, et la chaîne 1 → 2 → 3 → 4 → 5 fonctionne.
4. La copie de l'original est déjà faite à la lecture (`sessionState.format-4.json`, `donnees-de-l-application.ts`, `copieAvantConversion`) : rien à écrire, mais vérifiez-la dans `donnees-de-l-application.test.ts` si la conversion perd quelque chose.
5. « Rien ne se perd » : `src/lib/testing/session-maximale.ts` doit remplir chaque champ du nouveau schéma ; `src/web/rien-ne-se-perd.test.ts` échoue sinon, puis fait passer cette session par chaque enregistrement et chaque relecture (nettoyage, fichiers, stockage du navigateur, sauvegardes groupées, export et import).
6. Le reste qui lit ou écrit le champ : `data-sanitizer.ts` (nettoyage élément par élément), `sauvegardes-groupees.ts`, les outils pour les IA (`outils/lecture.ts`, `operations.ts`), les exports.
7. Une ADR (ou un complément daté) et le CHANGELOG : un fichier au format 5 ouvert par une version précédente est signalé « créé par une version plus récente », puis lu avec ce qu'elle connaît.

**Vérification :** `npx vitest run src/backend/logic/migrations.test.ts src/backend/logic/data-sanitizer.test.ts src/backend/donnees-de-l-application.test.ts src/web/rien-ne-se-perd.test.ts`, puis `npm run test:e2e` (conversion d'un ancien format dans l'application).

### 3.6 Ajouter un cas de référence calculé à la main

Un cas de référence lance le moteur avec les règles **réelles** d'une année et compare à des montants **dérivés à la main** des textes officiels, la dérivation en commentaire. C'est le garde-fou des montants et le meilleur outil de débogage.

1. **Dériver d'abord, sans lancer le moteur** : la situation (acteurs, flux annuels), chaque ligne avec la règle, sa valeur dans le fichier de l'année et le calcul (« 9 000 x 23,2 % = 2 088 € »). Ne pas recopier la sortie du moteur : ce serait vérifier le moteur par lui-même.
2. **Choisir le fichier** de `src/backend/logic/references/` par sujet (micro, sociétés, salarié, libéraux, foyers…), ou en créer un `<sujet>.reference.test.ts`.
3. **Pour 2026**, utiliser les outils de `testing/cas-de-reference.ts` : `casDeReference(titre, corps)`, `simuler(acteurs, relations, flux)` (une année 2026 avec les règles de 2026), `activite(rapport, id)`, `foyerDe(rapport, idPersonne)`, `verifierIdentiteDuBilan(rapport)` ; les acteurs et flux avec `testing/session-de-test.ts` (`personne`, `societe`, `micro`, `relation`, flux `[idActeur, type, montantAnnuel]`). Modèle : `references/liberaux.reference.test.ts`.
4. **Pour une autre année**, ne pas utiliser `simuler` (figé sur 2026) : `runMetaSimulation(session(acteurs, relations, flux), reglesPubliees(2027), { annee: 2027 })`. Jamais `reglesDeLAnnee` dans un cas de référence : pour une année non publiée, elle rend les dernières règles connues, qui changeront.
5. **Plusieurs années** (versement libératoire, réserves, CARPIMKO) : construire une `SessionState` avec plusieurs `annees` et appeler `simulerLesAnnees` (modèle : `plusieurs-annees.reference.test.ts`).
6. Toujours finir par `verifierIdentiteDuBilan(rapport)` : il repère un montant perdu entre activités et foyers.
7. Si le nouveau fichier porte sur 2026, l'ajouter à la liste des imports de `references/annee-suivante.test.ts`, qui rejoue les cas avec une année de règles de plus.

**Vérification :** `npx vitest run src/backend/logic/references/<fichier>`.

### 3.7 Déboguer un calcul signalé faux

1. **Le signalement** arrive par le bouton « Donner mon avis » (ticket GitHub étiqueté `retour` et `bug`, ou e-mail). Il ne contient jamais de donnée de la simulation (version, système, nombre d'années et d'acteurs au plus). Demander à l'utilisateur, s'il l'accepte :
   - le **rapport Markdown** : « Exporter » → « Rapport complet (Markdown) » ; il contient les hypothèses, les acteurs, les flux, le détail des cotisations ligne à ligne, l'impôt du foyer et le comparateur ;
   - ou le **fichier de la simulation** : l'enregistrer dans une sauvegarde, puis panneau des paramètres → « Exporter cette sauvegarde… » (JSON).
2. **Reproduire dans l'application** : `npm run dev`, panneau des paramètres → « Importer une simulation… », puis lire la carte de l'activité (détail des cotisations dépliable), le foyer et la synthèse des années. Sans fichier, chercher un scénario proche dans le bouton « Tests » (§ 3.8) ou un montage type, et l'adapter.
3. **Simuler le fichier en ligne de commande**, sans écrire de test :

   ```sh
   npm run simuler -- chemin/vers/simulation.json
   npm run simuler -- chemin/vers/simulation.json --annee 2025 --acteur "Martin Conseil"
   npm run --silent simuler -- chemin/vers/simulation.json --annee 2025 --json > rapport-2025.json
   ```

   (`--silent` : sans lui, npm écrit en tête de la sortie le nom du script et la commande lancée, et le fichier n'est plus du JSON.)

   Le fichier (export d'une sauvegarde, export complet ou `sessionState.json`) est lu comme à l'ouverture dans l'application : conversion d'un format précédent, validation par le schéma, nettoyage (`lireLaSession`) ; ce qui a été écarté ou converti est dit en tête. Toutes les années sont calculées (`simulerLesAnnees` : une année hérite des précédentes), puis, pour chacune : l'année des règles appliquées (« règles de 2026, les dernières connues » pour une année plus récente) et ses avertissements ; chaque activité (chiffre d'affaires, charges, cotisations, brut, net et coût du président, assiette du TNS, IS, revenu versé, résultat conservé, versement libératoire, dispositifs, avertissements précédés de `!`) ; chaque foyer (parts, revenus encaissés, revenu imposable, revenu fiscal de référence, impôt, prélèvements sociaux, imposition des dividendes, net après impôts) ; le bilan de l'année. Options :
   - `--annee AAAA` : cette année seulement ;
   - `--acteur NOM` : ce qui concerne cet acteur (identifiant, nom, ou partie du nom qui ne désigne que lui, sans tenir compte de la casse) : pour une personne, ses activités et son foyer ; pour une activité, elle et les foyers de ses bénéficiaires ; le bilan, qui porte sur toute la session, n'est alors pas affiché ;
   - `--json` : les rapports entiers du moteur (`{ annees: ResultatAnnee[] }`), pour chercher une ligne précise (`cotisationsTNS.cotisations`, `salaries`, `reserves`…) ; il se combine avec `--annee`, pas avec `--acteur` ;
   - `--aide` : l'usage.

   Un chemin relatif se lit depuis le dossier où la commande est tapée. Codes de sortie : 0 ; 1 pour un fichier introuvable, illisible (pas du JSON) ou refusé (session refusée en bloc par le schéma, précédée alors du détail des erreurs de Zod ; années qui ne se suivent pas), avec le message sur la sortie d'erreur ; 2 pour une option invalide, une année absente de la session ou un acteur introuvable. Le script (`scripts/simuler.mjs`) compile en mémoire, avec esbuild, `src/lib/simuler-en-ligne-de-commande.ts`, qui contient toute la logique et ses tests.
4. **Reproduire dans un test**, pour isoler l'année et la ligne quand les montants clés ne suffisent pas : un fichier temporaire `src/lib/debogage.test.ts` (à ne pas commiter) :

   ```ts
   import { readFileSync } from "node:fs"
   import { it } from "vitest"
   import { vueDeLAnnee } from "@/backend/logic/annees"
   import { lireLaSession } from "@/backend/logic/fichiers-de-donnees"
   import { simulerLesAnnees } from "@/backend/logic/simulation-pluriannuelle"
   import { rapportMarkdown } from "@/lib/export-markdown"

   it("reproduit le fichier signalé", () => {
     const { safeState } = lireLaSession(readFileSync("chemin/vers/simulation.json", "utf-8"))
     const pluriannuelle = simulerLesAnnees(safeState)
     const { annee, report } = pluriannuelle.annees[pluriannuelle.annees.length - 1]
     console.log(JSON.stringify(report?.activities, null, 2))
     console.log(rapportMarkdown({ session: vueDeLAnnee(safeState, annee), report, comparaison: null, date: new Date(), pluriannuelle }))
   })
   ```

   `npx vitest run src/lib/debogage.test.ts --reporter=verbose` (sans `--reporter=verbose`, les `console.log` d'un test qui réussit ne s'affichent pas). Écrire `annees[annees.length - 1]` et non `annees.at(-1)` : la cible de compilation de l'interface ne connaît pas `at` (erreur de `npx tsc -b`). Dans le rapport : `activities[].cotisationsTNS.cotisations` (lignes d'un indépendant), `cotisationsPresident`, `salaries`, `versementLiberatoire`, `acre`, `reserves`, `foyers[].impotSurLeRevenu`, `avertissements`.
5. **Retrouver la règle** : `reglesDeLAnnee(annee)` (rapport : `anneeDesRegles`, et un avertissement si l'année reprend les dernières règles connues), le bloc du fichier `src/backend/regles/<année>.json`, sa `description` et sa `source`. Vérifier la valeur sur la source : l'erreur peut être dans les règles, pas dans le code.
6. **Refaire le calcul à la main** et l'écrire comme un **cas de référence** (§ 3.6) qui échoue avec le code actuel. Identité du bilan fausse : un montant est perdu ou compté deux fois entre activités et foyers (routage des flux dans `routage-des-flux.ts` ; impôt et revenus du foyer dans `impot-du-foyer.ts`).
7. **Corriger**, dans les règles (avec une source) ou dans le calcul (avec un test unitaire sur `reglesDeTest`), jusqu'à ce que le cas passe ; vérifier qu'aucun autre cas de référence ne change sans raison. Dans le calcul, une ligne d'activité fausse se cherche dans `simulation-micro.ts` ou `simulation-au-reel.ts` (puis le `calculs*.ts` qu'ils appellent), un montant mal attribué à une personne dans `routage-des-flux.ts`, l'impôt ou la déduction pour frais dans `impot-du-foyer.ts`, le bilan dans `bilan-de-la-simulation.ts` (carte au § 2.3). CHANGELOG (Corrigé), et réponse au ticket.

### 3.8 Ajouter un scénario au bouton « Tests »

Les scénarios (`src/lib/scenarios-de-test.ts`, `SCENARIOS_DE_TEST`) sont des sessions prêtes à charger pour vérifier une fonctionnalité à la main ; ils n'existent qu'en mode développement (`npm run dev`, `npm run dev:web` : `import.meta.env.DEV`), par le bouton « Tests » de la barre d'outils (qui s'efface quand elle manque de place) ou « Scénarios de test » dans les Paramètres.

1. Ajouter un objet `ScenarioDeTest` : `id` et `titre` uniques, `resume` (la situation), `aVerifier` (ce qu'il faut regarder, dans l'ordre, où, et les chiffres attendus), `session()` construite avec les aides du fichier (`presidentEtSasu`, `liberal`, `sessionSurPlusieursAnnees`, `FACTURATION`…) et celles des montages (`src/lib/montages/construction.ts`). Années fixes (2024 à 2026), jamais `ANNEE_COURANTE`.
2. Sans rien écrire de plus, `src/lib/scenarios-de-test.test.ts` vérifie le nouveau scénario : identifiants uniques, années consécutives, passage au nettoyage sans perte, calcul de chaque année ; `ScenariosDeTest.test.tsx` vérifie qu'il s'affiche (essai fait : 42 tests verts).
3. Les chiffres de `aVerifier` ne sont **pas** vérifiés automatiquement : ajoutez-les dans le bloc « chiffres À vérifier » de `scenarios-de-test.test.ts` (modèle : les scénarios des libéraux), sinon ils deviennent faux en silence.

**Vérification :** `npx vitest run src/lib/scenarios-de-test.test.ts src/ui/components/ScenariosDeTest.test.tsx`, puis `npm run dev` → « Tests » (ou Paramètres → « Scénarios de test »).

### 3.9 Ajouter ou modifier un outil pour les IA

Lire d'abord les ADR 010 et 011 (« les chiffres viennent du moteur », « l'IA propose, l'utilisateur valide », sauf modification directe choisie par l'utilisateur : ADR 011, addendums du 2026-10-14 et du 2026-11-19).

1. **Un outil** se déclare avec `definirOutil({ nom, titre, description, lecture, parametres, resultat, executer })` (`outils/outil.ts`) dans le fichier de sa famille (`lecture.ts`, `resultats.ts`, `comparaison.ts`, `outils-de-proposition.ts`), puis s'ajoute à `OUTILS` (`catalogue.ts`). `nom` en minuscules et tirets bas ; `parametres` en `z.strictObject` ; `executer` pur, qui lève `ErreurOutil` avec un message en français disant quoi corriger. Une modification de la session ne passe que par une proposition (`operations.ts`) appliquée par `appliquer_proposition`.
2. **Plafonds de taille** : le catalogue (noms, descriptions, schémas des paramètres) est envoyé au modèle à chaque échange. `outils/catalogue.test.ts` le borne à 31 000 caractères et `mcp/serveur-mcp.test.ts` la liste publiée par le serveur à 33 000. **Mesuré le 26 novembre 2026, après l'épargne retraite (type `versement_per`, réglage `plafondEpargneRetraite`, description d'`expliquer_resultat`) : 30 680 et 32 793 caractères, soit 320 et 207 de marge ; la suite de l'épargne retraite (réglage du comparateur) demandera de resserrer d'autres descriptions.** Inchangé le 27 novembre 2026 par la livraison 2 : elle n'ajoute que des résultats, que le catalogue ne décrit pas ; une précision de 27 caractères sur l'année du plafond, essayée dans la description du réglage, en coûtait 54 (deux outils la reprennent) et a été retirée. Mesuré le 22 novembre 2026 (0.14.0), après un resserrement des descriptions : 30 107 et 32 220 caractères, soit 893 et 780 de marge (30 857 et 32 970 juste avant, 143 et 30 de marge ; 30 143 et 32 022 le 14 octobre, après l'addendum des suppressions de l'ADR 010 ; 29 297 et 31 175 avec `chiffre_affaires_pour_net_vise` ; 27 501 et 29 274 après le resserrement des descriptions du 10 octobre). Pour les relire : remplacez temporairement le plafond du test par `0`, l'échec affiche la taille ; la dernière relecture de suivi (`relecture-2026-10.md`, § 9.2) consigne la mesure. La marge se consomme vite : toute description allongée doit être compensée (resserrer une autre description, factoriser un rappel commun, décrire un paramètre en une phrase), et ce qu'un schéma dit déjà (plafond, nombre d'éléments, valeurs permises) n'a pas à être répété dans la description. Relever un plafond est une décision (il coûte à chaque échange) : l'écrire dans le test avec la raison, et dans l'ADR 010.
3. **Tests** : le test de l'outil compare son résultat au moteur sur la simulation d'exemple ou un montage (`src/web/outils-ia-*.test.ts`, aides de `outils-ia.testing.ts`) ; `outils/isolement.test.ts` refuse tout import hors du moteur, de Zod et des types ; `serveur-mcp.test.ts` vérifie la publication par le serveur.
4. **Serveur MCP** : rien à câbler, il publie `catalogueDesOutils()` ; les consignes données au modèle sont dans `src/backend/mcp/serveur-mcp.ts`. Ne pas y passer par `registerTool` de `McpServer`, qui publierait son propre schéma JSON et validerait les arguments en anglais (ADR 011, addendum du 2026-10-10). Après modification, `npm run transpile:electron` réempaquette le serveur.

**Vérification :** `npx vitest run src/backend/logic/outils src/backend/mcp src/web/outils-ia-*.test.ts`.

### 3.10 Publier une version

Suivre [publication.md](./publication.md) : numéro dans `package.json` seulement, CHANGELOG daté, étiquette `vX.Y.Z` poussée par le propriétaire, brouillon relu avant publication, Microsoft Store à part.

### 3.11 Ajouter une situation type

Une situation type est une simulation d'un an, préremplie, que l'utilisateur charge depuis « Par où commencer ? » : la fenêtre (bouton « Situations types »), ou le bloc affiché dans la page au premier lancement, par sa carte ou par l'une de ses questions (§ 3.12). Essai fait le 13 octobre 2026 avec la copie d'une situation sous un nouvel identifiant.

1. **La situation** : dans `src/lib/montages/montages.ts`, une constante `MontageType` (`id` unique en minuscules et tirets, `titre`, `resume`, `etiquettes`, `questions`, `illustre`, `conditions`, `pointsDAttention`, `sources`, `contenu()`). `contenu()` assemble acteurs, relations et flux avec les fabriques de `construction.ts` (`personne`, `microEntreprise`, `societe`, `relation`, `comparateurAuMeilleurNet`) et les charges d'exemple de `montages.ts` (`fluxDesCharges`, `CHARGES`) : une activité sans charge ferait apparaître l'alerte « aucune charge » à l'ouverture du comparateur, et un test le refuse. Chiffres ronds et fictifs, prénoms génériques. `questions` : trois questions, chacune `{ texte, reponse: ANCRES.… }`, la zone de la page qui y répond (§ 3.12). `etiquettes` et `questions` servent aussi à la recherche ; le statut et le foyer des filtres se déduisent du contenu (`src/lib/montages/filtres.ts`), qui doit compter au moins une activité micro, SASU, EURL ou EI (`filtres.test.ts`).
2. **Les sources** : des entrées de `SOURCES`, avec l'adresse de la page officielle consultée (§ 4.3 : jamais d'adresse inventée).
3. **Les textes** : les taux, plafonds et seuils cités se lisent dans `REGLES` (`reglesPubliees(ANNEE_DES_MONTAGES)`) avec `pourcent` et `euros`, jamais recopiés. Un texte qui cite une valeur a son test dans « textes tirés des règles de l'année des montages » (`montages.test.ts`), qui attend la valeur lue dans les règles.
4. **Dans la liste** : l'ajouter à `MONTAGES_TYPES`, à la fin (`MontagesTypes.test.tsx` attend `MONTAGES_TYPES[0]` sur la première carte).
5. **Les chiffres de référence** : une entrée dans `ATTENDUS` de `montages.reference.test.ts` (net du foyer, impôt, prélèvements, cotisations par activité, meilleur statut du comparateur), dérivée à la main en commentaire comme pour un cas de référence (§ 3.6). Une situation qui illustre un dispositif à avertissement (l'exonération en zone) déclare le début de cet avertissement dans `avertissements` ; les autres n'en produisent aucun. Sans elle, l'essai fait échouer « chaque montage a ses chiffres de référence » et les trois tests de la situation, dans `montages.reference.test.ts` et dans `montages-annee-suivante.test.ts` (qui rejoue les mêmes chiffres avec une année de règles de plus).
6. **L'année** : `ANNEE_DES_MONTAGES` (2026) ne suit pas l'année en cours ; ne mettez pas `ANNEE_COURANTE` (§ 3.1, étape 5).
7. **L'identifiant public** : l'`id` devient l'adresse de la situation dans la démo web (`#situation=<id>`, § 2.5). Ajoutez-le à `IDENTIFIANTS_PUBLICS` (`src/lib/montages/adresse.test.ts`, qui échoue sinon) et à la table de [liens-vers-les-situations-types.md](./liens-vers-les-situations-types.md). Une fois publié, il ne change plus.
8. **Les textes du dépôt** : `CHANGELOG.md` (Ajouté).

**Vérification :** `npx vitest run src/lib/montages src/ui/components/MontagesTypes.test.tsx`, puis la vérification complète.

### 3.12 Ajouter une question

« Par où commencer ? » a deux onglets, « Questions » et « Situations types », avec une recherche et des filtres communs (`BibliothequeDuDepart.tsx`, filtres de `src/lib/montages/filtres.ts`). Il s'affiche en fenêtre (`FenetreDesMontages`, `MontagesTypes.tsx`, ouverte sur les situations) et dans la page, au-dessus d'une simulation vide ou de l'exemple du premier lancement (`ParOuCommencer.tsx`, ouvert sur les questions, à la place de l'ancien encart « Que voulez-vous savoir ? » ; `avecLesQuestions` dit quand, `src/lib/questions-de-depart.ts`). « Partir de zéro » est en tête des deux (`PartirDeZero.tsx` ; l'action vient de l'application par `PartirDeZeroContext`, `src/ui/depart.ts` ; elle remonte en haut de la page, efface le bloc jusqu'au prochain lancement, sans le retenir dans les préférences, et signale l'entrée de la barre d'outils qui l'ouvre : `montrerOuRetrouverLeDepart`, par les identifiants `ID_DU_BOUTON_DES_SITUATIONS` et `ID_DU_MENU_PLUS_D_ACTIONS`). Les questions sont celles des situations types : chacune montre sa situation (un clic passe à l'onglet des situations, sa carte mise en avant) et « Charger », qui charge la situation (`useChargementConfirme`), puis mène à la zone qui y répond (`allerALaReponse.ts` : attend que la zone soit affichée et ne bouge plus, ouvre les sections repliées qui la contiennent, passe par l'adresse dans l'affichage « Trois vues », y porte le focus et la signale par `data-reperee`, voir `App.css`).

1. **La situation** : une question appartient à une situation type ; pour une question sans situation adaptée, créez d'abord la situation (§ 3.11).
2. **L'entrée** : dans `questions` de la situation (`montages.ts`), `{ texte, reponse: ANCRES.… }`. `reponse` est l'ancre de la zone qui répond (§ 2.5 ; aujourd'hui `bilan`, `titreDesResultats`, `titreDuComparateur`, `titreDeLOptimisation`, `reglageDeLaSociete`, `comparaisonDuCouple`). Une zone qui n'existe pas encore s'ajoute d'abord au registre des ancres, avec son `id` sur l'élément et sa vue dans `vues.ts`. Vérifiez que la situation affiche bien cette zone (une comparaison du couple suppose un couple, l'optimisation une société) : sinon, rien ne se passe après le chargement.
3. **Les tests** : le nombre total de questions est attendu par `e2e-web/questions.web.ts` (« sur 36 », 36 lignes) ; ajoutez, pour une question qui compte, un test de son parcours (charge la situation et mène à la zone).
4. **Le texte** : `CHANGELOG.md`.

**Vérification :** `npx vitest run src/lib/montages src/ui/components/MontagesTypes.test.tsx src/ui/App.questions.test.tsx src/ui/allerALaReponse.test.tsx`, puis `npx playwright test --config playwright.web.config.ts e2e-web/questions.web.ts` après `npm run build:web`.

### 3.13 Ajouter une entrée à la barre de résumé

La barre de résumé (`BarreDeResume.tsx`, affichage « Résumé ») montre des chiffres clés ; chacun est un lien vers la réponse détaillée, par une ancre du registre `ANCRES` (§ 2.5) : une faute de frappe est une erreur de compilation.

1. **La valeur** : une fonction pure de `src/lib/resume.ts` (sur le rapport de l'année ou sur le résultat du comparateur), testée dans `resume.test.ts` (modèles : `tauxDePrelevement`, `gainDuMariageOuDuPacs`).
2. **L'ancre** : une entrée de plus dans `ANCRES` (`src/lib/ancres.ts`) ; l'élément qui porte la réponse prend `id={ANCRES.…}` (et `tabIndex={-1}`, pour recevoir le focus quand on suit le lien), dans le composant de la réponse (modèle : `ComparatorPanel.tsx`, `ANCRES.comparaisonDuCouple`).
3. **La vue de l'ancre** : `VUE_DE_L_ANCRE` de `src/lib/vues.ts` associe chaque ancre à sa vue (« resultats » ou « comparer »). La table est exhaustive : le compilateur réclame la ligne de la nouvelle ancre, et `App.ancres.test.tsx` vérifie qu'elle est rendue dans cette vue.
4. **Le chiffre** : un `<Chiffre vers={ancre} libelle=… valeur=… />` dans `ChiffresClesDeLAnnee` ou, pour une réponse du comparateur, dans `ReponsesDuComparateur` (même fichier). Sur un téléphone, la barre est réduite : `libelleCourt` pour un libellé court, `masqueSiReduite` pour ce qui attend la barre dépliée. `ChiffresClesDeLAnnee` est à la limite de complexité (12) : un nouveau cas va dans un sous-composant, sur le modèle de `ReponsesDuComparateur`.
5. **Si la valeur vient du comparateur** : ajoutez-la à `ResumeDeLaComparaison` (`resume.ts`) et à ce que `useSignalerLaComparaison` (`ComparatorPanel.tsx`) remonte à `App` par `onComparaison`. Si une troisième réponse du comparateur rejoint la barre, la relecture de suivi conseille de calculer la comparaison au niveau d'`App`, partagée par le panneau et la barre (§ 9.4, K10).
6. **Les tests** : `resume.test.ts`, `BarreDeResume.test.tsx` (le chiffre s'affiche, son lien mène à l'ancre) ; `App.ancres.test.tsx` couvre la nouvelle ancre sans modification si une situation type la fait apparaître, sinon ajoutez-en une à ses cas.

**Vérification :** `npx vitest run src/lib/resume.test.ts src/lib/vues.test.ts src/ui/components/BarreDeResume.test.tsx src/ui/App.ancres.test.tsx`, puis `npm run test:web` (`e2e-web/affichage-resume.web.ts` suit les liens de la barre jusqu'à leur cible).

### 3.14 Ajouter une profession à une caisse existante

Pour une profession de la CARPIMKO ou de la CIPAV (une nouvelle caisse : § 3.3). Essai fait le 13 octobre 2026 avec une profession de plus de la CIPAV, exonérée de TVA, dans les trois fichiers.

1. **Les trois fichiers de règles** : une entrée dans `liberauxReglementes.professions.liste` de `2024.json`, `2025.json` et `2026.json`, **avec le même `id` les trois années** (un test le vérifie : le fichier de la session enregistre la profession, la caisse s'en déduit). Tous les champs de `ProfessionReglementee` (`regles.ts`) sont obligatoires, `soinsExoneresDeTVA` compris : le compilateur refuse un champ manquant. L'ordre est celui de l'ADR 015 : la CARPIMKO, puis la CIPAV, puis « Autre profession réglementée », seule sans caisse.
2. **`soinsExoneresDeTVA`** : `true` seulement si les soins sont exonérés (article 261, 4, 1° du CGI : professions médicales et paramédicales réglementées par le code de la santé publique, ostéopathes, chiropracteurs, psychologues, psychothérapeutes). C'est une donnée de la profession, jamais un test sur son identifiant dans le code : le moteur écarte alors le chiffre d'affaires BNC de la comparaison à la franchise en base (`simulation-micro.ts`, `calculsAE.ts`), la ligne d'information sous la profession le dit (`informationSurLaProfession`, `src/lib/professions.ts`, texte unique `SOINS_EXONERES_DE_TVA`) et les situations types de santé le reprennent. La source (Légifrance, BOFiP) se cite dans la `description` du bloc `professions`, dans chaque fichier ; une profession douteuse reste à `false` et la `description` le dit.
3. **Les particularités** : `microEntreprise` (ouverte aux affiliés de la CIPAV, pas aux praticiens et auxiliaires médicaux), `conventionnable`, `curps`, `societeExerciceLiberal` (l'avertissement en SASU ou en EURL), `source` en adresse directe (§ 4.3).
4. **Les tests** : l'essai fait échouer 5 tests, tous attendus. Dans `regles/regles.test.ts` : « a une liste de professions réglementées dans l'ordre de l'ADR 015 » (effectifs de chaque caisse : 5 pour la CARPIMKO et 21 pour la CIPAV, une fois par année) ; « soins exonérés de TVA » (la liste `attendus`, pour une profession exonérée). Dans `src/lib/professions.test.ts` : « santé (CARPIMKO), puis CIPAV, et "Autre profession réglementée" à part » (l'ordre de la liste affichée). Ni `tsc` ni `transpile:electron` ne signalent rien d'autre.
5. **Ce que le compilateur ne voit pas** : un cas de référence si la profession a des montants propres (`references/liberaux.reference.test.ts`, § 3.6) ; la liste exposée aux IA (`regles_de_l_annee`, `outils/lecture.ts`) se lit dans les règles, sans rien à écrire ; `README.md` et `CHANGELOG.md`.

**Vérification :** `npx vitest run src/backend/regles src/lib/professions.test.ts src/backend/logic/references`, puis la vérification complète.

### 3.15 Figer de nouveau les résultats (test de caractérisation)

`src/lib/caracterisation.test.ts` compare ce que le moteur produit à ce qu'il produisait : le rapport entier de chaque année (2024 à 2026) et la comparaison des statuts de chaque activité, pour les 12 situations types, les scénarios de test et la session maximale. Il ne dit pas si un montant est juste (les cas de référence le font, § 3.6) : il dit qu'un montant a changé. C'est le filet d'une refonte « à résultats inchangés ».

**Quand il échoue :**

1. **Sans changement voulu** (refonte, rangement) : c'est une régression. Le message donne le fichier et le champ ; corriger le code.
2. **Après un changement voulu** (règle corrigée, champ ajouté ou renommé, libellé d'un avertissement, barème d'une année mis à jour) : `npm run caracterisation:figer`, puis **relire le diff** de `caracterisation/` (`git diff --stat caracterisation`, puis les fichiers touchés). Seuls les champs attendus doivent bouger ; le commit les emporte avec le code.
3. **Une situation type ou un scénario ajouté, renommé ou retiré** : la même commande écrit le nouveau fichier ; supprimer à la main celui qui n'a plus de cas (le test « un fichier figé par cas, et aucun autre » le réclame).

**Ce qui est figé :** montants arrondis au centime, clés triées (l'ordre d'écriture d'un objet ne compte pas). De la courbe de l'optimiseur, un point sur dix. Les années dont les règles ne sont pas publiées n'y sont pas (`ANNEES_FIGEES`, à étendre quand une année paraît).

**Vérification :** `npx vitest run src/lib/caracterisation.test.ts`. En CI, un fichier figé manquant fait échouer le test au lieu de l'écrire.

### 3.16 Ajouter un montant au résultat d'un foyer

Fait le 26 novembre 2026 pour l'épargne retraite : trois montants (`versementsEpargneRetraite`, `deductionEpargneRetraite`, `impotEconomiseEpargneRetraite`) suivent cette procédure. Le détail personne par personne (`epargneRetraite`), qui n'est pas un montant, est retiré de la table comme les membres et les avertissements (`ChampDuFoyer`), et chaque sortie l'écrit à part : un tableau du CSV, une sous-section du rapport Markdown, des lignes d'`expliquer_resultat`.

1. Ajouter le champ à `FoyerFiscalResult` (`src/types.ts`) et le calculer (`impot-du-foyer.ts`).
2. **Le compilateur réclame** son entrée dans `CHAMPS_DU_FOYER` (`src/backend/logic/champs-du-foyer.ts`) : son libellé, les sorties qui le montrent, son nom pour les IA (`null` s'il ne leur est pas rendu), et `siPresent` s'il manque à la plupart des foyers. La place de l'entrée dans la table est celle de la colonne : un « dont » suit le montant qui le contient.
3. Le CSV, le rapport Markdown et `npm run simuler` le montrent alors d'eux-mêmes. Un champ qui n'est pas un nombre (un texte, un objet) fait échouer la compilation de ces trois sorties : chacune dit comment l'écrire.
4. **Ce que le compilateur ne voit pas** : l'écran (`piecesDuFoyer`, `ResultsPanel.tsx`), qui a sa mise en page ; l'outil `simuler` (`FoyerSchema` et `resumeDuFoyer`, `outils/resultats.ts`), dont un test compare les champs à la table (`src/web/outils-ia-lecture.test.ts`) ; le test de caractérisation, à figer de nouveau (§ 3.15).

**Vérification :** `npx vitest run src/backend/logic/champs-du-foyer.test.ts src/lib/export-csv.test.ts src/lib/export-markdown.test.ts src/web/outils-ia-lecture.test.ts`.

### 3.17 Garder un calcul en mémoire, ou modifier un calcul qui l'est

Le comparateur au meilleur net et le calcul à l'envers relancent l'année entière des centaines de fois. Trois recherches par dichotomie y sont gardées en mémoire (`memoire.ts`, audit de qualité, constat C5) : le brut pour un net (`brutPourUnNet`), le revenu avant cotisations du gérant (`revenuAvantCotisationsPourUnNet`) et la masse salariale du porté (`masseSalarialePourUneEnveloppe`). Une clé incomplète rendrait **en silence** le résultat d'un autre appel. D'où trois règles :

1. **La clé dit tout ce dont le résultat dépend.** Les nombres y sont écrits en entier (`String`), les objets par leur identité (`identifiant`). Qui ajoute un paramètre à l'un de ces calculs, ou à ce qu'ils appellent (`calculerCotisationsSalarie`, `calculerCotisationsTNS`, `calculerBulletinDuPorte`), l'ajoute à la clé. Le compilateur garde deux cas : un champ ajouté à `ParametresDeLaCaisse` exige son entrée dans `CLE_DE_LA_CAISSE` (`cotisations-liberales.ts`), et `parametresDuBulletinDuPorte` ne reçoit que les conditions de sa clé (`ConditionsDuBulletin`).
2. **Un objet de règles n'est jamais modifié une fois construit.** Pour en changer un montant, on en fait une copie (`{ ...regles, … }`). Les règles que le moteur dérive (période d'activité, part du plafond, bulletin du porté) sont construites une fois par jeu de règles et gelées (`Object.freeze`). Sans cela, chaque calcul d'activité aurait de nouvelles règles, et la mémoire ne retrouverait rien.
3. **Une nouvelle mémoire a son test « avec et sans ».** Dans `memoire.test.ts`, des appels qui ne diffèrent chacun que d'un élément de la clé, comparés à `sansMemoire` (`memesResultatsAvecEtSansMemoire`) ; `src/lib/memoire-des-calculs.test.ts` compare les sessions types entières, calculées sans mémoire puis deux fois avec.

**Vérification :** `npx vitest run src/backend/logic/memoire.test.ts src/lib/memoire-des-calculs.test.ts src/lib/caracterisation.test.ts`. Pour mesurer un gain, compter les bulletins calculés (`bulletinDePaie`) plutôt que les millisecondes, qui dépendent de la charge du poste.

### 3.18 Ajouter une ligne au bilan ou au tableau du comparateur

Le bilan d'une année et le tableau du comparateur ont chacun leur table de lignes, dans `src/lib` : `LIGNES_DU_BILAN` (`lignes-du-bilan.ts`) et `LIGNES_DU_COMPARATEUR` (`lignes-du-comparateur.ts`). Le CSV, le rapport Markdown, `npm run simuler` (bilan) et l'écran (comparateur) les lisent dans l'ordre. L'écran du bilan, qui a sa mise en page, y prend ses libellés (`libelleDuBilan`). Comme pour le foyer (§ 3.16), une ligne ne se redit nulle part ailleurs.

1. Ajouter le champ à `SimulationBilan` ou à `ScenarioStatut` (`src/types.ts`) et le calculer.
2. **Le compilateur réclame une ligne qui le montre** : `LIGNES_DU_BILAN` ou `LIGNES_DU_COMPARATEUR` ne compile plus, et l'erreur nomme le champ (`champsSansLigne`). Ajouter la ligne à sa place, avec son libellé, les champs qu'elle montre, sa valeur et ses sorties. Pour le comparateur, il faut aussi sa nature (`euros`, `taux`, `frais`, `ecart`, `protection`), qui dit comment chaque sortie l'écrit, et, si elle ne vaut que pour certaines comparaisons, sa condition (`si`). Un champ du comparateur qu'aucune ligne ne doit montrer va dans `ChampEcarte`, avec sa raison.
3. **Une ligne de l'écran figure dans les deux exports** : le test `src/lib/lignes-du-bilan-et-du-comparateur.test.ts` le vérifie. Il vérifie aussi que chaque champ change le tableau des deux exports.
4. Les égalités exactes de `export-csv.test.ts` et `export-markdown.test.ts` sont à mettre à jour : les libellés du CSV sont publics, et un changement se signale dans le CHANGELOG. Puis figer de nouveau le test de caractérisation si un montant change (§ 3.15).

**Vérification :** `npx vitest run src/lib/lignes-du-bilan-et-du-comparateur.test.ts src/lib/export-csv.test.ts src/lib/export-markdown.test.ts src/lib/simuler-en-ligne-de-commande.test.ts src/ui/components/ComparatorPanel.test.tsx`.

### 3.19 Ajouter un avertissement

Les avertissements (`warnings` d'une activité ou d'un foyer, `avertissements` de l'année) sont des phrases à lire en entier, à l'écran comme dans les exports. Le code ne doit jamais les reconnaître à leur texte : une reformulation viderait en silence ce qui les lit.

1. **Ce qu'un autre module doit savoir se lit sur les montants**, pas sur la phrase. Exemple : les stratégies de distribution comparent les dividendes du plan au distribuable de la société (`dividendesNonVerses`, `strategies-de-distribution.ts`), au lieu de chercher l'avertissement du moteur.
2. **Une alerte au début trop long pour la ligne courte des résultats** (`src/lib/alerte-courte.ts`, `LIGNES_ECRITES`) y est reconnue à un fragment que le module qui l'écrit exporte et utilise lui-même (`SALAIRE_SOUS_LE_MINIMUM`, `TITULAIRE_DE_PLUSIEURS_ENTREPRISES`, `PLAFOND_DE_LA_MICRO_DE_L_ACTIVITE`).
3. **Une note que l'interface reconnaît** (comparateur sans chiffre d'affaires, activité sans charge) est une constante exportée (`SANS_CHIFFRE_D_AFFAIRES`, `AUCUNE_CHARGE`, `options-du-comparateur.ts`), comparée par égalité.
4. **Les tests d'un nouvel avertissement** vérifient un fragment et le montant (`toMatch(/dépasse .* 77\s700\s€/)`), pas la phrase entière : chaque phrase entière figée coûte une mise à jour à la moindre reformulation.

---

## 4. Sources officielles

### 4.1 Où chercher

| Sujet | Source |
|---|---|
| Textes en vigueur (codes, décrets, arrêtés) | [Légifrance](https://www.legifrance.gouv.fr/) : code général des impôts (CGI), code de la sécurité sociale (CSS), code de commerce, lois de finances (LFI) et de financement de la sécurité sociale (LFSS) |
| Doctrine fiscale, exemples chiffrés | [BOFiP-Impôts](https://bofip.impots.gouv.fr/) (identifiant `BOI-…` et date de la version) |
| Cotisations, PASS, taux des indépendants et des micro-entrepreneurs, ACRE, réduction générale | [Urssaf](https://www.urssaf.fr/) : pages « Taux et barèmes » ; [autoentrepreneur.urssaf.fr](https://www.autoentrepreneur.urssaf.fr/) pour la micro-entreprise |
| Barème de l'IR, décote, quotient familial, barème kilométrique | [service-public.gouv.fr](https://www.service-public.gouv.fr/) (fiches `F…`, actualités `A…`) et [impots.gouv.fr](https://www.impots.gouv.fr/) |
| Fiches entreprise (IS, TVA, CFE, réserve légale) | [entreprendre.service-public.gouv.fr](https://entreprendre.service-public.gouv.fr/) |
| Caisses des libéraux | [CNAVPL](https://www.cnavpl.fr/), [CIPAV](https://www.lacipav.fr/), [CARPIMKO](https://www.carpimko.com/), [CARMF](https://www.carmf.fr/)… : statuts, bulletins, guides annuels ; le décret qui fixe les taux fait foi sur la page de la caisse |

Quand deux sources se contredisent, citer celle qui fait foi (le texte), dire l'écart dans la `description`, et le noter dans le dossier de recherche (`documentation/recherche/`).

### 4.2 Comment les citer dans les règles

Dans `src/backend/regles/<année>.json`, chaque bloc porte :

- `description` : ce que représente la valeur, pour quelle année et pourquoi cette valeur-là (texte et article : « article D642-3 du code de la sécurité sociale », « décret n° 2025-1076, art. 12 »), la formule du simulateur si elle n'est pas évidente, et toute approximation ;
- `source` : l'adresse **directe** de la page consultée (`https://…`, vérifiée par `regles.test.ts`) ; une deuxième source se met dans un champ nommé (`sourceReduction`, `sourceRepartition`) ;
- au niveau du fichier, `derniereMiseAJour` : la date (`AAAA-MM-JJ`) de la dernière vérification.

Dans le code et les tests, un commentaire cite la règle (« 0,30 % dans la limite de 3 PASS, article D621-3 CSS ») plutôt qu'une adresse.

### 4.3 Ne jamais inventer un chiffre

Une valeur qu'aucune source ne donne n'est **pas** estimée en silence : on reprend la dernière valeur sourcée (l'année précédente, une page voisine) et la `description` le dit en capitales, `NON SOURCÉ` (exemples : ASV 2024 de la CARPIMKO, minimum de retraite de base 2025). Un test peut alors le vérifier (`toContain("NON SOURCÉS")`), et une recherche de `NON SOURC` dans `src/backend/regles/` donne la liste des valeurs à confirmer. Même règle dans les cas de référence : une dérivation qui s'appuie sur une valeur non sourcée le dit en commentaire.

---

## 5. Glossaire

| Notion | Sens | Dans le code |
|---|---|---|
| Acteur (entité) | Une personne, une société, une micro-entreprise ou une activité en portage salarial de la simulation. L'écran dit « acteur », le code et le fichier `entities`. | `Entity` (`Person`, `Company`, `MicroEntreprise`, `Portage`), `src/types.ts` |
| Relation | Lien entre deux acteurs : couple (Marié(e), PACSé(e), En couple), Enfant, Président, Gérant, Associé, Titulaire, Salarié. Elle route les flux (la rémunération va au président). | `Relationship`, `relationships` |
| Flux | Montant mensuel saisi dans la grille, d'un type donné (CA, charge, salaire, dividendes…). | `FinancialFlow`, `monthlyData`, types `ca_services`… |
| Année simulée | Une année civile de la session, avec sa grille et ses règles (ADR 008). | `annees`, `AnneeSimulee`, `DonneesDeLAnnee` |
| Année en cours | La plus récente année dont un fichier de règles existe ; année d'une nouvelle session. | `ANNEE_COURANTE`, `ANNEE_PAR_DEFAUT` |
| Statut | Forme juridique d'une activité : SASU, EURL, EI au réel, micro-entreprise (avec ou sans VFL). | `legalStatus`, `StatutCompare` |
| TNS | Travailleur non salarié : entrepreneur individuel, gérant majoritaire d'EURL ; cotise sur son revenu. | `cotisationsTNS.ts`, `ReglesTNS` |
| Assimilé salarié | Président de SASU : cotise au régime général, sans chômage. | `cotisationsSalarie.ts`, `cotisationsPresident` |
| SSI | Sécurité sociale des indépendants (Urssaf), régime des TNS non réglementés. | `COUVERTURE_TNS.SSI` |
| Assiette | Montant sur lequel s'applique un taux de cotisation. Pour un TNS : revenu avant cotisations abattu de 26 % (depuis 2025). | `assietteSociale`, `cotisationsTNS.assiette` |
| PASS | Plafond annuel de la sécurité sociale (48 060 € en 2026) ; beaucoup de tranches s'expriment en part du PASS. | `plafondSecuriteSociale`, `jusquA`, `…PartDuPlafond` |
| SMIC | Salaire minimum ; sert à la réduction générale et aux minimums. | `reductionGenerale.smicAnnuel` |
| Réduction générale | Réduction dégressive des cotisations patronales sur les bas salaires (ex-« Fillon »). | `reductionGenerale` |
| Micro-entreprise | Régime forfaitaire : cotisations en pourcentage du chiffre d'affaires, abattement forfaitaire pour l'impôt, plafonds de CA. | `calculsAE.ts`, `microEntreprise` |
| VFL | Versement libératoire : l'impôt d'une micro-entreprise payé en pourcentage du CA, ouvert sous un plafond de RFR. | `opteVFL`, `versementLiberatoire` |
| RFR | Revenu fiscal de référence du foyer ; celui de N-2 décide du VFL de l'année N. | `revenuFiscalDeReference`, `rfrN2` |
| PER | Plan d'épargne retraite : ses versements se déduisent du revenu imposable du foyer, dans la limite du plafond de chaque personne ; au-delà, pour l'EI au réel et le gérant d'EURL, du bénéfice ou de la rémunération, dans la limite de l'article 154 bis (ADR 021). | flux `versement_per`, `plafondEpargneRetraite` et son année, `epargneRetraite` du foyer et de l'activité |
| Plafond reporté | Part inutilisée du plafond d'épargne retraite d'une année, utilisable 3 ans (5 ans à partir du plafond de 2026). | `PlafondReporte`, `plafondsRestants` |
| ACRE | Aide à la création : cotisations réduites pendant les premiers trimestres. | `beneficieACRE`, `dateDeCreation`, `acre` |
| CFE | Cotisation foncière des entreprises ; non due l'année de création, réduite l'année suivante. | `CFE`, frais de fonctionnement `cfe` |
| Année de création | Année où l'activité commence après janvier : plafonds et limites réduits à ses mois d'activité (ADR 020). | `anneeDeCreation`, `periodeDeLActivite`, `ActivityResult.anneeDeCreation` |
| BIC / BNC | Bénéfices industriels et commerciaux / non commerciaux (professions libérales) : catégories d'impôt et de taux micro. | `ca_micro_services_bic`, `servicesBnc` |
| IS | Impôt sur les sociétés (taux réduit puis normal). | `calculerIS`, `IS` |
| IR | Impôt sur le revenu, calculé une fois par foyer fiscal (quotient familial, plafonnement, décote). | `calculsIR.ts`, `IR`, `impotSurLeRevenu` |
| Foyer fiscal | Personnes imposées ensemble (couple marié ou pacsé, enfants rattachés). | `foyers.ts` (`buildFoyers`), `FoyerFiscalResult` |
| PFU | Prélèvement forfaitaire unique sur les dividendes (12,8 % d'IR + prélèvements sociaux), ou option pour le barème. | `dividendes.tauxIrForfaitaire`, `optionDividendes` |
| Réserves | Bénéfice gardé dans la société d'une année à l'autre, distribuable plus tard ; la réserve légale (un vingtième du bénéfice jusqu'au dixième du capital) ne l'est pas (ADR 014). | `reserves`, `reserveLegale`, `EtatDeLaSociete` |
| Déficit reportable | Perte d'une société imputée sur les bénéfices suivants. | `reportEnAvantDesDeficits`, `deficitImputable` |
| ZFU-TE, QPV | Zone franche urbaine - territoire entrepreneur et quartier prioritaire de la politique de la ville : exonération d'impôt sur les bénéfices d'une activité qui y est implantée, totale puis dégressive, selon sa date de création (ADR 017). | `exonerationsDeZone`, `implantationEnZone`, `exonerationDeZone`, `partEnZone` (outils pour l'IA) |
| Net comparé | Le net du foyer, moins la perte de l'année restée dans la société comparée : ce qui désigne le meilleur statut (ADR 019). | `netCompare`, `perteConservee` |
| Bénéfice gardé | Bénéfice de l'année qu'une société ne distribue pas : écrit sous le net de sa colonne, hors du classement (ADR 019). | `beneficeGarde`, `BENEFICE_GARDE_NOTABLE` |
| Limite de rémunération | La plus haute rémunération nette du dirigeant sans déficit sur l'année, réserves non comptées ; rappelée dès la saisie. | `limiteDeRemuneration`, `rappelDeLaLimite` |
| Règles de structure | Qui peut tenir quel rôle dans une activité selon sa forme : un président par SASU, un titulaire par activité exercée en son nom ; le président n'est associé que relié aussi par « Associé », le gérant d'EURL l'est toujours (ADR 018). | `REGLES_DE_STRUCTURE`, `obstacleAuRole`, `anomaliesDeStructure` |
| Profession réglementée | Profession libérale affiliée à une caisse de la CNAVPL ; la caisse se déduit de la profession par les règles de l'année (ADR 015). | `profession`, `ProfessionReglementee`, `caisseDe` |
| Caisse | Organisme de retraite d'une profession libérale : CIPAV, CARPIMKO (CARMF, CARCDSF, CNBF… non calculées). | `CAISSES_LIBERALES`, `CaisseLiberale`, `CALCUL_PAR_CAISSE` |
| CNAVPL | Caisse nationale des professions libérales : retraite de base commune à toutes les caisses. | `liberauxReglementes.commun` |
| Part conventionnée | Part des recettes d'un auxiliaire médical faite au tarif de la convention avec l'Assurance maladie, qui prend alors en charge une partie des cotisations. | `partConventionnee`, `priseEnCharge` |
| ASV | Avantage social vieillesse des auxiliaires médicaux conventionnés (CARPIMKO), en partie payé par l'Assurance maladie. | `asv` |
| CURPS | Contribution aux unions régionales des professionnels de santé (0,10 %, plafonnée). | `curps` |
| SEL | Société d'exercice libéral ; non modélisée, un avertissement le dit. | `societeExerciceLiberal` |
| Trimestres | Trimestres de retraite validés (4 au plus par an), selon le revenu cotisé. | `protection-sociale.ts`, `revenuParTrimestre` |
| Frais réels | Option de l'IR : déduire ses frais réels (trajets au barème kilométrique) au lieu des 10 %. | `fraisReels`, `frais-kilometriques.ts` |
| Comparateur | Une activité recalculée dans chaque statut, avec le même chiffre d'affaires. | `comparateur.ts`, `ComparaisonResult` |
| Calcul à l'envers | « Quel chiffre d'affaires pour un net visé ? » : le chiffre d'affaires de l'activité comparée qui donne un net du foyer visé, dans chaque colonne du comparateur. | `chiffre-d-affaires-pour-un-net.ts`, `ChiffreDAffairesPourUnNet`, `CombienFacturer.tsx` |
| Optimiseur | Rémunération ou dividendes : la meilleure rémunération d'un dirigeant de société à l'IS. | `optimisation-remuneration.ts` |
| Montage type | Situation courante préremplie et sourcée, chargée par l'utilisateur ; « situation type » dans l'interface, trouvée dans « Par où commencer ? » par sa carte ou par ses questions (`BibliothequeDuDepart.tsx`). | `src/lib/montages/` |
| Scénario de test | Session de vérification manuelle, bouton « Tests » en développement. | `src/lib/scenarios-de-test.ts` |
| Cas de référence | Test du moteur avec les règles réelles et des montants dérivés à la main. | `src/backend/logic/references/` |
| Proposition | Modification de la session préparée par un client d'IA, appliquée après l'accord de l'utilisateur, ou aussitôt s'il a laissé l'IA modifier directement la simulation (`iaModifieDirectement`), jamais pour une suppression (ADR 011). | `PropositionSchema` (`outils/propositions.ts`) ; `PropositionRecue` (`mcp/proposition-en-attente.ts`, contrat avec l'interface) |
| Format (numéro de) | Version du format des fichiers, indépendante de celle de l'application. | `formatVersion`, `FORMAT_VERSION_ACTUEL` |
| Nettoyage | Validation et réparation d'une session lue ou importée. | `data-sanitizer.ts`, `SanitizationReport` |
