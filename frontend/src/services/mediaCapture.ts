import { CaptureRegion } from '../types';

export interface CaptureCallbacks {
  onFrameCaptured: (base64Image: string, timestampSec: number, force?: boolean, regionId?: string) => void;
  onTranscriptChunk?: (text: string, timestampSec: number, speaker?: string, sourceType?: string) => void;
  onInterimTranscript?: (text: string, timestampSec: number, speaker?: string) => void;
  onAudioChunk?: (base64Audio: string, timestampSec: number, speaker?: string) => void;
  onStopped: () => void;
}

class BackgroundWorkerTimer {
  private worker: Worker | null = null;
  private workerUrl: string | null = null;

  start(intervalMs: number, onTick: () => void): boolean {
    this.stop();
    try {
      const code = `
        let timer = null;
        self.onmessage = function(e) {
          if (e.data === 'start') {
            timer = setInterval(function() {
              self.postMessage('tick');
            }, ${intervalMs});
          } else if (e.data === 'stop') {
            if (timer) clearInterval(timer);
          }
        };
      `;
      const blob = new Blob([code], { type: 'application/javascript' });
      this.workerUrl = URL.createObjectURL(blob);
      this.worker = new Worker(this.workerUrl);
      this.worker.onmessage = (e) => {
        if (e.data === 'tick') {
          onTick();
        }
      };
      this.worker.postMessage('start');
      return true;
    } catch (e) {
      console.warn('Web Worker timer unavailable, falling back to interval:', e);
      return false;
    }
  }

  stop() {
    if (this.worker) {
      try {
        this.worker.postMessage('stop');
        this.worker.terminate();
      } catch (_) {}
      this.worker = null;
    }
    if (this.workerUrl) {
      try {
        URL.revokeObjectURL(this.workerUrl);
      } catch (_) {}
      this.workerUrl = null;
    }
  }
}

export class BrowserMediaCaptureManager {
  private mediaStream: MediaStream | null = null;
  private micStream: MediaStream | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private canvasElement: HTMLCanvasElement | null = null;
  private diffCanvas: HTMLCanvasElement | null = null;
  private prevRegionThumbMap: Map<string, Uint8Array> = new Map();
  private workerTimer: BackgroundWorkerTimer = new BackgroundWorkerTimer();
  private fallbackIntervalId: any = null;
  private startTime: number = 0;
  private recognition: any = null;
  private recognitionRestartTimer: any = null;
  private lastWebSpeechTime: number = 0;
  private callbacks: CaptureCallbacks | null = null;
  private speechDenied: boolean = false;
  private mediaRecorder: MediaRecorder | null = null;
  private audioContext: AudioContext | null = null;
  private audioProcessor: ScriptProcessorNode | null = null;
  private audioSourceNode: MediaStreamAudioSourceNode | null = null;
  private micSourceNode: MediaStreamAudioSourceNode | null = null;
  private mixerGain: GainNode | null = null;
  private silentGain: GainNode | null = null;
  private isCapturingFrame: boolean = false;
  private captureRegions: CaptureRegion[] = [];
  private monitoringPaused: boolean = false;
  private sampleIntervalMs: number = 2200;

  setCaptureRegions(regions: CaptureRegion[]) {
    this.captureRegions = regions;
    // Clear stale thumbnails for removed regions so newly adjusted bounds immediately evaluate
    const activeIds = new Set(regions.map(r => r.id));
    for (const k of Array.from(this.prevRegionThumbMap.keys())) {
      if (k !== 'full' && !activeIds.has(k)) {
        this.prevRegionThumbMap.delete(k);
      }
    }
  }

  getCaptureRegions(): CaptureRegion[] {
    return this.captureRegions;
  }

  resetRegionHashes() {
    this.prevRegionThumbMap.clear();
  }

  setMonitoringPaused(paused: boolean) {
    this.monitoringPaused = paused;
  }

