import { useGLTF } from "@react-three/drei";

// 3D models and teacher photos are served with a one-year "immutable" cache (see vercel.json),
// so every file name carries a version. When a file changes, save it under a new version
// (for example classroom_default.v3.glb) and bump the number here.
//
// The .glb files are compressed with gltf-transform (meshopt geometry + WebP textures, see
// docs/ASSETS.md). drei's useGLTF/<Gltf> already register the meshopt decoder that ships inside
// the JS bundle, so no decoder files are fetched from another server.
const MODEL_VERSION = "v2";
const PHOTO_VERSION = "v1";

export const modelUrl = (name) => `/models/${name}.${MODEL_VERSION}.glb`;
// Sky lighting for the classroom (Poly Haven "Venice Sunset", CC0), served from this site
// so the classroom does not depend on another server. It is only used for lighting, never shown
// as a background, so a 256x128 copy (0.13 MB instead of 1.4 MB) looks the same and arrives
// quickly on a slow connection. Made with scripts/shrink_hdr.py from assets-source/hdri.
export const CLASSROOM_HDRI = "/hdri/venice_sunset_256.v2.hdr";
export const teacherPhoto = (teacher) => `/images/${teacher}.${PHOTO_VERSION}.jpg`;

const EXTRAS = [
  "Teacher_female", "animations_female",
  "Teacher_male", "animations_male",
  "Teacher_rpm", "animations_rpm",
  "classroom_alternative",
];

// The files the classroom needs first. Fetched the moment the classroom page's code arrives,
// in parallel with setting up the 3D canvas.
export const preloadFirstScene = (classroom = "default", teacher = "female") => {
  [`classroom_${classroom}`, `Teacher_${teacher}`, `animations_${teacher}`].forEach((name) =>
    useGLTF.preload(modelUrl(name))
  );
};

// Called once the first scene is on screen: fetches the other teachers and classroom in the
// background, so switching is instant later and they never compete with the first load.
export const preloadClassroomExtras = (delayMs = 1500) => {
  const id = setTimeout(() => {
    if (navigator.connection?.saveData) return;
    EXTRAS.forEach((name) => useGLTF.preload(modelUrl(name)));
  }, delayMs);
  return () => clearTimeout(id);
};
