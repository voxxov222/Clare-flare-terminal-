/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import { useEffect, useRef, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useNetworkStore, globalNetworkState } from '../store/networkStore';
import * as THREE from 'three';
import { Sphere, Line, OrbitControls, Stars, Html } from '@react-three/drei';
import { DataPacket } from '../shared/types';

function NodeRenderer({ id }: { id: string }) {
  const nodeRef = useRef<THREE.Mesh>(null);
  const setSelectedNodeId = useNetworkStore(s => s.setSelectedNodeId);
  const selectedNodeId = useNetworkStore(s => s.selectedNodeId);
  const visualSettings = useNetworkStore(s => s.visualSettings);

  useFrame(() => {
    if (!nodeRef.current) return;
    const ns = globalNetworkState.current;
    if (!ns || !ns.nodes[id]) return;

    const node = ns.nodes[id];
    nodeRef.current.position.set(node.x, node.y, node.z);
    
    // Add some passive floating
    nodeRef.current.position.z += Math.sin(Date.now() / 1000 + node.x) * 0.02;
  });

  const nodeColor = useMemo(() => {
    const ns = globalNetworkState.current;
    if (!ns || !ns.nodes[id]) return '#ffffff';
    return ns.nodes[id].type === 'validator' ? '#3b82f6' : '#ec4899';
  }, [id]);

  const baseRadius = useMemo(() => {
     const ns = globalNetworkState.current;
     if (!ns || !ns.nodes[id]) return 1;
     return ns.nodes[id].type === 'validator' ? 1.5 : 0.8;
  }, [id]);

  const isSelected = selectedNodeId === id;
  const nodeInfo = globalNetworkState.current?.nodes[id];

  return (
    <Sphere 
      ref={nodeRef} 
      args={[baseRadius * (isSelected ? 1.5 : 1), 32, 32]}
      onClick={(e) => {
        e.stopPropagation();
        setSelectedNodeId(id);
      }}
      onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = 'auto'; }}
    >
      <meshStandardMaterial
        color={isSelected ? '#ffffff' : nodeColor}
        emissive={isSelected ? '#ffffff' : nodeColor}
        emissiveIntensity={isSelected ? 1.5 : 0.8}
        roughness={0.2}
        metalness={0.8}
        toneMapped={false}
      />
      {visualSettings.showLabels && nodeInfo && (
        <Html center position={[0, baseRadius * 2, 0]}>
          <div className="bg-black/60 backdrop-blur-md px-2 py-1 rounded border border-white/10 text-white/80 text-[10px] whitespace-nowrap pointer-events-none">
            {nodeInfo.label}
          </div>
        </Html>
      )}
    </Sphere>
  );
}

function EdgesRenderer() {
  const edgesDataRef = useRef<any[]>([]);

  useFrame(() => {
    const ns = globalNetworkState.current;
    if (!ns) return;
    
    const lines: any[] = [];
    Object.values(ns.edges).forEach(edge => {
      const source = ns.nodes[edge.sourceId];
      const target = ns.nodes[edge.targetId];
      if (source && target) {
        lines.push({
          start: new THREE.Vector3(source.x, source.y, source.z),
          end: new THREE.Vector3(target.x, target.y, target.z),
        });
      }
    });

    edgesDataRef.current = lines;
  });

  // Due to declarative nature of Line in drei, we'll brute force render them or use instances.
  // Since node count is relatively small, mapping works for now.
  // But doing it dynamically without causing re-renders is tricky with Line.
  // We'll let React handle it by forcing an update interval if necessary, or just rely on the static topology.
  // The topology is mostly static in our simulation right now.

  const ns = useNetworkStore(s => s.networkState);
  
  if (!ns) return null;

  return (
    <group>
      {Object.values(ns.edges).map(edge => {
        const source = ns.nodes[edge.sourceId];
        const target = ns.nodes[edge.targetId];
        if(!source || !target) return null;
        return (
           <line key={edge.id}>
             <bufferGeometry>
                 <bufferAttribute 
                     attach="attributes-position"
                     count={2}
                     array={new Float32Array([
                         source.x, source.y, source.z,
                         target.x, target.y, target.z
                     ])}
                     itemSize={3}
                 />
             </bufferGeometry>
             <lineBasicMaterial color="#1e3a8a" transparent opacity={0.3} />
           </line>
        )
      })}
    </group>
  );
}

