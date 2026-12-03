"use client";

import { useAITeacher } from "../hooks/useAITeacher";

import {

  CameraControls,
  Environment,
  Float,
  Gltf,
  Html,

} from "@react-three/drei";

import { Canvas } from "@react-three/fiber";

import { Leva, button, useControls } from "leva";

import { Component, Suspense, useEffect, useRef, useState } from "react";

import { degToRad } from "three/src/math/MathUtils";

import { BoardSettings } from "./BoardSettings";

import { MessagesList } from "./MessagesList";

import { Teacher } from "./Teacher";

import { TypingBox } from "./TypingBox";
import { VoiceSettings } from "./VoiceSettings";

import { ClassroomLoader } from "./ClassroomLoader";

import { CLASSROOM_HDRI, modelUrl, preloadClassroomExtras, preloadFirstScene } from "../assets3d";

// This file is only downloaded on classroom pages, so start fetching the first scene right away.
preloadFirstScene();



const itemPlacement = {

  default: {

    classroom: {

      position: [0.2, -1.7, -2],

    },

    teacher: {

      position: [-1, -1.7, -3],

    },

    board: {

      position: [0.45, 0.382, -6],

    },

  },

  alternative: {

    classroom: {

      position: [0.3, -1.7, -1.5],

      rotation: [0, degToRad(-90), 0],

      scale: 0.4,

    },

    teacher: { position: [-1, -1.7, -3] },

    board: { position: [1.4, 0.84, -8] },

  },

};



// Tells the page when the 3D scene is really on screen (it mounts only after every model is loaded).
const SceneReady = ({ onReady }) => {
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
};

// The sky lighting file is extra polish. If it is slow or fails to load, the classroom still
// shows with the normal lights instead of staying blank.
class OptionalInScene extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : <Suspense fallback={null}>{this.props.children}</Suspense>;
  }
}

// Stand-in lights, used until the sky lighting file has arrived (and for good if it never does).
// Without them the classroom and teacher look dark and reddish on a slow connection.
const StandInLights = () => (
  <>
    <hemisphereLight args={["#fff6e8", "#c98f6b", 1.5]} />
    <directionalLight position={[2, 4, 3]} intensity={1.6} color="#fff1dd" />
    <directionalLight position={[-3, 2, 2]} intensity={0.6} color="#ffe2c4" />
  </>
);

export const Experience = ({ showTypingBox = true }) => {

  const teacher = useAITeacher((state) => state.teacher);

  const classroom = useAITeacher((state) => state.classroom);

  const [sceneReady, setSceneReady] = useState(false);
  const [skyLightReady, setSkyLightReady] = useState(false);

  // Only this page downloads 3D files. The other teachers and classroom are fetched quietly
  // after the first scene is on screen, so switching is instant later.
  useEffect(() => (sceneReady ? preloadClassroomExtras() : undefined), [sceneReady]);



  return (
    <>
      <div className="z-10 md:justify-center fixed bottom-4 left-4 right-4 flex gap-3 flex-wrap justify-stretch">

        {showTypingBox && <TypingBox />}
      </div>
      <VoiceSettings />
      <Leva hidden />
      <ClassroomLoader ready={sceneReady} />
      <Canvas
        camera={{
          position: [0, 0, 0.0001],

        }}

      >

        <CameraManager />



        <Suspense>

          <Float speed={0.5} floatIntensity={0.2} rotationIntensity={0.1}>

            <Html

              transform

              {...itemPlacement[classroom].board}

              distanceFactor={1}

            >

              <MessagesList />

              <BoardSettings />

            </Html>

            <SceneReady onReady={() => setSceneReady(true)} />

            <OptionalInScene>
              <Environment files={CLASSROOM_HDRI} />
              {/* Mounts only once the lighting file above has loaded. */}
              <SceneReady onReady={() => setSkyLightReady(true)} />
            </OptionalInScene>
            {!skyLightReady && <StandInLights />}

            <ambientLight intensity={0.8} color="pink" />



            <Gltf

              src={modelUrl(`classroom_${classroom}`)}

              {...itemPlacement[classroom].classroom}

            />

            <Teacher

              teacher={teacher}

              key={teacher}

              {...itemPlacement[classroom].teacher}

              scale={1.5}

              rotation-y={degToRad(20)}

            />

          </Float>

        </Suspense>

      </Canvas>

    </>

  );

};



const CAMERA_POSITIONS = {

  default: [0, 6.123233995736766e-21, 0.0001],

  loading: [

    0.00002621880610890309, 0.00000515037441056466, 0.00009636414192870058,

  ],

  speaking: [0, -1.6481333940859815e-7, 0.00009999846226827279],

};



const CAMERA_ZOOMS = {

  default: 1,

  loading: 1.3,

  speaking: 2.1204819420055387,

};



const CameraManager = () => {

  const controls = useRef();

  const loading = useAITeacher((state) => state.loading);

  const currentMessage = useAITeacher((state) => state.currentMessage);



  useEffect(() => {

    if (loading) {

      controls.current?.setPosition(...CAMERA_POSITIONS.loading, true);

      controls.current?.zoomTo(CAMERA_ZOOMS.loading, true);

    } else if (currentMessage) {

      controls.current?.setPosition(...CAMERA_POSITIONS.speaking, true);

      controls.current?.zoomTo(CAMERA_ZOOMS.speaking, true);

    }

  }, [loading]);



  useControls("Helper", {

    getCameraPosition: button(() => {

      const position = controls.current.getPosition();

      const zoom = controls.current.camera.zoom;

      console.log([...position], zoom);

    }),

  });



  return (

    <CameraControls

      ref={controls}

      minZoom={1}

      maxZoom={3}

      polarRotateSpeed={-0.3} // REVERSE FOR NATURAL EFFECT

      azimuthRotateSpeed={-0.3} // REVERSE FOR NATURAL EFFECT

      mouseButtons={{

        left: 1, //ACTION.ROTATE

        wheel: 16, //ACTION.ZOOM

      }}

      touches={{

        one: 32, //ACTION.TOUCH_ROTATE

        two: 512, //ACTION.TOUCH_ZOOM

      }}

    />

  );

};