  isMonitoringPaused(): boolean {
    return this.monitoringPaused;
  }

  async startCapture(
    callbacks: CaptureCallbacks,
    options?: { enableMic?: boolean; displaySurface?: 'browser' | 'window' | 'monitor'; sampleIntervalMs?: number }
  ) {
    this.callbacks = callbacks;
    this.speechDenied = false;
    this.monitoringPaused = false;
    this.startTime = Date.now();
    this.prevRegionThumbMap.clear();
    if (options?.sampleIntervalMs) {
      this.sampleIntervalMs = Math.max(800, options.sampleIntervalMs);
    }

    try {
      const surface = options?.displaySurface || 'browser';
      const displayMediaOptions: DisplayMediaStreamOptions = {
        video: {
          displaySurface: surface,
        },
        audio: {
          suppressLocalAudioPlayback: false,
        }
      } as any;

      this.mediaStream = await navigator.mediaDevices.getDisplayMedia(displayMediaOptions);

      const videoTrack = this.mediaStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          this.stopCapture();
        };
      }

      this.videoElement = document.createElement('video');
      this.videoElement.srcObject = this.mediaStream;
      this.videoElement.muted = true;
      this.videoElement.playsInline = true;
      this.videoElement.setAttribute('playsinline', '');
      this.videoElement.setAttribute('muted', '');
      try {
        await this.videoElement.play();
      } catch (playErr) {
        console.warn('Video element play note:', playErr);
      }

      this.canvasElement = document.createElement('canvas');
      this.canvasElement.width = 960;
      this.canvasElement.height = 540;

      this.diffCanvas = document.createElement('canvas');
      this.diffCanvas.width = 16;
      this.diffCanvas.height = 9;

      const workerStarted = this.workerTimer.start(this.sampleIntervalMs, () => {
        this.sampleCurrentFrame(false);
      });

      if (!workerStarted) {
        this.fallbackIntervalId = setInterval(() => {
          this.sampleCurrentFrame(false);
        }, this.sampleIntervalMs);
      }

      // First frame capture immediately once video is playing
      setTimeout(() => this.sampleCurrentFrame(true), 250);

      // Setup proper AudioContext mixer (tab audio + background mic)
      this.setupAudioRecording();

      // Setup client Web Speech recognition (used only when mic is active/allowed, reconciled server-side)
      this.setupSpeechRecognition();

      if (options?.enableMic !== false) {
        navigator.mediaDevices?.getUserMedia({ audio: true, video: false })
          .then(mic => {
            this.micStream = mic;
            this.attachMicStream(mic);
          })
          .catch(err => {
            console.info('Microphone background access note (tab audio will be used):', err.name);
          });
      }

