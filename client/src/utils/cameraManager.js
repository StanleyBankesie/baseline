/**
 * Global Camera Stream Manager for OmniSuite Biometric Attendance 2.0.
 *
 * Guarantees that:
 * 1. Only one active MediaStream exists at any time (eliminates React 18 StrictMode double-stream leaks).
 * 2. Navigating away from enrollment/verification pages, closing a modal, or hiding the tab
 *    immediately stops every hardware MediaStreamTrack so the laptop camera LED turns off.
 * 3. Late-resolving getUserMedia() promises are aborted & stopped immediately if a teardown
 *    occurred while getUserMedia() was in flight.
 */

const activeStreams = new Set();
let generation = 0;

function killStream(stream) {
  if (!stream) return;
  try {
    const tracks = typeof stream.getTracks === "function" ? stream.getTracks() : [];
    for (const track of tracks) {
      try {
        track.enabled = false;
        track.stop();
        if (typeof stream.removeTrack === "function") {
          stream.removeTrack(track);
        }
      } catch {}
    }
  } catch {}
}

/**
 * Immediately stops and releases ALL active camera streams and clears any <video> srcObject.
 */
export function stopAllCameraStreams() {
  generation += 1;

  for (const stream of Array.from(activeStreams)) {
    killStream(stream);
    activeStreams.delete(stream);
  }

  if (typeof document !== "undefined") {
    try {
      const videos = document.querySelectorAll("video");
      videos.forEach((video) => {
        if (video.srcObject) {
          killStream(video.srcObject);
          try {
            video.pause();
          } catch {}
          video.srcObject = null;
        }
      });
    } catch {}
  }
}

/**
 * Acquires a camera MediaStream safely, stopping any prior stream first and
 * automatically killing the new stream if stopAllCameraStreams() was called while awaiting.
 */
export async function acquireCameraStream(constraints) {
  stopAllCameraStreams();
  const myGen = generation;

  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("Camera access is not supported in this browser (HTTPS required).");
  }

  const stream = await navigator.mediaDevices.getUserMedia(constraints);

  // If user left the page, switched tabs, or another session started while getUserMedia was pending:
  if (generation !== myGen || (typeof document !== "undefined" && document.hidden)) {
    killStream(stream);
    return null;
  }

  activeStreams.add(stream);
  return { stream, generation: myGen };
}

export function getCameraGeneration() {
  return generation;
}

// Global safety nets for tab close / navigation / backgrounding
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", stopAllCameraStreams);
  window.addEventListener("beforeunload", stopAllCameraStreams);
}
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopAllCameraStreams();
    }
  });
}
