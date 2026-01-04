class DeReverbProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.params = {
      dryWetMix: 0.7,
      decayReduction: 0.5,
      earlyReflections: 0.3
    };
    
    this.bufferSize = 2048;
    this.buffer = new Float32Array(this.bufferSize);
    this.bufferIndex = 0;
    this.envelope = 0;
    this.attackCoef = Math.exp(-1 / (sampleRate * 0.001));
    this.releaseCoef = Math.exp(-1 / (sampleRate * 0.05));
    
    this.port.onmessage = (e) => {
      if (e.data.type === 'updateParams') {
        this.params = { ...this.params, ...e.data.params };
      }
    };
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];
    
    if (!input || !input[0]) return true;

    for (let channel = 0; channel < input.length; channel++) {
      const inputChannel = input[channel];
      const outputChannel = output[channel];
      
      for (let i = 0; i < inputChannel.length; i++) {
        const sample = inputChannel[i];
        const absSample = Math.abs(sample);
        
        if (absSample > this.envelope) {
          this.envelope = this.attackCoef * this.envelope + (1 - this.attackCoef) * absSample;
        } else {
          this.envelope = this.releaseCoef * this.envelope + (1 - this.releaseCoef) * absSample;
        }
        
        const gate = Math.min(1, this.envelope * (10 + this.params.decayReduction * 20));
        
        const delayedSample = this.buffer[this.bufferIndex];
        this.buffer[this.bufferIndex] = sample;
        this.bufferIndex = (this.bufferIndex + 1) % this.bufferSize;
        
        const earlyReflectionReduction = 1 - this.params.earlyReflections * 0.5;
        const processed = sample * gate - delayedSample * (1 - gate) * 0.3 * earlyReflectionReduction;
        
        outputChannel[i] = inputChannel[i] * (1 - this.params.dryWetMix) + processed * this.params.dryWetMix;
      }
    }
    
    return true;
  }
}

class SpeechEnhanceProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.params = {
      noiseReduction: 0.5,
      clarity: 0.5,
      deEsser: 0.3,
      voiceBoost: 0
    };
    
    this.noiseFloor = new Float32Array(256);
    this.noiseFloor.fill(0.001);
    this.frameCount = 0;
    this.smoothingFactor = 0.98;
    
    this.port.onmessage = (e) => {
      if (e.data.type === 'updateParams') {
        this.params = { ...this.params, ...e.data.params };
      }
    };
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];
    
    if (!input || !input[0]) return true;

    const voiceGain = Math.pow(10, this.params.voiceBoost / 20);

    for (let channel = 0; channel < input.length; channel++) {
      const inputChannel = input[channel];
      const outputChannel = output[channel];
      
      let rms = 0;
      for (let i = 0; i < inputChannel.length; i++) {
        rms += inputChannel[i] * inputChannel[i];
      }
      rms = Math.sqrt(rms / inputChannel.length);
      
      const noiseGate = Math.min(1, Math.max(0, (rms - 0.001 * this.params.noiseReduction) * 100));
      
      for (let i = 0; i < inputChannel.length; i++) {
        let sample = inputChannel[i] * noiseGate;
        sample *= voiceGain;
        outputChannel[i] = Math.max(-1, Math.min(1, sample));
      }
    }
    
    return true;
  }
}

class AmbientSeparationProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.params = {
      ambientLevel: 0.5,
      directLevel: 1.0,
      stereoWidth: 1.0,
      separation: 0.5
    };
    
    this.correlationBuffer = [];
    this.bufferLength = 128;
    
    this.port.onmessage = (e) => {
      if (e.data.type === 'updateParams') {
        this.params = { ...this.params, ...e.data.params };
      }
    };
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];
    
    if (!input || input.length < 2) {
      if (input && input[0]) {
        for (let i = 0; i < input[0].length; i++) {
          output[0][i] = input[0][i];
          if (output[1]) output[1][i] = input[0][i];
        }
      }
      return true;
    }

    const left = input[0];
    const right = input[1];
    const outLeft = output[0];
    const outRight = output[1];

    for (let i = 0; i < left.length; i++) {
      const mid = (left[i] + right[i]) * 0.5;
      const side = (left[i] - right[i]) * 0.5;
      
      const directMid = mid * this.params.directLevel;
      const ambientSide = side * this.params.ambientLevel * this.params.stereoWidth;
      
      const separationFactor = this.params.separation;
      const processedMid = directMid * (1 + separationFactor * 0.3);
      const processedSide = ambientSide * (1 - separationFactor * 0.2);
      
      outLeft[i] = processedMid + processedSide;
      outRight[i] = processedMid - processedSide;
    }
    
    return true;
  }
}

registerProcessor('dereverb-processor', DeReverbProcessor);
registerProcessor('speech-enhance-processor', SpeechEnhanceProcessor);
registerProcessor('ambient-separation-processor', AmbientSeparationProcessor);
