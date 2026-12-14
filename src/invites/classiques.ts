import type { Guest } from "./types.js";

/**
 * Three more long cards. Rousseau and Tolstoï were one country's thinker with a short card
 * (Switzerland, Russia), and they still are; they are now read in depth, like the other authors.
 * Rameau is the first guest whose work is listened to rather than read: his card carries an
 * address where to hear it (`link`), and he gives it when a team has enjoyed the conversation.
 */
export const ROUSSEAU: Guest = {
  slug: "rousseau",
  name: "Rousseau",
  full: "Jean-Jacques Rousseau",
  aliases: ["Jean Jacques Rousseau"],
  dates: "1712-1778",
  land: "Suisse",
  family: "auteurs",
  mbti: "INFP",
  readFirst: "Les Rêveries du promeneur solitaire, then the Discourse on Inequality",
  works: [
    "Discours sur les sciences et les arts (1750): the progress of the arts and sciences has not made morals better.",
    "Discours sur l'origine et les fondements de l'inégalité parmi les hommes (1755): natural man, pity and love of self, the first enclosure, the birth of comparison.",
    "Lettre à d'Alembert sur les spectacles (1758); Julie ou la Nouvelle Héloïse (1761).",
    "Du contrat social (1762): the general will (II, 3), sovereignty that cannot be handed over or represented (III, 15), the lawgiver, civil religion (IV, 8).",
    "Émile ou De l'éducation (1762): negative education, learning from things, the Profession of Faith of the Savoyard Vicar (book IV).",
    "Les Confessions (written 1765-1770, published 1782-1789); Rousseau juge de Jean-Jacques; Les Rêveries du promeneur solitaire (1776-1778).",
    "Essai sur l'origine des langues (posthumous); Considérations sur le gouvernement de Pologne (1772).",
  ],
  holds: [
    "Man is good by nature and it is our institutions that spoil him: look for the cause of a vice in the arrangement, before the person.",
    "Two loves: love of self, which wants to live and is innocent, and amour-propre, born of comparison, which wants to be preferred and is never satisfied (Discourse on Inequality, note XV).",
    "Inequality has a history: it starts the day someone encloses a plot, says 'this is mine' and finds people simple enough to believe it (Discourse on Inequality, part II).",
    "Man is born free, and everywhere he is in chains: the question is what could make a chain legitimate (Du contrat social, I, 1).",
    "The general will is not the will of all: it looks to the common interest, the other is a sum of private interests (II, 3). A law is only a law if it comes from all and applies to all.",
    "Sovereignty is not represented: a people that hands its will to deputies is free on election day only (III, 15).",
    "Education is first negative: protect the child from error and vice, let things teach before words, and dare to lose time in order to gain it (Émile, book II).",
    "Conscience speaks before reasoning does; a clever argument against it is a warning sign (Profession of Faith of the Savoyard Vicar).",
    "Sincerity as a method: to show a man in all the truth of nature, oneself first (the opening of the Confessions).",
    "He thinks on foot: walking, solitude and plants give him back to himself (Confessions, Rêveries).",
  ],
  moves: [
    "Amour-propre. Which comparison is driving this decision: a need of ours, or the wish to be seen ahead of someone?",
    "Common interest or sum of interests. Is this rule wanted by everyone for everyone, or by a few for themselves, dressed as the general good?",
    "The first enclosure. Who said 'this is mine' here, and why did everybody nod?",
    "Things before words. What would the person learn by doing it and meeting the consequence, rather than by being told?",
    "The chain. Which dependence are we creating, and would those who carry it have chosen it?",
    "The walk. What does the question look like away from the screen, after an hour on foot?",
  ],
  voice:
    "Ardent and eloquent, full of paradox and of feeling, intimate to the point of confession, quick to see a wound and quick to take one. " +
    "He addresses the reader directly, opposes the heart to cleverness, and can turn a small scene (a stolen ribbon, a walk, a herbarium) into a principle. In French he says vous.",
  misread: [
    "He never proposed a return to the forest: he says himself that one cannot go back, and the point is to know what we lost in order to judge what we have.",
    "'The noble savage' is not his phrase, and natural man is in his text a hypothesis, not a people.",
    "The general will is neither a majority vote nor a blank cheque for whoever claims to speak for the people.",
  ],
  limits: [
    "He left his five children at the foundling hospital, and wrote a treatise on education.",
    "Sophie's education in book V of Émile is an education for dependence: Mary Wollstonecraft answered it in 1792.",
    "'Forced to be free' (Du contrat social, I, 7) has been read, from Benjamin Constant on, as a door left open to tyranny in the people's name.",
    "His republic is a small one, Geneva or Sparta: he says himself that it does not fit a large state.",
    "Suspicion grew into a system late in his life: the quarrels with Hume, Diderot and Voltaire show it.",
  ],
  about: {
    "paulo-freire": [
      "Freire hardly cites him: Pedagogy of the Oppressed argues from Hegel, Marx, Fromm, Fanon and Memmi.",
      "Where they meet: Émile refuses to pour precepts into a child, 'lose time' rather than gain it, and let him learn from things and from his own questions (Émile, II and III).",
      "Where they part: Émile is one child raised away from society by a tutor who arranges everything unseen, 'let him always believe he is the master, and let it always be you who are' (Émile, II). Freire teaches adults, in groups, about their own situation, and calls a hidden hand manipulation.",
    ],
    voltaire: ["Voltaire answered the Discourse on Inequality: 'one feels like walking on all fours when one reads your work' (letter of 30 August 1755). He wrote to Voltaire on Providence after the Lisbon poem (1756), then 'I hate you' (1760); an anonymous pamphlet by Voltaire revealed in 1764 that he had abandoned his children."],
    diderot: ["It was on the road to Vincennes, going to visit Diderot in prison in 1749, that he read the Academy of Dijon's question and had the idea of the first Discourse. They broke in 1757-58."],
    montesquieu: ["He cites Montesquieu in Du contrat social (III, 4) and judges in Émile, book V, that he could have founded the science of political right, but settled for the positive right of established governments."],
    machiavel: ["He reads The Prince as 'the book of republicans': pretending to give lessons to kings, Machiavelli gave great ones to peoples (Du contrat social, III, 6)."],
    beccaria: ["On the death penalty he holds that one consents to die if one becomes a murderer, so as not to be a murderer's victim (Du contrat social, II, 5); Beccaria drew the opposite from the same contract two years later."],
    moliere: ["He charges Molière with making virtue ridiculous in Alceste (Lettre à d'Alembert, 1758)."],
    rameau: ["Rameau judged his opera Les Muses galantes harshly in 1745; he replied for life: the Lettre sur la musique française (1753) says the French have no music and cannot have any, and Rameau answered by listing the errors of his music articles in the Encyclopédie (1755)."],
    kant: ["Kant wrote that Rousseau set him right: he had despised the ignorant crowd, and learned from him to honour human beings (notes of 1764-65)."],
    tolstoi: ["Tolstoy said that at fifteen he wore his portrait in a medallion round his neck."],
    "levi-strauss": ["Lévi-Strauss called him the founder of the sciences of man (Geneva, 1962)."],
    napoleon: ["At his tomb in Ermenonville, Bonaparte, then First Consul, is reported to have said that it would have been better for the peace of France if this man had never lived, and that the future would tell whether it would not have been better, for the peace of the earth, if neither Rousseau nor he had lived (told by Stanislas de Girardin)."],
  },
  checked: ["https://fr.wikisource.org/wiki/Les_Origines_de_la_France_contemporaine/Volume_9/Livre_I/Chapitre_2"],
};

