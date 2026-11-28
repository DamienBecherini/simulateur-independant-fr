// src/backend/logic/memoire.ts
// Mémoire des calculs que le moteur refait à l'identique : garder le résultat d'un appel pour le rendre tel quel au
// prochain appel identique (audit de qualité, constat C5). Le comparateur au meilleur net et le calcul à l'envers
// relancent l'année entière des centaines de fois ; la société du conjoint, qui ne change pas, y recherche à chaque
// fois le même brut pour le même net, et chaque recherche calcule 60 bulletins de paie.
//
// La clé d'un appel doit dire tout ce dont son résultat dépend : une clé incomplète rendrait en silence le résultat
// d'un autre appel. Les objets de règles y figurent par leur identité (`identifiant`), jamais par leur contenu : un
// objet de règles n'est jamais modifié une fois construit, et ceux que le moteur dérive (règles d'une période, part
// du plafond) sont gelés. Les nombres y figurent en entier (`String`), sans arrondi.
//
// Chaque mémoire est bornée : pleine, elle est vidée et se remplit de nouveau. Les tests comparent les résultats
// avec et sans elle (`sansMemoire`).

/** Identifiant de chaque objet déjà vu. Deux objets distincts n'ont jamais le même, même après la disparition de l'un. */
const IDENTIFIANTS = new WeakMap<object, number>()
let dernierIdentifiant = 0

/** L'identité d'un objet, pour composer une clé : le même nombre à chaque appel pour le même objet. */
export function identifiant(objet: object): number {
  let id = IDENTIFIANTS.get(objet)
  if (id === undefined) {
    dernierIdentifiant += 1
    id = dernierIdentifiant
    IDENTIFIANTS.set(objet, id)
  }
  return id
}

let memoiresActives = true

/** Le calcul fait sans aucune mémoire, pour comparer dans les tests un résultat avec et sans elle. */
export function sansMemoire<T>(calcul: () => T): T {
  const avant = memoiresActives
  memoiresActives = false
  try {
    return calcul()
  } finally {
    memoiresActives = avant
  }
}

export interface Memoire<V> {
  /** La valeur gardée sous cette clé ; à défaut, celle du calcul, gardée pour le prochain appel. */
  valeur(cle: string, calcul: () => V): V
  /** Nombre de valeurs gardées. */
  readonly taille: number
}

/** Une mémoire d'au plus `tailleMaximale` valeurs, vidée quand elle est pleine. */
export function memoire<V extends NonNullable<unknown>>(tailleMaximale: number): Memoire<V> {
  const valeurs = new Map<string, V>()
  return {
    valeur(cle, calcul) {
      if (!memoiresActives) return calcul()
      const gardee = valeurs.get(cle)
      if (gardee !== undefined) return gardee
      const calculee = calcul()
      if (valeurs.size >= tailleMaximale) valeurs.clear()
      valeurs.set(cle, calculee)
      return calculee
    },
    get taille() {
      return valeurs.size
    }
  }
}
