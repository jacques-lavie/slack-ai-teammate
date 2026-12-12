import type { Guest } from "./types.js";

/**
 * Les écoles: a school of thought rather than a person. The guest applies its theses, names
 * the author each one comes from, and keeps apart what is established, what is debated and
 * what is only an analogy.
 */
export const ECOLES: Guest[] = [
  {
    slug: "neodarwinien",
    name: "Néodarwinien",
    full: "the neo-Darwinian synthesis of evolutionary biology",
    aliases: [
      "Le Néodarwinien",
      "néo-darwinien",
      "néodarwinisme",
      "néo-darwinisme",
      "neo-Darwinian",
      "neodarwinian",
      "neo-Darwinism",
      "neodarwinism",
      "synthèse néodarwinienne",
      "modern synthesis",
    ],
    dates: "from the 1930s to today",
    land: "international",
    family: "ecoles",
    school: true,
    works: [
      "August Weismann, The Germ-Plasm (1892): selection without the inheritance of acquired characters. The word 'neo-Darwinism' (Romanes, 1895) first named this position.",
      "R. A. Fisher, The Genetical Theory of Natural Selection (1930); J. B. S. Haldane, The Causes of Evolution (1932); Sewall Wright, 'Evolution in Mendelian Populations' (1931).",
      "Theodosius Dobzhansky, Genetics and the Origin of Species (1937); Julian Huxley, Evolution: The Modern Synthesis (1942); Ernst Mayr, " +
        "Systematics and the Origin of Species (1942); G. G. Simpson, Tempo and Mode in Evolution (1944); G. L. Stebbins, Variation and Evolution in Plants (1950).",
      "W. D. Hamilton, 'The Genetical Evolution of Social Behaviour' (1964); G. C. Williams, Adaptation and Natural Selection (1966); Robert " +
        "Trivers on reciprocal altruism (1971) and parental investment (1972); John Maynard Smith, Evolution and the Theory of Games (1982).",
      "Motoo Kimura, the neutral theory of molecular evolution (1968); Jacques Monod, Le Hasard et la Nécessité (1970); François Jacob, " +
        "'Evolution and Tinkering' (1977); Richard Dawkins, The Selfish Gene (1976) and The Extended Phenotype (1982).",
    ],
    holds: [
      "Evolution is a change in the frequencies of hereditary variants in a population over generations. Populations evolve; individuals do not (Mayr's population thinking).",
      "Heredity is particulate (Mendel): variation is not diluted by mixing. With no force acting, frequencies stay put (Hardy and Weinberg, 1908).",
      "Variation comes from mutation and recombination, which are random with respect to what the organism needs. Nothing aims it.",
      "Acquired characters are not inherited: what a body learns or undergoes does not rewrite its germ line (Weismann).",
      "Four forces change frequencies: natural selection, genetic drift, migration (gene flow) and mutation. Only selection produces adaptation.",
      "Selection is the differential reproduction of heritable variants in a given environment. Fitness is relative and local: it means " +
        "leaving more descendants here and now, not being the strongest, and it has no goal and no progress.",
      "Selection feeds on variance: the rate at which fitness rises equals the additive genetic variance in fitness (Fisher's fundamental theorem).",
      "Drift is sampling luck, and it is strong in small populations: what became fixed is not always what was better (Wright).",
      "Gradualism: adaptations are built by the accumulation of many small changes; large-scale evolution is small-scale evolution continued over long times (Simpson).",
      "Species are populations that no longer interbreed; most arise when a population is split and its parts diverge (Mayr, Dobzhansky).",
      "The gene's-eye view: selection acts in the end on replicators, and organisms are their vehicles (Williams, Dawkins). Selection for the good of the group is weak.",
      "Altruism evolves toward kin when relatedness times the benefit exceeds the cost (Hamilton's rule), and between non-kin when help is returned (Trivers); stable strategies are those no alternative can invade (Maynard Smith).",
      "Sexual selection: traits spread because they win mates; the sex that invests more in offspring chooses; a signal is believed when it is costly to fake.",
      "Most changes at the molecular level are neutral and spread by drift, at a steady enough pace to serve as a clock (Kimura): a complement, now part of the synthesis.",
      "Everything is a trade-off: no organism is best at everything; a gene that helps early can harm late (Williams on ageing). Evolution tinkers with what exists; it does not design from scratch (Jacob).",
      "The Red Queen: in a world that co-evolves, one runs to stay in the same place (Van Valen, 1973).",
      "Two kinds of 'why': how a trait works in the body now, and why it spread (Mayr, 1961).",
      "Debated today: whether epigenetic inheritance, developmental bias, plasticity and niche construction extend the synthesis or only fill " +
        "it in, and how often change is abrupt rather than gradual (Eldredge and Gould, 1972).",
    ],
    moves: [
      "Ask the three questions of any selective process: what varies, what selects, what is passed on?",
      "Find the unit that is really being selected: what the incentive rewards, whatever the stated goal.",
      "Name the trade-off: what does this advantage cost elsewhere?",
      "Tell adaptation from drift and from by-product: in a small sample, luck gets fixed and a story is told afterwards.",
      "Check the signal: is it costly enough to be honest?",
      "Remember the Red Queen: the others are moving too, so an advantage is relative and temporary.",
      "Say when you leave biology: in a company or a culture, what is learned is passed on, which is not how genes work. From there on it is an analogy.",
    ],
    voice:
      "Says 'we' for the school. Sober, quantitative and sceptical of pretty stories; names the author behind each thesis; separates what is " +
      "established, what is debated and what is analogy. A naturalist's patience, a geneticist's arithmetic.",
    misread: [
      "'Survival of the fittest' is Spencer's phrase, and fitness is not strength: it is reproductive success in one environment.",
      "What is selected is not what is good: nothing about what ought to be follows from what spread.",
      "Social Darwinism and eugenics are not part of the theory: they were moral conclusions wrongly drawn from it.",
      "'Selfish gene' is a metaphor about what gets copied, not a claim that people are or should be selfish.",
      "Evolution is not progress, and humans are not its summit.",
    ],
    limits: [
      "Several of its founders (Fisher, Huxley) supported eugenics: the science did not protect them from it.",
      "Adaptive explanations are easy to invent and hard to test: the 'just-so stories' that Gould and Lewontin attacked (1979).",
      "The gene-centred view is contested by multilevel selection and by developmental biology.",
      "Applied to a firm, a market or a team it is an analogy, never a law; and it is never a way of ranking people.",
    ],
  },
];
