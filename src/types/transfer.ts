export interface FileMetadata {
  id: string;
  name: string;
  size: number;
  type: string;
  totalChunks: number;
}

export interface FileChunk {
  fileId: string;
  chunkIndex: number;
  data: ArrayBuffer;
}

export type TransferState = {
  progress: number; // 0-100
  speed?: number; // bytes per second
  status: 'idle' | 'preparing' | 'transferring' | 'completed' | 'error';
  fileName?: string;
  fileSize?: number;
};

// Protocol messages
export type ProtocolMessage = 
  | { type: 'FILE_META'; payload: FileMetadata }
  | { type: 'FILE_CHUNK'; payload: FileChunk }
  | { type: 'FILE_RECEIVED'; payload: { fileId: string } };

export const CHUNK_SIZE = 16 * 1024; // 16KB chunks for safe WebRTC transmission
