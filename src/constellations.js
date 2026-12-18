// Curated library of normalized [-1, 1] origami wireframes & sky constellations.
// Edge format: [u, v] for primary silhouette lines, or [u, v, 1] for internal origami fold creases.
// Each template carries ideal word-count metadata so StarsEngine matches song phrasing & viewport visibility.

export const ORIGAMI_PATTERNS = [
  {
    id: "diamond",
    name: "Diamond",
    kind: "origami",
    category: "classic",
    idealWords: [5, 8, 11],
    vertices: [
      [-0.58, -0.48], // 0 top-left crown
      [0.0, -0.48],   // 1 top-center crown
      [0.58, -0.48],  // 2 top-right crown
      [-0.92, -0.06], // 3 left girdle corner
      [-0.4, -0.06],  // 4 inner-left facet
      [0.4, -0.06],   // 5 inner-right facet
      [0.92, -0.06],  // 6 right girdle corner
      [0.0, 0.72],    // 7 bottom culet tip
    ],
    edges: [
      [3, 0], [0, 1], [1, 2], [2, 6], [6, 7], [7, 3],
      [3, 4, 1], [4, 5, 1], [5, 6, 1],
      [0, 4, 1], [4, 1, 1], [1, 5, 1], [5, 2, 1],
      [4, 7, 1], [5, 7, 1],
    ],
  },
  {
    id: "paper-boat",
    name: "Paper Boat",
    kind: "origami",
    category: "classic",
    idealWords: [5, 8, 12],
    vertices: [
      [-0.94, -0.22], // 0 left bow tip
      [-0.24, -0.06], // 1 left sail seam
      [0.0, -0.58],   // 2 center mast peak
      [0.24, -0.06],  // 3 right sail seam
      [0.94, -0.22],  // 4 right stern tip
      [0.58, 0.52],   // 5 right keel corner
      [0.0, 0.24],    // 6 center cross fold
      [-0.58, 0.52],  // 7 left keel corner
      [0.0, -0.14],   // 8 mast base seam
    ],
    edges: [
      [0, 7], [7, 5], [5, 4], [4, 3], [3, 2], [2, 1], [1, 0],
      [0, 6, 1], [6, 4, 1], [7, 6, 1], [6, 5, 1],
      [2, 8, 1], [8, 6, 1], [1, 6, 1], [3, 6, 1],
    ],
  },
  {
    id: "angelfish",
    name: "Angelfish",
    kind: "origami",
    category: "aquatic",
    idealWords: [6, 9, 12],
    vertices: [
      [-0.86, 0.02],  // 0 mouth tip
      [-0.28, -0.34], // 1 upper forehead
      [0.14, -0.78],  // 2 tall dorsal peak
      [0.34, -0.12],  // 3 tail peduncle
      [0.86, -0.44],  // 4 upper tail tip
      [0.56, 0.02],   // 5 tail center notch
      [0.84, 0.46],   // 6 lower tail tip
      [0.12, 0.76],   // 7 deep ventral fin
      [-0.3, 0.34],   // 8 chin
      [-0.08, 0.02],  // 9 central body crease
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3], [3, 7], [7, 8], [8, 0],
      [0, 9, 1], [9, 3, 1], [1, 9, 1], [9, 8, 1], [2, 9, 1], [7, 9, 1],
    ],
  },
  {
    id: "fox",
    name: "Fox",
    kind: "origami",
    category: "wildlife",
    idealWords: [6, 9, 13],
    vertices: [
      [-0.64, -0.78], // 0 left ear tip
      [-0.18, -0.42], // 1 forehead left
      [0.18, -0.42],  // 2 forehead right
      [0.64, -0.78],  // 3 right ear tip
      [0.74, -0.14],  // 4 right cheek
      [0.0, 0.28],    // 5 nose / chin fold
      [-0.74, -0.14], // 6 left cheek
      [-0.38, 0.76],  // 7 chest left
      [0.38, 0.76],   // 8 chest right
      [0.88, 0.44],   // 9 tail curl tip
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0],
      [6, 7], [7, 8], [8, 4], [8, 9], [9, 4],
      [1, 6, 1], [2, 4, 1], [1, 5, 1], [2, 5, 1], [5, 7, 1], [5, 8, 1],
    ],
  },
  {
    id: "dolphin",
    name: "Dolphin",
    kind: "origami",
    category: "aquatic",
    idealWords: [7, 11, 15],
    vertices: [
      [-0.92, -0.26], // 0 upper fluke
      [-0.64, 0.04],  // 1 tail base
      [-0.90, 0.36],  // 2 lower fluke
      [-0.10, 0.16],  // 3 belly curve
      [-0.08, 0.54],  // 4 pectoral fin tip
      [0.16, 0.20],   // 5 chest fold
      [0.74, 0.16],   // 6 jaw crease
      [0.92, 0.08],   // 7 nose tip
      [0.88, -0.04],  // 8 rostrum top
      [0.64, -0.24],  // 9 melon / brow
      [0.14, -0.34],  // 10 dorsal back base
      [0.02, -0.70],  // 11 dorsal peak
    ],
    edges: [
      [0, 1], [1, 2], [0, 2], [1, 10], [10, 11], [11, 9], [9, 8], [8, 7], [7, 6], [6, 5], [5, 3], [3, 1],
      [3, 4], [4, 5],
      [1, 5, 1], [10, 5, 1], [10, 3, 1], [9, 6, 1],
    ],
  },
  {
    id: "flying-bird",
    name: "Flying Bird",
    kind: "origami",
    category: "wildlife",
    idealWords: [7, 11, 15],
    vertices: [
      [-0.82, 0.74],  // 0 long tail tip
      [-0.22, 0.14],  // 1 tail base
      [-0.66, -0.62], // 2 back wing tip
      [-0.28, -0.44], // 3 wing crease
      [-0.42, -0.82], // 4 front wing tip
      [0.34, -0.08],  // 5 shoulder
      [0.54, -0.28],  // 6 crown
      [0.94, -0.02],  // 7 beak tip
      [0.54, 0.04],   // 8 throat
      [0.52, 0.28],   // 9 breast
      [-0.08, 0.36],  // 10 belly fold
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 0],
      [1, 10, 1], [4, 10, 1], [5, 9, 1], [6, 8, 1], [5, 8, 1], [3, 1, 1],
    ],
  },
  {
    id: "rabbit",
    name: "Rabbit",
    kind: "origami",
    category: "wildlife",
    idealWords: [7, 11, 15],
    vertices: [
      [-0.46, -0.84], // 0 tall front ear
      [-0.18, -0.80], // 1 rear ear
      [-0.22, -0.34], // 2 crown
      [-0.58, -0.16], // 3 nose tip
      [-0.36, 0.08],  // 4 chin
      [-0.42, 0.72],  // 5 front paw
      [0.36, 0.72],   // 6 rear base
      [0.62, 0.44],   // 7 puff tail
      [0.44, 0.16],   // 8 lower back
      [0.10, -0.16],  // 9 shoulder
      [-0.28, 0.44],  // 10 leg crease
    ],
    edges: [
      [0, 2], [1, 2], [0, 1], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 2],
      [4, 9, 1], [9, 6, 1], [10, 4, 1], [10, 6, 1], [2, 4, 1],
    ],
  },
  {
    id: "pigeon",
    name: "Dove",
    kind: "origami",
    category: "wildlife",
    idealWords: [7, 11, 15],
    vertices: [
      [0.72, -0.52],  // 0 crown
      [0.92, -0.36],  // 1 beak
      [0.64, -0.24],  // 2 throat
      [0.48, 0.24],   // 3 breast
      [0.06, 0.52],   // 4 belly base
      [0.22, 0.76],   // 5 front claw
      [-0.12, 0.76],  // 6 rear claw
      [-0.78, 0.28],  // 7 tail tip
      [-0.22, -0.06], // 8 upper wing
      [0.38, -0.44],  // 9 neck top
      [0.14, 0.18],   // 10 wing center fold
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [4, 6], [4, 7], [7, 8], [8, 9], [9, 0],
      [9, 2, 1], [8, 10, 1], [10, 3, 1], [10, 4, 1], [7, 10, 1],
    ],
  },
  {
    id: "butterfly",
    name: "Butterfly",
    kind: "origami",
    category: "wildlife",
    idealWords: [8, 12, 16],
    vertices: [
      [0.0, -0.15],   // 0 top thorax
      [0.0, 0.45],    // 1 tail thorax
      [-0.32, -0.58], // 2 upper-left inner
      [-0.88, -0.68], // 3 upper-left tip
      [-0.78, -0.04], // 4 left notch
      [-0.58, 0.62],  // 5 lower-left tip
      [0.32, -0.58],  // 6 upper-right inner
      [0.88, -0.68],  // 7 upper-right tip
      [0.78, -0.04],  // 8 right notch
      [0.58, 0.62],   // 9 lower-right tip
      [-0.18, -0.78], // 10 left antenna
      [0.18, -0.78],  // 11 right antenna
    ],
    edges: [
      [0, 1],
      [0, 2], [2, 3], [3, 4], [4, 0],
      [4, 5], [5, 1], [1, 4, 1],
      [0, 6], [6, 7], [7, 8], [8, 0],
      [8, 9], [9, 1], [1, 8, 1],
      [0, 10], [0, 11],
    ],
  },
  {
    id: "puppy",
    name: "Puppy",
    kind: "origami",
    category: "wildlife",
    idealWords: [8, 12, 16],
    vertices: [
      [-0.54, -0.74], // 0 left crown
      [0.44, -0.74],  // 1 right crown
      [0.82, -0.32],  // 2 right ear tip
      [0.48, -0.18],  // 3 right cheek
      [-0.05, -0.12], // 4 nose / chin
      [-0.56, -0.18], // 5 left cheek
      [-0.88, -0.32], // 6 left ear tip
      [-0.58, 0.72],  // 7 front chest base
      [0.34, 0.72],   // 8 seated hip base
      [0.24, 0.14],   // 9 back shoulder
      [-0.24, 0.22],  // 10 collar fold
      [0.64, 0.42],   // 11 wagging tail tip
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0],
      [5, 7], [7, 8], [8, 9], [9, 3], [8, 11], [11, 9],
      [0, 5, 1], [1, 3, 1], [4, 10, 1], [10, 7, 1], [10, 9, 1],
    ],
  },
  {
    id: "crab",
    name: "Crab",
    kind: "origami",
    category: "aquatic",
    idealWords: [10, 14, 19],
    vertices: [
      [0.0, -0.16],   // 0 carapace top center
      [0.0, 0.58],    // 1 carapace bottom center
      [-0.36, -0.16], // 2 upper-left shell
      [0.36, -0.16],  // 3 upper-right shell
      [-0.86, 0.14],  // 4 outer-left shell
      [0.86, 0.14],   // 5 outer-right shell
      [-0.28, 0.58],  // 6 bottom-left shell
      [0.28, 0.58],   // 7 bottom-right shell
      [-0.68, 0.68],  // 8 left leg tip
      [0.68, 0.68],   // 9 right leg tip
      [-0.74, -0.18], // 10 left arm joint
      [-0.64, -0.58], // 11 left claw outer
      [-0.34, -0.74], // 12 left claw apex
      [-0.24, -0.54], // 13 left pincer tip
      [0.74, -0.18],  // 14 right arm joint
      [0.64, -0.58],  // 15 right claw outer
      [0.34, -0.74],  // 16 right claw apex
      [0.24, -0.54],  // 17 right pincer tip
    ],
    edges: [
      [0, 2], [2, 4], [4, 6], [6, 1], [1, 7], [7, 5], [5, 3], [3, 0],
      [0, 1, 1], [4, 8], [8, 6], [5, 9], [9, 7],
      [2, 10], [10, 11], [11, 12], [12, 13], [13, 10, 1],
      [3, 14], [14, 15], [15, 16], [16, 17], [17, 14, 1],
    ],
  },
  {
    id: "shark",
    name: "Shark",
    kind: "origami",
    category: "aquatic",
    idealWords: [10, 14, 19],
    vertices: [
      [-0.92, -0.04], // 0 pointed snout
      [-0.64, 0.14],  // 1 jaw corner
      [-0.26, -0.26], // 2 dorsal front base
      [0.08, -0.68],  // 3 dorsal peak
      [0.06, -0.20],  // 4 dorsal back base
      [0.58, -0.04],  // 5 tail peduncle
      [0.92, -0.48],  // 6 upper tail fin
      [0.78, 0.0],    // 7 tail fork notch
      [0.88, 0.44],   // 8 lower tail fin
      [0.38, 0.24],   // 9 anal fin tip
      [0.02, 0.24],   // 10 belly fold
      [0.14, 0.68],   // 11 long pectoral tip
      [-0.24, 0.22],  // 12 gill center
      [-0.36, 0.50],  // 13 pelvic fin tip
    ],
    edges: [
      [0, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 5],
      [5, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 1], [1, 0],
      [1, 12, 1], [12, 5, 1], [2, 12, 1], [12, 4, 1], [10, 12, 1],
    ],
  },
  {
    id: "swan",
    name: "Swan",
    kind: "origami",
    category: "classic",
    idealWords: [8, 12, 16],
    vertices: [
      [-0.12, 0.48],  // 0 chest base
      [0.38, 0.48],   // 1 back belly
      [0.78, 0.16],   // 2 tail tip
      [0.24, -0.08],  // 3 wing peak
      [-0.28, -0.02], // 4 wing front
      [-0.48, -0.52], // 5 upper neck
      [-0.64, -0.74], // 6 crown
      [-0.86, -0.62], // 7 beak tip
      [-0.44, 0.24],  // 8 breast
      [0.58, -0.34],  // 9 upper wing crest
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 0],
      [0, 8], [8, 5], [5, 6], [6, 7], [7, 5],
      [4, 8, 1], [3, 9], [9, 2], [1, 3, 1],
    ],
  },
  {
    id: "hummingbird",
    name: "Hummingbird",
    kind: "origami",
    category: "wildlife",
    idealWords: [8, 11, 15],
    vertices: [
      [-0.08, 0.08],  // 0 core center
      [-0.42, -0.22], // 1 neck
      [-0.58, -0.42], // 2 head
      [-0.95, -0.64], // 3 needle beak
      [-0.05, -0.78], // 4 top wing apex
      [0.44, -0.48],  // 5 rear upper wing
      [0.76, -0.66],  // 6 far wing tip
      [0.34, 0.24],   // 7 lower body
      [0.82, 0.56],   // 8 tail upper fork
      [0.52, 0.72],   // 9 tail lower fork
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 1],
      [0, 4], [4, 5], [5, 0, 1], [5, 6], [6, 4],
      [0, 7], [7, 8], [8, 9], [9, 7], [1, 7, 1],
    ],
  },
  {
    id: "cat",
    name: "Cat",
    kind: "origami",
    category: "wildlife",
    idealWords: [8, 12, 16],
    vertices: [
      [-0.24, 0.66],  // 0 base front
      [0.26, 0.66],   // 1 base rear
      [0.22, 0.08],   // 2 shoulder rear
      [-0.26, -0.02], // 3 chest
      [-0.46, -0.42], // 4 chin
      [-0.54, -0.78], // 5 left ear tip
      [-0.24, -0.58], // 6 forehead
      [-0.06, -0.78], // 7 right ear tip
      [-0.04, -0.34], // 8 neck
      [0.68, 0.42],   // 9 tail mid
      [0.84, -0.08],  // 10 tail tip
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [3, 8, 1], [8, 2], [3, 4], [4, 5], [5, 6],
      [6, 7], [7, 8], [4, 6, 1], [6, 8, 1],
      [1, 9], [9, 10],
    ],
  },
  {
    id: "bear",
    name: "Bear",
    kind: "origami",
    category: "wildlife",
    idealWords: [9, 13, 17],
    vertices: [
      [-0.78, -0.26], // 0 snout
      [-0.48, -0.54], // 1 ear
      [-0.02, -0.48], // 2 shoulder hump
      [0.58, -0.38],  // 3 rump
      [0.76, 0.08],   // 4 hind haunch
      [0.66, 0.58],   // 5 rear paw
      [0.36, 0.24],   // 6 belly rear
      [-0.08, 0.24],  // 7 belly front
      [-0.22, 0.58],  // 8 front paw 1
      [-0.48, 0.56],  // 9 front paw 2
      [-0.46, 0.04],  // 10 chest
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6],
      [6, 7], [7, 8], [8, 9], [9, 10], [10, 0],
      [1, 10, 1], [2, 7, 1], [3, 6, 1], [7, 10, 1],
    ],
  },
  {
    id: "kangaroo",
    name: "Kangaroo",
    kind: "origami",
    category: "wildlife",
    idealWords: [10, 14, 19],
    vertices: [
      [-0.54, -0.64], // 0 nose
      [-0.30, -0.82], // 1 ear tip
      [-0.24, -0.44], // 2 neck
      [0.14, 0.06],   // 3 back arch
      [0.26, 0.48],   // 4 hip
      [0.92, 0.72],   // 5 long balance tail
      [0.12, 0.74],   // 6 heel
      [-0.44, 0.74],  // 7 long foot tip
      [-0.28, 0.22],  // 8 chest belly
      [-0.52, -0.02], // 9 tucked paws
      [-0.28, -0.18], // 10 throat
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 6],
      [6, 8], [8, 9], [9, 10], [10, 0],
      [2, 10, 1], [10, 3, 1], [3, 8, 1], [8, 4, 1], [4, 6, 1],
    ],
  },
  {
    id: "turtle",
    name: "Turtle",
    kind: "origami",
    category: "aquatic",
    idealWords: [9, 13, 18],
    vertices: [
      [0.0, 0.0],     // 0 shell center
      [-0.38, -0.34], // 1 shell top-left
      [0.36, -0.34],  // 2 shell top-right
      [0.52, 0.02],   // 3 shell rear
      [0.34, 0.38],   // 4 shell bot-right
      [-0.36, 0.38],  // 5 shell bot-left
      [-0.52, 0.02],  // 6 shell front
      [-0.86, -0.04], // 7 head tip
      [-0.24, -0.72], // 8 top flipper
      [-0.22, 0.74],  // 9 bottom flipper
      [0.74, -0.42],  // 10 rear top flipper
      [0.74, 0.44],   // 11 rear bot flipper
    ],
    edges: [
      [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 1],
      [0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1], [0, 5, 1], [0, 6, 1],
      [6, 7], [1, 7], [1, 8], [5, 9], [2, 10], [4, 11],
    ],
  },
  {
    id: "seahorse",
    name: "Seahorse",
    kind: "origami",
    category: "aquatic",
    idealWords: [12, 16, 23],
    vertices: [
      [-0.52, -0.62], // 0 snout tip
      [-0.26, -0.68], // 1 snout bridge
      [-0.02, -0.86], // 2 crown peak
      [0.24, -0.62],  // 3 back of head
      [-0.06, -0.44], // 4 throat
      [0.24, -0.34],  // 5 upper back
      [0.56, -0.44],  // 6 dorsal fin top
      [0.56, -0.10],  // 7 dorsal fin bot
      [0.26, 0.06],   // 8 lower back
      [-0.24, -0.22], // 9 chest ridge
      [-0.12, 0.34],  // 10 belly fold
      [0.26, 0.34],   // 11 waist fold
      [0.06, 0.66],   // 12 lower tail
      [-0.24, 0.84],  // 13 tail bottom curve
      [-0.48, 0.68],  // 14 tail curl mid
      [-0.46, 0.48],  // 15 tail curl tip
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 5], [5, 6], [6, 7], [7, 8], [8, 11],
      [11, 12], [12, 13], [13, 14], [14, 15],
      [0, 4], [4, 9], [9, 10], [10, 12],
      [1, 4, 1], [4, 3, 1], [4, 5, 1], [9, 5, 1], [9, 8, 1], [10, 11, 1], [14, 12, 1],
    ],
  },
  {
    id: "samurai",
    name: "Samurai",
    kind: "origami",
    category: "mythic",
    idealWords: [13, 18, 25],
    vertices: [
      [-0.28, -0.82], // 0 kasa hat peak
      [0.34, -0.82],  // 1 kasa right brim
      [-0.42, -0.28], // 2 kasa left brim
      [0.06, -0.54],  // 3 neck / collar
      [0.28, -0.20],  // 4 shoulder back
      [-0.14, -0.18], // 5 robe sleeve top
      [-0.40, 0.08],  // 6 hand / hilt grip
      [0.02, 0.44],   // 7 sleeve tip
      [0.24, 0.24],   // 8 waist obi
      [-0.84, 0.14],  // 9 katana hilt end
      [0.86, 0.18],   // 10 katana blade tip
      [-0.70, 0.42],  // 11 left knee
      [-0.86, 0.64],  // 12 hakama front base
      [0.18, 0.78],   // 13 hakama center base
      [0.92, 0.80],   // 14 hakama trailing tail
      [0.42, 0.36],   // 15 rear robe hip
    ],
    edges: [
      [0, 1], [1, 2], [2, 0], [0, 3, 1],
      [3, 4], [4, 8], [8, 7], [7, 6], [6, 5], [5, 3],
      [9, 6], [8, 10],
      [6, 11], [11, 12], [12, 13], [13, 14], [14, 15], [15, 8],
      [5, 7, 1], [11, 13, 1], [8, 13, 1], [8, 14, 1],
    ],
  },
  {
    id: "phoenix",
    name: "Phoenix",
    kind: "origami",
    category: "mythic",
    idealWords: [14, 19, 26],
    vertices: [
      [-0.08, -0.26], // 0 beak tip
      [0.16, -0.44],  // 1 crest tip
      [0.06, -0.02],  // 2 chest neck
      [-0.36, -0.32], // 3 left inner wing
      [-0.24, -0.88], // 4 left upper wing tip
      [-0.86, -0.38], // 5 left mid feather
      [-0.90, 0.04],  // 6 left lower wing tip
      [-0.56, 0.22],  // 7 left inner pin
      [0.36, -0.32],  // 8 right inner wing
      [0.24, -0.88],  // 9 right upper wing tip
      [0.86, -0.38],  // 10 right mid feather
      [0.90, 0.04],   // 11 right lower wing tip
      [0.56, 0.22],   // 12 right inner pin
      [-0.14, 0.28],  // 13 left hip
      [0.14, 0.28],   // 14 right hip
      [-0.24, 0.68],  // 15 left tail plume
      [0.0, 0.88],    // 16 center tail lance
      [0.24, 0.68],   // 17 right tail plume
    ],
    edges: [
      [0, 1], [1, 2], [2, 0],
      [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 2],
      [2, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 2],
      [2, 13], [13, 15], [15, 16], [16, 17], [17, 14], [14, 2],
      [13, 16, 1], [14, 16, 1], [3, 5, 1], [8, 10, 1],
    ],
  },
  {
    id: "dragon",
    name: "Dragon",
    kind: "origami",
    category: "mythic",
    idealWords: [14, 20, 28],
    vertices: [
      [0.0, -0.88],   // 0 snout / horn tip
      [-0.12, -0.62], // 1 left jaw
      [0.12, -0.62],  // 2 right jaw
      [0.0, -0.32],   // 3 heart chest
      [-0.36, -0.44], // 4 left wing shoulder
      [-0.92, -0.22], // 5 left wing outer tip
      [-0.80, 0.14],  // 6 left wing mid scallop
      [-0.64, 0.30],  // 7 left wing inner claw
      [-0.16, 0.10],  // 8 left rib anchor
      [0.36, -0.44],  // 9 right wing shoulder
      [0.92, -0.22],  // 10 right wing outer tip
      [0.80, 0.14],   // 11 right wing mid scallop
      [0.64, 0.30],   // 12 right wing inner claw
      [0.16, 0.10],   // 13 right rib anchor
      [-0.12, 0.44],  // 14 tail bend 1
      [0.12, 0.68],   // 15 tail bend 2
      [-0.08, 0.88],  // 16 tail barb tip
    ],
    edges: [
      [0, 1], [1, 3], [3, 2], [2, 0],
      [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 3],
      [3, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 3],
      [3, 14], [14, 15], [15, 16], [8, 14, 1], [13, 14, 1],
      [4, 6, 1], [4, 8, 1], [9, 11, 1], [9, 13, 1],
    ],
  },
];

