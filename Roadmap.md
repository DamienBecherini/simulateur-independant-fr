# Roadmap de Développement Détaillée v3.0

- **Dernière mise à jour :** 22/11/2026

## **État Actuel du Projet**

Le socle (graphe d'entités, grille visuelle, persistance validée par Zod), les tests automatisés avec intégration continue, le moteur de simulation par foyer fiscal, le comparateur de statuts et l'arbitrage rémunération / dividendes sont en place, avec une démo web publiée sur GitHub Pages. L'accessibilité (WCAG 2.2 AA) est vérifiée automatiquement. Les chiffres s'exportent en CSV, en PDF et en rapport Markdown. Les cotisations du président de SASU et des salariés sont calculées ligne à ligne. Une session couvre désormais plusieurs années, chacune avec ses règles, et le revenu fiscal de référence est reporté sur le versement libératoire. Sont venus depuis : bénéfice mis en réserve, flux récurrents, sortie du régime micro, professions libérales réglementées (CIPAV, CARPIMKO), portage salarial, calcul à l'envers (« Combien facturer ? »), serveur MCP local pour les IA (propositions validées dans l'application, ou modification directe sauf suppression), situations types et leurs liens, affichage « Trois vues » par défaut, puis, pour la version 0.14.0 : exonération d'impôt sur les bénéfices en zone franche urbaine ou en quartier prioritaire (ADR 017, issue 1), règles de structure (ADR 018), perte et bénéfice gardé dans la comparaison (ADR 019), onglet « Comparer et optimiser » en trois étapes, interface lisible de 50 % à 200 % de zoom, et vérifiée dans Firefox ; pour la version 0.15.0 : épargne retraite (PER), déduite du revenu global puis, pour l'EI au réel et le gérant d'EURL, du bénéfice ou de la rémunération (ADR 021, deux livraisons sur trois), activité créée en cours d'année (ADR 020), « Par où commencer ? » et ses questions. Pour la version 0.16.0 : l'épargne retraite dans le comparateur et l'optimiseur (troisième livraison de l'ADR 021), les contributions sur les hauts revenus (ADR 022), l'installation dans une zone franche après la création (issue 1), des calculs plus rapides et, dans la démo web, hors de la page. Prochaine étape : la suite de la phase 17 (pensions de retraite, revenus fonciers, réductions et crédits d'impôt, placements) ; les retours des utilisateurs (phase 13 quater) et le choix de l'affichage à garder.

> **Chantier en cours : les professions libérales réglementées et leurs caisses (phase 14 bis).** Les affiliés de la CIPAV et de la CARPIMKO (ostéopathes, psychologues, architectes, kinésithérapeutes, infirmiers…) ont désormais leurs propres cotisations, au réel et en micro-entreprise. Restent les autres caisses (CARMF, CARCDSF, CNBF…), calculées comme une profession non réglementée avec un avertissement ; deux montages types (ostéopathe, kinésithérapeute) en partent.

> **Changement d'ordre par rapport à la v2.2 :** le comparateur de statuts passe avant l'arbitrage rémunération / dividendes, et la gestion des foyers fiscaux est intégrée à la refonte du moteur.

### **Phase 1 & 2.5 : Socle Technique & UX de Base [Terminé ✅]**

- Logique de calcul, IPC, gestion des entités (CRUD, D&D), et système de sauvegarde/import/export sont en place.

---

### **Phase 3 : Les Fondations du Graphe [Terminé ✅]**

- Le modèle de données et l'interface utilisateur permettent de gérer un graphe d'entités et de relations (création, édition, suppression).

---

### **Phase 4 : Robustesse, Pérennité & Feedback Utilisateur [Terminé ✅]**

**Objectif :** Rendre l'application "pare-balles" en matière de gestion de données et améliorer la communication avec l'utilisateur.

1.  **Action 4.1 à 4.4 : Intégration de la validation Zod et des notifications :** [✅]
    - Intégration de **Zod** comme "source de vérité" pour tous les types de données, garantissant une cohérence parfaite entre le code et la structure des sauvegardes.
    - Mise en place d'un **"data sanitizer"** qui valide et répare automatiquement les fichiers importés ou chargés, assurant la pérennité des données de l'utilisateur sur le long terme.
    - Implémentation d'un système de **notifications** (toasts via "Sonner") pour informer l'utilisateur des actions en arrière-plan (sauvegarde réussie, import avec corrections, etc.).

---

### **Phase 5 : La Grille Visuelle Interactive [Terminé ✅]**

**Objectif :** Transformer la grille de saisie numérique en un tableau de bord visuel qui offre un aperçu instantané de la composition et de la comparaison des flux financiers pour chaque entité.

1.  **Action 5.1 à 5.4 : Implémentation de la Grille Visuelle :** [✅]
    - Le composant `CellChartDisplay` affiche des barres verticales pour les gains et dépenses.
    - L'échelle est unifiée par ligne d'entité pour permettre une comparaison visuelle juste.
    - La légende des flux (`FlowLegend`) est dynamique et assigne un numéro unique à chaque type de flux.
    - Les numéros de la légende sont reportés au-dessus des barres dans la grille pour une identification claire et accessible.

---

### **Phase 5.5 : Corrections & Améliorations de l'UX [Terminé ✅]**

- **Types de dépenses clarifiés :** `expense` (« Dépense (non déductible) ») pour les personnes et les micro-entreprises, `deductible_expense` réservé aux sociétés à l'IS.
- **Barres agrégées par type de flux** dans la grille : deux flux du même type dans un mois donnent une seule barre.
- **Sauvegarde « Écraser vs. Créer » :** renommer une session chargée crée une nouvelle sauvegarde au lieu d'écraser l'ancienne (`loadedSlotId`).

---

### **Phase 6 : Le Moteur de Méta-Simulation v1 [Terminé ✅]**

- `runMetaSimulation` (`src/backend/logic/simulation-engine.ts`) : agrégation annuelle des flux par entité, regroupement des foyers fiscaux (Union-Find sur les relations Marié(e) / PACSé(e), demi-parts des enfants), routage de la rémunération du dirigeant vers la personne liée, appel des modules SASU / EURL / micro-entreprise, impôt sur le revenu par foyer.
- `ResultsPanel` : résultats par entité et synthèse par foyer, avec avertissements explicites.
- **Limites de cette v1** (corrigées en Phase 7) : l'impôt sur le revenu est estimé à la fois dans chaque module d'activité et au niveau du foyer ; les dividendes saisis dans la grille sont ignorés (100 % du bénéfice est supposé distribué) ; le capital social des EURL n'est pas saisi.

---

### **Phase 6.5 : Qualité & Intégration Continue [Terminé ✅]**

**Objectif :** pouvoir modifier le moteur sans régression.

1.  **Tests unitaires (Vitest)** sur les modules de calcul, le moteur, le sanitizer et la logique de graphe.
2.  **Garde-fous :** seuil de couverture bloquant, plafond de complexité par fonction (ESLint), tests de mutation (Stryker) sur le moteur.
3.  **GitHub Actions :** lint, vérification des types, tests et build à chaque push.

---

### **Phase 6.6 : Saisie Rapide des Flux [Terminé ✅]**

**Objectif :** réduire le nombre de clics pour saisir et corriger des flux.

1.  **Édition en ligne :** chaque flux se modifie directement dans la liste du mois (type, libellé, montant) ; une ligne vide en bas permet d'ajouter ; saisie enchaînée au clavier. La seconde fenêtre d'édition disparaît.
2.  **Libellés de flux centralisés** dans `src/lib/flow-constants.ts`.
3.  **Part du net dans le CA** affichée pour chaque activité dans les résultats.

---

### **Phase 7 : Refonte du Moteur — Un Calcul Unique par Foyer [Terminé ✅]**

**Objectif :** des résultats cohérents entre eux, avec un vrai « net du foyer après impôts ». Intègre l'ancienne Phase 8 (couples et foyers fiscaux).

- **Chaîne de calcul en un seul sens :** les activités produisent des revenus (rémunération, dividendes, bénéfices) → ces revenus sont versés aux personnes → l'impôt sur le revenu est calculé **une seule fois** par foyer. Les modules SASU / EURL / micro / EI ne calculent plus d'impôt sur le revenu.
- **Dividendes :** seuls les dividendes saisis dans la grille sont distribués (plafonnés au bénéfice disponible), le reste est conservé dans la société ; imposition au forfait ou au barème, selon le plus favorable ; pour l'EURL, cotisations sociales au-delà de 10 % du capital social (nouveau champ).
- **Impôt sur le revenu :** barème entièrement lu depuis `config.json` (aujourd'hui `regles/<année>.json`), abattement de 10 % sur les salaires, plafonnement du quotient familial, décote, parts des enfants selon leur rang.
- **Foyers :** les enfants sont rattachés au foyer de leurs parents (la relation « Enfant » va du parent vers l'enfant).
- **Entreprise individuelle au réel :** nouveau statut d'activité, branché sur le moteur.
- **Règles 2026 :** barèmes et taux mis à jour et sourcés (service-public, impots.gouv).
- **Résultats :** net après impôts par foyer, détail par activité, recalcul automatique à chaque modification.
- **Robustesse :** le chargement écarte les éléments invalides un par un au lieu de réinitialiser la session ; identifiants uniques (UUID).

**Ajouté ensuite :** le versionnage des sauvegardes prévu au cahier des charges (voir « Travaux transverses »).

---

### **Phase 8 : Le Comparateur Stratégique [Terminé ✅]**

- **Comparateur de statuts :** l'activité choisie est simulée en SASU, EURL, EI au réel et micro-entreprise (avec et sans versement libératoire), le reste de la simulation restant identique. Tableau : net dans la poche, taux global de prélèvement, détail des prélèvements, bénéfice conservé, écart avec le statut actuel, meilleur net mis en évidence.
- **Conversion des flux :** chiffre d'affaires par nature, charges déductibles en société et en EI mais pas en micro, part BNC des prestations réglable quand une société devient une micro ; une micro mêlant vente, BIC et BNC garde sa répartition.
- **Réglages des colonnes SASU et EURL :** rémunération nette, et versement de tout le bénéfice disponible en dividendes (par défaut si aucun dividende n'est saisi).
- **Versement libératoire :** seuil de revenu fiscal de référence N-2 proportionnel aux parts du foyer ; au-delà, l'option est refusée et l'impôt calculé au barème.
- **Couples :** relation « En couple (union libre) », et comparaison de l'impôt avec une imposition commune (mariage ou PACS).
- **Frais de fonctionnement :** expert-comptable, banque, logiciel, assurance RC Pro et CFE par statut, détaillés et modifiables.
- **Cotisations minimales des indépendants** (1 255 € en 2026, dues même sans revenu) appliquées au gérant d'EURL et à l'EI au réel, dans tout le moteur.
- **Protection sociale :** note sur 5 étoiles par statut, avec les trimestres de retraite validés (seuils officiels 2026).

---

### **Phase 9 : L'Optimisation Visuelle (Rémunération / Dividendes) [Terminé ✅]**

- **Objectif :** arbitrage interactif entre rémunération et dividendes pour les sociétés à l'IS, intégré au comparateur.
- **Moteur :** pour l'activité comparée, en SASU ou en EURL, chaque rémunération nette de zéro à ce que la société peut verser (trouvée par dichotomie), le reste du bénéfice étant versé en dividendes, puis toute la simulation relancée. Grille d'une soixantaine de points, affinée à 100 € près autour des optimums ; une quinzaine de millisecondes.
- **Deux optimums :** le meilleur net du foyer, et le meilleur net parmi les rémunérations qui valident 4 trimestres de retraite, avec ce qu'il coûte par an. En SASU, le meilleur net est souvent sans salaire, donc sans retraite : le second optimum rend l'arbitrage visible.
- **Interface :** courbe du net selon la rémunération (zone sans 4 trimestres, rémunération du comparateur, optimums annotés), survol au pointeur et au clavier, tableau des valeurs, report d'une rémunération dans le comparateur en un clic.

---

### **Phase 10 : Accessibilité (RGAA / WCAG 2.2 AA) [Terminé ✅]**

- **Objectif :** une application utilisable par tous, sur ordinateur comme sur téléphone, vérifiée automatiquement. Le RGAA reprend les WCAG 2.1 AA ; on vise les WCAG 2.2 AA, qui les incluent.

1.  **Audit automatique en CI :** axe-core (`@axe-core/playwright`) sur la démo web et l'application, dans les tests de bout en bout ; la CI échoue en cas de violation. Couvre les contrastes (4,5:1 pour le texte, 3:1 pour les grands textes et les éléments d'interface), les libellés, les rôles ARIA et la structure des titres.
2.  **Zones cliquables :** au moins 24 × 24 px (WCAG 2.2, critère 2.5.8), 44 × 44 px visés sur téléphone pour éviter les erreurs de clic ; espacement entre les boutons voisins (croix de suppression des relations, icônes de la barre du haut, cellules de la grille).
3.  **Taille du texte :** pas de texte sous 12 px, 14 px pour le texte courant ; vérification par un test. Tout reste utilisable avec le texte agrandi à 200 % (critère 1.4.4).
4.  **Clavier et focus :** tout le parcours au clavier (grille, fenêtres, glisser-déposer avec une alternative), focus toujours visible, ordre de tabulation logique.
5.  **Préférences du système :** animations réduites (`prefers-reduced-motion`), contrastes renforcés (`forced-colors`).
6.  **Curseur :** main sur tout élément cliquable, « interdit » sur les éléments désactivés.

- **Réalisé :** audit axe-core (WCAG 2.2 AA) de la démo web dans plusieurs états (chargement, comparateur déplié, mode sombre, téléphone, les six fenêtres) et de l'application de bureau, bloquant en CI ; contrastes corrigés (gris, rouge, montants de la grille, initiales des avatars choisies en blanc ou en foncé selon la couleur) ; zones cliquables d'au moins 24 px, 44 px sur écran tactile ; textes d'au moins 12 px, 14 px pour les phrases ; lien d'évitement, focus visible partout, réorganisation des listes au clavier (Espace, flèches, Espace) avec annonces en français ; animations réduites et mode contraste élevé de Windows. Tests dédiés : `e2e-web/accessibilite`, `cibles`, `textes`, `clavier` et `curseurs`.

---

### **Phase 11 : Exports [Terminé ✅]**

- **Objectif :** présenter les chiffres, les transmettre à un expert-comptable ou les faire analyser par une IA.

1.  **CSV :** grille mensuelle, résultats par activité et par foyer, tableau du comparateur et courbe rémunération / dividendes ; séparateur et décimales à la française, lisibles directement par Excel ou LibreOffice.
2.  **PDF :** feuille de style d'impression (sans barre d'outils ni boutons, tableaux sur des pages entières), puis `printToPDF` dans Electron et « Imprimer en PDF » dans le navigateur.
3.  **Rapport pour une IA :** Markdown structuré (hypothèses, règles de l'année, acteurs et relations, montants par activité et par foyer, comparaison des statuts, avertissements), plus lisible pour un modèle de langage qu'un export XML ; le JSON complet reste disponible.
4.  **Toutes les sauvegardes :** export et import de l'ensemble des sauvegardes nommées en un seul fichier (aujourd'hui, seule la simulation en cours s'exporte).
5.  **XLSX (optionnel) :** seulement avec une bibliothèque sans failles connues ; le CSV couvre l'essentiel. Non fait.

- **Réalisé :** fenêtre « Exporter » regroupant les formats ; CSV de la grille, des résultats, du comparateur et de la courbe rémunération / dividendes (séparateur « ; », virgule décimale, BOM pour Excel, protection contre l'injection de formules) ; rapport Markdown complet ; PDF A4 en thème clair (barre d'outils et boutons masqués, sections dépliées, en-tête et numéros de page) ; export et import de toutes les sauvegardes dans un fichier versionné, sans jamais écraser (doublons ignorés, conflits importés en copie « (importée) »), avec bilan. Les sauvegardes sont validées avant écriture, dans l'application comme dans la démo.

---

### **Phase 12 : Cotisations du président de SASU et statut de salarié [Terminé ✅]**

- **Objectif :** des rémunérations en société calculées comme sur un bulletin de paie, et le cas du conjoint salarié de la société.

1.  **Président de SASU ligne à ligne :** remplacer le ratio moyen (coût total = 1,8 fois le net) par les cotisations salariales et patronales d'un assimilé salarié : taux et assiettes (plafonnée au PASS ou non), tranches 1 et 2 de la retraite complémentaire, taux réduits maladie et allocations familiales pour les rémunérations modestes (à confirmer pour un mandataire social), sans assurance chômage ni réduction générale des cotisations patronales. Brut retrouvé par dichotomie à partir du net, comme pour l'EURL ; cas de référence dérivés des barèmes Urssaf. Rend plus juste l'arbitrage rémunération / dividendes, surtout pour les petites rémunérations.
2.  **Relation « Salarié de » :** une personne salariée d'une société de la simulation (par exemple le conjoint du président), avec le coût employeur complet : cotisations patronales, assurance chômage, et réduction générale dégressive des cotisations patronales (paramètres 2026 à vérifier sur l'Urssaf). Avertissement sur les conditions (lien de subordination réel, pas de gérance de fait). L'allocation chômage elle-même n'est pas modélisée.

- **Réalisé :** taux 2026 du régime général sourcés (Urssaf, Agirc-Arrco, Légifrance) et calculés ligne à ligne ; les taux réduits maladie et allocations familiales ont été supprimés au 1er janvier 2026 (LFSS 2025), la question de leur application au président ne se pose donc plus. Président : sans chômage, AGS, APEC ni réduction générale, affilié cadre ; brut retrouvé par dichotomie à partir du net ; trimestres comptés sur le vrai brut (seuil de 4 trimestres : 7 212 € bruts, soit 5 709 € nets, 5 800 € à la centaine dans l'optimiseur). Relation « Salarié » : le salaire reste saisi en net sur la personne, l'activité supporte le coût employeur (brut, cotisations patronales, réduction générale dégressive unique 2026 déduite) ; non proposée pour une micro-entreprise. Cas de référence dérivés à la main (président à 5 700, 30 000 et 60 000 € nets ; salarié au SMIC, à 1,6 et 2,5 SMIC). **À confirmer :** le gel du SMIC à 12,02 € pour toute l'année 2026, trouvé dans une seule source secondaire.

---

### **Phase 13 : Plusieurs années [En cours 🚧]**

- **Objectif :** simuler et comparer plusieurs années qui s'enchaînent.

1.  **Modèle de données [✅] :** une session contient plusieurs années consécutives (`annees`, ADR 008) ; acteurs et relations communs à toutes les années pour l'instant ; format de fichier 3, avec migration des formats 1 et 2 (la grille existante est placée en 2026, l'original est copié à côté) ; sélecteur d'année, ajout d'une année (copie de la voisine ou vide) et suppression d'une année d'extrémité.
2.  **Règles par année [✅] :** règles 2024, 2025 et 2026 collectées et sourcées, un fichier par année (`src/backend/regles/<année>.json`), convention d'année acceptée (ADR 007) ; chaque année est simulée avec ses propres règles. Après 2026, les dernières règles connues sont reprises avec un avertissement (revalorisations manquantes) ; avant 2024, l'année est refusée, faute de règles fiables. **Reste :** étendre le format pour ce que les règles d'avant 2026 approchent (cotisations des indépendants de 2024, taux réduits maladie 7 % et allocations familiales 3,45 % des salariés, réduction Fillon bâtie sur ces taux, changements en cours d'année).
3.  **Revenu fiscal de référence [✅] :** calculé pour chaque foyer et chaque année (article 1417 IV du CGI : revenu imposable au barème, dividendes au prélèvement forfaitaire ou abattement de 40 % réintégré, chiffre d'affaires micro après abattement sous versement libératoire) ; le versement libératoire de l'année N vérifie celui de N-2 quand cette année est dans la session, sinon celui saisi. Les versements d'épargne retraite déduits du revenu global y sont rajoutés (ADR 021). Non calculables, faute de saisie : revenus exonérés, épargne salariale, plus-values, intérêts.
4.  **Bénéfice mis en réserve [✅] :** chaque société à l'IS reporte d'une année à l'autre ses réserves distribuables, sa réserve légale (un vingtième du bénéfice jusqu'au dixième du capital) et son déficit reportable sur l'IS ; les dividendes de la grille peuvent puiser dans les réserves ; capital et réserves de départ dans la fiche de la société ; réserves dans la carte de l'activité, la synthèse des années, la barre de partage, les exports et les outils des clients d'IA ; section « Sur toutes les années » du comparateur, qui compare trois stratégies de distribution (tout distribuer, garder une part puis distribuer, lisser) au net cumulé. Voir l'ADR 014. **Reste :** décalage d'une année entre le bénéfice et son vote en dividendes, déficit ou pertes antérieures saisis au départ.
5.  **Flux récurrents [✅ en partie] :** un flux défini une fois pour plusieurs mois ou années (« 800 € par mois de janvier à décembre »), modifiable en une fois, avec une règle claire quand on change un seul mois d'une série. La grille recopie le flux sur les mois choisis, et les copies restent indépendantes ; depuis la v0.14.0, une modification ou un retrait propose de s'étendre aux autres mois et années où le même flux existe. **Reste :** un flux défini une fois pour toute une série.
6.  **Dispositifs limités dans le temps [✅] :** date de création (mois et année) d'une micro-entreprise ou d'une société ; ACRE d'une micro-entreprise du mois de création à la fin du 3e trimestre civil suivant, mois par mois d'après la grille, à 50 % ou à 25 % pour une création depuis le 1er juillet 2026 (décret n° 2026-69) ; CFE du comparateur exonérée l'année de création et réduite de moitié l'année suivante (article 1478 II du CGI). Sans date de création, rien ne change. Exonération d'impôt sur les bénéfices en zone franche urbaine (ZFU-TE, créations de 2015 à 2025, plafond de 50 000 € par an) ou en quartier prioritaire (QPV, créations de 2026 à 2030) : une case dans la fiche de l'activité, régime et taux de chaque année déduits de la date de création, à l'impôt sur les sociétés comme à l'impôt sur le revenu, dans le comparateur, les exports et les outils pour l'IA, avec une situation type « SASU en zone franche urbaine (ZFU-TE) » (ADR 017). **Reste :** ACRE des indépendants hors micro et des dirigeants de société, exonération de CFE sous 5 000 € de chiffre d'affaires, franchise de TVA au prorata l'année de création, cotisations provisionnelles des premières années.
7.  **Sortie du régime micro [✅] :** deux années de suite au-delà des plafonds en vigueur l'année suivante (au prorata des jours d'activité l'année de création) font passer l'activité au réel au 1er janvier suivant (F32353) : elle y est simulée en EI au réel, annoncée sur sa carte, dans la synthèse des années, le comparateur (colonnes micro « plus accessibles ») et les exports ; retour au régime micro après une année sous les plafonds ; case « au-delà des plafonds l'année d'avant la simulation ».
8.  **Partage du bénéfice des sociétés [✅] :** dans le comparateur, quatre modes (rémunération saisie et dividendes, tout en rémunération, répartition personnalisée, dividendes de la grille) ; barre empilée exacte du bénéfice avant rémunération (rémunération nette, cotisations, IS, dividendes, cotisations sur dividendes, réserves) avec poignées glissables à la souris, au doigt et au clavier, répartitions toutes faites, exports.
9.  **Comparateur au meilleur net [✅] :** mode par défaut, chaque statut de société (SASU, EURL) avec sa propre rémunération optimale et tout le reste en dividendes, option « Exiger 4 trimestres de retraite », colonne par colonne depuis la v0.14.0 ; un seul calcul partagé avec « Rémunération ou dividendes ? ».
10. **Saisie sur plusieurs années depuis la grille [✅] :** cases « Aussi en » dans la fenêtre des flux ; ajout, modification et suppression d'une série appliqués aux mêmes mois des années cochées (même portée, mêmes mois du calendrier), sans doublon, en une seule étape d'annulation, avec une notification détaillée par année. La recopie jusqu'en décembre reste limitée à l'année affichée.
11. **Dix années au plus [✅] :** dix années consécutives au plus par session (au-delà, les chiffres ne sont plus qu'une projection) ; les fichiers aux années trop nombreuses ou non consécutives sont refusés en nommant les années manquantes, une année en double écartée est signalée (addendum à l'ADR 008) ; raccourcis « Toutes, Aucune, Années précédentes, Années suivantes » dans la fenêtre des flux, synthèse des années à colonne fixe.
12. **Réglages du comparateur enregistrés [✅] :** activité comparée, partage du bénéfice, rémunération saisie par année, part BNC, frais de fonctionnement et statut étudié, enregistrés avec la session : rechargement, sauvegardes, exports, imports et rapport Markdown ; hors de l'historique d'annulation (ADR 009). Le nom de la simulation suit désormais l'export et l'import. Un test vérifie que rien ne se perd d'une session qui remplit chaque champ du schéma, par tous les chemins d'enregistrement.
13. **Préférences retenues [✅] :** d'une ouverture à l'autre, la sauvegarde chargée (« Sauvegarder » la met à jour), le zoom et les sections repliées ; préférences validées champ par champ dans l'application de bureau ; version de l'application écrite dans chaque fichier et indiquée à l'import.
14. **Exports complets [✅] :** frais réels par personne (déduction retenue, trajets, montant au barème par voiture, autres frais), déplacements professionnels, revenu fiscal de référence par foyer et contrôle du versement libératoire dans les résultats CSV et le rapport Markdown ; synthèse des années dans le rapport et en CSV.
15. **Plus tard :** acteurs et relations propres à chaque année, optimisation sur plusieurs années.

---

### **Phase 13 bis : Frais professionnels et frais réels [En cours 🚧, points 1 à 4 ✅]**

- **Objectif :** que le comparateur tienne compte des vrais frais, et dise quand le réel l'emporte sur les forfaits (abattement de la micro, déduction de 10 % sur les salaires).

1.  **Barème kilométrique par année [✅] :** barème des voitures pour les revenus 2024, 2025 et 2026 (inchangé depuis l'arrêté du 27 mars 2023 ; celui des revenus 2026, publié au printemps 2027, est en attendant celui de 2025), selon la puissance fiscale et les tranches de kilométrage, majoré de 20 % pour un véhicule électrique, avec sa source. Non modélisés : deux-roues, péages et stationnement (déductibles en plus du barème).
2.  **Frais réels sur salaire [✅] :** sur une personne, trajets domicile-travail (un aller-retour par jour, 40 km au plus par trajet sauf distance justifiée) et autres frais réels ; le moteur retient le plus favorable entre la déduction de 10 % et les frais réels, sur les salaires, l'allocation chômage et les rémunérations de dirigeant, et l'indique dans les résultats. Jamais au-delà de ces revenus (pas de déficit). Réglages communs à toutes les années.
3.  **Déplacements professionnels d'une activité [✅] :** kilomètres de l'année et véhicule, au barème de l'année : dépense non déductible en micro, charge déductible en EI et en société (indemnités kilométriques remboursées au dirigeant, sans impôt ni cotisations pour lui) ; le comparateur applique la conversion à chaque statut. **Reste :** réglages par année, second aller-retour quotidien pour les repas.
4.  **Plusieurs trajets par personne [✅] :** un trajet domicile-travail par lieu de travail (plusieurs employeurs, salaire et rémunération de dirigeant), limite de 40 km par trajet, kilomètres additionnés par voiture (même puissance, même motorisation) avant le barème, un seul choix entre déduction de 10 % et frais réels par personne. Les anciennes sauvegardes sont converties.
5.  **Voiture de société [À faire] :** pas de barème kilométrique ; ses frais sont des charges de la société et l'usage privé un avantage en nature imposable chez le salarié ou le dirigeant.
6.  **Catégories de charges (plus tard) :** loyer, énergie, bureau à domicile au prorata, repas (part au-delà du repas à domicile, dans la limite d'un plafond), matériel amorti sur plusieurs années, abonnements, tenues spécifiques, avec leurs règles.

---

### **Phase 13 ter : Moins d'informations à l'écran [En cours 🚧]**

- **Objectif :** n'afficher par défaut que ce qui répond à la question de l'utilisateur, et atteindre le reste en un ou deux clics. L'écran est aujourd'hui une longue page : acteurs, grille, légende, résultats du foyer, synthèse des années, puis le comparateur (réglages, partage du bénéfice, tableau, notes, rémunération ou dividendes). Chaque phase y a ajouté un panneau.
- **À faire avant la phase 14 :** les montages types ajouteront encore du contenu.

1.  **Inventaire :** lister chaque information affichée et la classer : essentielle, fréquente, occasionnelle, experte. Repérer les doublons (une même donnée à plusieurs endroits) et ce qui pourrait n'apparaître qu'au survol ou à la sélection.
2.  **Parcours types et nombre de clics :** trois ou quatre questions réelles (« je suis en micro, ai-je intérêt à passer en société ? », « quelle rémunération me verser en SASU ? », « que donnent les trois prochaines années ? », « je prépare mon rendez-vous avec l'expert-comptable »), avec le nombre de clics et de défilements avant et après la refonte.
3.  **Pistes à évaluer :**
    - **Résumé toujours visible :** une barre de quelques chiffres clés (net du foyer, taux de prélèvement, meilleur statut, alertes), recalculée en direct ; chaque chiffre mène à son détail.
    - **Divulgation progressive :** dans chaque panneau, le chiffre qui compte d'abord, le détail replié ; dans le comparateur, la ligne « Net dans la poche » et le meilleur statut, les autres lignes et notes sur demande ; la barre de partage réduite à une ligne hors répartition personnalisée.
    - **Vues ou étapes :** « Ma situation » (acteurs, grille), « Mes résultats » (foyer, années), « Comparer et optimiser », sans perdre le lien direct entre une saisie et son effet (le résumé reste visible).
    - **Détails contextuels :** les réglages et résultats d'un acteur dans un panneau latéral à sa sélection plutôt qu'en permanence ; la légende de la grille au survol ou repliée.
    - **Mémoire de l'affichage :** sections ouvertes ou fermées retenues, liens d'ancrage, raccourcis clavier.
4.  **Maquettes et essais :** deux ou trois maquettes basse fidélité, essayées par quelques personnes sur les parcours types avant de coder.
5.  **Étude [✅] :** inventaire, parcours mesurés et trois propositions dans `docs/conception/allegement-ecran.md` (page actuelle : 6,5 écrans sur ordinateur, 11 sur téléphone).
6.  **Quatre affichages au choix pendant la bêta :** l'affichage d'origine et les trois propositions (A : résumé collant et divulgation progressive ; C : A plus un panneau latéral par acteur ; B : trois vues), à choisir dans la barre du haut et retenus pour chaque utilisateur, pour les faire essayer et recueillir des avis avant d'en garder un. Ordre de réalisation : A, puis C, puis B. **Fait :** sélecteur « Affichage » dans la barre d'outils, retenu dans les préférences ; affichage « Résumé » (A) : barre de résumé collante, détail replié, verdict du comparateur et cartes par statut sur téléphone (page de 5 888 à 3 614 px sur ordinateur, de 9 349 à 5 717 px sur téléphone) ; l'écart entre le net du bilan et celui du comparateur (frais de fonctionnement supposés) est expliqué dans les deux affichages. Affichage « Panneaux » (C) : acteurs en liste courte, panneau latéral par acteur (réglages appliqués à mesure, carte de résultats, « Comparer ses statuts »), en bas de l'écran sur téléphone (page de 3 380 px sur ordinateur, 4 991 px sur téléphone). Affichage « Trois vues » (B) : résumé et détail replié de A, page partagée en trois vues à onglets (Ma situation, Mes résultats, Comparer et optimiser), chacune avec son adresse (#situation, #resultats, #comparer : retour arrière, liens du résumé et rechargement retrouvent la vue), les trois vues imprimées à la suite (vue la plus longue : 1 967 px sur ordinateur, 2 944 px sur téléphone). **Après essai :** l'affichage « Panneaux » (C) est retiré par le product owner et « Résumé » (A) devient l'affichage par défaut ; « Classique » et « Trois vues » restent proposés (voir docs/conception/allegement-ecran.md). En novembre 2026, « Trois vues » (B) devient l'affichage par défaut de qui n'en a jamais choisi, et une situation type chargée ouvre la vue « Ma situation ». **Reste :** recueillir les avis (phase 13 quater) et choisir l'affichage à garder.
7.  **Détail et réglages [✅] :** un clic sur « Afficher le détail » ouvre ou ferme le détail de tous les foyers, ou de toutes les activités, sans perdre sa place dans la page ; réglages essentiels du comparateur toujours visibles et serrés ; au meilleur net, 4 trimestres de retraite exigés par défaut, avec leur coût en net affiché par statut et dans les exports ; sections repliées retenues d'une ouverture à l'autre.
8.  **Réglages du comparateur sur une ligne [✅] :** les cinq modes de partage (Meilleur net, Ma rémunération, Tout en rémunération, Sur mesure, Selon la grille) sur la ligne de l'activité avec la phrase du mode choisi, un curseur de rémunération borné au maximum sans déficit du statut étudié (une valeur plus haute reste possible au clavier), frais de fonctionnement et part BNC à un seul clic.
9.  **Bande des mois de la grille [✅] :** au-dessus de la grille, dès qu'elle déborde (téléphone comme ordinateur) : bande collante des douze mois (mois visibles en surbrillance, point sous les mois qui ont des flux, toucher ou glisser pour aller à un mois), flèches mois précédent / suivant et ombres aux bords pour signaler le défilement horizontal.
10.  **Garde-fous :** accessibilité inchangée (tests axe, clavier, tailles des cibles), impression et PDF qui déplient tout, tests de bout en bout adaptés aux nouveaux chemins.
11.  **« Comparer et optimiser » en trois étapes [✅] :** « Activité comparée » (l'activité, les hypothèses repliées, chacune avec la puce des colonnes qu'elle change), « Résultat » (le tableau, meilleur net couronné, notes dans des bulles, protection sociale en tableau) et « Et en société ? » (partage du bénéfice, 4 trimestres de retraite colonne par colonne, « Approfondir une société » sur un seul choix SASU / EURL). Les réglages du point 8 y sont répartis.

---

### **Phase 13 quater : Retours des utilisateurs [En cours 🚧, étapes 1, 2 et 4 ✅]**

- **Objectif :** pendant la bêta, recueillir notes, avis et rapports de bug depuis l'application, et les retrouver sur GitHub sans ressaisie.

1.  **Formulaire dans l'application :** noter l'application (1 à 5), dire quel affichage on préfère (Résumé, Classique ou Trois vues), écrire un commentaire, signaler un bug ou proposer une idée. **Tout est facultatif**, mais il faut au moins une information pour pouvoir envoyer ; joindre si on le souhaite un diagnostic (version, système, affichage choisi, dernières erreurs), jamais les données de la simulation sans accord explicite. Rien n'est envoyé sans clic sur « Envoyer », avec un aperçu du contenu.
2.  **Sans serveur, d'abord :** le bouton ouvre un ticket GitHub prérempli (formulaires de tickets du dépôt : bug, idée, avis avec note), sur le compte GitHub de la personne. Aucun secret dans l'application ni dans la démo. **Fait :** bouton « Donner mon avis » (note, affichage préféré, avis, bug ou idée, message, diagnostic facultatif sans aucune donnée de la simulation, aperçu du texte envoyé, version toujours jointe) ; envoi par ticket GitHub prérempli (formulaire `retour.yml`, message public) ou par e-mail prérempli à simulateur-independant@damien.becherini.fr, ou copie du message ; étiquettes posées par un workflow ; note moyenne (une voix par compte, tickets `invalide` et `spam` écartés) publiée avec la démo dans `retours.json` et affichée par un badge du README.
3.  **Sans compte GitHub, ensuite :** un petit relais (fonction serverless) qui garde seul le jeton d'une application GitHub et crée le ticket ou la discussion avec ses étiquettes ; protection contre le spam (défi anti-robot, limite de débit), aucune donnée personnelle conservée, mention RGPD.
4.  **Note moyenne dans le README [✅] :** une GitHub Action agrège les notes des tickets qui en ont une (les retours sans note sont ignorés dans la moyenne, et le nombre de notes est affiché avec elle), ainsi que les préférences d'affichage exprimées, et publie un badge (fichier JSON servi par GitHub Pages, lu par shields.io) : le README affiche la note sans commit automatique sur main.
5.  **Tri [✅ pour les étiquettes] :** étiquettes automatiques (note, affichage préféré, avis, bug, idée). **Reste :** modèle de réponse, lien entre un ticket et sa correction.

---

### **Phase 14 : Montages types [Terminé ✅, sauf la recherche automatique]**

- **Objectif :** partir d'une situation courante plutôt que d'une page vide. Peut s'intercaler entre deux autres phases.

1.  **Bibliothèque de montages [✅] :** douze montages types (micro-entreprise seule, ostéopathe en micro-entreprise, kinésithérapeute conventionné en entreprise individuelle, SASU sans salaire, SASU avec un salaire qui valide 4 trimestres, SASU en zone franche urbaine, EURL à l'IS, salarié avec une micro-entreprise, SASU avec un conjoint salarié ailleurs, micro-entreprise et SASU du conjoint, conjoint salarié de la SASU, couple en union libre), trouvés par une recherche et des filtres (statut, seul ou en couple), chargés depuis les paramètres ou une simulation vide, avec confirmation avant de remplacer une simulation non enregistrée ; leurs chiffres 2026 sont figés par un test de référence. L'EURL à l'IR est approchée par l'EI au réel du comparateur.
2.  **Explication [✅] :** pour chaque montage, ce qu'il illustre, ses conditions, ses risques et ses sources officielles.
3.  **Plus tard :** recherche automatique d'une meilleure structure, en s'appuyant sur le comparateur et l'optimiseur.

---

### **Phase 14 bis : Professions libérales réglementées et leurs caisses [En cours : CIPAV et CARPIMKO faites ✅]**

- **Objectif :** des cotisations justes pour les libéraux affiliés à une caisse de la CNAVPL (CIPAV, CARPIMKO, CARMF, CARCDSF, CAVP, CARPV, CAVEC, CAVAMAC, CAVOM, CPRN) ou à la CNBF. Jusqu'ici, toute activité BNC suivait les règles de la Sécurité sociale des indépendants (`cotisationsTNS.ts`, taux micro `servicesBnc`) : la retraite et l'invalidité-décès de ces professions étaient fausses, et le comparateur en tirait un net approché.
- **Avant de coder :** règles 2024 à 2026 confirmées auprès de chaque caisse, de l'Urssaf et de service-public.gouv.fr ; commencer par les caisses les plus fréquentes parmi les utilisateurs (CIPAV pour les ostéopathes et les psychologues, CARPIMKO pour les kinésithérapeutes et les infirmiers). **Fait pour la CIPAV et la CARPIMKO :** [dossier de recherche](./documentation/recherche/caisses-des-liberaux.md) et [ADR 015](./documentation/adr/015-professions-liberales-reglementees.md). **Reste :** les autres caisses (CARMF, CARCDSF, CAVP, CARPV, CAVEC, CAVAMAC, CAVOM, CPRN, CNBF), à revérifier une par une (tableau d'orientation du dossier, §6).

1.  **Profession sur l'activité [✅] :** choix de la **profession**, jamais de la caisse, pour une activité BNC (micro-entreprise, entreprise individuelle au réel, gérant d'EURL). « Non réglementée » en premier et par défaut (calcul inchangé), puis Santé (CARPIMKO : infirmier, masseur-kinésithérapeute, orthophoniste, orthoptiste, pédicure-podologue), puis les professions de la CIPAV, puis « Autre profession réglementée » (calculée comme non réglementée, avec un avertissement). Une ligne sous la liste dit la caisse, si la micro-entreprise est possible et les principaux taux. La caisse et les particularités de chaque profession (micro-entreprise permise, conventionnement, CURPS, avertissement sur les sociétés d'exercice libéral) se déduisent de la table `liberauxReglementes.professions` des règles de chaque année. Le fichier enregistre la profession, champ facultatif : le numéro de format ne change pas ; une profession inconnue est écartée au nettoyage et signalée (ADR 015).
2.  **Cotisations au réel [✅ pour la CIPAV et la CARPIMKO] :** maladie, allocations familiales, CSG-CRDS et formation professionnelle par l'Urssaf ; retraite de base des professions libérales (tranches communes) ; retraite complémentaire et invalidité-décès selon le barème de chaque caisse, cotisations minimales comprises ; lignes par caisse dans la carte de l'activité.
    - **CIPAV [✅] :** complémentaire à 11 % jusqu'à 1 PASS et 21 % de 1 à 4 PASS (2025 par décret, 2026 par l'Urssaf seule, ce que la description de la règle dit) ; 9 % et 22 % jusqu'à 3,5 PASS en 2024.
    - **CARPIMKO, cotisation par cotisation [✅] :** retraite de base sur le revenu de l'année simulée (régularisée) ; complémentaire et ASV sur le revenu de l'année précédente quand elle est dans la session, sinon sur l'année simulée, ce que l'interface indique (« calculée sur le revenu 2025 »). **Plus tard :** un champ facultatif « revenu de l'année précédente », comme le revenu fiscal de référence en micro-entreprise.
    - **Santé conventionnée, dès la première version [✅] :** CURPS (0,10 %, plafonnée) ; part conventionnée des recettes (champ affiché pour les seules professions conventionnables, 100 % par défaut) ; prise en charge de la maladie et de l'ASV par l'Assurance maladie sur cette part.
    - **Reste :** les barèmes des autres caisses (classes, forfaits) ; l'assiette forfaitaire des deux premières années d'activité (19 % du PASS), pas plus modélisée qu'en SSI.
3.  **Micro-entreprise [✅ pour la CIPAV et la CARPIMKO] :** taux global propre aux libéraux réglementés relevant de la CIPAV (23,2 %, 21,2 % au 1er janvier 2024), trimestres comptés comme la CIPAV ; refus avec avertissement pour les praticiens et auxiliaires médicaux, dont le comparateur retire les colonnes micro en disant pourquoi. La formation professionnelle en micro est corrigée à part, pour tous (voir « Travaux transverses »). **Reste :** les règles des autres caisses pour les micro-entrepreneurs (là où la micro-entreprise est permise).
4.  **Trimestres et protection sociale [✅ pour la CIPAV et la CARPIMKO] :** trimestres de retraite de base (assiette minimale de la CNAVPL au réel, seuils publiés par la CIPAV en micro) et résumé des droits ouverts selon la caisse, dans le comparateur et sa section « protection sociale ».
5.  **Sociétés d'exercice libéral [✅ avertissement] :** un avertissement quand une profession concernée est simulée ou comparée en SASU ou en EURL ; le gérant d'EURL cotise à la caisse de sa profession. La liste des professions concernées (`societeExerciceLiberal` dans les règles) est une lecture de l'ordonnance 2023-77 (statut législatif ou titre protégé), à confirmer profession par profession : aucun texte consulté n'autorise ni n'interdit en toutes lettres l'EURL ou la SASU classique. La modélisation vient en phase 15 (point 7).
6.  **Montages types [✅] :** « Ostéopathe en micro-entreprise » (CIPAV) et « Kinésithérapeute conventionné en entreprise individuelle » (CARPIMKO, au réel), avec leurs sources et leurs chiffres 2026 figés par le test de référence. Pour le développement, quatre scénarios du bouton « Tests » (mode développement) : ostéopathe en micro-entreprise, kinésithérapeute conventionné sur deux années, psychologue en EI au réel, infirmière dont on compare les statuts.

- **Pour chaque point :** pas de nouveau format de fichier tant que les champs ajoutés sont facultatifs (ADR 005, ADR 015) [✅], cas de référence recalculés à la main (les huit cas du dossier, `liberaux.reference.test.ts`) [✅], exports CSV et Markdown (profession, tableau « Cotisations par caisse », limites) [✅], outils pour les IA (`regles_de_l_annee`, `expliquer_resultat`, `comparer_statuts`, propositions de profession) [✅]. **Reste :** limites de la page outil et FAQ du site (autre dépôt).

---

### **Phase 15 : Scénarios Avancés & Finalisation [Planifié 🗓️]**

- **Objectif :** compléter le modèle pour les situations moins courantes, puis distribuer l'application.

1.  **Prorata temporis [✅ pour la création, ADR 020] :** l'année de création d'une activité compte ses mois d'activité : plafond de la sécurité sociale des indépendants, du président et des salariés, minimums des indépendants (retraite de base après 90 jours, invalidité-décès au prorata), limite du taux réduit d'IS, seuils de TVA de la micro ; rien avant la création ; montants saisis avant signalés dans la grille et les résultats. **Reste :** la date de cessation (même mécanique), un premier exercice de société de plus de douze mois.
2.  **ACRE [✅ pour la micro-entreprise, voir phase 13 point 6] :** la réduction de 50 % et celle de 25 % (micro-entreprises créées à partir du 01/07/2026) sont distinguées. **Reste :** l'ACRE des indépendants hors micro et des dirigeants de société.
3.  **Répartition du capital :** part de chaque associé dans une société à plusieurs associés. Aujourd'hui, les dividendes, l'impôt sur les sociétés et le bénéfice conservé sont partagés à parts égales.
4.  **Compte courant d'associé :** solde par société, flux d'apport et de remboursement (non imposés), intérêts versés (déductibles pour la société dans une limite, imposés chez l'associé), et prise en compte du solde dans le seuil des 10 % du capital des EURL.
5.  **Enfants et foyers :**
    - **Date de naissance :** sur la personne, pour connaître son âge chaque année de la session. Mineur, majeur de moins de 21 ans (25 ans s'il est étudiant), naissance dans l'année (comptée pour l'année entière), garde des moins de 6 ans (crédit d'impôt).
    - **Parents non mariés :** choisir le parent de rattachement, ou la résidence alternée (la moitié des parts de l'enfant à chaque parent). Aujourd'hui, l'enfant est rattaché au premier parent trouvé, avec un avertissement.
    - **Parent isolé (case T) :** case « vit seul(e) avec ses enfants » sur la personne, demi-part supplémentaire avec son plafond propre. Elle ne se déduit pas des relations : sans relation de couple, rien ne dit que la personne vit seule.
    - **Enfant qui a des revenus :** majeur, rattaché (ses revenus s'ajoutent au foyer, avec sa part) ou déclarant seul (les parents peuvent déduire une pension alimentaire, plafonnée) ; mineur, imposé avec ses parents, sauf revenus de son propre travail (imposition distincte possible) ; exonération des salaires des étudiants de moins de 26 ans dans une limite.
    - **Comparateur :** pour chaque enfant concerné, rattachement le plus avantageux (à quel parent, ou déclaration séparée avec pension) et gain total des foyers.
6.  **Distribution [✅ en grande partie] :** exécutables Windows (installateur et zip), macOS (Apple Silicon et Intel) et Linux (AppImage et deb), construits par le workflow « Publication des exécutables » à chaque étiquette `vX.Y.Z` et déposés dans un brouillon de version GitHub ; guide d'installation et CHANGELOG. **Reste :** signature du code hors du Store,  (avertissements SmartScreen et Gatekeeper), test de bout en bout de l'application packagée.
7.  **Sociétés d'exercice libéral :** pour une profession libérale réglementée exercée en société (SELARL, SELAS), la rémunération technique de l'associé relève des BNC et de la caisse de sa profession, y compris pour le président de SELAS, dont seul le mandat social relève du régime général. Modéliser cette rémunération (BNC, cotisations de la caisse) à côté de celle du mandat social, dans la simulation, les colonnes SASU et EURL du comparateur et l'optimiseur. Avant cela, la phase 14 bis se limite à un avertissement (ADR 015).

---

### **Phase 16 : Travailler avec une IA [En cours 🚧, étapes 1, 2 et 6 ✅]**

- **Objectif :** qu'une IA puisse remplir la simulation à partir d'un cahier de comptes ou de factures, l'interroger et en analyser les résultats, en se servant du simulateur comme d'un outil plutôt qu'en calculant elle-même.

1.  **Couche d'outils commune [✅] :** dix-sept outils validés par Zod dans `src/backend/logic/outils` (décrire, lister les flux, simuler, synthèse des années, expliquer un résultat, comparer les statuts, chiffre d'affaires pour un net visé, arbitrer rémunération et dividendes avec l'écart entre la situation actuelle et le meilleur net, règles de l'année ; proposer des flux, un acteur, une relation, des modifications, des suppressions, des réglages du comparateur ; rafraîchir une proposition périmée ; appliquer une proposition), schémas JSON des paramètres générés depuis Zod, catalogue allégé (sans schémas de sortie, taille bornée par un test). Une proposition ne modifie rien, porte l'empreinte de la session et l'effet calculé par le moteur, et s'applique en une étape ; limites contre les documents piégés (200 opérations, dont 50 suppressions, chacune comptée dans le récapitulatif avec ce qu'elle emporte ; acteurs, années et « repartir de zéro » depuis le 14 octobre 2026). Voir l'ADR 010.
2.  **Serveur MCP local, pour l'application de bureau [✅] :** serveur stdio (SDK officiel) lancé par l'exécutable de l'application (ELECTRON_RUN_AS_NODE), sans Node à installer ; il lit la session enregistrée et ne l'écrit jamais : une proposition envoyée est déposée dans la boîte aux propositions, que l'application montre à relire (« Appliquer » en une étape d'annulation, « Refuser », proposition périmée refusée, puis rafraîchie par l'IA) ; chaque réponse en un seul texte (résumé puis JSON). Configuration à copier dans les paramètres ; guide pour Claude Desktop et LM Studio. Voir l'ADR 011.
3.  **Assistant intégré, pour la démo web (donc aussi sur téléphone) et l'application :** fenêtre de discussion, dépôt de fichiers (PDF, images, CSV), mêmes outils exécutés dans la page ; fournisseur au choix : Anthropic, ou toute adresse compatible OpenAI, IA locale comprise (Ollama sur `localhost`), pour un assistant entièrement local. Clé chiffrée par le système dans l'application de bureau, gardée en mémoire seulement dans la démo. Aucune donnée ne passe par un serveur du projet.
4.  **Serveur MCP distant, seulement si le besoin apparaît :** les mêmes outils sur un service web, la simulation passée en paramètre (aucun stockage), avec authentification et limite de débit, pour les clients d'IA sur téléphone ou sur le web.
5.  **Règles :**
    - **Les chiffres viennent du moteur, jamais de l'IA.**
    - **L'IA propose, l'utilisateur valide :** chaque modification est présentée à relire (« Appliquer ces 24 flux ? ») et s'annule en une étape.
    - **Méfiance envers les documents :** une facture peut contenir des instructions piégées ; les outils sont limités (rien hors de la simulation ; une suppression dit tout ce qu'elle retire, et n'est proposée qu'à la demande de l'utilisateur) et toujours soumis à validation.
    - **Confidentialité :** l'utilisateur est prévenu que ses données partent chez le fournisseur d'IA choisi, et une IA locale lui est recommandée pour les données sensibles (avec ses limites : les petits modèles enchaînent moins bien les outils et lisent moins bien les factures scannées) ; option d'anonymisation des noms.
    - **Avertissement :** ce n'est pas l'avis d'un expert-comptable.
6.  **Mentions légales et confidentialité [✅] :** page dans l'application et la démo (pied de page, paramètres, adresse `#mentions-legales`) et en Markdown, tirées d'une même source : éditeur (entreprise individuelle, projet non commercial et open source), hébergeur, données gardées dans le navigateur ou sur la machine, aucun cookie ni traceur, ce qui sort et quand (retours), avertissement, licence.
7.  **Sans IA, en complément :** import CSV de relevés bancaires ou du livre de recettes, avec des règles de classement ; l'IA ne sert qu'aux lignes ambiguës.
8.  **Skill pour Claude Code, en plus du serveur MCP :** un skill ne met dans le contexte que son nom et sa description ; son mode d'emploi n'est lu que quand il sert, et les commandes qu'il lance ne renvoient que leur sortie. Un client qui ne diffère pas les outils MCP paie au contraire tout le catalogue à chaque requête : environ 31 000 caractères. Le skill appellerait les mêmes outils par la ligne de commande de l'exécutable de l'application. Il faut donc d'abord un mode ligne de commande dans l'exécutable : `npm run simuler` demande le dépôt et ne sert qu'au développement. Les propositions passeraient toujours par la boîte aux propositions, à valider dans l'application. Le serveur MCP reste pour Claude Desktop, LM Studio et les autres clients. **Première étape : maquette du mode d'emploi** (le fichier `SKILL.md`, et la section du guide « Utiliser avec une IA » qui l'installe), à valider avant d'écrire le code. À mesurer avant de décider : les tokens d'une même question, posée par le skill puis par le serveur MCP, avec et sans outils différés.

---

### **Phase 17 : Le foyer complet — impôt sur le revenu [En cours 🚧, points 1 et 2 ✅, point 3 ✅ pour les dividendes]**

- **Objectif :** que l'impôt du foyer tienne compte de ce qu'un indépendant déclare à côté de son activité, en commençant par ce qui change le choix du statut et de la rémunération. Les enfants, la case T et la pension à un enfant majeur restent en phase 15.
- **Avant de coder chaque point :** règles 2024 à 2026 confirmées sur service-public.gouv.fr et Légifrance, en particulier les dispositions récentes (prélèvements sociaux à 18,6 % et leurs exclusions, contribution différentielle sur les hauts revenus, report des plafonds du PER, location meublée, déficit foncier majoré).

1.  **PER [✅] :** trois livraisons, les 26, 27 et 28 novembre 2026 ([ADR 021](./documentation/adr/021-epargne-retraite.md)) : flux « Versement PER » sur la personne, plafond de l'avis d'impôt saisi (avec son année) ou calculé sur l'année précédente, reports, plafonds d'un couple mis en commun, déduction du revenu global, impôt économisé, avertissements ; puis, pour l'EI au réel et le gérant d'EURL, ce qui dépasse le plafond déduit du bénéfice ou de la rémunération (article 154 bis) ; enfin, dans le comparateur, l'optimiseur et le calcul à l'envers, les versements du dirigeant comme dans la simulation, aucun, ou au maximum déductible statut par statut (« Sur toutes les années » garde ceux de la simulation). Énoncé d'origine : flux « versement PER » sur la personne ; déduction de droit commun (article 163 quatervicies du CGI : 10 % des revenus professionnels de l'année précédente, minimum et maximum liés au plafond annuel de la sécurité sociale, report des plafonds inutilisés) et plafond des indépendants (article 154 bis : 10 % du bénéfice, plus 15 % entre 1 et 8 plafonds annuels) pour l'EI et le gérant d'EURL ; plafond tiré de l'année précédente quand elle est dans la session, sinon saisi ; versement au PER proposé par le comparateur et l'optimiseur, statut par statut. À vérifier : effet sur l'assiette des cotisations des indépendants, cas de la micro-entreprise, durée du report.
2.  **Hauts revenus [✅] :** le 30 novembre 2026 ([ADR 022](./documentation/adr/022-hauts-revenus-et-prelevements-sociaux.md)) : contribution exceptionnelle (3 % et 4 % du revenu fiscal de référence au-delà de 250 000 € et 500 000 €, le double pour un couple), lissée quand les deux années précédentes sont dans la session ; contribution différentielle (imposition minimale de 20 %, revenus 2025 et suivants, prolongée sans terme fixe par la loi de finances pour 2026), avec son entrée progressive, ses majorations et son acompte de décembre. Option des dividendes et impôt économisé par le PER mesurés sur le total. Carte du foyer (lignes et bloc « Hauts revenus »), bilan, comparateur, optimiseur, exports, outils des IA. Énoncé d'origine : contribution exceptionnelle (3 % et 4 % du revenu fiscal de référence au-delà des seuils) ; contribution différentielle (20 % minimum) si elle est reconduite. Utile au lissage des dividendes sur plusieurs années.
3.  **Prélèvements sociaux par catégorie [✅ pour les dividendes] :** les taux des dividendes (17,2 %, 17,2 %, 18,6 %) et la CSG déductible (6,8 points) vérifiés après la LFSS 2026 et figés par un test (ADR 022, décision 6). Les autres catégories (revenus du patrimoine à 18,6 % dès les revenus 2025, revenus fonciers restés à 17,2 %, CSG déductible l'année suivante pour le patrimoine) viendront avec leurs revenus, aux points 5 et 7. Énoncé d'origine : taux par nature de revenu dans les règles de chaque année (dividendes et placements, revenus fonciers), CSG déductible.
4.  **Pensions de retraite :** abattement de 10 % propre aux pensions, pour le cumul emploi-retraite. Aujourd'hui, une pension se saisit en « autre revenu imposable », ajouté tel quel au barème : montant net imposable déjà calculé.
5.  **Revenus fonciers :** bien loué, loyers et charges ; micro-foncier (30 %, sous 15 000 € de loyers) ou réel avec déficit imputable sur le revenu global (10 700 €), prélèvements sociaux.
6.  **Réductions et crédits d'impôt :** emploi à domicile, garde des enfants de moins de 6 ans (après la date de naissance de la phase 15), dons ; réductions puis crédits après la décote, plafonnement global des avantages fiscaux.
7.  **Placements :** intérêts et plus-values mobilières au prélèvement forfaitaire ou au barème, l'option étant commune à tous les revenus mobiliers du foyer (dividendes de la société simulée compris) ; revenu fiscal de référence complété.
8.  **Plus tard :** location meublée non professionnelle en micro-BIC (abattements de la loi Le Meur), pension alimentaire à un ex-conjoint. **Hors périmètre :** location meublée au réel avec amortissements, rachats d'assurance-vie, IFI (avertissement seulement).

- **Pour chaque point :** format de fichier suivant avec migration (ADR 005), cas de référence recalculés à la main, exports CSV et Markdown, outils pour les IA (types de flux, résultats du foyer, règles de l'année), limites de la page outil et de la FAQ du site mises à jour.
- **Ordre conseillé :** 1, 2 et 3 (fort effet sur les décisions, peu de saisie), puis 4, 5, 6 et 7.

---

### **Phase 18 : Répondre aux premières questions [En cours 🚧, points 1 et 2 ✅, point 3 : moteur et colonne du comparateur ✅]**

- **Objectif :** répondre directement aux questions avec lesquelles on arrive (« combien facturer ? », « et en portage salarial ? »), et pouvoir mener d'une page extérieure à l'exemple qui y répond.

1.  **Calcul à l'envers [✅] :** pour un net du foyer visé, le chiffre d'affaires nécessaire dans chaque colonne du comparateur, trouvé par recherche numérique sur le moteur existant (même répartition des mois et des natures que la saisie, reste du foyer inchangé) ; « hors de portée » quand le régime ne l'atteint pas (micro-entreprise au-delà de son plafond, régime fermé). Section « Combien facturer pour un net visé ? » sous le tableau du comparateur, outil en lecture seule `chiffre_affaires_pour_net_vise` pour les IA. **Suites possibles :** la question « Combien facturer ? » dans l'encart de départ (une question menant à une situation et à une section), le net visé retenu dans les réglages du comparateur et les exports, le calcul hors du fil principal dans la démo web, une variante qui fait varier la rémunération et les dividendes d'une société en partage « grille ».
2.  **Adresse d'une situation type [✅] :** une adresse de la démo web (par exemple `#situation=couple-union-libre`) qui ouvre la situation type correspondante, avec la même confirmation que la fenêtre des situations types quand une simulation est en cours ; un lien « Ouvrir cet exemple dans le simulateur » peut alors mener d'une explication extérieure au calcul. Chargement direct sur une première visite ou une simulation vide, annulable en une étape ; fragment retiré une fois lu (un rechargement garde le travail fait depuis) ; identifiant inconnu signalé par un message discret, sans rien changer ; « Copier le lien » sur chaque carte de la fenêtre. Les identifiants existants des situations types sont devenus publics, figés par un test et listés dans [documentation/liens-vers-les-situations-types.md](./documentation/liens-vers-les-situations-types.md). Rien dans l'application de bureau, qui n'a pas d'adresse. **Suites possibles :** une adresse qui mène aussi à une section (`#situation=couple-union-libre&section=comparaison-du-couple`), « Copier le lien » dans le détail d'une situation, une page de la démo qui présente chaque situation pour les moteurs de recherche.
3.  **Portage salarial :** une colonne du comparateur et un statut de la grille. Modèle : chiffre d'affaires, moins les frais de gestion de la société de portage (pourcentage, plancher ou plafond mensuel, frais fixes), les frais professionnels remboursés hors salaire et la réserve financière ; le reste devient un salaire de cadre au régime général, avec ses cotisations, puis l'impôt du foyer. Les conditions variant d'une société à l'autre, elles se règlent dans le comparateur, avec des valeurs typiques annoncées comme telles. **Avec une IA :** la personne colle les conditions de sa société de portage dans son client d'IA, qui les traduit en réglages au schéma fixe et validé et les envoie comme une proposition, relue puis appliquée dans l'application (ADR 010 et 011) ; l'IA ne remplit que ces réglages, jamais des règles libres. **Avant de coder :** une ADR qui fixe le modèle de calcul, les réglages, le format de fichier et ce qui n'est pas modélisé (mutuelle, indemnités kilométriques détaillées, contrat à durée déterminée ou indéterminée, période sans mission). **ADR acceptée le 14 octobre 2026 :** [ADR 016](documentation/adr/016-portage-salarial.md) (modèle pas à pas, nouveau type d'acteur « Activité en portage salarial » et colonne du comparateur, conditions réglables avec leurs valeurs typiques, sources officielles, outil `proposer_conditions_portage`). **Moteur [✅] :** règles de la convention de branche et cotisations du cadre porté pour 2024 à 2026, type d'acteur `portage` (format 3 inchangé), calcul pas à pas (frais de gestion mensuels, enveloppe, masse salariale, partage, bulletin, mutuelle, réserve d'un CDI conservée, impôt du foyer), avertissements (vente de marchandises, minimum conventionnel), cas de référence vérifiés à la main, lecture par `decrire_simulation`, `simuler` et `expliquer_resultat`. **Colonne du comparateur [✅] :** colonne « Portage salarial » (activité comparée convertie en portage, vente écartée et colonne non retenue sans prestations ou avec des salariés, aucun frais de fonctionnement supposé, protection sociale d'un salarié avec l'assurance chômage), section repliée « Conditions de la société de portage » dans les réglages du comparateur (valeurs typiques annoncées comme telles, enregistrées avec la simulation), verdict, barre de résumé, cartes du téléphone, calcul à l'envers, exports CSV et Markdown, `comparer_statuts` et `chiffre_affaires_pour_net_vise` ; CSG-CRDS et forfait social sur la prévoyance patronale ajoutés au bulletin ; cas de référence 8. **Reste :** la saisie dans la grille (carte, fiche des conditions, relation affichée « salarié porté », glisser-déposer), avec la comparaison d'une activité déjà en portage aux autres statuts et l'export Markdown détaillé de l'acteur, puis l'outil `proposer_conditions_portage`.

- **Ordre conseillé :** 1, puis 2, puis l'ADR du portage, puis 3.

---

### **Phase 19 : Prise en main [En cours 🚧, points 1 et 2 ✅]**

- **Objectif :** qu'une personne qui découvre le simulateur trouve vite la réponse à sa question, puis comprenne dans quel ordre s'en servir. Décidé le 22 novembre 2026 avec le propriétaire, sur maquettes.

1.  **« Par où commencer ? » [✅] :** la fenêtre des situations types devient « Par où commencer ? », en deux onglets : « Questions » (les questions auxquelles répond chaque situation type, trois par situation, filtrées et cherchées comme les situations) et « Situations types » (la bibliothèque actuelle). Une question montre sa situation, en lien (l'onglet change et la carte est mise en évidence), et un bouton « Charger ». « Partir de zéro » en haut, quel que soit l'onglet. Au premier lancement, ou sur une simulation vide, le même contenu s'affiche dans la page, sur l'onglet des questions, à la place de l'encart « Que voulez-vous savoir ? » : l'encadré de la démo web reste visible ; la liste a une hauteur limitée et défile. Fermé, le bloc ne revient pas dans la page, mais reste à portée par le bouton de la barre d'outils.
2.  **Guidage vers la réponse [✅] :** une question mène aussi à la zone de la page qui y répond (bilan du foyer, résultats, comparateur, « Rémunération ou dividendes ? », réglages de la société, « Et si vous étiez mariés ou pacsés ? ») : après le chargement, la page attend que la zone soit affichée, ouvre les sections repliées qui la contiennent, change de vue en « Trois vues », y porte le focus et la signale un instant. **Plus tard :** une zone plus fine pour certaines questions (le détail des cotisations d'une activité, les hypothèses de la zone franche dans sa fiche).
3.  **Visite guidée [Planifié 🗓️] :** une visite courte, de six à huit étapes, sur la simulation d'exemple, dans l'ordre logique d'usage (personnes et activités, grille, résultats du foyer, comparateur, « Rémunération ou dividendes ? », « Quel chiffre d'affaires pour un net visé ? », sauvegardes et exports) : chaque zone mise en surbrillance avec une bulle qui l'explique, Précédent et Suivant, arrêt à tout moment (croix, Échap). Lancée depuis « Par où commencer ? » et depuis les paramètres. **Bibliothèque pressentie :** [Driver.js](https://driverjs.com/) (licence MIT, environ 5 Ko, sans dépendance, hors ligne). Écartées : Intro.js (AGPL ou licence commerciale), Shepherd.js (licence à vérifier) et les services en ligne (Appcues, Pendo, Userpilot), qui envoient des données à un serveur et mesurent l'usage, ce que le simulateur exclut. **Points de vigilance :** les deux affichages (« Résumé » et « Trois vues », où il faut changer de vue entre deux étapes), le téléphone, le zoom de 50 à 200 % et le thème sombre (bulles lisibles et dans l'écran), l'accessibilité (focus dans la bulle, lecteurs d'écran, retour du focus), les tests de bout en bout. Effort estimé : trois à cinq jours.

- **Ordre conseillé :** 1 et 2 ensemble, puis 3.

---

### **Travaux transverses [À faire 🧰]**

Tâches sans phase attitrée, à traiter entre deux fonctionnalités.

1.  **Dépendances [✅ en grande partie] :** 46 vulnérabilités signalées, 8 restantes. Correctifs compatibles appliqués, `os-utils` (inutilisé) retiré, passage à Electron 44 et electron-builder 26. **Reste :** 18 vulnérabilités modérées (audit du 22/11/2026), toutes dans des outils de développement jamais embarqués dans l'application (`npm audit --omit=dev` n'en trouve aucune) : `minimatch` via ESLint, electron-builder et Stryker, `qs`, `typescript-eslint` ; correctif disponible pour ESLint, `qs` et typescript-eslint, les autres attendent une version d'electron-builder et de Stryker. À revoir à la prochaine mise à jour de ces outils.
2.  **Versionnage des sauvegardes [✅] :** chaque fichier (session, sauvegardes, exports) porte un numéro de format ; à la lecture, les migrations sont appliquées d'une version à la suivante, l'original est copié à côté, et l'utilisateur est prévenu des points à vérifier.
3.  **Tests de l'interface [✅] :** tests de composants (Testing Library, jsdom) sur la saisie des flux et des salaires, les cartes des acteurs, le panneau de résultats et l'historique d'annulation de l'application entière. **Non couvert :** glisser-déposer, fenêtres d'édition et de sauvegarde, test de bout en bout de l'application packagée.
4.  **Import [✅] :** la fenêtre de confirmation s'ouvre aussi quand seuls des flux sont écartés, ou quand le fichier a été converti.
5.  **Cotisations des travailleurs non salariés [✅] :** calcul ligne à ligne selon les règles officielles 2026 (assiette unique après l'abattement de 26 %, maladie et allocations familiales progressives, retraites de base et complémentaire par tranches, CSG-CRDS en partie non déductible, assiettes minimales par risque), au lieu d'un taux moyen de 45 % ; rémunération brute du gérant d'EURL retrouvée par dichotomie à partir du net saisi ; trimestres de retraite comptés sur l'assiette de la retraite de base.
6.  **Distribution sous Windows [Fait ✅, publiée sur le Microsoft Store le 13 octobre 2026] :** Smart App Control bloque l'exécutable non signé, sans contournement possible pour l'utilisateur. **Fait :** démo web installable et utilisable hors ligne (ADR 012), avec son aide à l'installation (v0.9.1) ; paquet du Microsoft Store et serveur MCP sous MSIX (ADR 013) ; application publiée sur le Store (v0.11.0, [fiche](https://apps.microsoft.com/detail/9PJBJWX5WS72)), avec ses liens dans le README, le guide d'installation et la démo. **Reste, hors de cette distribution :** signature du code si besoin, pour macOS et Linux et pour l'exécutable téléchargé hors du Store.
7.  **Formation professionnelle en micro-entreprise [✅] :** la contribution (article L6331-48 du code du travail), qui s'ajoute aux cotisations, est comptée en part du chiffre d'affaires : 0,1 % pour la vente, 0,2 % pour les prestations BNC, 0,3 % pour les prestations BIC (taux des artisans, le commerçant n'étant pas distingué), sans réduction par l'ACRE. Taux inchangés de 2024 à 2026.
8.  **Relecture complète du code et de l'architecture [Fait ✅, relecture d'octobre 2026] :** rapport, mesures, constats et plan de correction dans [documentation/relecture-2026-10.md](documentation/relecture-2026-10.md) ; plan appliqué par petites branches du 9 au 10 octobre 2026 (cas de référence datés, un fichier de règles par année, règles explicites, caisses et statuts exhaustifs, guide du développeur réécrit, moteur, comparateur, interface et process principal découpés, dépendances à jour, complexité limitée à 12). **Reste :** la branche 11 `noms-en-francais` (renommages hors format de fichier, en attente d'une décision) et la branche `typescript-7`, bloquée tant que typescript-eslint n'accepte pas TypeScript 7. Le moteur va grossir avec chaque loi de finances et chaque nouvelle caisse ; il doit rester compréhensible, maintenable et modifiable par un développeur humain, sans assistance d'IA.
    - **Objectif vérifiable :** un développeur TypeScript qui découvre le projet ajoute les règles d'une nouvelle année (2027) et une nouvelle caisse de libéraux en suivant seulement la documentation du dépôt et les tests, sans aide extérieure.
    - **Architecture :** frontières entre les couches (règles datées et sourcées, moteur de calcul pur, session et persistance, interface, outils pour les IA) ; dépendances dans le bon sens ; aucun barème ni taux écrit en dur dans le code ; un schéma d'ensemble à jour dans le guide du développeur ; les ADR relues (encore vraies, remplacées ou à compléter).
    - **Lisibilité :** fonctions et fichiers trop longs ou trop complexes découpés (seuils mesurés : complexité, taille, imbrication) ; noms en français cohérents d'un module à l'autre ; commentaires qui disent pourquoi (règle, source, cas limite), pas ce que fait la ligne ; commentaires périmés corrigés ou retirés ; code mort retiré.
    - **Bonnes pratiques :** typage strict sans contournement, erreurs gérées explicitement, pas de duplication, avertissements ESLint et remarques SonarQube traités ou justifiés, dépendances à jour, tests qui décrivent les règles (un test se lit comme la règle qu'il vérifie).
    - **Maintenir sans IA :** guide du développeur (`documentation/GUIDE_DEVELOPPEUR.md`) complété par des procédures pas à pas : ajouter une année de règles, ajouter un paramètre, une caisse ou un statut, faire évoluer le format de fichier (ADR 005), ajouter un cas de référence, publier une version ; où trouver les sources officielles et comment les citer ; comment déboguer un calcul (rapport Markdown, détail des cotisations, cas de référence). Les outils pour les IA restent un plus, jamais un passage obligé.
    - **Livrables :** une liste de constats classés (à corriger, à documenter, à garder tel quel avec sa raison), les corrections faites par petites branches testées, le guide mis à jour, et une grille de relecture réutilisable à chaque nouvelle phase.
9.  **Relecture de suivi [À chaque version 🔁] :** refaire les mesures du § 3 du rapport (même méthode, mêmes seuils stricts, § 8), passer la grille du § 7 sur ce qui a été fusionné depuis la relecture précédente, et consigner le résultat dans le rapport (constats classés, test d'évolutivité, petites branches de correction, décisions à prendre). Première relecture de suivi faite le 13 octobre 2026, sur la v0.11.0 et les fonctions qui l'ont suivie : [section 9 du rapport](documentation/relecture-2026-10.md#9-relecture-de-suivi--13-octobre-2026-v0110-et-suivantes).
