import { useState, useEffect, useCallback, useRef } from 'react';
import Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import { CHUNK_SIZE } from '../types/transfer';
import type { FileMetadata, ProtocolMessage, TransferState } from '../types/transfer';

// Helper to generate a short 6-char random ID
const generateShortId = () => {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
};

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error';

export const usePeerConnection = () => {
  const [peerId, setPeerId] = useState<string>('');
  const [peer, setPeer] = useState<Peer | null>(null);
  const [connection, setConnection] = useState<DataConnection | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [logs, setLogs] = useState<string[]>([]);
  
  // Use ReturnType<typeof setTimeout> for cross-environment compatibility
  const connectionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const addLog = (message: string) => {
    console.log(message);
    setLogs(prev => [...prev, `${new Date().toLocaleTimeString()} - ${message}`]);
  };
  
  // File Transfer State
  const [transferState, setTransferState] = useState<TransferState>({
    progress: 0,
    status: 'idle'
  });

  // Receiving State
  const incomingFileMeta = useRef<FileMetadata | null>(null);
  const receivedChunks = useRef<Map<number, ArrayBuffer>>(new Map());
  const receivedChunksCount = useRef(0);

  // Sending State
  const sendingFile = useRef<File | null>(null);

  // --- Helper Functions (defined before usage to avoid ReferenceErrors) ---

  const resetTransferState = () => {
    setTransferState({ progress: 0, status: 'idle' });
    incomingFileMeta.current = null;
    receivedChunks.current.clear();
    receivedChunksCount.current = 0;
    sendingFile.current = null;
  };

  const assembleFile = () => {
    if (!incomingFileMeta.current) return;
    
    const chunks: ArrayBuffer[] = [];
    for (let i = 0; i < incomingFileMeta.current.totalChunks; i++) {
        chunks.push(receivedChunks.current.get(i)!);
    }
    
    const blob = new Blob(chunks, { type: incomingFileMeta.current.type });
    const url = URL.createObjectURL(blob);
    
    // Auto download
    const a = document.createElement('a');
    a.href = url;
    a.download = incomingFileMeta.current.name;
    a.click();
    
    URL.revokeObjectURL(url);
    addLog(`File downloaded: ${incomingFileMeta.current.name}`);
    
    setTransferState(prev => ({ ...prev, status: 'completed', progress: 100 }));
    setTimeout(resetTransferState, 3000);
  };

  const handleIncomingData = (data: any) => {
    // Check if data is a protocol message
    if (data && typeof data === 'object' && 'type' in data) {
      const msg = data as ProtocolMessage;
      
      if (msg.type === 'FILE_META') {
        const meta = msg.payload as FileMetadata;
        addLog(`Receiving file: ${meta.name} (${(meta.size/1024/1024).toFixed(2)} MB)`);
        incomingFileMeta.current = meta;
        setTransferState({
          status: 'transferring',
          progress: 0,
          fileName: meta.name,
          fileSize: meta.size
        });
      } else if (msg.type === 'FILE_CHUNK') {
        const { chunkIndex, data: chunkData } = msg.payload as any;
        
        if (!incomingFileMeta.current) return;
        
        receivedChunks.current.set(chunkIndex, chunkData);
        receivedChunksCount.current++;
        
        const totalChunks = incomingFileMeta.current.totalChunks;
        const progress = Math.round((receivedChunksCount.current / totalChunks) * 100);
        
        setTransferState(prev => ({ ...prev, progress }));

        if (receivedChunksCount.current === totalChunks) {
            addLog('File transfer completed. Assembling...');
            assembleFile();
        }
      }
    }
  };

  // --- Connection Handler ---

  const handleConnection = useCallback((conn: DataConnection) => {
    setConnectionStatus('connecting');
    addLog(`Connecting to ${conn.peer}...`);

    conn.on('open', () => {
      addLog(`Connection established with ${conn.peer}`);
      setConnection(conn);
      setConnectionStatus('connected');
      if (connectionTimeoutRef.current) {
        clearTimeout(connectionTimeoutRef.current);
        connectionTimeoutRef.current = null;
      }
    });

    // Set a timeout for the connection attempt
    if (connectionTimeoutRef.current) clearTimeout(connectionTimeoutRef.current);
    connectionTimeoutRef.current = setTimeout(() => {
        if (conn.open) return;
        const msg = 'Connection timed out. Firewalls might be blocking P2P, or SSL cert for port 9000 not accepted.';
        addLog(`Error: ${msg}`);
        setError(msg);
        setConnectionStatus('error');
        conn.close();
    }, 15000);


    conn.on('data', (data) => {
      // Don't log every chunk to avoid spam
      handleIncomingData(data);
    });

    conn.on('close', () => {
      addLog('Connection closed');
      setConnection(null);
      setConnectionStatus('idle');
      resetTransferState();
    });

    conn.on('error', (err) => {
      console.error('Connection error:', err);
      addLog(`Connection Error: ${err.message}`);
      setConnectionStatus('error');
      setError(err.message);
      resetTransferState();
    });
  }, []);

  // --- Initialization Effect ---

  useEffect(() => {
    const id = generateShortId();
    addLog(`Initializing PeerJS with ID: ${id}`);
    
    let peerInstance: Peer | null = null;

    // Add a small delay to avoid race conditions in Strict Mode
    const initTimer = setTimeout(() => {
      const newPeer = new Peer(id, {
        host: window.location.hostname,
        port: 9000,
        path: '/peerjs',
        secure: true,
        debug: 3, // Detailed logs
      });
      peerInstance = newPeer;

      newPeer.on('open', (id) => {
        setPeerId(id);
        addLog(`Peer connection opened. My ID: ${id}`);
        setPeer(newPeer);
      });

      newPeer.on('connection', (conn) => {
        addLog(`Incoming connection from: ${conn.peer}`);
        handleConnection(conn);
      });

      newPeer.on('error', (err) => {
        console.error('Peer error:', err);
        
        let errorMsg = err.message;
        if (err.type === 'network' || err.message.includes('Lost connection')) {
             errorMsg = 'Connection lost. You MUST accept the SSL certificate (click the link above).';
        }
        
        addLog(`Peer Error: ${err.type} - ${errorMsg}`);
        setError(errorMsg);
        setConnectionStatus('error');
      });
      
      newPeer.on('disconnected', () => {
          addLog('Peer disconnected from server.');
      });

      newPeer.on('close', () => {
          addLog('Peer closed.');
          setPeer(null);
      });

      setPeer(newPeer);

      // Check if connection is established after 5 seconds
      setTimeout(() => {
          if (!newPeer.open && !newPeer.destroyed) {
              const msg = 'Connection to server timed out. Please accept the SSL certificate.';
              addLog(`Error: ${msg}`);
              setError(msg);
              setConnectionStatus('error');
          }
      }, 5000);

    }, 500); // Increased delay slightly to 500ms

    return () => {
      clearTimeout(initTimer);
      if (peerInstance) {
        peerInstance.destroy();
      }
      setPeer(null);
    };
  }, []);

  // --- Action Functions ---

  const connectToPeer = useCallback((remoteId: string) => {
    if (!peer || !remoteId) return;
    addLog(`Initiating connection to ${remoteId}...`);
    const conn = peer.connect(remoteId);
    handleConnection(conn);
  }, [peer, handleConnection]);

  const sendFile = useCallback(async (file: File) => {
    if (!connection || connectionStatus !== 'connected') {
      console.warn('No active connection to send file');
      addLog('Error: No active connection to send file');
      return;
    }

    addLog(`Sending file: ${file.name}`);
    sendingFile.current = file;
    const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
    const fileId = Math.random().toString(36).substring(7);

    // 1. Send Metadata
    const meta: FileMetadata = {
      id: fileId,
      name: file.name,
      size: file.size,
      type: file.type,
      totalChunks
    };

    connection.send({ type: 'FILE_META', payload: meta });
    setTransferState({
      status: 'transferring',
      progress: 0,
      fileName: file.name,
      fileSize: file.size
    });

    // 2. Read and Send Chunks
    let offset = 0;
    let chunkIndex = 0;

    const reader = new FileReader();

    const readNextChunk = () => {
      const slice = file.slice(offset, offset + CHUNK_SIZE);
      reader.readAsArrayBuffer(slice);
    };

    reader.onload = (e) => {
      if (e.target?.result && connectionStatus === 'connected') {
        const arrayBuffer = e.target.result as ArrayBuffer;
        
        connection.send({
          type: 'FILE_CHUNK',
          payload: {
            fileId,
            chunkIndex,
            data: arrayBuffer
          }
        });

        offset += CHUNK_SIZE;
        chunkIndex++;
        
        // Update Progress
        const progress = Math.round((chunkIndex / totalChunks) * 100);
        setTransferState(prev => ({ ...prev, progress }));

        if (offset < file.size) {
          setTimeout(readNextChunk, 0); 
        } else {
          addLog('File sent successfully.');
          setTransferState(prev => ({ ...prev, status: 'completed', progress: 100 }));
          setTimeout(resetTransferState, 3000);
        }
      }
    };

    readNextChunk();

  }, [connection, connectionStatus]);

  // Effect to handle auto-connection from URL if peer is ready
  useEffect(() => {
    if (peerId && !connection && connectionStatus === 'idle') {
      const params = new URLSearchParams(window.location.search);
      const remotePeerId = params.get('peer');
      if (remotePeerId && remotePeerId !== peerId) {
        connectToPeer(remotePeerId);
      }
    }
  }, [peerId, connection, connectionStatus, connectToPeer]);

  return {
    peerId,
    connectionStatus,
    error,
    transferState,
    connectToPeer,
    sendFile,
    logs
  };
};