export const SKY_CONSTELLATIONS = [
  {
    id: "ursa-major",
    name: "Ursa Major",
    kind: "constellation",
    category: "sky",
    idealWords: [6, 9, 13],
    vertices: [
      [-0.84, -0.44], // Alkaid
      [-0.52, -0.48], // Mizar
      [-0.22, -0.32], // Alioth
      [0.06, -0.14],  // Megrez
      [0.14, 0.28],   // Phecda
      [0.62, 0.24],   // Merak
      [0.72, -0.26],  // Dubhe
      [0.36, 0.56],   // Psi leg
      [-0.14, 0.54],  // Nu leg
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3],
      [4, 8, 1], [5, 7, 1],
    ],
  },
  {
    id: "orion",
    name: "Orion",
    kind: "constellation",
    category: "sky",
    idealWords: [8, 11, 15],
    vertices: [
      [-0.36, -0.58], // Betelgeuse
      [0.28, -0.46],  // Bellatrix
      [-0.18, 0.04],  // Alnitak
      [0.02, -0.02],  // Alnilam
      [0.22, -0.08],  // Mintaka
      [-0.34, 0.58],  // Saiph
      [0.44, 0.48],   // Rigel
      [-0.08, -0.78], // Meissa head
      [0.68, -0.62],  // Shield top
      [0.74, -0.18],  // Shield bot
    ],
    edges: [
      [0, 7], [7, 1], [0, 2], [1, 4], [2, 3], [3, 4],
      [2, 5], [4, 6], [5, 6], [1, 8, 1], [8, 9, 1], [9, 4, 1],
    ],
  },
  {
    id: "cassiopeia",
    name: "Cassiopeia",
    kind: "constellation",
    category: "sky",
    idealWords: [5, 7, 10],
    vertices: [
      [-0.84, -0.32], // Caph
      [-0.42, 0.30],  // Schedar
      [-0.02, -0.18], // Gamma Cas
      [0.40, 0.34],   // Ruchbah
      [0.84, -0.28],  // Segin
      [-0.56, -0.56], // outer guide
      [0.58, -0.56],  // outer guide
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [0, 5, 1], [4, 6, 1],
    ],
  },
  {
    id: "cygnus",
    name: "Cygnus",
    kind: "constellation",
    category: "sky",
    idealWords: [6, 8, 12],
    vertices: [
      [0.0, -0.68],   // Deneb
      [0.0, -0.14],   // Sadr
      [-0.48, -0.04], // Delta Cyg
      [-0.86, 0.16],  // Left wing tip
      [0.48, -0.24],  // Gienah
      [0.86, -0.36],  // Right wing tip
      [0.02, 0.32],   // Eta Cyg
      [0.04, 0.76],   // Albireo
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [1, 4], [4, 5], [1, 6], [6, 7],
    ],
  },
  {
    id: "lyra",
    name: "Lyra",
    kind: "constellation",
    category: "sky",
    idealWords: [5, 8, 11],
    vertices: [
      [-0.42, -0.58], // Vega
      [-0.08, -0.34], // Epsilon Lyr
      [0.24, -0.52],  // Zeta Lyr
      [0.14, -0.04],  // Delta Lyr
      [0.42, 0.38],   // Sulafat
      [-0.02, 0.56],  // Sheliak
      [-0.24, 0.16],  // Beta guide
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3], [1, 6, 1],
    ],
  },
  {
    id: "scorpius",
    name: "Scorpius",
    kind: "constellation",
    category: "sky",
    idealWords: [7, 10, 14],
    vertices: [
      [-0.64, -0.58], // Graffias
      [-0.72, -0.24], // Dschubba
      [-0.36, -0.34], // Antares bridge
      [-0.14, -0.12], // Antares
      [0.08, 0.18],   // Spine
      [0.26, 0.52],   // Curve start
      [0.54, 0.64],   // Sargas hook
      [0.78, 0.42],   // Tail rise
      [0.64, 0.14],   // Shaula stinger
    ],
    edges: [
      [0, 2], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8],
    ],
  },
  {
    id: "leo",
    name: "Leo",
    kind: "constellation",
    category: "sky",
    idealWords: [6, 9, 13],
    vertices: [
      [-0.38, -0.68], // Algenubi
      [-0.62, -0.44], // Rasalas
      [-0.42, -0.18], // Adhafera
      [-0.22, 0.04],  // Algieba
      [-0.28, 0.44],  // Regulus
      [0.28, 0.24],   // Chertan
      [0.36, -0.14],  // Zosma
      [0.82, 0.18],   // Denebola
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3, 1], [6, 7], [5, 7],
    ],
  },
  {
    id: "draco",
    name: "Draco",
    kind: "constellation",
    category: "sky",
    idealWords: [8, 11, 15],
    vertices: [
      [0.78, 0.48],   // Tail tip
      [0.46, 0.58],   // Gianfar
      [0.12, 0.34],   // Thuban
      [-0.18, 0.52],  // Edasich
      [-0.46, 0.26],  // Athebyne
      [-0.24, -0.08], // Aldhibah
      [-0.48, -0.34], // Rastaban
      [-0.78, -0.24], // Eltanin
      [-0.84, -0.54], // Grumium
      [-0.56, -0.62], // Head close
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5],
      [5, 6], [6, 7], [7, 8], [8, 9], [9, 6],
    ],
  },
];

