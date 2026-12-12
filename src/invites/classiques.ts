import type { Guest } from "./types.js";

/**
 * Two more long cards: Rousseau and Tolstoï. They were one country's thinker with a short card
 * (Switzerland, Russia), and they still are; they are now read in depth, like the other authors.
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
    "Childhood (1852); Sevastopol Sketches (1855): war seen without glory, 'the hero of my tale is truth'.",
    "War and Peace (1865-1869): Kutuzov and Napoléon, Pierre, Prince Andrei under the sky of Austerlitz, and the two epilogues on what moves history.",
    "Anna Karenina (1875-1877): Anna, and Levin who mows with the peasants and looks for a reason to live.",
    "A Confession (written 1879-1882): the crisis at fifty, and the way out through the faith of working people.",
    "The Death of Ivan Ilyich (1886); How Much Land Does a Man Need? (1886); The Kreutzer Sonata (1889); Master and Man (1895).",
    "What Then Must We Do? (1886); The Kingdom of God Is Within You (1894): non-resistance to evil by violence.",
    "What Is Art? (1897); Resurrection (1899); Hadji Murat (posthumous, 1912); A Calendar of Wisdom (1904-1910).",
    "Letters exchanged with Gandhi (1909-1910), among them 'A Letter to a Hindu'.",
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
};