      return true;
    } catch (err) {
      console.error('User cancelled or screen capture failed:', err);
      this.stopCapture();
      return false;
    }
  }

  private attachMicStream(micStream: MediaStream) {
    if (!this.audioContext || this.audioContext.state === 'closed' || !this.mixerGain) return;
    try {
      const micTracks = micStream.getAudioTracks();
      if (micTracks.length > 0) {
        const micOnlyStream = new MediaStream([micTracks[0]]);
        this.micSourceNode = this.audioContext.createMediaStreamSource(micOnlyStream);
        this.micSourceNode.connect(this.mixerGain);
      }
    } catch (e) {
      console.warn('Could not attach mic stream to audio mixer:', e);
    }
  }

  sampleCurrentFrame(force: boolean = false) {
    if (!this.videoElement || !this.canvasElement || !this.mediaStream || !this.callbacks) {
      return;
    }
    if (this.monitoringPaused && !force) {
      return;
    }
    if (this.isCapturingFrame && !force) {
      return;
    }
    const vw = this.videoElement.videoWidth || 1280;
    const vh = this.videoElement.videoHeight || 720;
    if (vw < 16 || vh < 16) return;

    this.isCapturingFrame = true;
    try {
      const activeRegions = this.captureRegions.filter(r => r.is_active && !r.is_paused);
      const regionsToProcess = activeRegions.length > 0
        ? activeRegions
        : [{ id: 'full', label: 'Full Screen', x: 0, y: 0, width: 1, height: 1, capture_mode: 'tab' as const, is_active: true, is_paused: false }];

      for (const region of regionsToProcess) {
        const rx = Math.max(0, Math.min(0.95, region.x));
        const ry = Math.max(0, Math.min(0.95, region.y));
        const rw = Math.max(0.05, Math.min(1 - rx, region.width));
        const rh = Math.max(0.05, Math.min(1 - ry, region.height));

        const sx = Math.round(rx * vw);
        const sy = Math.round(ry * vh);
        const sw = Math.max(32, Math.round(rw * vw));
        const sh = Math.max(32, Math.round(rh * vh));

        // 1. Per-region visual change check on 16x9 downscaled crop (ONLY evaluates pixels inside this region!)
        if (this.diffCanvas) {
          const diffCtx = this.diffCanvas.getContext('2d');
          if (diffCtx) {
            diffCtx.drawImage(this.videoElement, sx, sy, sw, sh, 0, 0, 16, 9);
            const imgData = diffCtx.getImageData(0, 0, 16, 9).data;
            const prevData = this.prevRegionThumbMap.get(region.id);
            if (!force && prevData) {
              let diffSum = 0;
              for (let i = 0; i < imgData.length; i += 4) {
                diffSum += Math.abs(imgData[i] - prevData[i]) +
                           Math.abs(imgData[i + 1] - prevData[i + 1]) +
                           Math.abs(imgData[i + 2] - prevData[i + 2]);
              }
              const avgDiff = diffSum / (16 * 9 * 3);
              if (avgDiff < 2.2) {
                continue;
              }
            }
            this.prevRegionThumbMap.set(region.id, new Uint8Array(imgData));
          }
        }

        // 2. Crop and resize ONLY the selected region before transmission (rest of screen is never sent)
        const targetW = Math.min(1120, Math.max(480, sw));
        const targetH = Math.max(270, Math.round(targetW * (sh / sw)));
        this.canvasElement.width = targetW;
        this.canvasElement.height = targetH;

        const ctx = this.canvasElement.getContext('2d');
        if (!ctx) continue;

        ctx.drawImage(this.videoElement, sx, sy, sw, sh, 0, 0, targetW, targetH);
        const base64Data = this.canvasElement.toDataURL('image/jpeg', 0.80);
        const timestampSec = (Date.now() - this.startTime) / 1000.0;
        const passedRegionId = region.id === 'full' ? undefined : region.id;
        this.callbacks.onFrameCaptured(base64Data, timestampSec, force, passedRegionId);
      }
    } finally {
      this.isCapturingFrame = false;
    }
  }

  forceCapture() {
    this.sampleCurrentFrame(true);
  }

  private setupAudioRecording() {
    try {
      const tabAudioTracks = this.mediaStream ? this.mediaStream.getAudioTracks() : [];
      const micAudioTracks = this.micStream ? this.micStream.getAudioTracks() : [];

      if (tabAudioTracks.length === 0 && micAudioTracks.length === 0) {
        console.info('No audio tracks attached yet; waiting for microphone or tab audio.');
      }

      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) {
        console.warn('Web Audio API not supported in this browser.');
        return;
      }

      // Native Whisper 16kHz PCM AudioContext with true multi-track GainNode mixer
      this.audioContext = new AudioContextClass({ sampleRate: 16000 });
      const actualSampleRate = this.audioContext.sampleRate || 16000;

      this.mixerGain = this.audioContext.createGain();
      this.mixerGain.gain.value = 1.0;

      const bufferSize = 4096;
      this.audioProcessor = this.audioContext.createScriptProcessor(bufferSize, 1, 1);

      this.silentGain = this.audioContext.createGain();
      this.silentGain.gain.value = 0.0;

      if (tabAudioTracks.length > 0) {
        const tabOnlyStream = new MediaStream([tabAudioTracks[0]]);
        this.audioSourceNode = this.audioContext.createMediaStreamSource(tabOnlyStream);
        this.audioSourceNode.connect(this.mixerGain);
      }
      if (micAudioTracks.length > 0) {
        this.attachMicStream(new MediaStream([micAudioTracks[0]]));
      }

      this.mixerGain.connect(this.audioProcessor);
      this.audioProcessor.connect(this.silentGain);
      this.silentGain.connect(this.audioContext.destination);

      let accumulatedSamples: number[] = [];
      let previousOverlap: number[] = [];
      const targetNewSamples = Math.round(actualSampleRate * 3.0);
      const overlapLength = Math.round(actualSampleRate * 0.85);

      this.audioProcessor.onaudioprocess = (e: AudioProcessingEvent) => {
        if (!this.callbacks?.onAudioChunk || this.monitoringPaused) return;

        const inputChannel = e.inputBuffer.getChannelData(0);
        for (let i = 0; i < inputChannel.length; i++) {
          accumulatedSamples.push(inputChannel[i]);
        }

        if (accumulatedSamples.length >= targetNewSamples) {
          const currentChunk = accumulatedSamples;
          accumulatedSamples = [];

          const fullBuffer = previousOverlap.concat(currentChunk);
          previousOverlap = currentChunk.slice(-overlapLength);

          // RMS + Peak gate tuned to capture soft speakers & tab audio while filtering digital silence
          let sumSquares = 0;
          let peak = 0;
          for (let i = 0; i < fullBuffer.length; i++) {
            const v = fullBuffer[i];
            sumSquares += v * v;
            const av = Math.abs(v);
            if (av > peak) peak = av;
          }
          const rms = Math.sqrt(sumSquares / fullBuffer.length);

          if (rms > 0.0007 && peak > 0.0035) {
            const timestampSec = (Date.now() - this.startTime) / 1000.0;
            const wavBase64 = this.encodeWAVBase64(fullBuffer, actualSampleRate, peak);
            if (wavBase64 && this.callbacks?.onAudioChunk) {
              this.callbacks.onAudioChunk(wavBase64, timestampSec, 'Instructor');
            }
          }
        }
      };
    } catch (e) {
      console.warn('Audio streaming setup note:', e);
    }
  }

  private encodeWAVBase64(samples: number[], sampleRate: number, detectedPeak: number = 0): string {
    const numSamples = samples.length;
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);

    // Adaptive gain normalization boosts quiet speakers / tab audio cleanly toward 0.70 peak (max 6x)
    const gain = detectedPeak > 0.0035 ? Math.min(6.0, Math.max(1.0, 0.70 / detectedPeak)) : 1.0;

    const writeString = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeString(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    let offset = 44;
    for (let i = 0; i < numSamples; i++) {
      const s = Math.max(-1, Math.min(1, samples[i] * gain));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
      offset += 2;
    }

    let binary = '';
    const bytes = new Uint8Array(buffer);
    const chunkSize = 8192;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)));
    }
    return 'data:audio/wav;base64,' + btoa(binary);
  }

  private setupSpeechRecognition() {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        this.recognition = new SpeechRec();
        this.recognition.continuous = true;
        this.recognition.interimResults = true;
        this.recognition.maxAlternatives = 1;
        this.recognition.lang = 'en-US';

        this.recognition.onresult = (event: any) => {
          if (this.monitoringPaused) return;
          let interimTranscript = '';
          let finalTranscript = '';

          for (let i = event.resultIndex; i < event.results.length; ++i) {
            const piece = event.results[i][0]?.transcript || '';
            if (event.results[i].isFinal) {
              finalTranscript += piece;
            } else {
              interimTranscript += piece;
            }
          }

          const timestampSec = (Date.now() - this.startTime) / 1000.0;

          if (interimTranscript.trim() && this.callbacks?.onInterimTranscript) {
            this.callbacks.onInterimTranscript(interimTranscript.trim(), timestampSec, 'Speaker');
          }

          // When Web Audio PCM streaming is active, let server-side mixed Whisper commit authoritative segments
          // so tab + mic speakers never collide or drop. Only commit Web Speech when PCM capture is unavailable.
          const hasActivePcmStream = !!(this.audioProcessor && (this.audioSourceNode || this.micSourceNode));
          if (finalTranscript.trim() && this.callbacks?.onTranscriptChunk && !hasActivePcmStream) {
            this.lastWebSpeechTime = Date.now();
            this.callbacks.onTranscriptChunk(finalTranscript.trim(), timestampSec, 'Speaker', 'webspeech');
          }
        };

        this.recognition.onerror = (e: any) => {
          if (e.error === 'no-speech') return;
          if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
            this.speechDenied = true;
          }
        };

        this.recognition.onend = () => {
          if (this.recognitionRestartTimer) clearTimeout(this.recognitionRestartTimer);
          if (!this.speechDenied && this.mediaStream && this.mediaStream.active) {
            this.recognitionRestartTimer = setTimeout(() => {
              try {
                if (this.mediaStream && this.mediaStream.active && this.recognition) {
                  this.recognition.start();
                }
              } catch (_) {}
            }, 300);
          }
        };

        this.recognition.start();
      } catch (e) {
        console.warn('Speech recognition not initiated:', e);
      }
    }
  }

  stopCapture() {
    this.speechDenied = false;
    this.monitoringPaused = false;
    this.workerTimer.stop();
    if (this.fallbackIntervalId) {
      clearInterval(this.fallbackIntervalId);
      this.fallbackIntervalId = null;
    }
    if (this.recognitionRestartTimer) {
      clearTimeout(this.recognitionRestartTimer);
      this.recognitionRestartTimer = null;
    }
    this.prevRegionThumbMap.clear();
    if (this.audioProcessor) {
      try {
        this.audioProcessor.disconnect();
        this.audioProcessor.onaudioprocess = null;
      } catch (_) {}
      this.audioProcessor = null;
    }
    if (this.audioSourceNode) {
      try { this.audioSourceNode.disconnect(); } catch (_) {}
      this.audioSourceNode = null;
    }
    if (this.micSourceNode) {
      try { this.micSourceNode.disconnect(); } catch (_) {}
      this.micSourceNode = null;
    }
    if (this.mixerGain) {
      try { this.mixerGain.disconnect(); } catch (_) {}
      this.mixerGain = null;
    }
    if (this.silentGain) {
      try { this.silentGain.disconnect(); } catch (_) {}
      this.silentGain = null;
    }
    if (this.audioContext && this.audioContext.state !== 'closed') {
      try { this.audioContext.close(); } catch (_) {}
      this.audioContext = null;
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try { this.mediaRecorder.stop(); } catch (_) {}
      this.mediaRecorder = null;
    }
    if (this.recognition) {
      try { this.recognition.stop(); } catch (_) {}
      this.recognition = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(t => t.stop());
      this.mediaStream = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach(t => t.stop());
      this.micStream = null;
    }
    if (this.videoElement) {
      this.videoElement.pause();
      this.videoElement.srcObject = null;
      this.videoElement = null;
    }
    if (this.callbacks) {
      this.callbacks.onStopped();
      this.callbacks = null;
    }
  }

  isCapturing(): boolean {
    return !!(this.mediaStream && this.mediaStream.active);
  }

  getMediaStream(): MediaStream | null {
    return this.mediaStream;
  }
}

export const mediaCaptureManager = new BrowserMediaCaptureManager();
