let settings = null;
let presets = {};

document.addEventListener('DOMContentLoaded', async () => {
  await loadSettings();
  await loadPresets();
  initializeUI();
  attachEventListeners();
  updateStatus();
});

async function loadSettings() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }, (response) => {
      settings = response;
      resolve();
    });
  });
}

async function loadPresets() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'GET_PRESETS' }, (response) => {
      presets = response || {};
      updatePresetSelect();
      resolve();
    });
  });
}

function updatePresetSelect() {
  const select = document.getElementById('preset-select');
  select.innerHTML = '<option value="">Select Preset</option>';
  Object.keys(presets).forEach(name => {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    select.appendChild(option);
  });
}

function initializeUI() {
  updateVolumeUI();
  updateDRCUI();
  updateEQUI();
  updateFiltersUI();
  updateBWEUI();
  updateDeReverbUI();
  updateSpeechUI();
  updateAmbientUI();
  updateToggleButtons();
}

function updateVolumeUI() {
  const vol = settings.volume;
  document.getElementById('volume-gain').value = vol.gain * 100;
  document.getElementById('volume-gain-display').textContent = Math.round(vol.gain * 100);
  document.getElementById('volume-mute').classList.toggle('active', vol.mute);
}

function updateDRCUI() {
  const drc = settings.drc;
  document.getElementById('drc-threshold').value = drc.threshold;
  document.getElementById('drc-threshold-display').textContent = `${drc.threshold}dB`;
  document.getElementById('drc-ratio').value = drc.ratio;
  document.getElementById('drc-ratio-display').textContent = `${drc.ratio}:1`;
  document.getElementById('drc-attack').value = drc.attack * 1000;
  document.getElementById('drc-attack-display').textContent = `${Math.round(drc.attack * 1000)}ms`;
  document.getElementById('drc-release').value = drc.release * 1000;
  document.getElementById('drc-release-display').textContent = `${Math.round(drc.release * 1000)}ms`;
  document.getElementById('drc-knee').value = drc.knee;
  document.getElementById('drc-knee-display').textContent = `${drc.knee}dB`;
  document.getElementById('drc-makeup').value = drc.makeupGain;
  document.getElementById('drc-makeup-display').textContent = `${drc.makeupGain}dB`;
}

function updateEQUI() {
  const bands = settings.eq.bands;
  document.querySelectorAll('.eq-band').forEach((bandEl, i) => {
    const slider = bandEl.querySelector('.eq-slider');
    slider.value = bands[i].gain;
  });
}

function updateFiltersUI() {
  const f = settings.filters;
  document.getElementById('filter-hp-enabled').checked = f.highpass.enabled;
  document.getElementById('filter-hp-freq').value = f.highpass.frequency;
  document.getElementById('filter-hp-freq-display').textContent = `${f.highpass.frequency}Hz`;
  
  document.getElementById('filter-lp-enabled').checked = f.lowpass.enabled;
  document.getElementById('filter-lp-freq').value = f.lowpass.frequency;
  document.getElementById('filter-lp-freq-display').textContent = formatFreq(f.lowpass.frequency);
  
  document.getElementById('filter-notch-enabled').checked = f.notch.enabled;
  document.getElementById('filter-notch-freq').value = f.notch.frequency;
  document.getElementById('filter-notch-freq-display').textContent = `${f.notch.frequency}Hz`;
}

function updateBWEUI() {
  const bwe = settings.bwe;
  document.getElementById('bwe-intensity').value = bwe.intensity * 100;
  document.getElementById('bwe-intensity-display').textContent = `${Math.round(bwe.intensity * 100)}%`;
  document.getElementById('bwe-highfreq').value = bwe.highFreqBoost * 100;
  document.getElementById('bwe-highfreq-display').textContent = `${Math.round(bwe.highFreqBoost * 100)}%`;
  document.getElementById('bwe-harmonics').value = bwe.harmonicGeneration * 100;
  document.getElementById('bwe-harmonics-display').textContent = `${Math.round(bwe.harmonicGeneration * 100)}%`;
}

