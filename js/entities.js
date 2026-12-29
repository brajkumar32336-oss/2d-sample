// Threat profiles, deployable security resources, active abilities, and wave definitions
(function (global) {
  'use strict';

  const THREAT_TYPES = {
    ddos: {
      id: 'ddos',
      name: 'DDoS Packet',
      color: '#f43f5e',
      glow: 'rgba(244, 63, 94, 0.55)',
      hp: 34,
      speed: 96,
      damage: 10,
      reward: 9,
      score: 25,
      radius: 9,
      desc: 'Fast volumetric flood packet. Dangerous in dense swarms; weak to Rate Limiters and Firewalls.'
    },
    worm: {
      id: 'worm',
      name: 'Phishing Worm',
      color: '#fb923c',
      glow: 'rgba(251, 146, 60, 0.55)',
      hp: 68,
      speed: 68,
      damage: 16,
      reward: 15,
      score: 45,
      radius: 11,
      wobble: true,
      splitsInto: 'ddos',
      splitCount: 2,
      desc: 'Self-propagating worm that weaves along lanes and splits into 2 DDoS packets when neutralized.'
    },
    ransomware: {
      id: 'ransomware',
      name: 'Ransomware',
      color: '#eab308',
      glow: 'rgba(234, 179, 8, 0.5)',
      hp: 165,
      speed: 44,
      damage: 28,
      reward: 24,
      score: 75,
      radius: 14,
      armor: 0.25,
      locksServer: true,
      desc: 'Heavily armored payload (25% mitigation). Locks target server temporarily on breach unless patched.'
    },
    zeroday: {
      id: 'zeroday',
      name: 'Zero-Day Exploit',
      color: '#a78bfa',
      glow: 'rgba(167, 139, 250, 0.65)',
      hp: 84,
      speed: 108,
      damage: 26,
      reward: 28,
      score: 90,
      radius: 11,
      stealth: true,
      desc: 'Cloaked intrusion that evades turrets until revealed by an IDS Scanner or within 95px of a server.'
    },
    botnet: {
      id: 'botnet',
      name: 'Botnet Carrier',
      color: '#ec4899',
      glow: 'rgba(236, 72, 153, 0.65)',
      hp: 480,
      speed: 32,
      damage: 45,
      reward: 75,
      score: 260,
      radius: 20,
      armor: 0.2,
      spawnInterval: 3.4,
      desc: 'Massive command-and-control carrier that periodically injects DDoS packets onto the network.'
    }
  };

  const DEFENSE_TYPES = {
    firewall: {
      id: 'firewall',
      name: 'Firewall',
      shortName: 'FIREWALL',
      role: 'Packet Filter',
      hotkey: '1',
      cost: 50,
      maxCount: 4,
      color: '#22d3ee',
      range: 155,
      damage: 20,
      fireRate: 1.55, // shots/sec
      projectileSpeed: 480,
      maxLevel: 3,
      upgradeCosts: [60, 95],
      desc: 'High-precision filter turret. Solid single-target DPS and clean lane control against all threats.'
    },
    ids: {
      id: 'ids',
      name: 'IDS Scanner',
      shortName: 'IDS SCAN',
      role: 'Reveal +35%',
      hotkey: '2',
      cost: 65,
      maxCount: 2,
      color: '#a78bfa',
      range: 205,
      damage: 9,
      fireRate: 1.1,
      projectileSpeed: 540,
      markBonus: 0.35, // +35% damage taken by marked threats
      revealsStealth: true,
      maxLevel: 3,
      upgradeCosts: [70, 110],
      desc: 'Reveals cloaked Zero-Day exploits in a wide radius and tags threats to take +35% bonus damage.'
    },
    ratelimiter: {
      id: 'ratelimiter',
      name: 'Rate Limiter',
      shortName: 'THROTTLE',
      role: 'AoE Slow',
      hotkey: '3',
      cost: 60,
      maxCount: 2,
      color: '#38bdf8',
      range: 135,
      damage: 11,
      fireRate: 0.9,
      slowFactor: 0.5, // 50% speed
      slowDuration: 2.0,
      aoePulse: true,
      maxLevel: 3,
      upgradeCosts: [65, 105],
      desc: 'Emits throttling waves that cut threat speed by up to 55% and chip away at clustered swarms.'
    },
    honeypot: {
      id: 'honeypot',
      name: 'Honeypot',
      shortName: 'HONEYPOT',
      role: 'Lure +CR',
      hotkey: '4',
      cost: 45,
      maxCount: 2,
      color: '#fbbf24',
      range: 145,
      damage: 16,
      fireRate: 1.4,
      lureCapacity: 7,
      baitBonusCR: 8,
      maxLevel: 3,
      upgradeCosts: [55, 85],
      desc: 'Decoy server that lures nearby threats away from real servers, traps them, and extracts +CR intel.'
    },
    patcher: {
      id: 'patcher',
      name: 'Auto-Patcher',
      shortName: 'PATCHER',
      role: 'Heal +Haste',
      hotkey: '5',
      cost: 85,
      maxCount: 2,
      color: '#34d399',
      range: 220,
      healPerSec: 4.5,
      hasteBonus: 0.25, // +25% fire rate to nearby defenses
      maxLevel: 3,
      upgradeCosts: [85, 130],
      desc: 'Repairs damaged core servers in range and overclocks adjacent defenses by +25% fire rate.'
    }
  };

  const DEFENSE_ORDER = ['firewall', 'ids', 'ratelimiter', 'honeypot', 'patcher'];

  const ABILITIES = {
    emp: {
      id: 'emp',
      name: 'EMP Scrub',
      shortName: 'EMP SCRUB',
      hotkey: 'Q',
      cost: 40,
      cooldown: 16,
      color: '#38bdf8',
      radius: 190,
      damage: 72,
      stunDuration: 2.6,
      targeted: true,
      role: 'Stun AoE'
    },
    patch: {
      id: 'patch',
      name: 'Emerg. Patch',
      shortName: 'E-PATCH',
      hotkey: 'E',
      cost: 35,
      cooldown: 20,
      color: '#34d399',
      healAmount: 38,
      targeted: false,
      role: 'Heal All'
    },
    overclock: {
      id: 'overclock',
      name: 'Overclock',
      shortName: 'OVERCLOCK',
      hotkey: 'R',
      cost: 45,
      cooldown: 22,
      color: '#fbbf24',
      duration: 6.5,
      fireRateMult: 1.85,
      targeted: false,
      role: '+85% RoF'
    }
  };

  const ABILITY_ORDER = ['emp', 'patch', 'overclock'];

  function getDefenseStats(typeId, level) {
    const base = DEFENSE_TYPES[typeId];
    const lvl = level - 1;
    return {
      damage: Math.round((base.damage || 0) * Math.pow(1.42, lvl)),
      range: Math.round(base.range * (1 + lvl * 0.12)),
      fireRate: +(base.fireRate ? base.fireRate * (1 + lvl * 0.18) : 0).toFixed(2),
      slowFactor: base.slowFactor ? Math.max(0.32, +(base.slowFactor - lvl * 0.08).toFixed(2)) : 0,
      markBonus: base.markBonus ? +(base.markBonus + lvl * 0.12).toFixed(2) : 0,
      healPerSec: base.healPerSec ? +(base.healPerSec * (1 + lvl * 0.55)).toFixed(1) : 0,
      hasteBonus: base.hasteBonus ? +(base.hasteBonus + lvl * 0.1).toFixed(2) : 0,
      baitBonusCR: base.baitBonusCR ? base.baitBonusCR + lvl * 5 : 0,
      lureCapacity: base.lureCapacity ? base.lureCapacity + lvl * 4 : 0
    };
  }

  // Hand-tuned 10-wave progression + procedural endless waves beyond 10
  function getWaveDefinition(waveNum, mapDifficulty = 1) {
    const hpScale = (1 + (waveNum - 1) * 0.14) * (0.9 + mapDifficulty * 0.14);
    const groups = [];
    let summary = '';

    if (waveNum === 1) {
      groups.push({ type: 'ddos', count: 8, interval: 0.95, delay: 0.3 });
      summary = 'DDoS packet probe detected';
    } else if (waveNum === 2) {
      groups.push({ type: 'ddos', count: 10, interval: 0.8, delay: 0.2 });
      groups.push({ type: 'worm', count: 3, interval: 1.5, delay: 3.0 });
      summary = 'Phishing worms mixed with DDoS burst';
    } else if (waveNum === 3) {
      groups.push({ type: 'worm', count: 5, interval: 1.25, delay: 0.2 });
      groups.push({ type: 'ransomware', count: 2, interval: 2.6, delay: 2.0 });
      groups.push({ type: 'ddos', count: 8, interval: 0.6, delay: 5.2 });
      summary = 'Armored Ransomware approaching!';
    } else if (waveNum === 4) {
      groups.push({ type: 'ddos', count: 12, interval: 0.5, delay: 0.2 });
      groups.push({ type: 'zeroday', count: 4, interval: 1.6, delay: 2.2 });
      groups.push({ type: 'worm', count: 4, interval: 1.2, delay: 4.5 });
      summary = 'Stealth Zero-Day exploits detected — deploy IDS!';
    } else if (waveNum === 5) {
      groups.push({ type: 'botnet', count: 1, interval: 1.0, delay: 0.4 });
      groups.push({ type: 'ddos', count: 10, interval: 0.65, delay: 1.5 });
      groups.push({ type: 'ransomware', count: 2, interval: 2.8, delay: 3.6 });
      summary = 'BOSS: Botnet Carrier breached perimeter!';
    } else if (waveNum === 6) {
      groups.push({ type: 'zeroday', count: 6, interval: 1.25, delay: 0.2 });
      groups.push({ type: 'worm', count: 7, interval: 1.0, delay: 2.0 });
      groups.push({ type: 'ransomware', count: 3, interval: 2.2, delay: 4.8 });
      summary = 'Coordinated stealth & worm assault';
    } else if (waveNum === 7) {
      groups.push({ type: 'ddos', count: 20, interval: 0.35, delay: 0.2 });
      groups.push({ type: 'ransomware', count: 4, interval: 2.0, delay: 2.5 });
      groups.push({ type: 'zeroday', count: 5, interval: 1.15, delay: 5.0 });
      summary = 'Massive volumetric flood + Ransomware escorts';
    } else if (waveNum === 8) {
      groups.push({ type: 'botnet', count: 1, interval: 1.0, delay: 0.3 });
      groups.push({ type: 'zeroday', count: 6, interval: 1.1, delay: 2.2 });
      groups.push({ type: 'worm', count: 8, interval: 0.9, delay: 3.5 });
      groups.push({ type: 'botnet', count: 1, interval: 1.0, delay: 8.5 });
      summary = 'Dual Botnet Carriers incoming!';
    } else if (waveNum === 9) {
      groups.push({ type: 'ransomware', count: 6, interval: 1.7, delay: 0.2 });
      groups.push({ type: 'zeroday', count: 8, interval: 0.9, delay: 2.4 });
      groups.push({ type: 'ddos', count: 22, interval: 0.3, delay: 4.2 });
      summary = 'Zero-Day swarm backed by heavy Ransomware';
    } else if (waveNum === 10) {
      groups.push({ type: 'botnet', count: 2, interval: 4.0, delay: 0.2 });
      groups.push({ type: 'ransomware', count: 5, interval: 1.8, delay: 2.0 });
      groups.push({ type: 'zeroday', count: 9, interval: 0.85, delay: 3.6 });
      groups.push({ type: 'worm', count: 8, interval: 0.85, delay: 6.2 });
      summary = 'FINAL WAVE: Full-spectrum APT invasion!';
    } else {
      // Endless scaling waves
      const extra = waveNum - 10;
      groups.push({ type: 'ddos', count: 16 + extra * 3, interval: 0.28, delay: 0.2 });
      groups.push({ type: 'worm', count: 6 + extra, interval: 0.85, delay: 1.8 });
      groups.push({ type: 'ransomware', count: 4 + Math.floor(extra * 0.8), interval: 1.6, delay: 2.8 });
      groups.push({ type: 'zeroday', count: 6 + extra, interval: 0.85, delay: 3.8 });
      groups.push({ type: 'botnet', count: 1 + Math.floor(extra / 2), interval: 4.2, delay: 1.2 });
      summary = `ENDLESS BREACH TIER ${extra} — Hold the cluster!`;
    }

    const waveReward = 45 + waveNum * 12;
    return { waveNum, groups, hpScale, reward: waveReward, summary };
  }

  global.GameData = {
    THREAT_TYPES,
    DEFENSE_TYPES,
    DEFENSE_ORDER,
    ABILITIES,
    ABILITY_ORDER,
    getDefenseStats,
    getWaveDefinition
  };
})(window);
