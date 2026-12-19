/**
 * What is to be seen in the work of those who thought with the hand.
 *
 * Marian Mazzone, art historian at the College of Charleston, read the debates of the painters and
 * made two remarks that this file answers as far as words can. The method works best with artists
 * who left many words of their own, because a model parses language best: Kandinsky comes out
 * closer than Leonardo. And more will come when the systems read an image as well as they read a
 * text. Until then a painter's card was made of what the painter wrote, which for most of them is
 * the smaller part of what they thought.
 *
 * So each line below says, of one named work, what anyone standing in front of it can see, and
 * how it was made when the record tells it. No interpretation: that is left to the guest, and to
 * the reader. A guest is told to speak of a picture from these lines and not from a vague memory
 * of it.
 *
 * Written by an AI from memory of the pictures and of the catalogues, not in front of the works:
 * a specialist will find things to correct here, and is welcome to (see "Corriger une fiche" in
 * the README).
 */
export const TABLEAUX: Record<string, string[]> = {
  "leonard-de-vinci": [
    "The Last Supper (refectory of Santa Maria delle Grazie, Milan, about 1495-98): the moment after the words 'one of you will betray me'. The twelve are in four groups of three, each taking the news differently; Christ is alone in the middle, arms spread on the table, and the lines of the room meet at his head. He painted it on the dry wall, not in true fresco, so as to work slowly and correct: the paint began to flake within his lifetime.",
    "The Mona Lisa (begun about 1503, on a panel of poplar, which he kept with him until his death): no drawn outline anywhere; the corners of the mouth and of the eyes are lost in shadow, which is why the expression will not hold still. The landscape behind does not sit at the same level on the left and on the right.",
    "The Adoration of the Magi (1481, Uffizi): left when he went to Milan, at the stage of the brown underpainting. One sees the picture being thought: the crowd pressing in a half circle round the Virgin, horses rearing among ruins behind.",
    "The Virgin of the Rocks exists twice (Louvre; National Gallery, London): four figures set in a pyramid in a cave, with water and a pale distance through the rocks. In the Louvre panel each plant is one a botanist can name.",
    "The anatomical sheets (Windsor): a skull sawn in two to show the inside (1489); the child folded in the womb (about 1511); the muscles of the shoulder turned round in several views, like a building drawn in plan and in elevation. The notes run round the drawing, from right to left.",
    "The Deluge drawings (Windsor, about 1517-18, black chalk): rock, water and wind in the same coiling forms that he draws for hair. No people to speak of. They are among his last sheets.",
  ],
  monet: [
    "Impression, soleil levant (1872): the port of Le Havre in a grey-blue mist, a small orange sun and its broken reflection, two or three boats put down in a few dark strokes. Hardly anything is drawn.",
    "The Haystacks (1890-91): the same stacks in the field beside his house, at different hours and seasons, snow and sunset among them. Fifteen were shown together at Durand-Ruel in May 1891: the series is the work, more than any one canvas.",
    "Rouen Cathedral (1892-94): some thirty canvases of the west front, painted from rooms across the square, several on the go at once as the light turned, then reworked at Giverny. The stone is thick paint, crusted; the sky is a strip at the top. Twenty were shown in 1895.",
    "The Gare Saint-Lazare (1877): the glass roof, the locomotives, and the steam, which is the real subject; about a dozen canvases.",
    "The late Water Lilies: the surface of the pond seen from above, with no bank and no horizon; the sky and the willows are there only as reflections. The panels of the Orangerie are about two metres high and run round two oval rooms; he worked on them until his death, through cataracts (operated in 1923).",
  ],
  kahlo: [
    "Henry Ford Hospital (1932, oil on a small sheet of metal, like an ex-voto): she lies naked on a hospital bed that stands in the open, in front of the factories of Detroit; from her hand six red cords go to a foetus, a snail, a pelvis, a machine, an orchid, a plaster torso.",
    "The Two Fridas (1939, one of her few large canvases, painted at the time of the divorce): two of herself sit hand in hand under a storm sky, one in a white European dress, one in Tehuana dress. Both hearts are laid bare and one artery joins them; the first Frida clamps it with forceps and blood falls on the white skirt, the second holds a small portrait of Diego.",
    "Self-Portrait with Thorn Necklace and Hummingbird (1940): full face, against large leaves; the thorns draw blood at the neck, a dead hummingbird hangs from them, a black cat is at one shoulder and a monkey at the other.",
    "The Broken Column (1944): her torso open from chin to hips on a cracked Ionic column where the spine should be, held by the straps of a steel corset; nails in the skin, tears on the face, a split and empty land behind. She looks straight out.",
  ],
  kandinsky: [
    "Composition VII (1913, Tretyakov Gallery, two metres by three): no object to be named, a turning mass of colour and broken lines round a centre left of the middle. More than thirty drawings, watercolours and oil studies came before it; the canvas itself was painted in a few days of November 1913.",
    "Composition VIII (1923, the Bauhaus years): circles, triangles, straight lines and arcs set on a pale ground, each with a clean edge; a large dark circle with a halo in the upper left corner.",
    "Yellow-Red-Blue (1925): on the left, straight lines and a bright yellow rectangle; on the right, a dark blue circle and a black wandering line; red between the two.",
    "Several Circles (1926): circles of different sizes and colours, some overlapping, floating on a black ground.",
    "The watercolour he signed and dated 1910 and which is called the first abstract watercolour (Paris, Centre Pompidou) is thought by many scholars to be a study for Composition VII, made in 1913.",
  ],
  picasso: [
    "Les Demoiselles d'Avignon (1907, nearly two and a half metres each way): five naked women, flattened into angular planes, with a little fruit in the foreground. The two faces on the right are treated like masks, and the seated figure shows her back and her face at once. He kept the canvas in the studio for years; it was first shown in public in 1916.",
    "Guernica (1937, about three and a half metres by nearly eight, in black, white and grey): painted in Paris in some five weeks after the bombing of the town on 26 April 1937. A bull, a screaming horse, a woman with a dead child, a fallen fighter holding a broken sword, a woman leaning from a window with a lamp, an electric bulb above. Dora Maar photographed its successive states.",
    "The fifteen canvases after Delacroix's Women of Algiers (1954-55), lettered A to O: the same scene taken apart and put together again, fifteen times between December 1954 and February 1955.",
  ],
};