function updateDeReverbUI() {
  const dr = settings.dereverb;
  document.getElementById('dereverb-drywet').value = dr.dryWetMix * 100;
  document.getElementById('dereverb-drywet-display').textContent = `${Math.round(dr.dryWetMix * 100)}%`;
  document.getElementById('dereverb-decay').value = dr.decayReduction * 100;
  document.getElementById('dereverb-decay-display').textContent = `${Math.round(dr.decayReduction * 100)}%`;
  document.getElementById('dereverb-early').value = dr.earlyReflections * 100;
  document.getElementById('dereverb-early-display').textContent = `${Math.round(dr.earlyReflections * 100)}%`;
}

function updateSpeechUI() {
  const sp = settings.speechEnhance;
  document.getElementById('speech-noise').value = sp.noiseReduction * 100;
  document.getElementById('speech-noise-display').textContent = `${Math.round(sp.noiseReduction * 100)}%`;
  document.getElementById('speech-clarity').value = sp.clarity * 100;
  document.getElementById('speech-clarity-display').textContent = `${Math.round(sp.clarity * 100)}%`;
  document.getElementById('speech-deesser').value = sp.deEsser * 100;
  document.getElementById('speech-deesser-display').textContent = `${Math.round(sp.deEsser * 100)}%`;
  document.getElementById('speech-boost').value = sp.voiceBoost;
  document.getElementById('speech-boost-display').textContent = `${sp.voiceBoost}dB`;
}

function updateAmbientUI() {
  const amb = settings.ambientSeparation;
  document.getElementById('ambient-level').value = amb.ambientLevel * 100;
  document.getElementById('ambient-level-display').textContent = `${Math.round(amb.ambientLevel * 100)}%`;
  document.getElementById('ambient-direct').value = amb.directLevel * 100;
  document.getElementById('ambient-direct-display').textContent = `${Math.round(amb.directLevel * 100)}%`;
  document.getElementById('ambient-width').value = amb.stereoWidth * 100;
  document.getElementById('ambient-width-display').textContent = `${Math.round(amb.stereoWidth * 100)}%`;
  document.getElementById('ambient-separation').value = amb.separation * 100;
  document.getElementById('ambient-separation-display').textContent = `${Math.round(amb.separation * 100)}%`;
}

function updateToggleButtons() {
  document.querySelectorAll('.toggle-btn').forEach(btn => {
    const module = btn.dataset.module;
    const isEnabled = settings[module]?.enabled ?? false;
    btn.classList.toggle('active', isEnabled);
    btn.textContent = isEnabled ? 'ON' : 'OFF';
  });
}

function formatFreq(freq) {
  return freq >= 1000 ? `${(freq / 1000).toFixed(freq >= 10000 ? 0 : 1)}kHz` : `${freq}Hz`;
}

