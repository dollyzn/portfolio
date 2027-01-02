/** Tudo que não foi feito aqui, com quem fez e sob que licença. Um teste confere com o que está instalado e na pasta pública. */
export type Credit = { name: string; by: string; licence: string; url: string; /** A chave do texto que diz para que serve, em `credits.uses`. */ use?: string };

const [MIT, APACHE, OFL] = ["MIT", "Apache 2.0", "SIL OFL 1.1"];
const PUBLIC = "public";
const wiki = (file: string) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replaceAll(" ", "_"))}`;
const mediapipe = (path: string) => `https://ai.google.dev/edge/mediapipe/solutions/vision/${path}`;

export const RECORDINGS: readonly Credit[] = [
  { name: "Salamander Grand Piano V3", by: "Alexander Holm", licence: "CC BY 3.0", url: "https://archive.org/details/SalamanderGrandPianoV3", use: "piano" },
  { name: "GettingOutImpatient, Meow of a pleading cat, NoTrip", by: "Heismark", licence: PUBLIC, url: wiki("GettingOutImpatient.ogg"), use: "meows" },
  { name: "Whiskers' purr edit", by: "Adam Cuerden, X!", licence: PUBLIC, url: wiki("Whiskers' purr edit.ogg"), use: "purr" },
];
export const SCORES: readonly Credit[] = [
  { name: "Canon in D", by: "Johann Pachelbel", licence: PUBLIC, url: "https://imslp.org/wiki/Canon_and_Gigue_in_D_major,_P.37_(Pachelbel,_Johann)", use: "canon" },
  { name: "Au clair de la lune", by: "–", licence: PUBLIC, url: "https://fr.wikipedia.org/wiki/Au_clair_de_la_lune", use: "moon" },
];
export const DATA: readonly Credit[] = [
  { name: "Natural Earth", by: "Natural Earth", licence: PUBLIC, url: "https://www.naturalearthdata.com", use: "earth" },
  { name: "d3-celestial", by: "Olaf Frohn", licence: "BSD 3-Clause", url: "https://github.com/ofrohn/d3-celestial", use: "stars" },
  { name: "IGRF-14", by: "IAGA", licence: PUBLIC, url: "https://www.ncei.noaa.gov/products/international-geomagnetic-reference-field", use: "north" },
  { name: "Open-Meteo", by: "Open-Meteo", licence: "CC BY 4.0", url: "https://open-meteo.com", use: "weather" },
  { name: "Canonical Face Model", by: "Google, MediaPipe", licence: APACHE, url: "https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj", use: "canonical" },
  { name: "Quick, Draw!", by: "Google", licence: "CC BY 4.0", url: "https://github.com/googlecreativelab/quickdraw-dataset", use: "doodles" },
  { name: "HaGRID", by: "Alexander Kapitanov et al.", licence: "CC BY-SA 4.0", url: "https://github.com/hukenovs/hagrid", use: "hands" },
];
export const MODELS: readonly Credit[] = [
  { name: "Hand Landmarker", by: "Google, MediaPipe", licence: APACHE, url: mediapipe("hand_landmarker"), use: "hand" },
  { name: "Face Landmarker", by: "Google, MediaPipe", licence: APACHE, url: mediapipe("face_landmarker"), use: "face" },
  { name: "BlazeFace", by: "Google, MediaPipe", licence: APACHE, url: mediapipe("face_detector"), use: "eyes" },
  { name: "Pose Landmarker", by: "Google, MediaPipe", licence: APACHE, url: mediapipe("pose_landmarker"), use: "body" },
  { name: "Selfie Multiclass Segmenter", by: "Google, MediaPipe", licence: APACHE, url: mediapipe("image_segmenter"), use: "parts" },
];
/** `pack` é o nome no `package.json`, para o teste; sem ele, é o próprio nome. */
export const LIBRARIES: readonly (Credit & { pack?: string })[] = [
  { name: "Next.js", pack: "next", by: "Vercel", licence: MIT, url: "https://nextjs.org" },
  { name: "React", pack: "react", by: "Meta", licence: MIT, url: "https://react.dev" },
  { name: "React DOM", pack: "react-dom", by: "Meta", licence: MIT, url: "https://react.dev" },
  { name: "three.js", pack: "three", by: "mrdoob", licence: MIT, url: "https://threejs.org" },
  { name: "MediaPipe Tasks Vision", pack: "@mediapipe/tasks-vision", by: "Google", licence: APACHE, url: "https://ai.google.dev/edge/mediapipe" },
  { name: "next-intl", by: "Jan Amann", licence: MIT, url: "https://next-intl.dev" },
  { name: "ws", by: "Einar Otto Stangvik", licence: MIT, url: "https://github.com/websockets/ws" },
  { name: "uqr", by: "Anthony Fu", licence: MIT, url: "https://github.com/unjs/uqr" },
  { name: "Lucide", pack: "lucide-react", by: "Eric Fennis", licence: "ISC", url: "https://lucide.dev" },
  { name: "robot-heads", by: "Fayaz Ahmed", licence: MIT, url: "https://github.com/fayazara/robot-heads" },
  { name: "@wrksz/themes", by: "Jakub Warkusz", licence: MIT, url: "https://github.com/jakubwarkusz/themes" },
  { name: "react-turnstile", pack: "@marsidev/react-turnstile", by: "Luis Marsiglia", licence: MIT, url: "https://github.com/marsidev/react-turnstile" },
  { name: "react-pdf", pack: "@react-pdf/renderer", by: "Diego Muracciole", licence: MIT, url: "https://github.com/diegomura/react-pdf" },
  { name: "sharp", by: "Lovell Fuller", licence: APACHE, url: "https://sharp.pixelplumbing.com" },
  { name: "Resend", pack: "resend", by: "Resend", licence: MIT, url: "https://github.com/resend/resend-node" },
  { name: "Zod", pack: "zod", by: "Colin McDonnell", licence: MIT, url: "https://zod.dev" },
  { name: "clsx", by: "Luke Edwards", licence: MIT, url: "https://github.com/lukeed/clsx" },
  { name: "tailwind-merge", by: "Dany Castillo", licence: MIT, url: "https://github.com/dcastil/tailwind-merge" },
];
const font = (name: string, by: string): Credit => ({ name, by, licence: OFL, url: `https://fonts.google.com/specimen/${name.replaceAll(" ", "+")}` });
export const FONTS: readonly Credit[] = [
  { name: "Geist", by: "Vercel, basement.studio", licence: OFL, url: "https://vercel.com/font" },
  { name: "Geist Mono", by: "Vercel, basement.studio", licence: OFL, url: "https://vercel.com/font" },
  font("Amatic SC", "Vernon Adams, Ben Nathan, Thomas Jockin"),
  font("Anton", "Vernon Adams"),
  font("Archivo", "Omnibus-Type"),
  font("Barlow Condensed", "Jeremy Tribby"),
  font("Berkshire Swash", "Astigmatic"),
  font("Bodoni Moda", "Owen Earl"),
  font("Bowlby One", "Vernon Adams"),
  font("Bricolage Grotesque", "Mathieu Triay"),
  font("Caprasimo", "The DocRepair Project, Phaedra Charles, Flavia Zimbardi"),
  font("Caveat Brush", "Impallari Type"),
  font("Cormorant", "Christian Thalmann"),
  font("Courier Prime", "Alan Dague-Greene"),
  font("Fraunces", "Undercase Type, Phaedra Charles, Flavia Zimbardi"),
  font("Grenze", "Omnibus-Type"),
  font("IM Fell English", "Igino Marini"),
  font("Kaisei Decol", "Font-Kai"),
  font("Marcellus", "Astigmatic"),
  font("Martian Mono", "Roman Shamin, Evil Martians"),
  font("Rammetto One", "Vernon Adams"),
  font("Reenie Beanie", "James Grieshaber"),
  font("Rosarivo", "Pablo Ugerman"),
  font("Shippori Mincho", "FONTDASU"),
  font("Shrikhand", "Jonny Pinhorn"),
  font("Stardos Stencil", "Vernon Adams"),
  font("Syne", "Bonjour Monde, Lucas Descroix, George Triantafyllakos"),
  font("Unbounded", "NaN"),
];
export const GROUPS = { recordings: RECORDINGS, scores: SCORES, data: DATA, models: MODELS, libraries: LIBRARIES, fonts: FONTS } as const;
