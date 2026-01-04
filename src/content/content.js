(function() {
  'use strict';

  if (window.__youtubeAudioProcessorInitialized) return;
  window.__youtubeAudioProcessorInitialized = true;

  let audioContext = null;
  let mediaElementSource = null;
  let processorChain = null;
  let currentSettings = null;
  let isInitialized = false;
  let videoElement = null;

  class AudioProcessorChain {
    constructor(context) {
      this.context = context;
      this.input = context.createGain();
      this.output = context.createGain();
      this.processors = {
        volume: null,
        drc: null,
        eq: null,
        filters: null,
        bwe: null,
        dereverb: null,
        speechEnhance: null,
        ambientSeparation: null
      };
      this.workletLoaded = false;
    }

    async initialize() {
      try {
        const workletUrl = chrome.runtime.getURL('src/audio/worklets/processors.js');
        await this.context.audioWorklet.addModule(workletUrl);
        this.workletLoaded = true;
      } catch (error) {
        console.warn('[YT Audio] AudioWorklet fallback mode:', error.message);
        this.workletLoaded = false;
      }

      this.initializeProcessors();
      this.connectChain();
    }

    initializeProcessors() {
      const ctx = this.context;

      this.processors.volume = {
        enabled: true,
        gain: ctx.createGain(),
        update: (settings) => {
          const vol = settings.mute ? 0 : settings.gain;
          this.processors.volume.gain.gain.setTargetAtTime(vol, ctx.currentTime, 0.01);
        }
      };

      this.processors.drc = {
        enabled: false,
        compressor: ctx.createDynamicsCompressor(),
        makeupGain: ctx.createGain(),
        bypass: ctx.createGain(),
        update: (settings) => {
          const comp = this.processors.drc.compressor;
          comp.threshold.setValueAtTime(settings.threshold, ctx.currentTime);
          comp.ratio.setValueAtTime(settings.ratio, ctx.currentTime);
          comp.attack.setValueAtTime(settings.attack, ctx.currentTime);
          comp.release.setValueAtTime(settings.release, ctx.currentTime);
          comp.knee.setValueAtTime(settings.knee, ctx.currentTime);
          
          const makeupLinear = Math.pow(10, settings.makeupGain / 20);
          this.processors.drc.makeupGain.gain.setTargetAtTime(makeupLinear, ctx.currentTime, 0.01);
        }
      };

      this.processors.eq = {
        enabled: false,
        bands: [],
        update: (settings) => {
          settings.bands.forEach((bandSettings, i) => {
            const filter = this.processors.eq.bands[i];
            if (filter) {
              filter.frequency.setValueAtTime(bandSettings.frequency, ctx.currentTime);
              filter.gain.setValueAtTime(bandSettings.gain, ctx.currentTime);
              filter.Q.setValueAtTime(bandSettings.Q, ctx.currentTime);
              filter.type = bandSettings.type;
            }
          });
        }
      };

      for (let i = 0; i < 10; i++) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'peaking';
        filter.frequency.value = 1000;
        filter.gain.value = 0;
        filter.Q.value = 1.0;
        this.processors.eq.bands.push(filter);
      }

      this.processors.filters = {
        enabled: false,
        highpass: ctx.createBiquadFilter(),
        lowpass: ctx.createBiquadFilter(),
        bandpass: ctx.createBiquadFilter(),
        notch: ctx.createBiquadFilter(),
        update: (settings) => {
          const f = this.processors.filters;
          
          f.highpass.type = 'highpass';
          f.highpass.frequency.setValueAtTime(settings.highpass.frequency, ctx.currentTime);
          f.highpass.Q.setValueAtTime(settings.highpass.Q, ctx.currentTime);
          
          f.lowpass.type = 'lowpass';
          f.lowpass.frequency.setValueAtTime(settings.lowpass.frequency, ctx.currentTime);
          f.lowpass.Q.setValueAtTime(settings.lowpass.Q, ctx.currentTime);
          
          f.bandpass.type = 'bandpass';
          f.bandpass.frequency.setValueAtTime(settings.bandpass.frequency, ctx.currentTime);
          f.bandpass.Q.setValueAtTime(settings.bandpass.Q, ctx.currentTime);
          
          f.notch.type = 'notch';
          f.notch.frequency.setValueAtTime(settings.notch.frequency, ctx.currentTime);
          f.notch.Q.setValueAtTime(settings.notch.Q, ctx.currentTime);
        }
      };

      this.processors.bwe = {
        enabled: false,
        highShelf: ctx.createBiquadFilter(),
        waveshaper: ctx.createWaveShaper(),
        mix: ctx.createGain(),
        dry: ctx.createGain(),
        update: (settings) => {
          const bwe = this.processors.bwe;
          bwe.highShelf.type = 'highshelf';
          bwe.highShelf.frequency.setValueAtTime(8000, ctx.currentTime);
          bwe.highShelf.gain.setValueAtTime(settings.highFreqBoost * 12, ctx.currentTime);
          
          const samples = 44100;
          const curve = new Float32Array(samples);
          const intensity = settings.harmonicGeneration;
          for (let i = 0; i < samples; i++) {
            const normalizedInput = (i * 2 / samples) - 1;
            const harmonicSaturation = Math.tanh(normalizedInput * (1 + intensity * 2));
            curve[i] = harmonicSaturation * (1 + intensity * 0.5);
          }
          bwe.waveshaper.curve = curve;
          
          bwe.mix.gain.setValueAtTime(settings.intensity, ctx.currentTime);
          bwe.dry.gain.setValueAtTime(1 - settings.intensity * 0.3, ctx.currentTime);
        }
      };

      if (this.workletLoaded) {
        this.processors.dereverb = {
          enabled: false,
          worklet: new AudioWorkletNode(ctx, 'dereverb-processor'),
          update: (settings) => {
            this.processors.dereverb.worklet.port.postMessage({
              type: 'updateParams',
              params: settings
            });
          }
        };
      } else {
        this.processors.dereverb = {
          enabled: false,
          highpass: ctx.createBiquadFilter(),
          gate: ctx.createDynamicsCompressor(),
          update: (settings) => {
            const dr = this.processors.dereverb;
            dr.highpass.type = 'highpass';
            dr.highpass.frequency.setValueAtTime(80 + settings.dryWetMix * 200, ctx.currentTime);
            dr.gate.threshold.setValueAtTime(-50 + settings.decayReduction * 30, ctx.currentTime);
            dr.gate.ratio.setValueAtTime(1 + settings.earlyReflections * 3, ctx.currentTime);
          }
        };
      }

      if (this.workletLoaded) {
        this.processors.speechEnhance = {
          enabled: false,
          worklet: new AudioWorkletNode(ctx, 'speech-enhance-processor'),
          presenceBoost: ctx.createBiquadFilter(),
          deEsser: ctx.createBiquadFilter(),
          update: (settings) => {
            const se = this.processors.speechEnhance;
            se.worklet.port.postMessage({
              type: 'updateParams',
              params: settings
            });
            
            se.presenceBoost.type = 'peaking';
            se.presenceBoost.frequency.setValueAtTime(3000, ctx.currentTime);
            se.presenceBoost.gain.setValueAtTime(settings.clarity * 6, ctx.currentTime);
            se.presenceBoost.Q.setValueAtTime(1.0, ctx.currentTime);
            
            se.deEsser.type = 'peaking';
            se.deEsser.frequency.setValueAtTime(6500, ctx.currentTime);
            se.deEsser.gain.setValueAtTime(-settings.deEsser * 8, ctx.currentTime);
            se.deEsser.Q.setValueAtTime(2.0, ctx.currentTime);
          }
        };
      } else {
        this.processors.speechEnhance = {
          enabled: false,
          presenceBoost: ctx.createBiquadFilter(),
          deEsser: ctx.createBiquadFilter(),
          voiceBoostGain: ctx.createGain(),
          update: (settings) => {
            const se = this.processors.speechEnhance;
            se.presenceBoost.type = 'peaking';
            se.presenceBoost.frequency.setValueAtTime(3000, ctx.currentTime);
            se.presenceBoost.gain.setValueAtTime(settings.clarity * 6, ctx.currentTime);
            se.presenceBoost.Q.setValueAtTime(1.0, ctx.currentTime);
            
            se.deEsser.type = 'peaking';
            se.deEsser.frequency.setValueAtTime(6500, ctx.currentTime);
            se.deEsser.gain.setValueAtTime(-settings.deEsser * 8, ctx.currentTime);
            se.deEsser.Q.setValueAtTime(2.0, ctx.currentTime);
            
            const boostLinear = Math.pow(10, settings.voiceBoost / 20);
            se.voiceBoostGain.gain.setTargetAtTime(boostLinear, ctx.currentTime, 0.01);
          }
        };
      }

      if (this.workletLoaded) {
        this.processors.ambientSeparation = {
          enabled: false,
          worklet: new AudioWorkletNode(ctx, 'ambient-separation-processor', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2]
          }),
          update: (settings) => {
            this.processors.ambientSeparation.worklet.port.postMessage({
              type: 'updateParams',
              params: settings
            });
          }
        };
      } else {
        this.processors.ambientSeparation = {
          enabled: false,
          splitter: ctx.createChannelSplitter(2),
          merger: ctx.createChannelMerger(2),
          leftGain: ctx.createGain(),
          rightGain: ctx.createGain(),
          midGain: ctx.createGain(),
          sideGain: ctx.createGain(),
          update: (settings) => {
            const as = this.processors.ambientSeparation;
            as.midGain.gain.setTargetAtTime(settings.directLevel, ctx.currentTime, 0.01);
            as.sideGain.gain.setTargetAtTime(settings.ambientLevel * settings.stereoWidth, ctx.currentTime, 0.01);
          }
        };
      }
    }

    connectChain() {
      this.disconnectAll();
      
      let lastNode = this.input;

      lastNode.connect(this.processors.volume.gain);
      lastNode = this.processors.volume.gain;

      if (this.processors.filters.enabled && currentSettings?.filters?.enabled) {
        const f = this.processors.filters;
        if (currentSettings.filters.highpass.enabled) {
          lastNode.connect(f.highpass);
          lastNode = f.highpass;
        }
        if (currentSettings.filters.lowpass.enabled) {
          lastNode.connect(f.lowpass);
          lastNode = f.lowpass;
        }
        if (currentSettings.filters.bandpass.enabled) {
          lastNode.connect(f.bandpass);
          lastNode = f.bandpass;
        }
        if (currentSettings.filters.notch.enabled) {
          lastNode.connect(f.notch);
          lastNode = f.notch;
        }
      }

      if (this.processors.eq.enabled && currentSettings?.eq?.enabled) {
        this.processors.eq.bands.forEach(band => {
          lastNode.connect(band);
          lastNode = band;
        });
      }

      if (this.processors.drc.enabled && currentSettings?.drc?.enabled) {
        lastNode.connect(this.processors.drc.compressor);
        this.processors.drc.compressor.connect(this.processors.drc.makeupGain);
        lastNode = this.processors.drc.makeupGain;
      }

      if (this.processors.bwe.enabled && currentSettings?.bwe?.enabled) {
        const bwe = this.processors.bwe;
        lastNode.connect(bwe.dry);
        lastNode.connect(bwe.waveshaper);
        bwe.waveshaper.connect(bwe.highShelf);
        bwe.highShelf.connect(bwe.mix);
        
        const bweMerge = this.context.createGain();
        bwe.dry.connect(bweMerge);
        bwe.mix.connect(bweMerge);
        lastNode = bweMerge;
      }

      if (this.processors.dereverb.enabled && currentSettings?.dereverb?.enabled) {
        if (this.workletLoaded && this.processors.dereverb.worklet) {
          lastNode.connect(this.processors.dereverb.worklet);
          lastNode = this.processors.dereverb.worklet;
        } else {
          lastNode.connect(this.processors.dereverb.highpass);
          this.processors.dereverb.highpass.connect(this.processors.dereverb.gate);
          lastNode = this.processors.dereverb.gate;
        }
      }

      if (this.processors.speechEnhance.enabled && currentSettings?.speechEnhance?.enabled) {
        if (this.workletLoaded && this.processors.speechEnhance.worklet) {
          lastNode.connect(this.processors.speechEnhance.worklet);
          this.processors.speechEnhance.worklet.connect(this.processors.speechEnhance.presenceBoost);
        } else {
          lastNode.connect(this.processors.speechEnhance.presenceBoost);
        }
        this.processors.speechEnhance.presenceBoost.connect(this.processors.speechEnhance.deEsser);
        
        if (!this.workletLoaded) {
          this.processors.speechEnhance.deEsser.connect(this.processors.speechEnhance.voiceBoostGain);
          lastNode = this.processors.speechEnhance.voiceBoostGain;
        } else {
          lastNode = this.processors.speechEnhance.deEsser;
        }
      }

      if (this.processors.ambientSeparation.enabled && currentSettings?.ambientSeparation?.enabled) {
        if (this.workletLoaded && this.processors.ambientSeparation.worklet) {
          lastNode.connect(this.processors.ambientSeparation.worklet);
          lastNode = this.processors.ambientSeparation.worklet;
        } else {
          const as = this.processors.ambientSeparation;
          lastNode.connect(as.splitter);
          as.splitter.connect(as.leftGain, 0);
          as.splitter.connect(as.rightGain, 1);
          as.leftGain.connect(as.merger, 0, 0);
          as.rightGain.connect(as.merger, 0, 1);
          lastNode = as.merger;
        }
      }

      lastNode.connect(this.output);
    }

    disconnectAll() {
      try {
        this.input.disconnect();
        this.processors.volume.gain.disconnect();
        this.processors.drc.compressor.disconnect();
        this.processors.drc.makeupGain.disconnect();
        this.processors.eq.bands.forEach(band => band.disconnect());
        this.processors.filters.highpass.disconnect();
        this.processors.filters.lowpass.disconnect();
        this.processors.filters.bandpass.disconnect();
        this.processors.filters.notch.disconnect();
        this.processors.bwe.highShelf.disconnect();
        this.processors.bwe.waveshaper.disconnect();
        this.processors.bwe.mix.disconnect();
        this.processors.bwe.dry.disconnect();
        
        if (this.workletLoaded) {
          if (this.processors.dereverb.worklet) this.processors.dereverb.worklet.disconnect();
          if (this.processors.speechEnhance.worklet) this.processors.speechEnhance.worklet.disconnect();
          if (this.processors.ambientSeparation.worklet) this.processors.ambientSeparation.worklet.disconnect();
        } else {
          this.processors.dereverb.highpass?.disconnect();
          this.processors.dereverb.gate?.disconnect();
          this.processors.ambientSeparation.splitter?.disconnect();
          this.processors.ambientSeparation.merger?.disconnect();
          this.processors.ambientSeparation.leftGain?.disconnect();
          this.processors.ambientSeparation.rightGain?.disconnect();
        }
        
        this.processors.speechEnhance.presenceBoost.disconnect();
        this.processors.speechEnhance.deEsser.disconnect();
        if (this.processors.speechEnhance.voiceBoostGain) {
          this.processors.speechEnhance.voiceBoostGain.disconnect();
        }
      } catch (e) {}
    }

    updateSettings(settings) {
      if (!settings) return;
      
      currentSettings = settings;

      this.processors.volume.update(settings.volume);
      
      this.processors.drc.enabled = settings.drc.enabled;
      if (settings.drc.enabled) {
        this.processors.drc.update(settings.drc);
      }

      this.processors.eq.enabled = settings.eq.enabled;
      if (settings.eq.enabled) {
        this.processors.eq.update(settings.eq);
      }

      this.processors.filters.enabled = settings.filters.enabled;
      if (settings.filters.enabled) {
        this.processors.filters.update(settings.filters);
      }

      this.processors.bwe.enabled = settings.bwe.enabled;
      if (settings.bwe.enabled) {
        this.processors.bwe.update(settings.bwe);
      }

      this.processors.dereverb.enabled = settings.dereverb.enabled;
      if (settings.dereverb.enabled) {
        this.processors.dereverb.update(settings.dereverb);
      }

      this.processors.speechEnhance.enabled = settings.speechEnhance.enabled;
      if (settings.speechEnhance.enabled) {
        this.processors.speechEnhance.update(settings.speechEnhance);
      }

      this.processors.ambientSeparation.enabled = settings.ambientSeparation.enabled;
      if (settings.ambientSeparation.enabled) {
        this.processors.ambientSeparation.update(settings.ambientSeparation);
      }

      this.connectChain();
    }

    getInput() {
      return this.input;
    }

    getOutput() {
      return this.output;
    }
  }

  async function initializeAudioProcessing(video) {
    if (isInitialized && videoElement === video) return;
    
    try {
      if (audioContext) {
        await audioContext.close();
      }

      videoElement = video;
      audioContext = new AudioContext();
      
      mediaElementSource = audioContext.createMediaElementSource(video);
      
      processorChain = new AudioProcessorChain(audioContext);
      await processorChain.initialize();
      
      mediaElementSource.connect(processorChain.getInput());
      processorChain.getOutput().connect(audioContext.destination);
      
      chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }, (settings) => {
        if (settings) {
          processorChain.updateSettings(settings);
        }
      });
      
      isInitialized = true;
      console.log('[YT Audio] Initialized');
      
    } catch (error) {
      console.error('[YT Audio] Init failed:', error);
    }
  }

  function findAndAttachToVideo() {
    const video = document.querySelector('video.html5-main-video') || document.querySelector('video');
    
    if (video && !video.__audioProcessorAttached) {
      video.__audioProcessorAttached = true;
      
      if (video.readyState >= 2) {
        initializeAudioProcessing(video);
      } else {
        video.addEventListener('loadeddata', () => {
          initializeAudioProcessing(video);
        }, { once: true });
      }
    }
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'SETTINGS_UPDATED' && processorChain) {
      processorChain.updateSettings(message.settings);
      sendResponse({ success: true });
    } else if (message.type === 'GET_STATUS') {
      sendResponse({
        initialized: isInitialized,
        contextState: audioContext?.state,
        hasVideo: !!videoElement
      });
    } else if (message.type === 'RESUME_AUDIO') {
      if (audioContext && audioContext.state === 'suspended') {
        audioContext.resume();
      }
      sendResponse({ success: true });
    }
    return true;
  });

  const observer = new MutationObserver(() => {
    findAndAttachToVideo();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });

  if (document.readyState === 'complete') {
    findAndAttachToVideo();
  } else {
    window.addEventListener('load', findAndAttachToVideo);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && audioContext?.state === 'suspended') {
      audioContext.resume();
    }
  });
})();
