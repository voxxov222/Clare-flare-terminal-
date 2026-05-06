/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import { useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { NetworkScene } from './components/NetworkScene';
import { useNetworkStore } from './store/networkStore';
import { UI } from './components/UI';

export default function App() {
  const { connect, visualSettings } = useNetworkStore();

  useEffect(() => {
    connect();
  }, [connect]);

  return (
    <div className="w-screen h-screen bg-black overflow-hidden relative">
      <Canvas
        shadows
        camera={{ position: [0, 0, 50], fov: 60 }}
        gl={{ antialias: false }}
      >
        <color attach="background" args={['#050505']} />
        <NetworkScene />
        <EffectComposer>
          <Bloom
            luminanceThreshold={1.0}
            mipmapBlur
            intensity={visualSettings.bloomIntensity}
          />
        </EffectComposer>
      </Canvas>
      <UI />
    </div>
  );
}
