/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import { useNetworkStore } from '../store/networkStore';
import { NetworkNode } from '../shared/types';
import { Activity, Clock, Database, Globe, Network, Minus, X, Move, Server, Cpu, Settings2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

function LogEvent({ type, source, target }: { type: string, source: string, target?: string }) {
  let color = 'text-white';
  if (type === 'price_submission') color = 'text-amber-400';
  if (type === 'block_validation') color = 'text-emerald-400';
  if (type === 'consensus') color = 'text-pink-400';
  if (type === 'heartbeat') color = 'text-gray-400';

  return (
    <div className="flex gap-2 text-xs font-mono border-b border-white/5 py-1">
       <span className={color}>[{type}]</span>
       <span className="text-white/60">{source}</span>
       {target && <span className="text-white/40">-&gt; {target}</span>}
    </div>
  )
}

function DraggableWindow({
  title,
  icon: Icon,
  children,
  defaultPos,
  onClose,
  className = ""
}: {
  title: string;
  icon?: any;
  children: React.ReactNode;
  defaultPos: { x: number, y: number };
  onClose?: () => void;
  className?: string;
}) {
  const [minimized, setMinimized] = useState(false);
  const [closed, setClosed] = useState(false);

  if (closed) return null;

  return (
    <motion.div
      drag
      dragMomentum={false}
      initial={{ x: defaultPos.x, y: defaultPos.y }}
      onPointerDown={(e) => e.stopPropagation()}
      className={`absolute flex flex-col bg-black/60 backdrop-blur-xl rounded-xl border border-white/10 shadow-2xl pointer-events-auto min-w-[280px] z-50 ${className}`}
    >
      <div className="bg-white/5 hover:bg-white/10 transition-colors px-3 py-2 border-b border-white/10 flex items-center justify-between cursor-move rounded-t-xl" style={{ touchAction: 'none' }}>
        <div className="flex items-center gap-2 pointer-events-none">
          {Icon && <Icon size={14} className="text-white/70" />}
          <span className="text-white/80 font-semibold text-xs tracking-wider uppercase">{title}</span>
        </div>
        <div className="flex items-center gap-2 pointer-events-auto" onPointerDown={(e) => e.stopPropagation()}>
          <button onClick={() => setMinimized(m => !m)} className="text-white/50 hover:text-white transition-colors cursor-pointer p-1">
            <Minus size={14} />
          </button>
          {onClose && (
            <button onClick={() => { setClosed(true); onClose(); }} className="text-white/50 hover:text-red-400 transition-colors cursor-pointer p-1">
              <X size={14} />
            </button>
          )}
        </div>
      </div>
      <AnimatePresence>
        {!minimized && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            style={{ overflow: 'hidden' }}
            className="flex flex-col flex-1"
            onPointerDown={(e) => e.stopPropagation()} // Prevent drag on content
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export function UI() {
  const { networkState, selectedNodeId, setSelectedNodeId, visualSettings, updateVisualSettings } = useNetworkStore();
  const [logs, setLogs] = useState<{id: string; type: string; source: string; target?: string}[]>([]);
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number } | null>(null);
  const [showNodeGuide, setShowNodeGuide] = useState(false);

  useEffect(() => {
    let pressTimer: NodeJS.Timeout;
    let startPos = { x: 0, y: 0 };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('.pointer-events-auto')) return;
      
      startPos = { x: e.clientX, y: e.clientY };
      pressTimer = setTimeout(() => {
        setContextMenu({ x: startPos.x, y: startPos.y });
      }, 600); // 600ms long press
    };

    const handlePointerUp = () => clearTimeout(pressTimer);
    const handlePointerMove = (e: PointerEvent) => {
      if (Math.abs(e.clientX - startPos.x) > 10 || Math.abs(e.clientY - startPos.y) > 10) {
        clearTimeout(pressTimer);
      }
    };
    
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      if (e.target instanceof HTMLElement && e.target.closest('.pointer-events-auto')) return;
      setContextMenu({ x: e.clientX, y: e.clientY });
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('contextmenu', handleContextMenu);
    
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('contextmenu', handleContextMenu);
      clearTimeout(pressTimer);
    };
  }, []);

  useEffect(() => {
    if (!networkState) return;
    const newLogs: {id: string; type: string; source: string; target?: string}[] = [];
    Object.values(networkState.packets).forEach(packet => {
      newLogs.push({
         id: packet.id,
         type: packet.type,
         source: networkState.nodes[packet.sourceId]?.label || packet.sourceId,
         target: networkState.nodes[packet.targetId]?.label || packet.targetId,
      });
    });

    if (newLogs.length > 0) {
       setLogs(prev => {
          const combined = [...newLogs, ...prev];
          const unique = Array.from(new Map(combined.map(item => [item.id, item])).values());
          return unique.slice(0, 15);
       });
    }
  }, [networkState?.time]);

  if (!networkState) return null;

  const validators = Object.values(networkState.nodes).filter(n => n.type === 'validator');
  const oracles = Object.values(networkState.nodes).filter(n => n.type === 'oracle');
  const selectedNode = selectedNodeId ? networkState.nodes[selectedNodeId] : null;

  return (
    <div className="absolute inset-0 pointer-events-none font-sans text-sm overflow-hidden">
      
      {/* Top Bar - Static */}
      <div className="absolute top-4 left-4 right-4 flex justify-between items-start pointer-events-auto z-40">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <Globe className="text-blue-500" />
            FLARE NETWORK <span className="text-white/50 font-normal">SIMULATION</span>
          </h1>
          <div className="flex gap-4 mt-2 mb-2">
            {networkState.realTimeData && (
              <div className="bg-emerald-500/20 backdrop-blur-md rounded-lg px-4 py-2 border border-emerald-500/30 flex flex-col">
                <span className="text-emerald-400 text-[10px] uppercase font-bold tracking-wider relative flex items-center gap-1">
                   <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                   Live Block
                </span>
                <span className="text-emerald-400 font-mono text-lg">{networkState.realTimeData.blockNumber}</span>
             </div>
            )}
            
             <div className="bg-black/50 backdrop-blur-md rounded-lg px-4 py-2 border border-white/10 flex flex-col">
                <span className="text-white/50 text-[10px] uppercase font-bold tracking-wider relative flex items-center gap-1">
                   <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                   Validators
                </span>
                <span className="text-white font-mono text-lg">{validators.length}</span>
             </div>
             <div className="bg-black/50 backdrop-blur-md rounded-lg px-4 py-2 border border-white/10 flex flex-col">
                <span className="text-white/50 text-[10px] uppercase font-bold tracking-wider relative flex items-center gap-1">
                   <div className="w-2 h-2 rounded-full bg-pink-500 animate-pulse" />
                   Data Oracles
                </span>
                <span className="text-white font-mono text-lg">{oracles.length}</span>
             </div>
             <div className="bg-black/50 backdrop-blur-md rounded-lg px-4 py-2 border border-white/10 flex flex-col">
                <span className="text-emerald-400/80 text-[10px] uppercase font-bold tracking-wider relative flex items-center gap-1">
                   <Clock size={12} />
                   Epoch
                </span>
                <span className="text-emerald-400 font-mono text-lg">#{networkState.epoch}</span>
             </div>
          </div>
        </div>
      </div>

      {/* Windows mapping relative to window size may be tricky with framer-motion if window resizes, but absolute defaults are fine */}
      
      <DraggableWindow 
        title="Live Network Feed" 
        icon={Activity} 
        defaultPos={{ x: window.innerWidth - 300, y: 20 }}
      >
        <div className="h-64 overflow-y-auto p-4 flex flex-col justify-end custom-scrollbar">
           {logs.slice().reverse().map(log => (
              <LogEvent key={log.id} type={log.type} source={log.source} target={log.target} />
           ))}
        </div>
      </DraggableWindow>

      <DraggableWindow 
        title="Data Topology" 
        icon={Network} 
        defaultPos={{ x: window.innerWidth - 300, y: 340 }}
      >
        <div className="p-4 flex flex-col gap-2 bg-black/40">
            <div className="flex items-center gap-2 text-xs">
              <div className="w-2 h-2 bg-blue-500 rounded-full" />
              <span className="text-white/80 text-xs">Validator Node</span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <div className="w-2 h-2 bg-pink-500 rounded-full" />
              <span className="text-white/80 text-xs">FTSO Oracle</span>
            </div>
            <div className="flex items-center gap-2 mt-2">
              <div className="w-3 h-[2px] bg-amber-400 rounded-full" />
              <span className="text-white/60 text-[10px] font-mono">Price Submission</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-[2px] bg-pink-400 rounded-full" />
              <span className="text-white/60 text-[10px] font-mono">Consensus Event</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-[2px] bg-emerald-400 rounded-full" />
              <span className="text-white/60 text-[10px] font-mono">Block Validation</span>
            </div>
        </div>
      </DraggableWindow>

      {/* Node Details Panel */}
      <AnimatePresence>
        {selectedNode && (
          <DraggableWindow
            key="node-details"
            title="Node Details"
            icon={selectedNode.type === 'validator' ? Server : Cpu}
            defaultPos={{ x: 20, y: 160 }}
            onClose={() => setSelectedNodeId(null)}
          >
            <div className="p-4 flex flex-col gap-4">
              <div className="flex flex-col">
                <span className="text-white/40 text-[10px] uppercase font-bold tracking-wider">ID</span>
                <span className="text-white font-mono text-sm">{selectedNode.id}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-white/40 text-[10px] uppercase font-bold tracking-wider">Label</span>
                <span className="text-white font-medium text-sm">{selectedNode.label}</span>
              </div>
              <div className="flex justify-between">
                <div className="flex flex-col">
                  <span className="text-white/40 text-[10px] uppercase font-bold tracking-wider">Type</span>
                  <div className="flex items-center gap-1 mt-1">
                     <div className={`w-2 h-2 rounded-full ${selectedNode.type === 'validator' ? 'bg-blue-500' : 'bg-pink-500'}`} />
                     <span className="text-white/80 capitalize text-sm">{selectedNode.type}</span>
                  </div>
                </div>
                <div className="flex flex-col ml-4">
                  <span className="text-white/40 text-[10px] uppercase font-bold tracking-wider">Status</span>
                  <div className="flex items-center gap-1 mt-1">
                     <div className={`w-2 h-2 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.8)] ${selectedNode.status === 'active' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                     <span className="text-white/80 capitalize text-sm">{selectedNode.status}</span>
                  </div>
                </div>
              </div>

              {/* Streaming data simulation */}
              <div className="mt-2 pt-3 border-t border-white/10 flex flex-col gap-1">
                 <span className="text-white/40 text-[10px] uppercase font-bold tracking-wider mb-1">Live Metrics</span>
                 <div className="flex justify-between text-xs font-mono">
                    <span className="text-white/60">Uptime</span>
                    <span className="text-emerald-400">99.98%</span>
                 </div>
                 <div className="flex justify-between text-xs font-mono">
                    <span className="text-white/60">Load</span>
                    <span className="text-amber-400">{(Math.random() * 40 + 20).toFixed(1)}%</span>
                 </div>
                 {selectedNode.type === 'oracle' && (
                    <div className="flex justify-between text-xs font-mono mt-1">
                       <span className="text-white/60">Recent Feed</span>
                       <span className="text-blue-400">BTC/USD, ETH/USD</span>
                    </div>
                 )}
              </div>
            </div>
          </DraggableWindow>
        )}
      </AnimatePresence>

      {/* Developer Tools window */}
      <DraggableWindow
         title="Dev Tools / AI Kit"
         icon={Settings2}
         defaultPos={{ x: 20, y: window.innerHeight - 340 }}
      >
         <div className="p-4 flex flex-col gap-4 text-xs font-mono w-64 bg-black/40">
            <div className="border-b border-white/10 pb-2 mb-2">
               <span className="text-white/40 uppercase font-bold tracking-wider">Visual Settings</span>
            </div>
            <div className="flex justify-between items-center">
               <span className="text-white/70">Show Labels</span>
               <input 
                 type="checkbox" 
                 checked={visualSettings.showLabels} 
                 onChange={(e) => updateVisualSettings({ showLabels: e.target.checked })} 
               />
            </div>
            <div className="flex justify-between items-center">
               <span className="text-white/70">Show Edges</span>
               <input 
                 type="checkbox" 
                 checked={visualSettings.showEdges} 
                 onChange={(e) => updateVisualSettings({ showEdges: e.target.checked })} 
               />
            </div>
            <div className="flex flex-col gap-1">
               <div className="flex justify-between items-center text-white/70">
                 <span>Bloom Intensity</span>
                 <span>{visualSettings.bloomIntensity.toFixed(1)}</span>
               </div>
               <input 
                 type="range" min="0" max="3" step="0.1" 
                 value={visualSettings.bloomIntensity} 
                 onChange={(e) => updateVisualSettings({ bloomIntensity: parseFloat(e.target.value) })} 
                 className="w-full accent-blue-500"
               />
            </div>
            <div className="flex flex-col gap-1">
               <div className="flex justify-between items-center text-white/70">
                 <span>Rotation Speed</span>
                 <span>{visualSettings.rotationSpeed.toFixed(1)}</span>
               </div>
               <input 
                 type="range" min="0" max="2" step="0.1" 
                 value={visualSettings.rotationSpeed} 
                 onChange={(e) => updateVisualSettings({ rotationSpeed: parseFloat(e.target.value) })} 
                 className="w-full accent-blue-500"
               />
            </div>

            <div className="border-b border-white/10 pb-2 mb-2 mt-2">
               <span className="text-white/40 uppercase font-bold tracking-wider">Flare AI Kit</span>
            </div>
            <button 
              className="bg-white/5 hover:bg-white/10 border border-white/10 rounded px-2 py-1 text-white/80 transition-colors flex justify-between items-center"
              onClick={() => window.open("https://github.com/flare-foundation/flare-ai-kit", "_blank")}
            >
              <span>GitHub Repo</span>
              <Globe size={12} />
            </button>
         </div>
      </DraggableWindow>

      {/* Node Setup Guide Window */}
      <AnimatePresence>
        {showNodeGuide && (
          <DraggableWindow
            key="node-guide"
            title="Deploy Node from Source"
            icon={Server}
            defaultPos={{ x: window.innerWidth / 2 - 250, y: 100 }}
            onClose={() => setShowNodeGuide(false)}
            className="w-[500px]"
          >
            <div className="p-4 flex flex-col gap-4 text-white max-h-[60vh] overflow-y-auto custom-scrollbar bg-black/40">
              <div className="prose prose-invert prose-sm max-w-none">
                <p className="text-white/70">
                  This guide will walk you through deploying an RPC node from the <code>go-flare</code> source code. Building from source gives you more control over the build process and access to the very latest code.
                </p>

                <h3 className="text-white font-bold mt-4 mb-2">1. Build the Binary</h3>
                <div className="bg-black/80 border border-white/10 rounded p-3 font-mono text-xs text-blue-300">
                  <span className="text-white/50"># Find latest tag from: github.com/flare-foundation/go-flare/releases</span><br/>
                  LATEST_TAG="v1.12.0"<br/>
                  git clone --branch $LATEST_TAG https://github.com/flare-foundation/go-flare.git<br/>
                  cd go-flare/avalanchego<br/>
                  ./scripts/build.sh
                </div>
                
                <h3 className="text-white font-bold mt-4 mb-2">2. Verify Installation</h3>
                <div className="bg-black/80 border border-white/10 rounded p-3 font-mono text-xs text-emerald-300">
                  go test $(go list ./... | grep -v /tests/) <span className="text-white/50"># avalanchego unit tests</span><br/>
                  cd ../coreth<br/>
                  go test ./... <span className="text-white/50"># coreth unit tests</span>
                </div>

                <h3 className="text-white font-bold mt-4 mb-2">3. Run the Node (Flare Mainnet)</h3>
                <p className="text-white/70 text-xs mb-2">
                  The following command is the simplest way to quickly get your node up and running and synchronize from the bootstrap nodes.
                </p>
                <div className="bg-black/80 border border-white/10 rounded p-3 font-mono text-[10px] text-amber-300 whitespace-pre-wrap break-all leading-relaxed">
                  ./build/avalanchego --network-id=flare \<br/>
                  &nbsp;&nbsp;--http-host= \<br/>
                  &nbsp;&nbsp;--http-allowed-hosts="*" \<br/>
                  &nbsp;&nbsp;--bootstrap-ips="$(curl -m 10 -sX POST --data '&#123;"jsonrpc":"2.0", "id":1, "method":"info.getNodeIP"&#125;' -H 'content-type:application/json;' https://flare-bootstrap.flare.network/ext/info  | jq -r '.result.ip')" \<br/>
                  &nbsp;&nbsp;--bootstrap-ids="$(curl -m 10 -sX POST --data '&#123;"jsonrpc":"2.0", "id":1, "method":"info.getNodeID"&#125;' -H 'content-type:application/json;' https://flare-bootstrap.flare.network/ext/info | jq -r '.result.nodeID')"
                </div>
                
                <div className="mt-4 p-3 bg-blue-500/10 border border-blue-500/20 rounded">
                  <h4 className="text-blue-400 font-bold text-xs uppercase tracking-wider mb-1">Check Health Status</h4>
                  <div className="font-mono text-[10px] text-white/60">
                    curl http://127.0.0.1:9650/ext/health | jq
                  </div>
                </div>
              </div>
            </div>
          </DraggableWindow>
        )}
      </AnimatePresence>

      {/* Context Menu */}
      <AnimatePresence>
        {contextMenu && (
          <>
            <div 
              className="absolute inset-0 z-50 rounded"
              onPointerDown={() => setContextMenu(null)}
              onContextMenu={(e) => { e.preventDefault(); setContextMenu(null); }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="absolute z-50 bg-black/80 backdrop-blur-xl border border-white/20 shadow-2xl rounded-xl py-2 min-w-[200px] pointer-events-auto"
              style={{
                left: Math.min(contextMenu.x, window.innerWidth - 220),
                top: Math.min(contextMenu.y, window.innerHeight - 150)
              }}
            >
              <div className="px-3 pb-2 mb-2 border-b border-white/10">
                <span className="text-white/40 text-[10px] uppercase font-bold tracking-wider">Network Actions</span>
              </div>
              <button 
                className="w-full text-left px-4 py-2 hover:bg-white/10 text-white text-sm transition-colors flex items-center gap-2"
                onClick={() => {
                  window.open("https://app.aigent.run/en/fxrp?ref=flare.builders", "_blank");
                  setContextMenu(null);
                }}
              >
                <div className="w-2 h-2 rounded-full bg-pink-500 animate-pulse" />
                Flare AI Agent
              </button>
              <button 
                className="w-full text-left px-4 py-2 hover:bg-white/10 text-white/80 text-sm transition-colors flex items-center gap-2"
                onClick={() => {
                  setShowNodeGuide(true);
                  setContextMenu(null);
                }}
              >
                <Server size={12} />
                Run Node Setup Guide
              </button>
              <button 
                className="w-full text-left px-4 py-2 hover:bg-white/10 text-white/80 text-sm transition-colors flex items-center gap-2"
                onClick={() => {
                  setContextMenu(null);
                }}
              >
                <Move size={12} />
                Dismiss Menu
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>

    </div>
  );
}
