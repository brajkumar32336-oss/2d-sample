// Synthesized Web Audio API sound effects for Server Defender (zero external assets)
(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastPlayed = {};
    }

    unlock() {
      if (this.muted) return;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    canPlay(key, minGapMs) {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return false;
      const now = performance.now();
      if (this.lastPlayed[key] && now - this.lastPlayed[key] < minGapMs) return false;
      this.lastPlayed[key] = now;
      return true;
    }

    playTone({ freq = 440, endFreq = null, duration = 0.1, type = 'sine', gain = 0.08, delay = 0 }) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
      }
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gain, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    deploy() {
      this.unlock();
      if (!this.canPlay('deploy', 40)) return;
      this.playTone({ freq: 280, endFreq: 560, duration: 0.09, type: 'triangle', gain: 0.1 });
      this.playTone({ freq: 560, endFreq: 840, duration: 0.11, type: 'sine', gain: 0.07, delay: 0.05 });
    }

    upgrade() {
      this.unlock();
      if (!this.canPlay('upgrade', 60)) return;
      this.playTone({ freq: 440, endFreq: 660, duration: 0.1, type: 'triangle', gain: 0.09 });
      this.playTone({ freq: 660, endFreq: 990, duration: 0.14, type: 'sine', gain: 0.09, delay: 0.07 });
    }

    sell() {
      this.unlock();
      if (!this.canPlay('sell', 60)) return;
      this.playTone({ freq: 520, endFreq: 260, duration: 0.12, type: 'triangle', gain: 0.08 });
    }

    shootFirewall() {
      if (!this.canPlay('fw', 70)) return;
      this.playTone({ freq: 760, endFreq: 240, duration: 0.07, type: 'sawtooth', gain: 0.032 });
    }

    shootScanner() {
      if (!this.canPlay('ids', 110)) return;
      this.playTone({ freq: 1180, endFreq: 880, duration: 0.08, type: 'sine', gain: 0.035 });
    }

    pulseRateLimit() {
      if (!this.canPlay('rl', 180)) return;
      this.playTone({ freq: 260, endFreq: 130, duration: 0.16, type: 'triangle', gain: 0.04 });
    }

    threatKill(heavy = false) {
      if (!this.canPlay('kill', 55)) return;
      if (heavy) {
        this.playTone({ freq: 220, endFreq: 58, duration: 0.24, type: 'sawtooth', gain: 0.09 });
        this.playTone({ freq: 520, endFreq: 140, duration: 0.16, type: 'triangle', gain: 0.05, delay: 0.03 });
      } else {
        this.playTone({ freq: 480, endFreq: 190, duration: 0.08, type: 'square', gain: 0.028 });
      }
    }

    honeypotBait() {
      if (!this.canPlay('hp', 140)) return;
      this.playTone({ freq: 620, endFreq: 930, duration: 0.09, type: 'sine', gain: 0.045 });
    }

    serverHit() {
      this.unlock();
      if (!this.canPlay('hit', 140)) return;
      this.playTone({ freq: 170, endFreq: 72, duration: 0.22, type: 'sawtooth', gain: 0.11 });
    }

    serverDown() {
      this.unlock();
      if (!this.canPlay('down', 200)) return;
      this.playTone({ freq: 280, endFreq: 60, duration: 0.5, type: 'sawtooth', gain: 0.14 });
      this.playTone({ freq: 210, endFreq: 52, duration: 0.45, type: 'square', gain: 0.08, delay: 0.12 });
    }

    emp() {
      this.unlock();
      if (!this.canPlay('emp', 150)) return;
      this.playTone({ freq: 420, endFreq: 48, duration: 0.48, type: 'sawtooth', gain: 0.13 });
      this.playTone({ freq: 1200, endFreq: 180, duration: 0.35, type: 'sine', gain: 0.08 });
    }

    patch() {
      this.unlock();
      if (!this.canPlay('patch', 150)) return;
      this.playTone({ freq: 392, endFreq: 523.25, duration: 0.18, type: 'sine', gain: 0.09 });
      this.playTone({ freq: 523.25, endFreq: 659.25, duration: 0.22, type: 'sine', gain: 0.09, delay: 0.09 });
      this.playTone({ freq: 659.25, endFreq: 783.99, duration: 0.28, type: 'triangle', gain: 0.08, delay: 0.18 });
    }

    overclock() {
      this.unlock();
      if (!this.canPlay('oc', 150)) return;
      this.playTone({ freq: 240, endFreq: 960, duration: 0.32, type: 'sawtooth', gain: 0.08 });
      this.playTone({ freq: 480, endFreq: 1280, duration: 0.28, type: 'triangle', gain: 0.06, delay: 0.08 });
    }

    waveStart() {
      this.unlock();
      if (!this.canPlay('wave', 250)) return;
      this.playTone({ freq: 330, duration: 0.14, type: 'triangle', gain: 0.08 });
      this.playTone({ freq: 440, duration: 0.2, type: 'triangle', gain: 0.08, delay: 0.12 });
    }

    waveClear() {
      this.unlock();
      if (!this.canPlay('clear', 250)) return;
      this.playTone({ freq: 523.25, duration: 0.14, type: 'sine', gain: 0.08 });
      this.playTone({ freq: 659.25, duration: 0.14, type: 'sine', gain: 0.08, delay: 0.09 });
      this.playTone({ freq: 783.99, duration: 0.24, type: 'triangle', gain: 0.09, delay: 0.18 });
    }

    error() {
      this.unlock();
      if (!this.canPlay('err', 120)) return;
      this.playTone({ freq: 180, endFreq: 140, duration: 0.09, type: 'square', gain: 0.05 });
    }
  }

  global.SoundEngine = new SoundEngine();
})(window);
