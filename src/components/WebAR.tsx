import { useEffect, useRef, useState } from 'react';
import 'aframe';
import 'mind-ar/dist/mindar-image-aframe.prod.js';

interface WebARProps {
  onTargetFound?: () => void;
  onTargetLost?: () => void;
}

// Polyfill for legacy getUserMedia
if (typeof navigator !== 'undefined' && !navigator.mediaDevices && (navigator as any).getUserMedia) {
  (navigator as any).mediaDevices = {
    getUserMedia: (constraints: MediaStreamConstraints) => {
      return new Promise((resolve, reject) => {
        (navigator as any).getUserMedia(constraints, resolve, reject);
      });
    }
  };
}

const WebAR: React.FC<WebARProps> = ({ onTargetFound, onTargetLost }) => {
  const sceneRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const targetRef = useRef<any>(null);
  const mindarSystemRef = useRef<any>(null);
  const [isStarted, setIsStarted] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [targetVisible, setTargetVisible] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [assetsReady, setAssetsReady] = useState(false);
  const [fileExists, setFileExists] = useState(true);

  const [compatibilityError, setCompatibilityError] = useState<string | null>(null);
  const [compatibilityChecking, setCompatibilityChecking] = useState<boolean>(true);
  const [canUseCamera, setCanUseCamera] = useState<boolean>(false);

  // Diagnostics for troubleshooting
  const [diagnosticInfo, setDiagnosticInfo] = useState<Record<string, any> | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState<boolean>(false);

  const checkCameraCompatibility = async () => {
    setCompatibilityChecking(true);
    setCompatibilityError(null);
    setDiagnosticInfo(null);
    try {
      const ua = navigator.userAgent || '';
      const diagnostic = {
        userAgent: ua,
        isSecureContext: !!window.isSecureContext,
        protocol: location.protocol,
        hostname: location.hostname,
        hasGetUserMedia: !!(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') || !!(navigator as any).getUserMedia,
        hasNavigator: !!navigator,
        hasMediaDevices: !!navigator.mediaDevices,
        inAppBrowser: /FBAN|FBAV|Instagram|Twitter|Line|Messenger|FB_IAB|FB4A|FBAV|WebView|wv/.test(ua),
        isMobile: /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua),
        isIOS: /iPad|iPhone|iPod/.test(ua),
        isAndroid: /Android/.test(ua),
        browserName: getBrowserName(ua),
      };
      setDiagnosticInfo(diagnostic);

      // Check for basic browser support
      if (!navigator) {
        setCompatibilityError('Navigator not available. Please use a modern browser.');
        setCanUseCamera(false);
        return;
      }

      // For HTTP localhost, MediaDevices might not be available but getUserMedia could still work
      const isLocalhost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
      const isHttp = location.protocol === 'http:';
      
      if (!navigator.mediaDevices) {
        // Try legacy getUserMedia for HTTP localhost
        if (isLocalhost && isHttp && (navigator as any).getUserMedia) {
          console.log('Using legacy getUserMedia for HTTP localhost');
          // Create a polyfill
          (navigator as any).mediaDevices = {
            getUserMedia: (constraints: MediaStreamConstraints) => {
              return new Promise((resolve, reject) => {
                (navigator as any).getUserMedia(constraints, resolve, reject);
              });
            }
          };
        } else {
          setCompatibilityError('MediaDevices API not supported. Please use HTTPS or a modern browser with camera support.');
          setCanUseCamera(false);
          return;
        }
      }

      if (diagnostic.inAppBrowser) {
        setCompatibilityError('This page appears to be opened inside an in-app browser (Facebook, Instagram, etc.). Open this page in your system browser (Safari/Chrome) for camera access.');
        setCanUseCamera(false);
        return;
      }

      if (!diagnostic.hasGetUserMedia) {
        setCompatibilityError('Your browser does not support camera access. Recommended: Chrome on Android, Safari on iOS, or latest Chrome/Firefox on desktop.');
        setCanUseCamera(false);
        return;
      }

      // Allow local network IPs in development (unsafe for production)
      const isLocalNetwork = location.hostname.startsWith('192.168.') || location.hostname.startsWith('10.') || location.hostname.startsWith('172.');
      const isDevelopment = process.env.NODE_ENV === 'development';
      
      if (!diagnostic.isSecureContext && !isLocalhost && !(isLocalNetwork && isDevelopment)) {
        const currentUrl = `${location.protocol}//${location.hostname}:${location.port}`;
        setCompatibilityError(`Camera requires HTTPS or special browser flags for HTTP. 

For Chrome, restart with:
chrome --unsafely-treat-insecure-origin-as-secure=${currentUrl} --user-data-dir=/tmp/chrome-dev

Or use HTTPS/localhost instead.`);
        setCanUseCamera(false);
        return;
      }
      
      // Show warning for insecure context
      if (!diagnostic.isSecureContext && isLocalNetwork && isDevelopment) {
        console.warn('Running on insecure HTTP context. Camera access may be limited.');
      }

      // Try to get camera permissions with better constraints
      const constraints = {
        video: {
          facingMode: facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      };

      let stream;
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } else if ((navigator as any).getUserMedia) {
        // Fallback for older browsers or HTTP localhost
        stream = await new Promise((resolve, reject) => {
          (navigator as any).getUserMedia(constraints, resolve, reject);
        });
      } else {
        throw new Error('No getUserMedia support');
      }
      
      stream.getTracks().forEach((track) => {
        console.log('Camera track:', track.label, track.getSettings?.());
        track.stop();
      });
      setCanUseCamera(true);
    } catch (error: unknown) {
      const err = error as Error & { name?: string };
      console.error('getUserMedia error:', err);
      
      if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError' || err?.name === 'PermissionDeniedError') {
        setCompatibilityError('Camera permission denied. Please allow camera access and reload the page.');
      } else if (err?.name === 'NotFoundError') {
        setCompatibilityError('No camera found on this device.');
      } else if (err?.name === 'OverconstrainedError') {
        setCompatibilityError('Camera constraints not supported. Try a different device or browser.');
      } else if (err?.name === 'NotReadableError') {
        setCompatibilityError('Camera is already in use by another application.');
      } else if (err?.name === 'AbortError') {
        setCompatibilityError('Camera access was aborted.');
      } else {
        const message = err instanceof Error ? err.message : String(err);
        setCompatibilityError(`Camera error: ${message}`);
      }
      setCanUseCamera(false);
    } finally {
      setCompatibilityChecking(false);
    }
  };

  const getBrowserName = (ua: string): string => {
    if (ua.includes('Chrome')) return 'Chrome';
    if (ua.includes('Firefox')) return 'Firefox';
    if (ua.includes('Safari') && !ua.includes('Chrome')) return 'Safari';
    if (ua.includes('Edge')) return 'Edge';
    if (ua.includes('Opera')) return 'Opera';
    return 'Unknown';
  };

  useEffect(() => {
    // Run compatibility check on mount
    checkCameraCompatibility();
  }, []);

  // Re-check camera when facingMode changes
  useEffect(() => {
    if (canUseCamera) {
      checkCameraCompatibility();
    }
  }, [facingMode]);

  useEffect(() => {
    const targetElement = targetRef.current;
    if (!targetElement) return;

    const handleTargetFound = () => {
      console.log('Target found');
      setTargetVisible(true);
      const video = videoRef.current || (document.getElementById('ar-video') as HTMLVideoElement);
      if (video && video.paused) {
        video.play().catch(err => console.error('Error playing video:', err));
      }
      if (onTargetFound) {
        onTargetFound();
      }
    };

    const handleTargetLost = () => {
      console.log('Target lost');
      setTargetVisible(false);
      const video = videoRef.current || (document.getElementById('ar-video') as HTMLVideoElement);
      if (video && !video.paused) {
        video.pause();
      }
      if (onTargetLost) {
        onTargetLost();
      }
    };

    targetElement.addEventListener('targetFound', handleTargetFound);
    targetElement.addEventListener('targetLost', handleTargetLost);

    return () => {
      targetElement.removeEventListener('targetFound', handleTargetFound);
      targetElement.removeEventListener('targetLost', handleTargetLost);
    };
  }, [onTargetFound, onTargetLost]);

  useEffect(() => {
    const checkScene = () => {
      const sceneEl = document.querySelector('a-scene') as any;
      if (!sceneEl) {
        setTimeout(checkScene, 100);
        return;
      }

      const handleSceneLoaded = () => {
        console.log('A-Frame scene loaded');
        
        // Check if targets.mind file exists first
        fetch('/targets.mind', { method: 'HEAD' })
          .then(response => {
            if (!response.ok) {
              console.error('targets.mind file not found');
              setFileExists(false);
              setAssetsReady(true);
              return;
            }
            
            setFileExists(true);
            
            // File exists, now check for MindAR system
            let retryCount = 0;
            const maxRetries = 30;
            
            const checkMindARSystem = () => {
              // Try different ways to access the MindAR system
              const mindarSystem = sceneEl.components['mindar-image-system'] || 
                                   sceneEl.systems['mindar-image-system'] ||
                                   (sceneEl as any).systems?.mindarImageSystem;
              
              if (mindarSystem) {
                console.log('MindAR system ready', mindarSystem);
                mindarSystemRef.current = mindarSystem; // Store reference for later use
                setSceneReady(true);
                setAssetsReady(true);
              } else if (retryCount < maxRetries) {
                retryCount++;
                setTimeout(checkMindARSystem, 200);
              } else {
                console.warn('MindAR system not available after waiting. The file exists, but system may need manual start.');
                // File exists, so don't show error - just let user try to start
                setSceneReady(true);
                setAssetsReady(true);
              }
            };
            
            // Start checking after a short delay to let A-Frame initialize
            setTimeout(checkMindARSystem, 800);
          })
          .catch(error => {
            console.error('Error checking targets.mind:', error);
            setFileExists(false);
            setAssetsReady(true);
          });
      };

      if (sceneEl.hasLoaded) {
        handleSceneLoaded();
      } else {
        sceneEl.addEventListener('loaded', handleSceneLoaded, { once: true });
      }
    };

    checkScene();
  }, []);

  const handleStart = async () => {
    // Ensure camera compatibility before starting
    if (compatibilityChecking) {
      alert('Checking device/browser compatibility. Please wait a moment and try again.');
      return;
    }
    if (!canUseCamera) {
      alert(compatibilityError || 'Camera not available on this device/browser. See console for details.');
      return;
    }
    
    try {
      const sceneEl = document.querySelector('a-scene') as any;
      if (!sceneEl || !sceneEl.hasLoaded) {
        alert('Scene not loaded. Please refresh the page.');
        return;
      }

      // Re-check camera permissions before starting AR
      try {
        let testStream;
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          testStream = await navigator.mediaDevices.getUserMedia({ 
            video: { facingMode: facingMode } 
          });
        } else if ((navigator as any).getUserMedia) {
          testStream = await new Promise((resolve, reject) => {
            (navigator as any).getUserMedia({ video: { facingMode: facingMode } }, resolve, reject);
          });
        } else {
          throw new Error('No camera support');
        }
        testStream.getTracks().forEach((track: MediaStreamTrack) => track.stop());
      } catch (permError) {
        console.error('Camera permission check failed:', permError);
        setCanUseCamera(false);
        const err = permError as Error & { name?: string };
        if (err?.name === 'NotAllowedError') {
          setCompatibilityError('Camera permission denied. Please allow camera access and reload the page.');
        } else {
          setCompatibilityError('Camera access failed. Please check your camera and try again.');
        }
        return;
      }

      // First try using the stored reference from initialization
      let mindarSystem = mindarSystemRef.current;
      
      // If not found in ref, try to find it again
      if (!mindarSystem) {
        // Method 1: Check systems object (most common for A-Frame)
        if (sceneEl.systems) {
          mindarSystem = sceneEl.systems['mindar-image-system'] || 
                         sceneEl.systems['mindar-image'] ||
                         sceneEl.systems.mindarImageSystem;
        }
        
        // Method 2: Try to find any system that has a start method (fallback)
        if (!mindarSystem && sceneEl.systems) {
          const systems = sceneEl.systems;
          const systemKeys = Object.keys(systems);
          for (const key of systemKeys) {
            const system = systems[key];
            if (system && typeof system.start === 'function' && 
                (key.toLowerCase().includes('mindar') || key.toLowerCase().includes('image'))) {
              mindarSystem = system;
              console.log('Found MindAR system via search:', key);
              mindarSystemRef.current = mindarSystem; // Store for next time
              break;
            }
          }
        }
      }
      
      if (!mindarSystem) {
        console.error('MindAR system not found. Scene systems:', sceneEl.systems ? Object.keys(sceneEl.systems) : 'none');
        console.error('Scene element:', sceneEl);
        alert('Error: MindAR system not initialized. The targets.mind file exists, but the system could not be started. Please check the browser console and refresh the page.');
        return;
      }

      console.log('Starting MindAR system:', mindarSystem);
      await mindarSystem.start();
      setIsStarted(true);
    } catch (error: unknown) {
      const err = error as Error & { name?: string };
      console.error('Error starting AR:', err);
      
      if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError' || err?.name === 'PermissionDeniedError') {
        setCompatibilityError('Camera permission denied while starting AR. Grant camera access in browser settings and reload the page.');
        setCanUseCamera(false);
      } else if (err?.name === 'NotFoundError') {
        setCompatibilityError('Camera not found. Please check if your camera is connected and working.');
        setCanUseCamera(false);
      } else if (err?.name === 'NotReadableError') {
        setCompatibilityError('Camera is being used by another application. Please close other apps using the camera.');
        setCanUseCamera(false);
      }
      
      const message = err instanceof Error ? err.message : 'Unknown error';
      alert(`Failed to start AR: ${message}. Check browser console for details.`);
    }
  };

  const handleStop = () => {
    try {
      const mindarSystem = mindarSystemRef.current;
      if (mindarSystem && typeof mindarSystem.stop === 'function') {
        mindarSystem.stop();
      } else {
        // Fallback: try to find it from scene
        const sceneEl = document.querySelector('a-scene') as any;
        if (sceneEl && sceneEl.systems) {
          const system = sceneEl.systems['mindar-image-system'] || 
                        sceneEl.systems['mindar-image'];
          if (system && typeof system.stop === 'function') {
            system.stop();
          }
        }
      }
      setIsStarted(false);
      setTargetVisible(false);
      const video = videoRef.current || (document.getElementById('ar-video') as HTMLVideoElement);
      if (video) {
        video.pause();
        video.currentTime = 0;
      }
    } catch (error) {
      console.error('Error stopping AR:', error);
    }
  };

  const handleFlipCamera = async () => {
    try {
      handleStop();
      setFacingMode(prev => prev === 'environment' ? 'user' : 'environment');
      
      // Wait for stop to complete before restarting
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      await handleStart();
    } catch (error) {
      console.error('Error flipping camera:', error);
      alert('Failed to flip camera. Please try again.');
    }
  };

  const getVideoElement = (): HTMLVideoElement | null => {
    return videoRef.current || (document.getElementById('ar-video') as HTMLVideoElement);
  };

  const toggleMute = () => {
    const video = getVideoElement();
    if (video) {
      video.muted = !isMuted;
      setIsMuted(!isMuted);
    }
  };

  useEffect(() => {
    const video = getVideoElement();
    if (video) {
      video.muted = isMuted;
    }
  }, [isMuted]);

  return (
    <div ref={sceneRef} className="relative w-full h-screen">
      <a-scene
        mindar-image={`imageTargetSrc: /targets.mind; filterMinCF: 0.0001; filterBeta: 0.001; facingMode: ${facingMode};`}
        color-space="sRGB"
        renderer="colorManagement: true, physicallyCorrectLights"
        vr-mode-ui="enabled: false"
        device-orientation-permission-ui="enabled: false"
      >
        <a-assets>
          <video
            ref={videoRef}
            id="ar-video"
            src="/video0.mp4"
            preload="auto"
            crossOrigin="anonymous"
            loop
            playsInline
            muted={isMuted ? true : undefined}
            webkit-playsinline="true"
          />
        </a-assets>

        <a-camera position="0 0 0" look-controls="enabled: false"></a-camera>

        <a-entity ref={targetRef} mindar-image-target="targetIndex: 0">
          <a-video
            src="#ar-video"
            position="0 0 0"
            height="1"
            width="1.778"
            rotation="0 0 0"
          />
        </a-entity>
      </a-scene>

      <div className="absolute top-0 left-0 right-0 p-4 bg-gradient-to-b from-black/70 to-transparent z-10">
        <h1 className="text-white text-2xl font-bold text-center">WebAR Image Tracking</h1>
        {targetVisible && (
          <div className="text-center mt-2">
            <span className="inline-block bg-green-500 text-white px-4 py-1 rounded-full text-sm font-semibold">
              Target Detected
            </span>
          </div>
        )}
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-black/70 to-transparent z-10">
        <div className="flex flex-col gap-3">
          <div className="flex gap-3 justify-center">
            {!isStarted ? (
              <button
                onClick={handleStart}
                className="flex-1 max-w-xs bg-green-600 hover:bg-green-700 text-white font-bold py-4 px-6 rounded-lg transition-colors shadow-lg"
              >
                Start AR
              </button>
            ) : (
              <button
                onClick={handleStop}
                className="flex-1 max-w-xs bg-red-600 hover:bg-red-700 text-white font-bold py-4 px-6 rounded-lg transition-colors shadow-lg"
              >
                Stop AR
              </button>
            )}
          </div>

          <div className="flex gap-3 justify-center">
            <button
              onClick={handleFlipCamera}
              disabled={!isStarted}
              className="flex-1 max-w-[150px] bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-semibold py-3 px-4 rounded-lg transition-colors shadow-lg"
            >
              Flip Camera
            </button>

            <button
              onClick={toggleMute}
              disabled={!isStarted}
              className={`flex-1 max-w-[150px] ${isMuted ? 'bg-yellow-600 hover:bg-yellow-700' : 'bg-blue-600 hover:bg-blue-700'} disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-semibold py-3 px-4 rounded-lg transition-colors shadow-lg`}
            >
              {isMuted ? 'Unmute' : 'Mute'}
            </button>
          </div>
        </div>
      </div>

      {(compatibilityChecking || compatibilityError) && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
          <div className="bg-white p-8 rounded-lg shadow-xl max-w-md mx-4 text-center">
            <h2 className="text-2xl font-bold mb-3 text-gray-800">{compatibilityChecking ? 'Checking compatibility...' : 'Cannot access camera'}</h2>
            <div className="mb-4 text-gray-700 text-sm">
              {compatibilityChecking ? (
                <div className="flex items-center justify-center gap-3">
                  <div className="animate-spin inline-block w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full"></div>
                  <span>Verifying camera support and permissions...</span>
                </div>
              ) : (
                <div>
                  <p className="mb-3">{compatibilityError}</p>
                  {diagnosticInfo && (
                    <div className="text-xs text-gray-600 bg-gray-50 p-2 rounded">
                      <div>Browser: {diagnosticInfo.browserName}</div>
                      <div>Secure: {diagnosticInfo.isSecureContext ? 'Yes' : 'No'}</div>
                      <div>Protocol: {diagnosticInfo.protocol}</div>
                      {diagnosticInfo.isMobile && <div>Mobile Device: Yes</div>}
                    </div>
                  )}
                </div>
              )}
            </div>
            {!compatibilityChecking && (
              <div className="flex flex-col gap-3">
                <div className="flex gap-3">
                  <button onClick={checkCameraCompatibility} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-3 rounded">Retry</button>
                  <a href="/README_WEBAR.md" className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold py-2 px-3 rounded">Help</a>
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setShowDiagnostics((s) => !s)} className="flex-1 bg-gray-50 hover:bg-gray-100 text-gray-800 font-medium py-2 px-3 rounded border">Diagnostics</button>
                </div>
                {showDiagnostics && diagnosticInfo && (
                  <div className="text-left mt-3 bg-gray-100 p-3 rounded text-xs">
                    <div className="mb-2 font-semibold">Diagnostic info</div>
                    <pre className="whitespace-pre-wrap mb-2 text-[10px]">{JSON.stringify(diagnosticInfo, null, 2)}</pre>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          try {
                            await navigator.clipboard?.writeText(JSON.stringify(diagnosticInfo, null, 2));
                          } catch (error) {
                            console.error('Failed to copy to clipboard:', error);
                          }
                        }}
                        className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-medium py-1 px-2 rounded text-sm"
                      >
                        Copy
                      </button>
                      <button
                        onClick={() => window.open('https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia', '_blank', 'noopener,noreferrer')}
                        className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium py-1 px-2 rounded text-sm"
                      >
                        Learn
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {!assetsReady && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
          <div className="bg-white p-8 rounded-lg shadow-xl max-w-md mx-4 text-center">
            <h2 className="text-2xl font-bold mb-3 text-gray-800">Loading WebAR...</h2>
            <div className="animate-spin inline-block w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full mb-4"></div>
            <p className="text-gray-600 text-sm">Initializing A-Frame and MindAR</p>
          </div>
        </div>
      )}

      {!fileExists && assetsReady && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
          <div className="bg-white p-8 rounded-lg shadow-xl max-w-md mx-4">
            <h2 className="text-2xl font-bold mb-4 text-gray-800">Setup Required</h2>
            <div className="space-y-4 text-left">
              <div className="bg-red-50 p-3 rounded text-sm text-red-700">
                <strong>targets.mind</strong> file not found in /public folder
              </div>
              <p className="text-gray-700 text-sm">To get started:</p>
              <ol className="list-decimal list-inside space-y-2 text-sm text-gray-700">
                <li>Go to <a href="https://hiukim.github.io/mind-ar-js-doc/tools/compile" target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">MindAR Compiler</a></li>
                <li>Upload a target image (JPG/PNG)</li>
                <li>Click "Start" to compile</li>
                <li>Download <strong>targets.mind</strong></li>
                <li>Add to project's <strong>/public</strong> folder</li>
                <li>Refresh this page</li>
              </ol>
              <p className="text-xs text-gray-500 mt-4">Also add video0.mp4 to /public for video playback</p>
            </div>
          </div>
        </div>
      )}

      {!isStarted && sceneReady && canUseCamera && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 z-20">
          <div className="bg-white p-6 rounded-lg shadow-xl max-w-md mx-4">
            <h2 className="text-xl font-bold mb-3 text-gray-800">Ready to Start AR</h2>
            <ul className="space-y-2 text-gray-700 text-sm">
              <li>• Grant camera permissions when prompted</li>
              <li>• Point camera at your target image</li>
              <li>• Works best in well-lit environments</li>
              <li>• Keep device steady while scanning</li>
              <li>• Video plays automatically on detection</li>
            </ul>
            <button
              onClick={handleStart}
              className="w-full mt-4 bg-green-600 hover:bg-green-700 text-white font-bold py-3 px-6 rounded-lg transition-colors"
            >
              Start AR Now
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default WebAR;