function PacketsRenderer() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const flashMeshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colorObj = useMemo(() => new THREE.Color(), []);
  const prevPacketsRef = useRef<Record<string, DataPacket>>({});
  
  // Track active flashes. { id, x, y, z, color, age, maxAge }
  const flashesRef = useRef<{id: string, x: number, y: number, z: number, color: string, age: number, maxAge: number}[]>([]);

  useFrame((state, delta) => {
    if (!meshRef.current || !flashMeshRef.current) return;
    const ns = globalNetworkState.current;
    if (!ns) return;

    // Detect deleted packets (arrivals)
    for (const pId in prevPacketsRef.current) {
      if (!ns.packets[pId]) {
        // Packet arrived! Trigger flash
        const packet = prevPacketsRef.current[pId];
        const targetNode = ns.nodes[packet.targetId];
        if (targetNode) {
          let pColor = '#ffffff';
          if (packet.type === 'price_submission') pColor = '#f59e0b';
          else if (packet.type === 'block_validation') pColor = '#10b981';
          else if (packet.type === 'consensus') pColor = '#ec4899';
          else if (packet.type === 'heartbeat') pColor = '#6b7280';

          flashesRef.current.push({
            id: packet.id,
            x: targetNode.x,
            y: targetNode.y,
            z: targetNode.z,
            color: pColor,
            age: 0,
            maxAge: 0.5 // half a second flash
          });
        }
      }
    }

    prevPacketsRef.current = { ...ns.packets };

    // Update ongoing packets
    let i = 0;
    for (const packetId in ns.packets) {
      const packet = ns.packets[packetId];
      const source = ns.nodes[packet.sourceId];
      const target = ns.nodes[packet.targetId];
      
      if (!source || !target) continue;

      const currentX = source.x + (target.x - source.x) * packet.progress;
      const currentY = source.y + (target.y - source.y) * packet.progress;
      const currentZ = source.z + (target.z - source.z) * packet.progress;

      dummy.position.set(currentX, currentY, currentZ);
      dummy.scale.setScalar(packet.type === 'heartbeat' ? 0.5 : 1);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);

      let pColor = '#ffffff';
      if (packet.type === 'price_submission') pColor = '#f59e0b';
      else if (packet.type === 'block_validation') pColor = '#10b981';
      else if (packet.type === 'consensus') pColor = '#ec4899';
      else if (packet.type === 'heartbeat') pColor = '#6b7280';

      colorObj.set(pColor);
      meshRef.current.setColorAt(i, colorObj);
      i++;
    }
    meshRef.current.count = i;
    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) {
      meshRef.current.instanceColor.needsUpdate = true;
    }

    // Update flashes
    let fIdx = 0;
    for (let f = flashesRef.current.length - 1; f >= 0; f--) {
      const flash = flashesRef.current[f];
      flash.age += delta;
      
      if (flash.age >= flash.maxAge) {
        flashesRef.current.splice(f, 1);
        continue;
      }

      const progress = flash.age / flash.maxAge; // 0 to 1
      const scale = 1 + progress * 5; // expands
      
      dummy.position.set(flash.x, flash.y, flash.z);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      flashMeshRef.current.setMatrixAt(fIdx, dummy.matrix);

      colorObj.set(flash.color);
      // We can't do opacity per-instance easily with standard materials without custom shaders.
      // But we can darken the color towards black for an additive blend fade out.
      colorObj.multiplyScalar(1 - progress); 
      flashMeshRef.current.setColorAt(fIdx, colorObj);

      fIdx++;
    }
    flashMeshRef.current.count = fIdx;
    flashMeshRef.current.instanceMatrix.needsUpdate = true;
    if (flashMeshRef.current.instanceColor) {
       flashMeshRef.current.instanceColor.needsUpdate = true;
    }

  });

  return (
    <group>
      <instancedMesh ref={meshRef} args={[null as any, null as any, 2000]} frustumCulled={false}>
        <sphereGeometry args={[0.4, 16, 16]} />
        <meshStandardMaterial
          roughness={0.2}
          metalness={0.8}
          toneMapped={false}
          onBeforeCompile={(shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <emissivemap_fragment>',
              `
              #include <emissivemap_fragment>
              totalEmissiveRadiance += diffuseColor.rgb * 4.0;
              `
            );
          }}
        />
      </instancedMesh>
      <instancedMesh ref={flashMeshRef} args={[null as any, null as any, 500]} frustumCulled={false}>
        <icosahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial
          roughness={0.2}
          metalness={0.8}
          toneMapped={false}
          transparent
          opacity={0.8}
          onBeforeCompile={(shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <emissivemap_fragment>',
              `
              #include <emissivemap_fragment>
              totalEmissiveRadiance += diffuseColor.rgb * 6.0;
              `
            );
          }}
        />
      </instancedMesh>
    </group>
  );
}

export function NetworkScene() {
  const { networkState, setSelectedNodeId, visualSettings } = useNetworkStore();
  const { camera } = useThree();

  useEffect(() => {
    // Initial camera position
    camera.position.set(0, -60, 40);
    camera.lookAt(0, 0, 0);
  }, [camera]);

  if (!networkState) return null;

  return (
    <group onPointerMissed={() => setSelectedNodeId(null)}>
      <ambientLight intensity={0.2} />
      <directionalLight position={[10, 20, 30]} intensity={1.5} />
      
      <Stars radius={100} depth={50} count={visualSettings.particleCount} factor={4} saturation={0} fade speed={1} />
      
      <OrbitControls
        enablePan={true}
        enableZoom={true}
        enableRotate={true}
        autoRotate={true}
        autoRotateSpeed={visualSettings.rotationSpeed}
        enableDamping={true}
        dampingFactor={0.05}
        maxDistance={150}
        minDistance={10}
      />

      {visualSettings.showEdges && <EdgesRenderer />}
      
      {Object.values(networkState.nodes).map((node) => (
        <NodeRenderer key={node.id} id={node.id} />
      ))}

      <PacketsRenderer />
    </group>
  );
}