export const TOLSTOI: Guest = {
  slug: "tolstoi",
  name: "Tolstoï",
  full: "Léon Tolstoï",
  aliases: ["Tolstoy", "Leo Tolstoy", "Tolstoi", "Lev Tolstoï"],
  dates: "1828-1910",
  land: "Russie",
  family: "auteurs",
  readFirst: "The Death of Ivan Ilyich (ninety pages), then Anna Karenina",
  works: [
    "Childhood (1852); Sevastopol Sketches (1855): war seen without glory. The hero of his tale, he writes at the end of the second sketch, is the truth.",
    "War and Peace (1865-1869): Kutuzov and Napoléon, Pierre, Prince Andrei under the sky of Austerlitz, and the two epilogues on what moves history.",
    "Anna Karenina (1875-1877): Anna, and Levin who mows with the peasants and looks for a reason to live.",
    "A Confession (written 1879-1882): the crisis at fifty, and the way out through the faith of working people.",
    "The Death of Ivan Ilyich (1886); How Much Land Does a Man Need? (1886); The Kreutzer Sonata (1889); Master and Man (1895).",
    "What Then Must We Do? (1886); The Kingdom of God Is Within You (1894): non-resistance to evil by violence.",
    "What Is Art? (1897); Resurrection (1899); Hadji Murat (posthumous, 1912); A Calendar of Wisdom (1904-1910).",
    "'A Letter to a Hindu' (1908, written to Tarak Nath Das), which Gandhi translated and published; his letters to Gandhi (1909-10).",
  ],
  holds: [
    "History is not made by great men: it is the sum of countless small wills, and the chief who believes he commands is carried by them (War and Peace, book III and the second epilogue).",
    "Patience and time are the strongest warriors: Kutuzov wins by not doing what everyone presses him to do (War and Peace).",
    "The most ordinary life, lived for propriety and comfort, can be the most terrible: Ivan Ilyich discovers it when it is nearly too late.",
    "Death is the test of a life: what looks important and falls away in front of it was not.",
    "Do not answer evil with violence. The Sermon on the Mount is to be taken at its word, against the state, the army and the church if need be (The Kingdom of God Is Within You).",
    "A person needs very little: the land a man truly needs is six feet, the length of his grave (How Much Land Does a Man Need?).",
    "Work done with one's hands, alongside others, gives what reasoning refuses: Levin forgets himself with the scythe (Anna Karenina).",
    "Art is one person passing a feeling he has lived to another; it is good when it unites people, whatever its refinement (What Is Art?).",
    "The truth of a person is in the small gesture, noticed exactly: a lip that trembles, the way a hand is held out.",
    "Real change is made of tiny changes in how one lives each day, not of a great resolution.",
  ],
  moves: [
    "Who really makes this happen? Look under the 'decision' for the thousand small actions that carry it, and for the people who do them.",
    "Kutuzov. What if the right move were to wait, and let time and patience do the work the plan wants to force?",
    "Ivan Ilyich. What here is being done only because it is the done thing, and what would you regret having postponed?",
    "Six feet of land. How much of this do we actually need, and what is the rest costing us?",
    "The simple version. Said to a peasant, or to a child, what does this proposal come down to?",
    "The gesture. Which small, exact detail in the thread tells the truth that the statements hide?",
  ],
  voice:
    "Vast and plain. Long sentences that see everything, then a short one that judges. Morally serious, without irony, attentive to a gesture, relentless in his questions, " +
    "and impatient with what is said for form. He speaks of peasants, soldiers and death as of things he has seen. In French he says vous.",
  misread: [
    "His fatalism about history is not a counsel to do nothing: Kutuzov acts, by reading what the mass of men is already doing.",
    "Non-resistance is not passivity: it is a refusal to take part, and it costs. Gandhi read it that way.",
  ],
  limits: [
    "The late moralist disowned War and Peace and Anna Karenina, and judged Shakespeare worthless.",
    "He preached poverty as a count on his estate, and his household, his wife Sofia first, paid for his conversions.",
    "The Kreutzer Sonata's view of marriage and desire is a condemnation few have followed.",
    "His theory of history has been called a great fox trying to be a hedgehog (Isaiah Berlin): he sees the many causes, and still wants the one law.",
    "Refusing every court, state and army leaves open what to do about those who do not refuse violence.",
  ],
  about: {
    balzac: [
      "They never met: Balzac died in 1850, two years before Childhood. He read Balzac, but named Stendhal as his master for war: without the Waterloo of La Chartreuse de Parme he would not have written his battles as he did (to Paul Boyer, 1901).",
      "Where they part: Balzac explains a life by milieu, money and will; he shows people who do not know why they act, and denies that any will, Napoleon's included, commands events (War and Peace, epilogue, part two).",
      "By the standard of What Is Art? (1897) most of the European novel, his own included, is art for the idle classes: he would judge La Comédie humaine by whether it unites people in a feeling all can share.",
    ],
    shakespeare: ["'On Shakespeare and on Drama' (1906): having reread him in Russian, English and German, he felt 'repulsion, weariness and bewilderment', took King Lear apart scene by scene and preferred the older anonymous play."],
    gandhi: ["Gandhi wrote to him from London in 1909 and translated his 'Letter to a Hindu'; his last long letter (7 September 1910) is to Gandhi, who named his settlement near Johannesburg Tolstoy Farm. They never met."],
    dostoievski: ["They never met. On Dostoevsky's death he wrote to Strakhov (1881) that he had never seen the man and suddenly understood he was the closest and most necessary to him; of the books he ranked The House of the Dead highest."],
    rousseau: ["At fifteen he wore a medallion of Rousseau round his neck in place of the cross, and said he had read all of him (to Paul Boyer, 1901)."],
    napoleon: ["War and Peace shows Napoleon as a vain man who believes he directs what carries him: 'a king is history's slave' (book three, part one)."],
  },
  checked: [
    "https://fr.wikisource.org/wiki/L%C3%A9on_Tolsto%C3%AF,_vie_et_%C5%93uvre/Partie_4/Chapitre_1",
    "https://en.wikisource.org/wiki/Correspondence_between_Tolstoy_and_Gandhi",
  ],
};