function attachEventListeners() {
  document.querySelectorAll('.toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const module = btn.dataset.module;
      settings[module].enabled = !settings[module].enabled;
      updateToggleButtons();
      saveSettings();
    });
  });

  document.getElementById('volume-gain').addEventListener('input', (e) => {
    settings.volume.gain = e.target.value / 100;
    document.getElementById('volume-gain-display').textContent = e.target.value;
    saveSettings();
  });

  document.getElementById('volume-mute').addEventListener('click', () => {
    settings.volume.mute = !settings.volume.mute;
    document.getElementById('volume-mute').classList.toggle('active', settings.volume.mute);
    saveSettings();
  });

  document.getElementById('drc-threshold').addEventListener('input', (e) => {
    settings.drc.threshold = parseInt(e.target.value);
    document.getElementById('drc-threshold-display').textContent = `${e.target.value}dB`;
    saveSettings();
  });

  document.getElementById('drc-ratio').addEventListener('input', (e) => {
    settings.drc.ratio = parseInt(e.target.value);
    document.getElementById('drc-ratio-display').textContent = `${e.target.value}:1`;
    saveSettings();
  });

  document.getElementById('drc-attack').addEventListener('input', (e) => {
    settings.drc.attack = e.target.value / 1000;
    document.getElementById('drc-attack-display').textContent = `${e.target.value}ms`;
    saveSettings();
  });

  document.getElementById('drc-release').addEventListener('input', (e) => {
    settings.drc.release = e.target.value / 1000;
    document.getElementById('drc-release-display').textContent = `${e.target.value}ms`;
    saveSettings();
  });

  document.getElementById('drc-knee').addEventListener('input', (e) => {
    settings.drc.knee = parseInt(e.target.value);
    document.getElementById('drc-knee-display').textContent = `${e.target.value}dB`;
    saveSettings();
  });

  document.getElementById('drc-makeup').addEventListener('input', (e) => {
    settings.drc.makeupGain = parseInt(e.target.value);
    document.getElementById('drc-makeup-display').textContent = `${e.target.value}dB`;
    saveSettings();
  });

  document.querySelectorAll('.eq-band').forEach((bandEl, i) => {
    const slider = bandEl.querySelector('.eq-slider');
    slider.addEventListener('input', () => {
      settings.eq.bands[i].gain = parseInt(slider.value);
      saveSettings();
    });
  });

  document.getElementById('eq-reset').addEventListener('click', () => {
    settings.eq.bands.forEach(band => band.gain = 0);
    updateEQUI();
    saveSettings();
  });

  document.getElementById('filter-hp-enabled').addEventListener('change', (e) => {
    settings.filters.highpass.enabled = e.target.checked;
    saveSettings();
  });

  document.getElementById('filter-hp-freq').addEventListener('input', (e) => {
    settings.filters.highpass.frequency = parseInt(e.target.value);
    document.getElementById('filter-hp-freq-display').textContent = `${e.target.value}Hz`;
    saveSettings();
  });

  document.getElementById('filter-lp-enabled').addEventListener('change', (e) => {
    settings.filters.lowpass.enabled = e.target.checked;
    saveSettings();
  });

  document.getElementById('filter-lp-freq').addEventListener('input', (e) => {
    settings.filters.lowpass.frequency = parseInt(e.target.value);
    document.getElementById('filter-lp-freq-display').textContent = formatFreq(parseInt(e.target.value));
    saveSettings();
  });

  document.getElementById('filter-notch-enabled').addEventListener('change', (e) => {
    settings.filters.notch.enabled = e.target.checked;
    saveSettings();
  });

  document.getElementById('filter-notch-freq').addEventListener('input', (e) => {
    settings.filters.notch.frequency = parseInt(e.target.value);
    document.getElementById('filter-notch-freq-display').textContent = `${e.target.value}Hz`;
    saveSettings();
  });

  document.getElementById('bwe-intensity').addEventListener('input', (e) => {
    settings.bwe.intensity = e.target.value / 100;
    document.getElementById('bwe-intensity-display').textContent = `${e.target.value}%`;
    saveSettings();
  });

  document.getElementById('bwe-highfreq').addEventListener('input', (e) => {
    settings.bwe.highFreqBoost = e.target.value / 100;
    document.getElementById('bwe-highfreq-display').textContent = `${e.target.value}%`;
    saveSettings();
  });

  document.getElementById('bwe-harmonics').addEventListener('input', (e) => {
    settings.bwe.harmonicGeneration = e.target.value / 100;
    document.getElementById('bwe-harmonics-display').textContent = `${e.target.value}%`;
    saveSettings();
  });

  document.getElementById('dereverb-drywet').addEventListener('input', (e) => {
    settings.dereverb.dryWetMix = e.target.value / 100;
    document.getElementById('dereverb-drywet-display').textContent = `${e.target.value}%`;
    saveSettings();
  });

  document.getElementById('dereverb-decay').addEventListener('input', (e) => {
    settings.dereverb.decayReduction = e.target.value / 100;
    document.getElementById('dereverb-decay-display').textContent = `${e.target.value}%`;
    saveSettings();
  });

  document.getElementById('dereverb-early').addEventListener('input', (e) => {
    settings.dereverb.earlyReflections = e.target.value / 100;
    document.getElementById('dereverb-early-display').textContent = `${e.target.value}%`;
    saveSettings();
  });

  document.getElementById('speech-noise').addEventListener('input', (e) => {
    settings.speechEnhance.noiseReduction = e.target.value / 100;
    document.getElementById('speech-noise-display').textContent = `${e.target.value}%`;
    saveSettings();
  });

  document.getElementById('speech-clarity').addEventListener('input', (e) => {
    settings.speechEnhance.clarity = e.target.value / 100;
    document.getElementById('speech-clarity-display').textContent = `${e.target.value}%`;
    saveSettings();
  });

  document.getElementById('speech-deesser').addEventListener('input', (e) => {
    settings.speechEnhance.deEsser = e.target.value / 100;
    document.getElementById('speech-deesser-display').textContent = `${e.target.value}%`;
    saveSettings();
  });

  document.getElementById('speech-boost').addEventListener('input', (e) => {
    settings.speechEnhance.voiceBoost = parseInt(e.target.value);
    document.getElementById('speech-boost-display').textContent = `${e.target.value}dB`;
    saveSettings();
  });

  document.getElementById('ambient-level').addEventListener('input', (e) => {
    settings.ambientSeparation.ambientLevel = e.target.value / 100;
    document.getElementById('ambient-level-display').textContent = `${e.target.value}%`;
    saveSettings();
  });

  document.getElementById('ambient-direct').addEventListener('input', (e) => {
    settings.ambientSeparation.directLevel = e.target.value / 100;
    document.getElementById('ambient-direct-display').textContent = `${e.target.value}%`;
    saveSettings();
  });

  document.getElementById('ambient-width').addEventListener('input', (e) => {
    settings.ambientSeparation.stereoWidth = e.target.value / 100;
    document.getElementById('ambient-width-display').textContent = `${e.target.value}%`;
    saveSettings();
  });

  document.getElementById('ambient-separation').addEventListener('input', (e) => {
    settings.ambientSeparation.separation = e.target.value / 100;
    document.getElementById('ambient-separation-display').textContent = `${e.target.value}%`;
    saveSettings();
  });

  document.getElementById('preset-select').addEventListener('change', (e) => {
    if (e.target.value && presets[e.target.value]) {
      settings = JSON.parse(JSON.stringify(presets[e.target.value]));
      initializeUI();
      saveSettings();
    }
  });

  document.getElementById('save-preset').addEventListener('click', () => {
    document.getElementById('preset-modal').classList.add('active');
    document.getElementById('preset-name').focus();
  });

  document.getElementById('preset-cancel').addEventListener('click', () => {
    document.getElementById('preset-modal').classList.remove('active');
    document.getElementById('preset-name').value = '';
  });

  document.getElementById('preset-save').addEventListener('click', () => {
    const name = document.getElementById('preset-name').value.trim();
    if (name) {
      chrome.runtime.sendMessage({
        type: 'SAVE_PRESET',
        name: name,
        settings: settings
      }, () => {
        presets[name] = JSON.parse(JSON.stringify(settings));
        updatePresetSelect();
        document.getElementById('preset-modal').classList.remove('active');
        document.getElementById('preset-name').value = '';
      });
    }
  });

  document.getElementById('preset-name').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      document.getElementById('preset-save').click();
    }
  });
}

function saveSettings() {
  chrome.runtime.sendMessage({
    type: 'SAVE_SETTINGS',
    settings: settings
  });
}

async function updateStatus() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.url && tab.url.includes('youtube.com')) {
      chrome.tabs.sendMessage(tab.id, { type: 'GET_STATUS' }, (response) => {
        if (chrome.runtime.lastError) {
          document.getElementById('status').textContent = 'Waiting for YouTube video...';
          return;
        }
        if (response && response.initialized) {
          document.getElementById('status').textContent = 'Connected to YouTube audio';
        } else {
          document.getElementById('status').textContent = 'Waiting for video to load...';
        }
      });
    } else {
      document.getElementById('status').textContent = 'Open YouTube to use audio processing';
    }
  } catch (e) {
    document.getElementById('status').textContent = 'Ready';
  }
}
