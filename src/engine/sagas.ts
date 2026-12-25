import type { Item } from './types'
import { normTitle } from './merge'
// Saghe (Collections) di film e serie: elenchi pubblici in ordine di uscita, uguali per tutti gli utenti.
// Cosa è già visto lo decide ogni utente nei suoi dati, non qui.

export interface SagaEntry { title: string; year: number; kind?: 'film' | 'series'; warn?: 'horror' | 'gore' }
export interface Saga { id: string; name: string; entries: SagaEntry[]; tmdb?: string } // tmdb: nome della raccolta su TMDB, per l'avviso dei film nuovi

const f = (title: string, year: number): SagaEntry => ({ title, year })
const s = (title: string, year: number): SagaEntry => ({ title, year, kind: 'series' })

export const SAGAS: Saga[] = [
  { id: 'mcu', name: 'Marvel (MCU, X-Men)', entries: [
    f('X-Men', 2000), f('Spider-Man', 2002), f('X2', 2003), f('Spider-Man 2', 2004), f('X-Men: The Last Stand', 2006), f('Spider-Man 3', 2007), f('Iron Man', 2008), f('The Incredible Hulk', 2008), f('X-Men Origins: Wolverine', 2009),
    f('Iron Man 2', 2010), f('Thor', 2011), f('X-Men: First Class', 2011), f('Captain America: The First Avenger', 2011), f('The Avengers', 2012), f('The Amazing Spider-Man', 2012), f('Iron Man 3', 2013),
    f('The Wolverine', 2013), f('Thor: The Dark World', 2013), f('Captain America: The Winter Soldier', 2014), f('The Amazing Spider-Man 2', 2014), f('X-Men: Days of Future Past', 2014), f('Guardians of the Galaxy', 2014),
    f('Avengers: Age of Ultron', 2015), f('Ant-Man', 2015), f('Deadpool', 2016), f('Captain America: Civil War', 2016), f('X-Men: Apocalypse', 2016), f('Doctor Strange', 2016),
    f('Logan', 2017), f('Guardians of the Galaxy Vol. 2', 2017), f('Spider-Man: Homecoming', 2017), f('Thor: Ragnarok', 2017), f('Black Panther', 2018), f('Avengers: Infinity War', 2018),
    f('Deadpool 2', 2018), f('Ant-Man and the Wasp', 2018), f('Captain Marvel', 2019), f('Avengers: Endgame', 2019), f('Dark Phoenix', 2019), f('Spider-Man: Far From Home', 2019),
    s('WandaVision', 2021), s('The Falcon and the Winter Soldier', 2021), s('Loki', 2021), f('Black Widow', 2021), s('What If...?', 2021), f('Shang-Chi and the Legend of the Ten Rings', 2021),
    f('Eternals', 2021), s('Hawkeye', 2021), f('Spider-Man: No Way Home', 2021), s('Moon Knight', 2022), f('Doctor Strange in the Multiverse of Madness', 2022), s('Ms. Marvel', 2022),
    f('Thor: Love and Thunder', 2022), s('She-Hulk: Attorney at Law', 2022), f('Black Panther: Wakanda Forever', 2022), f('Ant-Man and the Wasp: Quantumania', 2023),
    f('Guardians of the Galaxy Vol. 3', 2023), s('Secret Invasion', 2023), f('The Marvels', 2023), s('Echo', 2024), s('X-Men \'97', 2024), f('Deadpool & Wolverine', 2024),
    s('Agatha All Along', 2024), f('Captain America: Brave New World', 2025), s('Daredevil: Born Again', 2025), f('Thunderbolts*', 2025), s('Ironheart', 2025),
    f('The Fantastic Four: First Steps', 2025), f('Spider-Man: Brand New Day', 2026), f('Avengers: Doomsday', 2026),
  ] },
  { id: 'starwars', name: 'Star Wars', entries: [
    f('Star Wars', 1977), f('The Empire Strikes Back', 1980), f('Return of the Jedi', 1983), f('Star Wars: Episode I – The Phantom Menace', 1999),
    f('Star Wars: Episode II – Attack of the Clones', 2002), f('Star Wars: Episode III – Revenge of the Sith', 2005), f('Star Wars: The Clone Wars', 2008), s('Star Wars: The Clone Wars', 2008),
    s('Star Wars Rebels', 2014), f('Star Wars: The Force Awakens', 2015), f('Rogue One: A Star Wars Story', 2016), f('Star Wars: The Last Jedi', 2017), f('Solo: A Star Wars Story', 2018),
    s('Star Wars Resistance', 2018), s('The Mandalorian', 2019), f('Star Wars: The Rise of Skywalker', 2019), s('Star Wars: The Bad Batch', 2021), s('Star Wars: Visions', 2021),
    s('The Book of Boba Fett', 2021), s('Obi-Wan Kenobi', 2022), s('Andor', 2022), s('Tales of the Jedi', 2022), s('Ahsoka', 2023), s('The Acolyte', 2024), s('Tales of the Empire', 2024),
    s('Star Wars: Skeleton Crew', 2024),
  ] },
  { id: 'hp', name: 'Harry Potter', entries: [
    f("Harry Potter and the Philosopher's Stone", 2001), f('Harry Potter and the Chamber of Secrets', 2002), f('Harry Potter and the Prisoner of Azkaban', 2004),
    f('Harry Potter and the Goblet of Fire', 2005), f('Harry Potter and the Order of the Phoenix', 2007), f('Harry Potter and the Half-Blood Prince', 2009),
    f('Harry Potter and the Deathly Hallows – Part 1', 2010), f('Harry Potter and the Deathly Hallows – Part 2', 2011), f('Fantastic Beasts and Where to Find Them', 2016),
    f('Fantastic Beasts: The Crimes of Grindelwald', 2018), f('Fantastic Beasts: The Secrets of Dumbledore', 2022),
  ] },
  { id: 'lotr', name: 'The Lord of the Rings', entries: [
    f('The Lord of the Rings: The Fellowship of the Ring', 2001), f('The Lord of the Rings: The Two Towers', 2002), f('The Lord of the Rings: The Return of the King', 2003),
    f('The Hobbit: An Unexpected Journey', 2012), f('The Hobbit: The Desolation of Smaug', 2013), f('The Hobbit: The Battle of the Five Armies', 2014),
  ] },
  { id: 'pirates', name: 'Pirates of the Caribbean', entries: [
    f('Pirates of the Caribbean: The Curse of the Black Pearl', 2003), f("Pirates of the Caribbean: Dead Man's Chest", 2006), f("Pirates of the Caribbean: At World's End", 2007),
    f('Pirates of the Caribbean: On Stranger Tides', 2011), f('Pirates of the Caribbean: Dead Men Tell No Tales', 2017),
  ] },
  { id: 'bttf', name: 'Back to the Future', entries: [f('Back to the Future', 1985), f('Back to the Future Part II', 1989), f('Back to the Future Part III', 1990)] },
  { id: 'indiana', name: 'Indiana Jones', entries: [
    f('Raiders of the Lost Ark', 1981), f('Indiana Jones and the Temple of Doom', 1984), f('Indiana Jones and the Last Crusade', 1989),
    f('Indiana Jones and the Kingdom of the Crystal Skull', 2008), f('Indiana Jones and the Dial of Destiny', 2023),
  ] },
  { id: 'bond', name: 'James Bond', entries: [
    f('Dr. No', 1962), f('From Russia with Love', 1963), f('Goldfinger', 1964), f('Thunderball', 1965), f('You Only Live Twice', 1967), f("On Her Majesty's Secret Service", 1969),
    f('Diamonds Are Forever', 1971), f('Live and Let Die', 1973), f('The Man with the Golden Gun', 1974), f('The Spy Who Loved Me', 1977), f('Moonraker', 1979),
    f('For Your Eyes Only', 1981), f('Octopussy', 1983), f('A View to a Kill', 1985), f('The Living Daylights', 1987), f('Licence to Kill', 1989), f('GoldenEye', 1995),
    f('Tomorrow Never Dies', 1997), f('The World Is Not Enough', 1999), f('Die Another Day', 2002), f('Casino Royale', 2006), f('Quantum of Solace', 2008),
    f('Skyfall', 2012), f('Spectre', 2015), f('No Time to Die', 2021),
  ] },
  { id: 'matrix', name: 'The Matrix', entries: [f('The Matrix', 1999), f('The Matrix Reloaded', 2003), f('The Matrix Revolutions', 2003), f('The Matrix Resurrections', 2021)] },
  { id: 'nolanbatman', name: 'The Dark Knight trilogy', entries: [f('Batman Begins', 2005), f('The Dark Knight', 2008), f('The Dark Knight Rises', 2012)] },
  { id: 'terminator', name: 'Terminator', entries: [
    f('The Terminator', 1984), f('Terminator 2: Judgment Day', 1991), f('Terminator 3: Rise of the Machines', 2003), f('Terminator Salvation', 2009),
    f('Terminator Genisys', 2015), f('Terminator: Dark Fate', 2019),
  ] },
  { id: 'johnwick', name: 'John Wick', entries: [f('John Wick', 2014), f('John Wick: Chapter 2', 2017), f('John Wick: Chapter 3 – Parabellum', 2019), f('John Wick: Chapter 4', 2023), f('Ballerina', 2025)] },
  { id: 'dune', name: 'Dune', entries: [f('Dune', 2021), f('Dune: Part Two', 2024)] },
  { id: 'rocky', name: 'Rocky and Creed', entries: [
    f('Rocky', 1976), f('Rocky II', 1979), f('Rocky III', 1982), f('Rocky IV', 1985), f('Rocky V', 1990), f('Rocky Balboa', 2006), f('Creed', 2015), f('Creed II', 2018), f('Creed III', 2023),
  ] },
  { id: 'jurassic', name: 'Jurassic Park', entries: [
    f('Jurassic Park', 1993), f('The Lost World: Jurassic Park', 1997), f('Jurassic Park III', 2001), f('Jurassic World', 2015), f('Jurassic World: Fallen Kingdom', 2018),
    f('Jurassic World Dominion', 2022), f('Jurassic World Rebirth', 2025),
  ] },
  { id: 'knives', name: 'Knives Out', tmdb: 'Knives Out', entries: [f('Knives Out', 2019), f('Glass Onion: A Knives Out Mystery', 2022), f('Wake Up Dead Man: A Knives Out Mystery', 2025)] },
  { id: 'mi', name: 'Mission: Impossible', entries: [
    f('Mission: Impossible', 1996), f('Mission: Impossible 2', 2000), f('Mission: Impossible III', 2006), f('Mission: Impossible – Ghost Protocol', 2011),
    f('Mission: Impossible – Rogue Nation', 2015), f('Mission: Impossible – Fallout', 2018), f('Mission: Impossible – Dead Reckoning Part One', 2023),
    f('Mission: Impossible – The Final Reckoning', 2025),
  ] },
  // Tarantino: avvisi perché Michele non regge horror e splatter
  { id: 'tarantino', name: 'Quentin Tarantino', entries: [
    { ...f('Reservoir Dogs', 1992), warn: 'gore' }, f('Pulp Fiction', 1994), f('Jackie Brown', 1997), { ...f('Kill Bill: Volume 1', 2003), warn: 'gore' }, f('Kill Bill: Volume 2', 2004),
    { ...f('Death Proof', 2007), warn: 'horror' }, { ...f('Inglourious Basterds', 2009), warn: 'gore' }, { ...f('Django Unchained', 2012), warn: 'gore' },
    { ...f('The Hateful Eight', 2015), warn: 'gore' }, f('Once Upon a Time in Hollywood', 2019),
  ] },
  { id: 'oceans', name: "Ocean's", entries: [f("Ocean's Eleven", 2001), f("Ocean's Twelve", 2004), f("Ocean's Thirteen", 2007), f("Ocean's 8", 2018)] },
  { id: 'bourne', name: 'Bourne', entries: [f('The Bourne Identity', 2002), f('The Bourne Supremacy', 2004), f('The Bourne Ultimatum', 2007), f('The Bourne Legacy', 2012), f('Jason Bourne', 2016)] },
  { id: 'mib', name: 'Men in Black', entries: [f('Men in Black', 1997), f('Men in Black II', 2002), f('Men in Black 3', 2012), f('Men in Black: International', 2019)] },
  { id: 'apes', name: 'Planet of the Apes', entries: [f('Rise of the Planet of the Apes', 2011), f('Dawn of the Planet of the Apes', 2014), f('War for the Planet of the Apes', 2017), f('Kingdom of the Planet of the Apes', 2024)] },
  { id: 'sherlock', name: 'Sherlock Holmes', entries: [f('Sherlock Holmes', 2009), f('Sherlock Holmes: A Game of Shadows', 2011)] },
  { id: 'kingsman', name: 'Kingsman', entries: [f('Kingsman: The Secret Service', 2014), f('Kingsman: The Golden Circle', 2017), f("The King's Man", 2021)] },
  { id: 'madmax', name: 'Mad Max', entries: [f('Mad Max', 1979), f('Mad Max 2', 1981), f('Mad Max Beyond Thunderdome', 1985), f('Mad Max: Fury Road', 2015), f('Furiosa: A Mad Max Saga', 2024)] },
  { id: 'ghostbusters', name: 'Ghostbusters', entries: [f('Ghostbusters', 1984), f('Ghostbusters II', 1989), f('Ghostbusters', 2016), f('Ghostbusters: Afterlife', 2021), f('Ghostbusters: Frozen Empire', 2024)] },
  { id: 'godfather', name: 'The Godfather', entries: [f('The Godfather', 1972), f('The Godfather Part II', 1974), f('The Godfather Part III', 1990)] },
]