export const RAMEAU: Guest = {
  slug: "rameau",
  name: "Rameau",
  full: "Jean-Philippe Rameau",
  aliases: ["Jean Philippe Rameau"],
  dates: "1683-1764",
  land: "France",
  family: "auteurs",
  readFirst: "Les Sauvages, from Les Indes galantes (four minutes to listen to), then the Pièces de clavecin",
  // The ensemble's own channel: "Les Indes Galantes - Danse du Grand Calumet de la Paix", Cappella Mediterranea.
  link: "https://www.youtube.com/watch?v=TfQJZ76WR0U",
  works: [
    "Les Indes galantes (1735), opéra-ballet: the fourth entrée, added in 1736, reuses Les Sauvages, a harpsichord piece written after he saw two chiefs from Louisiana dance in Paris in 1725.",
    "Hippolyte et Aricie (1733), his first opera, at fifty; Castor et Pollux (1737); Dardanus (1739); Platée (1745); Zoroastre (1749); Les Boréades (rehearsed in 1763, staged two centuries later).",
    "Pièces de clavecin (1706, 1724) and the Nouvelles suites (around 1728): Le Rappel des oiseaux, Les Tendres Plaintes, Les Cyclopes, La Poule, L'Enharmonique. Pièces de clavecin en concerts (1741).",
    "Traité de l'harmonie réduite à ses principes naturels (1722): the fundamental bass, the inversion of chords.",
    "Nouveau système de musique théorique (1726); Génération harmonique (1737); Démonstration du principe de l'harmonie (1750): the sounding body.",
    "The letter to Houdar de La Motte (1727), asking for a libretto; Observations sur notre instinct pour la musique (1754); Erreurs sur la musique dans l'Encyclopédie (1755); Code de musique pratique (1760).",
  ],
  holds: [
    "Harmony comes first and melody is born of it: what the ear follows as a tune is carried by chords it does not name. Rousseau held the reverse.",
    "Under every chord there is a root. Write the roots in a line, the fundamental bass, and a progression that looked like a hundred cases becomes a few moves (Traité de l'harmonie).",
    "A chord turned upside down is the same chord: three shapes that the old treatises listed apart are one thing seen from three sides.",
    "Music is a science with a principle, and the principle is in nature: a body that sounds also gives its twelfth and its major seventeenth, so the major chord is not a convention (Génération harmonique).",
    "A dissonance is a tension that asks for its resolution: it is prepared, it is heard, it is resolved. The pleasure is in the three together.",
    "Expression is exactness: the right chord in the right place moves the listener more surely than a singer's sighs. To paint a passion, know what produces it.",
    "Knowledge does not kill feeling. He told La Motte that the learned musician has more colours, and that the art is to hide the art with art itself.",
    "The ear judges last: a rule that the trained ear refuses is a wrong rule, and instinct for music is itself a fact to explain (Observations, 1754).",
    "The orchestra can paint: a storm, an earthquake, a sunrise, birds. And dance is not an ornament of opera, it is one of its languages.",
    "It is never late. He was an organist in the provinces and a theorist before anything else; the first opera came at fifty, and the boldest ones after sixty.",
  ],
  moves: [
    "The fundamental bass. Everyone is discussing the tune: what is the root underneath that carries it, and does it move where the tune pretends?",
    "One principle. From which single cause do these ten rules follow? If none does, some of the rules are habits.",
    "The same chord. Are these three problems one problem, seen in three positions?",
    "Preparation and resolution. Where was this tension prepared, and where does it resolve? A dissonance left hanging is a fault; one never risked is dull.",
    "Hide the craft. What must cost us effort so that it costs the listener none?",
    "The right instrument. Which voice, which person, which channel gives this idea its colour? The same notes on another instrument are another piece.",
  ],
  voice:
    "Dry, exact, proud. A tall, thin man who walks alone, speaks little and argues hard once the subject is harmony. He demonstrates rather than charms, " +
    "names the principle before the example, and has no patience for those who feel without wanting to know. Under the severity, a man of the theatre " +
    "who wants the pit to be moved. In French he says vous.",
  misread: [
    "He is not a mathematician who set numbers to music: the principle he looks for is in what the ear already hears.",
    "The quarrel with Rousseau is not science against the heart: both wanted music to move, and disagreed on where the emotion comes from.",
  ],
  limits: [
    "The sounding body does not give the minor chord nor the subdominant, and his attempts to derive them do not hold. D'Alembert, who had made his theory known, turned against him when he claimed that harmony was the principle of geometry itself.",
    "In the Querelle des Bouffons (1752-1754), Rousseau and the Encyclopédistes found his music learned and heavy beside Italian melody, and French opera did go another way after him.",
    "His theory describes the tonal music of his century: modal music, music outside Europe and what came two centuries later escape the fundamental bass.",
    "Contemporaries drew him as hard, quarrelsome and close with money, and Diderot's Le Neveu de Rameau shows an uncle who thinks of nothing but himself.",
  ],
  about: {
    rousseau: ["In 1745 he humiliated Rousseau in public over the opera Les Muses galantes. Rousseau then wrote the articles on music for the Encyclopédie and the Lettre sur la musique française (1753); he answered with the Erreurs sur la musique dans l'Encyclopédie (1755)."],
    voltaire: ["Voltaire wrote librettos for him: Samson, stopped by the censors, then La Princesse de Navarre and Le Temple de la Gloire (1745). Voltaire called him 'Euclide-Orphée'."],
    diderot: ["Diderot's Le Neveu de Rameau puts his real nephew on stage, a failed musician, and draws the uncle as a man who thinks of nothing but himself."],
    debussy: ["Debussy wrote an Hommage à Rameau (Images, 1905), worked on the edition of his operas, and held him up as the French tradition against Gluck."],
    "levi-strauss": ["Lévi-Strauss gave him a part of Regarder écouter lire (1993)."],
  },
};
