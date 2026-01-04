chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.type) {
    case 'GET_SETTINGS':
      chrome.storage.local.get(['audioSettings'], (result) => {
        sendResponse(result.audioSettings || getDefaultSettings());
      });
      return true;

    case 'SAVE_SETTINGS':
      chrome.storage.local.set({ audioSettings: message.settings }, () => {
        chrome.tabs.query({ url: ['*://www.youtube.com/*', '*://youtube.com/*'] }, (tabs) => {
          tabs.forEach(tab => {
            chrome.tabs.sendMessage(tab.id, {
              type: 'SETTINGS_UPDATED',
              settings: message.settings
            }).catch(() => {});
          });
        });
        sendResponse({ success: true });
      });
      return true;

    case 'GET_PRESETS':
      chrome.storage.local.get(['presets'], (result) => {
        sendResponse(result.presets || getDefaultPresets());
      });
      return true;

    case 'SAVE_PRESET':
      chrome.storage.local.get(['presets'], (result) => {
        const presets = result.presets || getDefaultPresets();
        presets[message.name] = message.settings;
        chrome.storage.local.set({ presets }, () => {
          sendResponse({ success: true });
        });
      });
      return true;

    case 'DELETE_PRESET':
      chrome.storage.local.get(['presets'], (result) => {
        const presets = result.presets || {};
        delete presets[message.name];
        chrome.storage.local.set({ presets }, () => {
          sendResponse({ success: true });
        });
      });
      return true;
  }
});

function getDefaultSettings() {
  return {
    enabled: true,
    
    volume: {
      enabled: true,
      gain: 1.0,
      mute: false
    },

    drc: {
      enabled: false,
      threshold: -24,
      ratio: 4,
      attack: 0.003,
      release: 0.25,
      knee: 30,
      makeupGain: 0
    },

    eq: {
      enabled: false,
      bands: [
        { frequency: 32, gain: 0, Q: 1.0, type: 'lowshelf' },
        { frequency: 64, gain: 0, Q: 1.0, type: 'peaking' },
        { frequency: 125, gain: 0, Q: 1.0, type: 'peaking' },
        { frequency: 250, gain: 0, Q: 1.0, type: 'peaking' },
        { frequency: 500, gain: 0, Q: 1.0, type: 'peaking' },
        { frequency: 1000, gain: 0, Q: 1.0, type: 'peaking' },
        { frequency: 2000, gain: 0, Q: 1.0, type: 'peaking' },
        { frequency: 4000, gain: 0, Q: 1.0, type: 'peaking' },
        { frequency: 8000, gain: 0, Q: 1.0, type: 'peaking' },
        { frequency: 16000, gain: 0, Q: 1.0, type: 'highshelf' }
      ]
    },

    filters: {
      enabled: false,
      highpass: { enabled: false, frequency: 80, Q: 0.707 },
      lowpass: { enabled: false, frequency: 16000, Q: 0.707 },
      bandpass: { enabled: false, frequency: 1000, Q: 1.0 },
      notch: { enabled: false, frequency: 60, Q: 10 }
    },

    bwe: {
      enabled: false,
      intensity: 0.5,
      highFreqBoost: 0.3,
      harmonicGeneration: 0.2
    },

    dereverb: {
      enabled: false,
      dryWetMix: 0.7,
      decayReduction: 0.5,
      earlyReflections: 0.3
    },

    speechEnhance: {
      enabled: false,
      noiseReduction: 0.5,
      clarity: 0.5,
      deEsser: 0.3,
      voiceBoost: 0.0
    },

    ambientSeparation: {
      enabled: false,
      ambientLevel: 0.5,
      directLevel: 1.0,
      stereoWidth: 1.0,
      separation: 0.5
    }
  };
}

function getDefaultPresets() {
  return {
    'Flat': getDefaultSettings(),
    'Voice Clarity': {
      ...getDefaultSettings(),
      eq: {
        enabled: true,
        bands: [
          { frequency: 32, gain: -3, Q: 1.0, type: 'lowshelf' },
          { frequency: 64, gain: -2, Q: 1.0, type: 'peaking' },
          { frequency: 125, gain: 0, Q: 1.0, type: 'peaking' },
          { frequency: 250, gain: 1, Q: 1.0, type: 'peaking' },
          { frequency: 500, gain: 2, Q: 1.0, type: 'peaking' },
          { frequency: 1000, gain: 3, Q: 1.0, type: 'peaking' },
          { frequency: 2000, gain: 4, Q: 1.0, type: 'peaking' },
          { frequency: 4000, gain: 3, Q: 1.0, type: 'peaking' },
          { frequency: 8000, gain: 2, Q: 1.0, type: 'peaking' },
          { frequency: 16000, gain: 0, Q: 1.0, type: 'highshelf' }
        ]
      },
      speechEnhance: {
        enabled: true,
        noiseReduction: 0.4,
        clarity: 0.6,
        deEsser: 0.3,
        voiceBoost: 3
      }
    },
    'Bass Boost': {
      ...getDefaultSettings(),
      eq: {
        enabled: true,
        bands: [
          { frequency: 32, gain: 6, Q: 1.0, type: 'lowshelf' },
          { frequency: 64, gain: 5, Q: 1.0, type: 'peaking' },
          { frequency: 125, gain: 4, Q: 1.0, type: 'peaking' },
          { frequency: 250, gain: 2, Q: 1.0, type: 'peaking' },
          { frequency: 500, gain: 0, Q: 1.0, type: 'peaking' },
          { frequency: 1000, gain: 0, Q: 1.0, type: 'peaking' },
          { frequency: 2000, gain: 0, Q: 1.0, type: 'peaking' },
          { frequency: 4000, gain: 0, Q: 1.0, type: 'peaking' },
          { frequency: 8000, gain: 0, Q: 1.0, type: 'peaking' },
          { frequency: 16000, gain: 0, Q: 1.0, type: 'highshelf' }
        ]
      }
    },
    'Podcast Mode': {
      ...getDefaultSettings(),
      drc: {
        enabled: true,
        threshold: -20,
        ratio: 4,
        attack: 0.003,
        release: 0.25,
        knee: 30,
        makeupGain: 6
      },
      filters: {
        enabled: true,
        highpass: { enabled: true, frequency: 100, Q: 0.707 },
        lowpass: { enabled: false, frequency: 16000, Q: 0.707 },
        bandpass: { enabled: false, frequency: 1000, Q: 1.0 },
        notch: { enabled: false, frequency: 60, Q: 10 }
      },
      speechEnhance: {
        enabled: true,
        noiseReduction: 0.5,
        clarity: 0.5,
        deEsser: 0.4,
        voiceBoost: 2
      }
    }
  };
}

self.getDefaultSettings = getDefaultSettings;
self.getDefaultPresets = getDefaultPresets;