/** Regole di un utente: per ogni saga da aggiungere, cosa ha già visto (tutto, solo i film, o le posizioni nell'elenco) */
export type SagaRules = Record<string, { seen?: 'all' | 'films' | number[]; sort?: boolean }> // sort: i titoli nuovi vanno in Discover → To sort

const kindOf = (e: SagaEntry) => e.kind ?? 'film'
/** Stesso titolo (o uno contenuto nell'altro con l'anno giusto, a parole intere: "Part II" non è "Part III"), stesso tipo */
export function sameTitle(i: Item, e: SagaEntry) {
  if (i.kind !== kindOf(e) || i.deleted) return false
  const a = normTitle(i.title), b = normTitle(e.title)
  if (a === b) return !i.year || Math.abs(i.year - e.year) <= 1
  return !!i.year && Math.abs(i.year - e.year) <= 1 && (` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `)) && Math.min(a.length, b.length) >= 5
}

/** Titoli da salvare: quelli già in libreria ricevono la saga (e "visto" se la regola lo dice), quelli mancanti si aggiungono */
export function planSagas(items: Record<string, Item>, rules: SagaRules, day: string, now = Date.now()): Item[] {
  const out: Record<string, Item> = {}
  const all = Object.values(items)
  for (const saga of SAGAS) {
    const r = rules[saga.id]
    if (!r) continue
    saga.entries.forEach((e, n) => {
      const seen = r.seen === 'all' || (r.seen === 'films' && kindOf(e) === 'film') || (Array.isArray(r.seen) && r.seen.includes(n))
      const old = Object.values(out).find((i) => sameTitle(i, e)) ?? all.find((i) => sameTitle(i, e))
      if (old) {
        const tags = [...new Set([...(old.sagas ?? []), saga.id])]
        const force = seen && old.status !== 'done'
        const warn = e.warn && !old.warn ? { warn: e.warn } : {}
        if (!force && tags.length === (old.sagas ?? []).length && !warn.warn) return
        out[old.id] = { ...old, sagas: tags, ...warn, ...(force ? { status: 'done', statusByUser: true, queue: undefined } : {}), t: now }
        return
      }
      const base = `${kindOf(e)}-s-${saga.id}-${normTitle(e.title).replace(/ /g, '-')}`
      const id = out[base] || items[base] ? `${base}-${e.year}` : base // stesso titolo, anno diverso (Ghostbusters 1984 e 2016)
      out[id] = { id, kind: kindOf(e), title: e.title, year: e.year, status: seen ? 'done' : 'backlog', statusByUser: true, addedAt: day, sagas: [saga.id], ...(e.warn ? { warn: e.warn } : {}), ...(r.sort && !seen ? { status: 'hidden' as const, ext: { toSort: 'saghe' } } : {}), t: now }
    })
  }
  return Object.values(out)
}
