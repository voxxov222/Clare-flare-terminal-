/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

export type NodeType = 'validator' | 'oracle' | 'client';
export type NodeStatus = 'active' | 'syncing' | 'offline';

export interface NetworkNode {
  id: string;
  x: number;
  y: number;
  z: number;
  type: NodeType;
  status: NodeStatus;
  label: string;
}

export interface NetworkEdge {
  id: string;
  sourceId: string;
  targetId: string;
  active: boolean;
}

export type PacketType = 'price_submission' | 'block_validation' | 'consensus' | 'heartbeat';

export interface DataPacket {
  id: string;
  sourceId: string;
  targetId: string;
  type: PacketType;
  progress: number; // 0 to 1
  speed: number;
}

export interface NetworkState {
  nodes: Record<string, NetworkNode>;
  edges: Record<string, NetworkEdge>;
  packets: Record<string, DataPacket>;
  epoch: number;
  time: number;
  realTimeData?: {
    blockNumber?: number;
    blockHash?: string;
  };
}

