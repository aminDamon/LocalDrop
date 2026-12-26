import { useState, useRef, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { usePeerConnection } from './hooks/usePeerConnection';

function App() {
  const { 
    peerId, 
    connectionStatus, 
    error, 
    transferState, 
    connectToPeer, 
    sendFile,
    logs
  } = usePeerConnection();
  
  const [remotePeerId, setRemotePeerId] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [localIp, setLocalIp] = useState('');

  const [ipFetchError, setIpFetchError] = useState(false);
  const initialized = useRef(false);

  // Auto-connect from URL param
  useEffect(() => {
    if (initialized.current || !peerId || connectionStatus !== 'idle') return;

    const params = new URLSearchParams(window.location.search);
    const peerToConnect = params.get('peer');

    if (peerToConnect && peerToConnect !== peerId) {
      console.log('Found peer in URL, auto-connecting to:', peerToConnect);
      connectToPeer(peerToConnect);
      setRemotePeerId(peerToConnect);
      initialized.current = true;
      
      // Clear URL param without reload
      const newUrl = window.location.protocol + "//" + window.location.host + window.location.pathname;
      window.history.pushState({path:newUrl},'',newUrl);
    }
  }, [peerId, connectionStatus, connectToPeer]);

  // Fetch local IP from server
  useEffect(() => {
    // Try to fetch from localhost:9000 if on localhost, otherwise relative
    const serverUrl = window.location.hostname === 'localhost' 
      ? 'https://localhost:9000/local-ip' 
      : `https://${window.location.hostname}:9000/local-ip`;

    fetch(serverUrl)
      .then(res => res.json())
      .then(data => {
        console.log('Local IP fetched:', data.ip);
        if (data.ip && data.ip !== 'localhost') {
          setLocalIp(data.ip);
        }
      })
      .catch(err => {
        console.error('Failed to fetch local IP:', err);
        setIpFetchError(true);
      });
  }, []);

  const [showLogs, setShowLogs] = useState(false);
  const logsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (showLogs && logsEndRef.current) {
        logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, showLogs]);

  // Handle Drag & Drop
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFiles(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      handleFiles(e.target.files[0]);
    }
  };

  const handleFiles = (file: File) => {
    if (connectionStatus === 'connected') {
      sendFile(file);
    } else {
      alert("Please connect to a peer first!");
    }
  };

  const [copySuccess, setCopySuccess] = useState(false);

  // Generate connection URL with local IP handling
  const getBaseUrl = () => {
    // If we have a local IP and we are currently on localhost, use the local IP
    if (localIp && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return `https://${localIp}:5173`; 
    }
    return window.location.origin;
  };

  const connectionUrl = `${getBaseUrl()}?peer=${peerId}`; 

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(connectionUrl);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error('Failed to copy!', err);
    }
  };

  // Check if we are on localhost
  const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 flex flex-col items-center justify-center p-4 font-sans text-white">
      
      {isLocalhost && !localIp && !ipFetchError && (
        <div className="absolute top-0 left-0 w-full bg-yellow-500/90 text-black p-2 text-center text-sm font-bold z-50">
          ⚠️ Detecting local IP...
        </div>
      )}
      
      {ipFetchError && (
         <div className="absolute top-0 left-0 w-full bg-red-600 text-white p-3 text-center text-sm font-bold z-50 flex flex-col items-center justify-center gap-2 shadow-lg">
          <span>⚠️ Connection Blocked: SSL Certificate not accepted OR Firewall blocking.</span>
          <div className="flex flex-col md:flex-row gap-2 items-center">
            <a 
              href={`https://${window.location.hostname}:9000/peerjs/peerjs/id`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline bg-white/20 px-3 py-1 rounded hover:bg-white/30 transition-colors"
            >
              1. Click here to Accept Certificate
            </a>
            <span className="hidden md:inline">|</span>
            <span className="text-xs md:text-sm font-normal bg-black/20 px-2 py-1 rounded">
              2. If link fails: Run 'fix_firewall.ps1' on PC
            </span>
          </div>
        </div>
      )}

      {/* Glassmorphism Container */}
      <div className="backdrop-blur-xl bg-white/20 border border-white/30 p-8 rounded-3xl shadow-2xl w-full max-w-4xl flex flex-col md:flex-row gap-8 min-h-[500px]">
        
        {/* Left Panel: Identity & Connection */}
        <div className="flex-1 flex flex-col gap-6">
          <div className="text-center md:text-left">
            <h1 className="text-4xl font-bold mb-2 tracking-tight">Local AirDrop</h1>
            <p className="text-white/80 text-sm">Secure, P2P file transfer on your local network.</p>
          </div>

          {/* Status Badge */}
          <div className={`self-center md:self-start px-6 py-2 rounded-full text-sm font-bold shadow-lg transition-all duration-300 ${
            connectionStatus === 'connected' ? 'bg-green-400 text-green-900' :
            connectionStatus === 'connecting' || (!peerId && connectionStatus === 'idle') ? 'bg-yellow-400 text-yellow-900 animate-pulse' :
            connectionStatus === 'error' ? 'bg-red-400 text-red-900' :
            'bg-white/20 text-white'
          }`}>
            {connectionStatus === 'idle' && !peerId && (
              <div className="flex flex-col items-center gap-1">
                <span>Connecting to Server...</span>
                 <a 
                  href={`https://${localIp || window.location.hostname}:9000/peerjs/peerjs/id`}
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-[10px] text-yellow-900 underline hover:text-yellow-700 mt-1"
                >
                  Tap here to accept SSL cert
                </a>
              </div>
            )}
            {connectionStatus === 'idle' && peerId && 'Waiting for Connection...'}
            {connectionStatus === 'connecting' && (
              <div className="flex flex-col items-center gap-1">
                <span>Connecting...</span>
                <a 
                  href={`https://${localIp || window.location.hostname}:9000/peerjs/peerjs/id`}
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-[10px] text-yellow-900 underline hover:text-yellow-700 mt-1"
                >
                  Stuck? Tap here to accept SSL cert
                </a>
              </div>
            )}
            {connectionStatus === 'connected' && 'Connected Securely'}
            {connectionStatus === 'error' && 'Connection Error'}
          </div>

              {error && (
                <div className="bg-red-500/20 border border-red-500/50 p-3 rounded-lg text-sm text-red-100 flex flex-col gap-2">
                  <p>{error}</p>
                  <a 
                    href={`https://${localIp || window.location.hostname}:9000/peerjs/peerjs/id`}
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="bg-white/20 hover:bg-white/30 text-white py-1 px-3 rounded text-center text-xs transition-colors"
                  >
                    Click here to accept SSL Certificate (Advanced &gt; Proceed)
                  </a>
                  <p className="text-[10px] text-red-200 mt-1">
                    Note: Ensure Port 9000 is allowed in your Firewall.
                  </p>
                </div>
              )}

          {/* My ID Card */}
          <div className="bg-white/10 p-6 rounded-2xl border border-white/10 flex flex-col items-center gap-4 hover:bg-white/15 transition-colors">
             {peerId ? (
              <>
                <div className="bg-white p-2 rounded-xl shadow-lg cursor-pointer" onClick={copyToClipboard} title="Click to copy link">
                  <QRCodeSVG value={connectionUrl} size={140} />
                </div>
                <div className="text-center">
                  <p className="text-xs uppercase tracking-widest text-white/60 mb-1">Your Device ID</p>
                  <p className="text-3xl font-mono font-bold tracking-wider mb-2">{peerId}</p>
                  <button 
                    onClick={copyToClipboard}
                    className="text-xs bg-white/10 hover:bg-white/20 px-3 py-1 rounded-full transition-colors flex items-center gap-2 mx-auto"
                  >
                    {copySuccess ? (
                      <span className="text-green-300">✓ Copied!</span>
                    ) : (
                      <span className="text-white/70">Copy Link</span>
                    )}
                  </button>
                </div>
              </>
            ) : (
              <div className="animate-pulse flex flex-col items-center gap-4">
                <div className="w-32 h-32 bg-white/20 rounded-xl"></div>
                <div className="h-8 w-24 bg-white/20 rounded"></div>
              </div>
            )}
          </div>

          {/* Connect Input */}
          <div className="bg-white/10 p-1 rounded-xl flex border border-white/10 focus-within:ring-2 focus-within:ring-white/50 transition-all">
            <input
              type="text"
              placeholder="Enter Peer ID to Connect"
              className="flex-1 bg-transparent p-3 outline-none placeholder-white/50 text-white font-mono uppercase"
              value={remotePeerId}
              onChange={(e) => setRemotePeerId(e.target.value.toUpperCase())}
            />
            <button
              onClick={() => connectToPeer(remotePeerId)}
              disabled={connectionStatus !== 'idle' && connectionStatus !== 'error'}
              className="bg-white text-indigo-600 px-6 py-2 rounded-lg font-bold hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Connect
            </button>
          </div>
        </div>

        {/* Right Panel: File Transfer Area */}
        <div className="flex-1 flex flex-col relative overflow-hidden rounded-2xl bg-white/5 border border-white/10">
          
          {/* Overlay for Transfer Progress */}
          {(transferState.status === 'transferring' || transferState.status === 'completed') && (
             <div className="absolute inset-0 z-20 bg-black/60 backdrop-blur-md flex flex-col items-center justify-center p-8 text-center animate-fadeIn">
               <div className="w-full max-w-xs">
                 <div className="mb-4">
                    {transferState.status === 'completed' ? (
                      <div className="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center mx-auto shadow-lg animate-bounce">
                        <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                      </div>
                    ) : (
                      <div className="w-20 h-20 border-4 border-white/30 border-t-white rounded-full animate-spin mx-auto"></div>
                    )}
                 </div>
                 
                 <h3 className="text-2xl font-bold mb-1 truncate">{transferState.fileName}</h3>
                 <p className="text-white/60 mb-6">
                   {transferState.status === 'completed' ? 'Transfer Complete!' : 'Transferring...'}
                 </p>

                 {/* Progress Bar */}
                 <div className="w-full bg-white/10 rounded-full h-2 mb-2 overflow-hidden">
                   <div 
                      className="bg-gradient-to-r from-blue-400 to-purple-400 h-full transition-all duration-300 ease-out"
                      style={{ width: `${transferState.progress}%` }}
                   ></div>
                 </div>
                 <p className="text-right text-xs font-mono text-white/80">{transferState.progress}%</p>
               </div>
             </div>
          )}

          {/* Drag & Drop Zone */}
          <form
            className={`flex-1 flex flex-col items-center justify-center p-8 text-center transition-all duration-300 border-2 border-dashed ${
              dragActive ? 'bg-white/10 border-white scale-95' : 'border-white/20 hover:bg-white/5 hover:border-white/40'
            } ${connectionStatus !== 'connected' ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => connectionStatus === 'connected' && fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={handleChange}
              disabled={connectionStatus !== 'connected'}
            />
            
            <div className={`w-24 h-24 bg-white/10 rounded-full flex items-center justify-center mb-6 transition-transform duration-500 ${dragActive ? 'scale-110' : ''}`}>
              <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
            </div>
            
            <h3 className="text-2xl font-bold mb-2">Drop files here</h3>
            <p className="text-white/60 mb-6">or click to browse</p>
            
            {connectionStatus !== 'connected' && (
              <p className="text-yellow-300 text-sm bg-yellow-500/20 px-3 py-1 rounded-full">
                Connect to a peer first
              </p>
            )}
          </form>
        </div>

      </div>
      
      <p className="mt-8 text-white/40 text-sm">
        Peer-to-Peer encrypted connection. Files are never stored on any server.
      </p>
      {/* Debug Logs Toggle */}
      <button 
        onClick={() => setShowLogs(!showLogs)}
        className="fixed bottom-4 right-4 z-50 bg-black/50 hover:bg-black/70 text-white p-2 rounded-full text-xs backdrop-blur-sm"
      >
        {showLogs ? 'Hide Logs' : 'Show Logs'}
      </button>

      {/* Debug Logs Panel */}
      {showLogs && (
        <div className="fixed bottom-16 right-4 left-4 md:left-auto md:w-96 max-h-60 bg-black/80 backdrop-blur-md rounded-xl p-4 overflow-y-auto z-50 text-xs font-mono border border-white/10 shadow-2xl">
          <div className="flex justify-between items-center mb-2 border-b border-white/20 pb-1">
            <span className="font-bold text-white">Debug Logs</span>
            <span className="text-white/50">{logs.length} events</span>
          </div>
          <div className="flex flex-col gap-1">
            {logs.length === 0 && <span className="text-white/30 italic">No logs yet...</span>}
            {logs.map((log, i) => (
              <div key={i} className="text-white/80 break-words">
                <span className="text-white/40 mr-2">[{log.split(' - ')[0]}]</span>
                <span className={log.toLowerCase().includes('error') ? 'text-red-400' : ''}>
                  {log.split(' - ').slice(1).join(' - ')}
                </span>
              </div>
            ))}
            <div ref={logsEndRef} />
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