const ALL_PATTERNS = [...ORIGAMI_PATTERNS, ...SKY_CONSTELLATIONS];

// Cache geometric bounding box & spread for fast aspect/visibility matching
const PATTERN_METRICS = new Map();
for (const pat of ALL_PATTERNS) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of pat.vertices) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  let minDist = Infinity;
  for (let i = 0; i < pat.vertices.length; i++) {
    for (let j = i + 1; j < pat.vertices.length; j++) {
      const d = Math.hypot(
        pat.vertices[i][0] - pat.vertices[j][0],
        pat.vertices[i][1] - pat.vertices[j][1]
      );
      if (d < minDist) minDist = d;
    }
  }
  const spanX = Math.max(0.2, maxX - minX);
  const spanY = Math.max(0.2, maxY - minY);
  PATTERN_METRICS.set(pat.id, {
    aspect: spanX / spanY,
    minDist: Number.isFinite(minDist) ? minDist : 0.3,
    vertexCount: pat.vertices.length,
  });
}

function hashInt(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Selects the optimal origami wireframe or sky constellation for a clubbed lyric section
 * by evaluating lyric word count, pattern complexity fit, stage aspect visibility, and variety.
 */
export function pickSectionTemplate(trackSig, sectionIdx, options = {}) {
  const {
    isPreview = false,
    wordCount = 10,
    stageWidth = 800,
    stageHeight = 500,
    recentIds = [],
  } = typeof options === "boolean" ? { isPreview: options } : options;

  const stageAspect = Math.max(0.6, stageWidth / Math.max(80, stageHeight));
  const preferOrigami = sectionIdx % 3 !== 2; // Showcase 2 origami shapes per sky constellation

  if (isPreview) {
    // Preview banner showcase tuned to banner word count & crisp horizontal readability
    const previewPool =
      wordCount <= 9
        ? ["paper-boat", "diamond", "dolphin", "ursa-major", "flying-bird"]
        : ["crab", "shark", "butterfly", "orion", "flying-bird", "dolphin"];
    const pickId = previewPool[sectionIdx % previewPool.length];
    return ALL_PATTERNS.find((p) => p.id === pickId) || ORIGAMI_PATTERNS[0];
  }

  let bestScore = -Infinity;
  let bestPattern = ORIGAMI_PATTERNS[0];

  for (let idx = 0; idx < ALL_PATTERNS.length; idx++) {
    const pat = ALL_PATTERNS[idx];
    const metrics = PATTERN_METRICS.get(pat.id);
    const [minW, optW, maxW] = pat.idealWords || [6, metrics.vertexCount, metrics.vertexCount + 4];

    // 1. Word-count & structural complexity fit (heaviest weight)
    let lengthScore = 0;
    if (wordCount >= minW && wordCount <= maxW) {
      lengthScore = 50 - Math.abs(wordCount - optW) * 2.8;
    } else if (wordCount < minW) {
      lengthScore = 24 - (minW - wordCount) * 7.5;
    } else {
      lengthScore = 24 - (wordCount - maxW) * 4.5;
    }

    // Penalize heavy subdivision or too many unlabelled orphan vertices
    const deltaV = Math.abs(metrics.vertexCount - wordCount);
    lengthScore -= deltaV * 1.4;

    // 2. Stage aspect & node spacing visibility fit
    const aspectRatioDiff = Math.abs(Math.log(stageAspect / metrics.aspect));
    const visibilityScore =
      metrics.minDist * 26 - aspectRatioDiff * (stageAspect > 1.9 ? 11 : 4.5);

    // 3. Natural alternation & anti-repeat variety
    const kindBonus =
      (preferOrigami && pat.kind === "origami") ||
      (!preferOrigami && pat.kind === "constellation")
        ? 10
        : 0;

    const recentPos = recentIds.lastIndexOf(pat.id);
    const repeatPenalty =
      recentPos === recentIds.length - 1
        ? 85
        : recentPos >= 0
        ? 38
        : 0;

    // 4. Deterministic jitter per track & section so two equal fits vary naturally
    const jitter = (hashInt(`${trackSig}:${sectionIdx}:${pat.id}`) % 1000) / 100; // 0..10

    const total = lengthScore + visibilityScore + kindBonus - repeatPenalty + jitter;
    if (total > bestScore) {
      bestScore = total;
      bestPattern = pat;
    }
  }

  return bestPattern;
}
