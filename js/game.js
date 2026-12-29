// Core simulation engine and 2D Canvas renderer for Server Defender
(function (global) {
  'use strict';

  const { WORLD_W, WORLD_H, MAPS, buildSampledPath, samplePointAtDistance } = global.MapData;
  const { THREAT_TYPES, DEFENSE_TYPES, ABILITIES, getDefenseStats, getWaveDefinition } = global.GameData;
  const SFX = global.SoundEngine;

  const MAX_STANDARD_WAVES = 10;

  class ServerDefenderGame {
    constructor(canvas, onStateChange) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.onStateChange = onStateChange || (() => {});

      this.dpr = 1;
      this.viewScale = 1;
      this.viewOffsetX = 0;
      this.viewOffsetY = 0;

      this.mode = 'title'; // title | playing | paused | gameover | victory
      this.endless = false;
      this.paused = false;
      this.speedMult = 1;

      this.mapIndex = 0;
      this.map = MAPS[0];
      this.sampledPaths = [];
      this.servers = [];
      this.pads = [];

      // Economy & Resources
      this.credits = 230;
      this.maxSlots = 10;
      this.score = 0;
      this.energy = 100;
      this.maxEnergy = 100;
      this.overclockTimer = 0;
      this.abilityCooldowns = { emp: 0, patch: 0, overclock: 0 };

      // Wave tracking
      this.waveNum = 0;
      this.waveActive = false;
      this.betweenWaveTimer = 0;
      this.spawnQueue = [];
      this.waveTotalSpawn = 0;
      this.waveSpawned = 0;
      this.kills = 0;
      this.totalEarned = 0;
      this.breaches = 0;

      // Active entities
      this.defenses = [];
      this.threats = [];
      this.obstacles = [];
      this.hazards = [];
      this.projectiles = [];
      this.particles = [];
      this.rings = [];
      this.floaters = [];
      this.beams = [];

      // Spawn static hazard obstacles on key network lanes to threaten nearby servers
      const obsLabels = ['BAD RELAY', 'TROJAN NODE', 'FAULT BLOCK'];
      const pathStep = Math.max(1, Math.floor(this.sampledPaths.length / 2));
      for (let i = 0; i < Math.min(3, this.sampledPaths.length); i++) {
        const p = this.sampledPaths[(i * pathStep) % this.sampledPaths.length];
        const pt = samplePointAtDistance(p.sampled, p.sampled.totalLength * (0.48 + (i % 2) * 0.14));
        const srv = this.servers.find((s) => s.id === p.serverId) || this.servers[0];
        this.obstacles.push({
          id: i + 1,
          label: obsLabels[i % obsLabels.length],
          x: pt.x,
          y: pt.y,
          radius: 17,
          hp: 95,
          maxHp: 95,
          drainPerSec: 1.4,
          targetServerId: srv ? srv.id : null,
          hitFlash: 0,
          reward: 30,
          score: 100
        });
      }
      this.ambientDots = [];

      // Controllable Cyber Defender avatar (WASD / Arrow keys)
      this.keys = {};
      this.player = {
        x: WORLD_W * 0.5,
        y: WORLD_H * 0.49,
        vx: 0,
        vy: 0,
        speed: 285,
        angle: 0,
        aimAngle: 0,
        range: 165,
        damage: 18,
        fireRate: 2.3,
        cooldown: 0,
        trail: []
      };

      // Interaction state
      this.selectedBuild = null; // defense type id
      this.selectedAbility = null; // 'emp' when targeting
      this.selectedDefense = null; // placed defense instance
      this.hoverWorld = { x: -999, y: -999 };
      this.hoverPad = null;

      // Timers & polish
      this.time = 0;
      this.shakeTime = 0;
      this.shakeMag = 0;
      this.lastFrame = 0;
      this.hudSyncAccum = 0;
      this.bannerTimer = 0;
      this.bannerInfo = null;
      this.nextThreatId = 1;
      this.nextDefenseId = 1;

      this.initAmbientDots();
      this.loadMap(0, true);
      this.resize();
      this.bindCanvasEvents();
      this.lastFrame = performance.now();
      requestAnimationFrame((t) => this.loop(t));
    }

    initAmbientDots() {
      this.ambientDots = [];
      for (let i = 0; i < 42; i++) {
        this.ambientDots.push({
          x: Math.random() * WORLD_W,
          y: Math.random() * WORLD_H,
          vx: (Math.random() - 0.5) * 18,
          vy: (Math.random() - 0.5) * 12,
          r: Math.random() * 1.6 + 0.6,
          a: Math.random() * 0.25 + 0.08
        });
      }
    }

    loadMap(index, keepTitle = false) {
      this.mapIndex = Math.max(0, Math.min(MAPS.length - 1, index));
      this.map = MAPS[this.mapIndex];
      this.sampledPaths = this.map.paths.map((p) => ({
        ...p,
        sampled: buildSampledPath(p.points)
      }));

      this.servers = this.map.servers.map((s) => ({
        ...s,
        hp: s.maxHp,
        alive: true,
        hitFlash: 0,
        lockTimer: 0,
        healGlow: 0
      }));

      this.pads = this.map.pads.map((p, idx) => ({
        id: idx,
        x: p.x,
        y: p.y,
        defense: null
      }));

      this.credits = this.map.startingCredits;
      this.maxSlots = this.map.maxSlots;
      this.score = 0;
      this.energy = 100;
      this.overclockTimer = 0;
      this.abilityCooldowns = { emp: 0, patch: 0, overclock: 0 };

      this.waveNum = 0;
      this.waveActive = false;
      this.endless = false;
      this.betweenWaveTimer = 0;
      this.timeRemaining = this.map.id === 'lvl01' ? 150 : this.map.id === 'edge01' ? 225 : 300;
      this.spawnQueue = [];
      this.kills = 0;
      this.totalEarned = this.credits;
      this.breaches = 0;

      this.defenses = [];
      this.threats = [];
      this.obstacles = [];
      this.hazards = [];
      this.projectiles = [];
      this.particles = [];
      this.rings = [];
      this.floaters = [];
      this.beams = [];

      // Spawn static hazard obstacles on key network lanes to threaten nearby servers
      const obsLabels = ['BAD RELAY', 'TROJAN NODE', 'FAULT BLOCK'];
      const pathStep = Math.max(1, Math.floor(this.sampledPaths.length / 2));
      for (let i = 0; i < Math.min(3, this.sampledPaths.length); i++) {
        const p = this.sampledPaths[(i * pathStep) % this.sampledPaths.length];
        const pt = samplePointAtDistance(p.sampled, p.sampled.totalLength * (0.48 + (i % 2) * 0.14));
        const srv = this.servers.find((s) => s.id === p.serverId) || this.servers[0];
        this.obstacles.push({
          id: i + 1,
          label: obsLabels[i % obsLabels.length],
          x: pt.x,
          y: pt.y,
          radius: 17,
          hp: 95,
          maxHp: 95,
          drainPerSec: 1.4,
          targetServerId: srv ? srv.id : null,
          hitFlash: 0,
          reward: 30,
          score: 100
        });
      }

      this.selectedBuild = null;
      this.selectedAbility = null;
      this.selectedDefense = null;
      this.speedMult = 1;
      this.paused = false;
      this.bannerTimer = 0;
      this.bannerInfo = null;

      if (!keepTitle) {
        this.mode = 'playing';
      }
      this.emitState();
    }

    startGame(mapIndex = this.mapIndex) {
      SFX.unlock();
      this.loadMap(mapIndex, false);
      this.showBanner(
        'CLEAR STATIC HAZARDS',
        'Move Defender (WASD/Arrows) or deploy a Firewall (1) near red nodes before they drain servers!',
        false,
        5.5
      );
      this.emitState();
    }

    continueEndless() {
      this.endless = true;
      this.mode = 'playing';
      this.paused = false;
      this.betweenWaveTimer = 8;
      this.showBanner('ENDLESS MODE ENGAGED', 'Escalating threats incoming — hold as long as you can!', false, 3.5);
      this.emitState();
    }

    togglePause() {
      if (this.mode !== 'playing' && this.mode !== 'paused') return;
      this.paused = !this.paused;
      this.mode = this.paused ? 'paused' : 'playing';
      this.emitState();
    }

    toggleSpeed() {
      this.speedMult = this.speedMult === 1 ? 2 : 1;
      this.emitState();
    }

    returnToMenu() {
      this.mode = 'title';
      this.paused = false;
      this.loadMap(this.mapIndex, true);
      this.emitState();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.max(1, Math.floor(rect.width * this.dpr));
      this.canvas.height = Math.max(1, Math.floor(rect.height * this.dpr));

      const scaleX = rect.width / WORLD_W;
      const scaleY = rect.height / WORLD_H;
      this.viewScale = Math.min(scaleX, scaleY);
      this.viewOffsetX = (rect.width - WORLD_W * this.viewScale) * 0.5;
      this.viewOffsetY = (rect.height - WORLD_H * this.viewScale) * 0.5;
    }

    screenToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: (clientX - rect.left - this.viewOffsetX) / this.viewScale,
        y: (clientY - rect.top - this.viewOffsetY) / this.viewScale
      };
    }

    bindCanvasEvents() {
      this.canvas.addEventListener('pointermove', (e) => {
        this.hoverWorld = this.screenToWorld(e.clientX, e.clientY);
        this.hoverPad = this.findNearestPad(this.hoverWorld.x, this.hoverWorld.y, 34);
      });

      this.canvas.addEventListener('pointerleave', () => {
        this.hoverWorld = { x: -999, y: -999 };
        this.hoverPad = null;
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.mode !== 'playing') return;
        if (e.button === 2) {
          this.cancelSelection();
          return;
        }
        SFX.unlock();
        const pt = this.screenToWorld(e.clientX, e.clientY);

        // Targeted EMP ability
        if (this.selectedAbility === 'emp') {
          this.triggerEmpAt(pt.x, pt.y);
          return;
        }

        const pad = this.findNearestPad(pt.x, pt.y, 34);
        if (this.selectedBuild) {
          if (pad && !pad.defense) {
            this.placeDefense(pad, this.selectedBuild);
          } else if (pad && pad.defense) {
            this.selectedBuild = null;
            this.selectedDefense = pad.defense;
            this.emitState();
          } else {
            // Allow clicking directly on a server to allocate the resource to its nearest open pad
            const srv = this.findNearestServer(pt.x, pt.y, 44);
            if (srv && srv.alive) {
              const bestOpen = this.findNearestOpenPad(srv.x, srv.y);
              if (bestOpen) {
                this.placeDefense(bestOpen, this.selectedBuild);
                this.addFloater(srv.x, srv.y - 38, `ASSIGNED → ${srv.label}`, '#34d399', 1.0);
              } else {
                SFX.error();
                this.addFloater(srv.x, srv.y - 38, 'NO OPEN PADS', '#fbbf24', 1.0);
              }
            } else {
              this.selectedBuild = null;
              this.emitState();
            }
          }
          return;
        }

        if (pad && pad.defense) {
          this.selectedDefense = pad.defense;
          this.emitState();
        } else {
          if (this.selectedDefense) {
            this.selectedDefense = null;
            this.emitState();
          }
        }
      });

      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      window.addEventListener('keydown', (e) => {
        const k = e.key.toLowerCase();
        if (k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright') {
          e.preventDefault();
        }
        this.keys[k] = true;
      });
      window.addEventListener('keyup', (e) => {
        this.keys[e.key.toLowerCase()] = false;
      });
      window.addEventListener('blur', () => {
        this.keys = {};
      });
    }

    findNearestPad(x, y, maxDist) {
      let best = null;
      let bestD = maxDist;
      for (const pad of this.pads) {
        const d = Math.hypot(pad.x - x, pad.y - y);
        if (d < bestD) {
          bestD = d;
          best = pad;
        }
      }
      return best;
    }

    findNearestServer(x, y, maxDist) {
      let best = null;
      let bestD = maxDist;
      for (const srv of this.servers) {
        const d = Math.hypot(srv.x - x, srv.y - y);
        if (d < bestD) {
          bestD = d;
          best = srv;
        }
      }
      return best;
    }

    findNearestOpenPad(x, y) {
      let best = null;
      let bestD = Infinity;
      for (const pad of this.pads) {
        if (pad.defense) continue;
        const d = Math.hypot(pad.x - x, pad.y - y);
        if (d < bestD) {
          bestD = d;
          best = pad;
        }
      }
      return best;
    }

    selectBuild(typeId) {
      if (this.mode !== 'playing') return;
      this.selectedAbility = null;
      this.selectedDefense = null;
      this.selectedBuild = this.selectedBuild === typeId ? null : typeId;
      this.emitState();
    }

    selectAbility(abilityId) {
      if (this.mode !== 'playing') return;
      const ab = ABILITIES[abilityId];
      if (!ab) return;
      if (this.abilityCooldowns[abilityId] > 0 || this.energy < ab.cost) {
        SFX.error();
        return;
      }

      if (ab.targeted) {
        this.selectedBuild = null;
        this.selectedDefense = null;
        this.selectedAbility = this.selectedAbility === abilityId ? null : abilityId;
        this.emitState();
      } else if (abilityId === 'patch') {
        this.triggerEmergencyPatch();
      } else if (abilityId === 'overclock') {
        this.triggerOverclock();
      }
    }

    cancelSelection() {
      const had = this.selectedBuild || this.selectedAbility || this.selectedDefense;
      this.selectedBuild = null;
      this.selectedAbility = null;
      this.selectedDefense = null;
      this.emitState();
      return Boolean(had);
    }

    placeDefense(pad, typeId) {
      const defType = DEFENSE_TYPES[typeId];
      if (!defType) return;
      if (this.defenses.length >= this.maxSlots) {
        SFX.error();
        this.addFloater(pad.x, pad.y - 24, 'SLOT LIMIT REACHED', '#fbbf24');
        return;
      }
      const usedOfType = this.defenses.filter((d) => d.type === typeId).length;
      if (defType.maxCount && usedOfType >= defType.maxCount) {
        SFX.error();
        this.addFloater(pad.x, pad.y - 24, `${defType.shortName} LIMIT REACHED`, '#fbbf24');
        return;
      }
      if (this.credits < defType.cost) {
        SFX.error();
        this.addFloater(pad.x, pad.y - 24, 'NEED MORE CR', '#f43f5e');
        return;
      }

      this.credits -= defType.cost;
      const defense = {
        id: this.nextDefenseId++,
        type: typeId,
        pad,
        x: pad.x,
        y: pad.y,
        level: 1,
        invested: defType.cost,
        cooldown: 0.15,
        angle: 0,
        scanAngle: Math.random() * Math.PI * 2,
        pulseFlash: 0,
        luredCount: 0,
        totalDamage: 0,
        totalKills: 0
      };
      pad.defense = defense;
      this.defenses.push(defense);
      this.rings.push({ x: pad.x, y: pad.y, r: 8, maxR: 52, color: defType.color, alpha: 0.85, speed: 150 });
      this.spawnParticles(pad.x, pad.y, defType.color, 12, 90);
      this.addFloater(pad.x, pad.y - 22, `-${defType.cost} CR`, defType.color);
      SFX.deploy();

      // Keep selected if player still has slots, type stock & credits, otherwise clear
      const nowUsedOfType = this.defenses.filter((d) => d.type === typeId).length;
      if (
        this.defenses.length >= this.maxSlots ||
        this.credits < defType.cost ||
        (defType.maxCount && nowUsedOfType >= defType.maxCount)
      ) {
        this.selectedBuild = null;
      }
      this.selectedDefense = defense;
      this.emitState();
    }

    upgradeSelected() {
      const def = this.selectedDefense;
      if (!def || this.mode !== 'playing') return;
      const base = DEFENSE_TYPES[def.type];
      if (def.level >= base.maxLevel) return;
      const cost = base.upgradeCosts[def.level - 1];
      if (this.credits < cost) {
        SFX.error();
        this.addFloater(def.x, def.y - 24, `NEED ${cost} CR`, '#f43f5e');
        return;
      }
      this.credits -= cost;
      def.invested += cost;
      def.level += 1;
      def.pulseFlash = 1;
      this.rings.push({ x: def.x, y: def.y, r: 10, maxR: 72, color: '#fbbf24', alpha: 0.9, speed: 190 });
      this.spawnParticles(def.x, def.y, '#fbbf24', 16, 115);
      this.addFloater(def.x, def.y - 28, `LV ${def.level} UPGRADED`, '#fbbf24');
      SFX.upgrade();
      this.emitState();
    }

    sellSelected() {
      const def = this.selectedDefense;
      if (!def || this.mode !== 'playing') return;
      const refund = Math.round(def.invested * 0.72);
      this.credits += refund;
      def.pad.defense = null;
      this.defenses = this.defenses.filter((d) => d.id !== def.id);
      this.spawnParticles(def.x, def.y, '#94a3b8', 12, 85);
      this.addFloater(def.x, def.y - 24, `+${refund} CR`, '#34d399');
      this.selectedDefense = null;
      SFX.sell();
      this.emitState();
    }

    triggerEmpAt(x, y) {
      const ab = ABILITIES.emp;
      this.energy -= ab.cost;
      this.abilityCooldowns.emp = ab.cooldown;
      this.selectedAbility = null;

      this.rings.push({ x, y, r: 12, maxR: ab.radius, color: '#38bdf8', alpha: 1, speed: 460, lineWidth: 5 });
      this.rings.push({ x, y, r: 6, maxR: ab.radius * 0.7, color: '#a78bfa', alpha: 0.8, speed: 340, lineWidth: 3 });
      this.spawnParticles(x, y, '#38bdf8', 28, 220);
      this.addShake(0.22, 6);
      SFX.emp();

      let hitCount = 0;
      for (let i = this.threats.length - 1; i >= 0; i--) {
        const t = this.threats[i];
        const d = Math.hypot(t.x - x, t.y - y);
        if (d <= ab.radius) {
          t.stunTimer = Math.max(t.stunTimer, ab.stunDuration);
          t.revealed = true;
          t.revealTimer = Math.max(t.revealTimer, 4.0);
          this.damageThreat(t, ab.damage, null, true);
          hitCount++;
        }
      }
      this.addFloater(x, y - 18, hitCount > 0 ? `EMP: ${hitCount} STUNNED` : 'EMP DISCHARGED', '#38bdf8');
      this.emitState();
    }

    triggerEmergencyPatch() {
      const ab = ABILITIES.patch;
      this.energy -= ab.cost;
      this.abilityCooldowns.patch = ab.cooldown;
      SFX.patch();

      let healedServers = 0;
      for (const s of this.servers) {
        if (!s.alive) continue;
        const before = s.hp;
        s.hp = Math.min(s.maxHp, s.hp + ab.healAmount);
        s.lockTimer = 0;
        s.healGlow = 1.4;
        if (s.hp > before || before > 0) healedServers++;
        this.rings.push({ x: s.x, y: s.y, r: 10, maxR: 62, color: '#34d399', alpha: 0.9, speed: 150 });
        this.addFloater(s.x, s.y - 32, `+${Math.round(s.hp - before)} HP`, '#34d399');
      }
      this.showBanner('EMERGENCY PATCH APPLIED', `Cleared locks & restored ${healedServers} active server(s)`, true, 2.4);
      this.emitState();
    }

    triggerOverclock() {
      const ab = ABILITIES.overclock;
      this.energy -= ab.cost;
      this.abilityCooldowns.overclock = ab.cooldown;
      this.overclockTimer = ab.duration;
      SFX.overclock();
      for (const d of this.defenses) {
        this.rings.push({ x: d.x, y: d.y, r: 8, maxR: 48, color: '#fbbf24', alpha: 0.85, speed: 170 });
      }
      this.showBanner('DEFENSES OVERCLOCKED', '+85% fire rate for 6.5 seconds!', true, 2.4);
      this.emitState();
    }

    startNextWave(isManualEarly = true) {
      if (this.mode !== 'playing' || this.waveActive) return;

      // Grant early-send bonus CR when player skips countdown after wave 1
      if (isManualEarly && this.waveNum > 0 && this.betweenWaveTimer > 1) {
        const bonus = Math.round(this.betweenWaveTimer * 2.5);
        this.credits += bonus;
        this.totalEarned += bonus;
        this.addFloater(WORLD_W * 0.5, 118, `EARLY BONUS +${bonus} CR`, '#fbbf24');
      }

      this.waveNum += 1;
      const def = getWaveDefinition(this.waveNum, this.map.difficultyScale);
      this.spawnQueue = [];
      let tCursor = 0;

      // Build deterministic spawn timeline across valid alive-server paths
      const alivePaths = this.sampledPaths.filter((p) => {
        const srv = this.servers.find((s) => s.id === p.serverId);
        return srv && srv.alive;
      });
      const pool = alivePaths.length > 0 ? alivePaths : this.sampledPaths;

      def.groups.forEach((g, gIdx) => {
        for (let i = 0; i < g.count; i++) {
          const path = pool[(i + gIdx + this.waveNum) % pool.length];
          this.spawnQueue.push({
            type: g.type,
            path,
            time: tCursor + g.delay + i * g.interval,
            hpScale: def.hpScale
          });
        }
      });

      this.spawnQueue.sort((a, b) => a.time - b.time);
      this.waveElapsed = 0;
      this.waveTotalSpawn = this.spawnQueue.length;
      this.waveSpawned = 0;
      this.waveActive = true;
      this.waveReward = def.reward;
      this.betweenWaveTimer = 0;

      SFX.waveStart();
      this.showBanner(`WAVE ${this.waveNum} INCOMING`, def.summary, false, 3.6);
      this.emitState();
    }

    spawnThreat(typeId, path, hpScale, startDist = 0, bonusOffset = 0) {
      const base = THREAT_TYPES[typeId];
      const maxHp = Math.round(base.hp * hpScale);
      const pos = samplePointAtDistance(path.sampled, startDist);
      const t = {
        id: this.nextThreatId++,
        type: typeId,
        name: base.name,
        path,
        dist: startDist,
        x: pos.x + (Math.random() - 0.5) * bonusOffset,
        y: pos.y + (Math.random() - 0.5) * bonusOffset,
        angle: pos.angle,
        hp: maxHp,
        maxHp,
        speed: base.speed,
        damage: base.damage,
        reward: base.reward,
        score: base.score,
        radius: base.radius,
        armor: base.armor || 0,
        stealth: Boolean(base.stealth),
        revealed: !base.stealth,
        revealTimer: 0,
        markedTimer: 0,
        markBonus: 0,
        slowTimer: 0,
        slowFactor: 1,
        stunTimer: 0,
        hitFlash: 0,
        wobblePhase: Math.random() * Math.PI * 2,
        spawnTimer: base.spawnInterval || 0,
        hpScale,
        luredBy: null, // honeypot defense ref
        lureTimer: 0,
        isSplitChild: false
      };
      this.threats.push(t);
      return t;
    }

    damageThreat(t, rawAmount, sourceDef = null, bypassArmor = false) {
      if (t.hp <= 0) return;
      let dmg = rawAmount;
      if (t.markedTimer > 0) {
        dmg *= 1 + (t.markBonus || 0.35);
      }
      if (!bypassArmor && t.armor > 0) {
        dmg *= 1 - t.armor;
      }
      t.hp -= dmg;
      t.hitFlash = 0.12;
      if (sourceDef) sourceDef.totalDamage += dmg;

      if (t.hp <= 0) {
        this.killThreat(t, sourceDef);
      }
    }

    killThreat(t, sourceDef = null) {
      const base = THREAT_TYPES[t.type];
      const idx = this.threats.indexOf(t);
      if (idx !== -1) this.threats.splice(idx, 1);

      this.credits += t.reward;
      this.totalEarned += t.reward;
      this.score += t.score;
      this.kills += 1;
      this.energy = Math.min(this.maxEnergy, this.energy + (t.type === 'botnet' ? 18 : 2.6));
      if (sourceDef) sourceDef.totalKills += 1;

      const heavy = t.type === 'ransomware' || t.type === 'botnet';
      SFX.threatKill(heavy);
      this.spawnParticles(t.x, t.y, base.color, heavy ? 22 : 10, heavy ? 170 : 105);
      if (heavy) {
        this.rings.push({ x: t.x, y: t.y, r: 10, maxR: 60, color: base.color, alpha: 0.9, speed: 180 });
        this.addShake(0.14, 4);
      }
      this.addFloater(t.x, t.y - 10, `+${t.reward} CR`, '#67e8f9', 0.85);

      // Worm split mechanic!
      if (base.splitsInto && !t.isSplitChild) {
        for (let i = 0; i < base.splitCount; i++) {
          const child = this.spawnThreat(base.splitsInto, t.path, t.hpScale * 0.72, Math.max(0, t.dist - 14 + i * 16), 14);
          child.isSplitChild = true;
        }
        this.addFloater(t.x, t.y - 24, 'SPLIT!', '#fb923c', 0.8);
      }
    }

    handleServerBreach(t) {
      const targetSrv = this.servers.find((s) => s.id === t.path.serverId);
      const idx = this.threats.indexOf(t);
      if (idx !== -1) this.threats.splice(idx, 1);

      // Redirect to any alive server if original already offline
      const srv = targetSrv && targetSrv.alive ? targetSrv : this.servers.find((s) => s.alive);
      if (!srv) return;

      srv.hp = Math.max(0, srv.hp - t.damage);
      srv.hitFlash = 0.45;
      this.breaches += 1;
      this.addShake(0.26, 7);
      this.spawnParticles(srv.x, srv.y, '#f43f5e', 18, 150);
      this.rings.push({ x: srv.x, y: srv.y, r: 14, maxR: 72, color: '#f43f5e', alpha: 0.95, speed: 220 });

      const base = THREAT_TYPES[t.type];
      if (base.locksServer) {
        srv.lockTimer = Math.max(srv.lockTimer, 5.0);
        this.addFloater(srv.x, srv.y - 38, 'LOCKED!', '#eab308', 1.15);
      } else {
        this.addFloater(srv.x, srv.y - 34, `-${t.damage} HP`, '#f43f5e', 1.05);
      }

      if (srv.hp <= 0) {
        srv.alive = false;
        SFX.serverDown();
        this.spawnParticles(srv.x, srv.y, '#f43f5e', 36, 220);
        this.showBanner('SERVER OFFLINE!', `${srv.label} was compromised!`, false, 3.2);
      } else {
        SFX.serverHit();
      }

      // Check Game Over
      if (this.servers.every((s) => !s.alive)) {
        this.mode = 'gameover';
        this.paused = false;
      }
      this.emitState();
    }

    addFloater(x, y, text, color, life = 1.05) {
      this.floaters.push({ x, y, text, color, life, maxLife: life, vy: -34 });
    }

    spawnParticles(x, y, color, count, maxSpeed) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = (0.3 + Math.random() * 0.7) * maxSpeed;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: Math.random() * 3 + 1.5,
          color,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7
        });
      }
    }

    addShake(duration, mag) {
      this.shakeTime = Math.max(this.shakeTime, duration);
      this.shakeMag = Math.max(this.shakeMag, mag);
    }

    showBanner(title, sub, calm = false, duration = 3.0) {
      this.bannerInfo = { title, sub, calm };
      this.bannerTimer = duration;
      this.emitState();
    }

    loop(now) {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
      this.lastFrame = now;

      this.time += rawDt;

      // Ambient particles always glide smoothly
      for (const dot of this.ambientDots) {
        dot.x += dot.vx * rawDt;
        dot.y += dot.vy * rawDt;
        if (dot.x < 0) dot.x = WORLD_W;
        if (dot.x > WORLD_W) dot.x = 0;
        if (dot.y < 0) dot.y = WORLD_H;
        if (dot.y > WORLD_H) dot.y = 0;
      }

      if (this.mode === 'playing') {
        const simDt = rawDt * this.speedMult;
        this.updateSimulation(simDt);
      }

      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - rawDt);
      }

      if (this.bannerTimer > 0) {
        this.bannerTimer = Math.max(0, this.bannerTimer - rawDt);
        if (this.bannerTimer === 0) {
          this.bannerInfo = null;
          this.emitState();
        }
      }

      this.render();

      this.hudSyncAccum += rawDt;
      if (this.hudSyncAccum >= 0.14) {
        this.hudSyncAccum = 0;
        if (this.mode === 'playing') {
          this.emitState();
        }
      }

      requestAnimationFrame((t) => this.loop(t));
    }

    circlesCollide(ax, ay, ar, bx, by, br) {
      const dx = ax - bx;
      const dy = ay - by;
      const sum = ar + br;
      return dx * dx + dy * dy <= sum * sum;
    }

    updateSimulation(dt) {
      // Countdown mission timer (disabled in Endless Mode)
      if (!this.endless && this.timeRemaining > 0) {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
        if (this.timeRemaining <= 0) {
          this.mode = 'gameover';
          this.paused = false;
          SFX.serverDown();
          this.showBanner('TIME EXPIRED!', 'Mission clock ran out before all threats were cleared.', false, 4);
          this.emitState();
          return;
        }
      }

      // Regenerate emergency energy
      this.energy = Math.min(this.maxEnergy, this.energy + dt * 3.8);

      // Cooldowns & overclock timer
      for (const k of Object.keys(this.abilityCooldowns)) {
        if (this.abilityCooldowns[k] > 0) {
          this.abilityCooldowns[k] = Math.max(0, this.abilityCooldowns[k] - dt);
        }
      }
      if (this.overclockTimer > 0) {
        this.overclockTimer = Math.max(0, this.overclockTimer - dt);
      }

      // Server timers
      for (const s of this.servers) {
        if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt);
        if (s.healGlow > 0) s.healGlow = Math.max(0, s.healGlow - dt);
        if (s.lockTimer > 0) {
          s.lockTimer = Math.max(0, s.lockTimer - dt);
          if (s.alive) {
            // Ransomware lock drains HP slowly
            s.hp = Math.max(1, s.hp - dt * 2.2);
          }
        }
      }

      // Wave spawning
      if (this.waveActive) {
        this.waveElapsed += dt;
        while (this.spawnQueue.length > 0 && this.spawnQueue[0].time <= this.waveElapsed) {
          const item = this.spawnQueue.shift();
          this.spawnThreat(item.type, item.path, item.hpScale, 0);
          this.waveSpawned += 1;
        }

        if (this.spawnQueue.length === 0 && this.threats.length === 0) {
          this.waveActive = false;
          this.credits += this.waveReward;
          this.totalEarned += this.waveReward;
          this.score += 120 + this.waveNum * 45;
          SFX.waveClear();

          const targetWaves = this.map.maxWaves || MAX_STANDARD_WAVES;
          if (!this.endless && this.waveNum >= targetWaves) {
            const aliveCount = this.servers.filter((s) => s.alive).length;
            const unusedSlots = Math.max(0, this.maxSlots - this.defenses.length);
            const serverBonus = aliveCount * 150;
            const resourceBonus = Math.floor(this.credits) * 2 + unusedSlots * 80;
            const levelBonus = (this.mapIndex + 1) * 500;
            this.score += serverBonus + resourceBonus + levelBonus;
            this.mode = 'victory';
            this.emitState();
            return;
          } else {
            this.betweenWaveTimer = 14;
            this.showBanner(`WAVE ${this.waveNum} NEUTRALIZED`, `Wave bounty +${this.waveReward} CR · Press SPACE to send next wave early`, true, 3.8);
          }
          this.emitState();
        }
      } else if (this.waveNum > 0 && this.betweenWaveTimer > 0) {
        this.betweenWaveTimer = Math.max(0, this.betweenWaveTimer - dt);
        if (this.betweenWaveTimer === 0) {
          this.startNextWave(false);
        }
      }

      // Stealth reveal & mark decay
      for (const t of this.threats) {
        if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);
        if (t.slowTimer > 0) {
          t.slowTimer = Math.max(0, t.slowTimer - dt);
          if (t.slowTimer === 0) t.slowFactor = 1;
        }
        if (t.stunTimer > 0) t.stunTimer = Math.max(0, t.stunTimer - dt);
        if (t.markedTimer > 0) t.markedTimer = Math.max(0, t.markedTimer - dt);
        if (t.stealth) {
          if (t.revealTimer > 0) {
            t.revealTimer = Math.max(0, t.revealTimer - dt);
            t.revealed = true;
          } else {
            t.revealed = false;
            // Proximity reveal near any server
            for (const s of this.servers) {
              if (s.alive && Math.hypot(s.x - t.x, s.y - t.y) < 98) {
                t.revealed = true;
                break;
              }
            }
          }
        }
      }

      // IDS passive stealth detection
      for (const def of this.defenses) {
        if (def.type !== 'ids') continue;
        const st = getDefenseStats('ids', def.level);
        def.scanAngle += dt * 2.2;
        for (const t of this.threats) {
          if (t.stealth && Math.hypot(t.x - def.x, t.y - def.y) <= st.range) {
            if (!t.revealed) {
              this.addFloater(t.x, t.y - 16, 'DETECTED!', '#a78bfa', 0.85);
            }
            t.revealed = true;
            t.revealTimer = Math.max(t.revealTimer, 1.2);
            t.markedTimer = Math.max(t.markedTimer, 1.2);
            t.markBonus = Math.max(t.markBonus, st.markBonus);
          }
        }
      }

      // Compute haste buff from Auto-Patchers + Overclock
      const hasteMap = new Map();
      for (const p of this.defenses) {
        if (p.type !== 'patcher') continue;
        const st = getDefenseStats('patcher', p.level);
        for (const d of this.defenses) {
          if (d.id === p.id) continue;
          if (Math.hypot(d.x - p.x, d.y - p.y) <= st.range) {
            const cur = hasteMap.get(d.id) || 0;
            hasteMap.set(d.id, Math.max(cur, st.hasteBonus));
          }
        }
      }

      // Update defenses
      this.beams = [];
      const toRemoveDef = [];
      for (const def of this.defenses) {
        if (def.pulseFlash > 0) def.pulseFlash = Math.max(0, def.pulseFlash - dt * 2.5);
        const st = getDefenseStats(def.type, def.level);
        const hasteMult = (1 + (hasteMap.get(def.id) || 0)) * (this.overclockTimer > 0 ? ABILITIES.overclock.fireRateMult : 1);

        if (def.type === 'patcher') {
          // Repair damaged servers in range
          for (const s of this.servers) {
            if (!s.alive) continue;
            if (Math.hypot(s.x - def.x, s.y - def.y) <= st.range) {
              if (s.hp < s.maxHp) {
                s.hp = Math.min(s.maxHp, s.hp + st.healPerSec * hasteMult * dt);
                s.healGlow = 0.4;
                this.beams.push({ x1: def.x, y1: def.y, x2: s.x, y2: s.y, color: '#34d399', width: 2.2 });
              }
            }
          }
          continue;
        }

        if (def.type === 'honeypot') {
          // Lure nearby threats away from their lanes
          for (const t of this.threats) {
            if (t.luredBy || t.type === 'botnet') continue;
            if (Math.hypot(t.x - def.x, t.y - def.y) <= st.range * 0.92 && def.luredCount < st.lureCapacity) {
              t.luredBy = def;
              t.lureTimer = 4.0;
              def.luredCount += 1;
              this.credits += st.baitBonusCR;
              this.totalEarned += st.baitBonusCR;
              this.addFloater(t.x, t.y - 14, `+${st.baitBonusCR} INTEL`, '#fbbf24', 0.9);
              SFX.honeypotBait();
            }
          }

          // Damage lured threats trapped at the honeypot
          def.cooldown -= dt * hasteMult;
          if (def.cooldown <= 0) {
            let fired = false;
            for (let i = this.threats.length - 1; i >= 0; i--) {
              const t = this.threats[i];
              if (t.luredBy === def || Math.hypot(t.x - def.x, t.y - def.y) <= 78) {
                this.beams.push({ x1: def.x, y1: def.y, x2: t.x, y2: t.y, color: '#fbbf24', width: 2 });
                this.damageThreat(t, st.damage, def);
                fired = true;
              }
            }
            if (fired) {
              def.cooldown = 1 / st.fireRate;
              def.pulseFlash = 0.7;
            }
          }

          if (def.luredCount >= st.lureCapacity) {
            // Self-destruct blast when decoy fills up!
            this.rings.push({ x: def.x, y: def.y, r: 10, maxR: 115, color: '#fbbf24', alpha: 1, speed: 280, lineWidth: 4 });
            this.spawnParticles(def.x, def.y, '#fbbf24', 24, 175);
            this.addFloater(def.x, def.y - 22, 'HONEYPOT DETONATED', '#fbbf24', 1.2);
            for (let i = this.threats.length - 1; i >= 0; i--) {
              const t = this.threats[i];
              if (t.luredBy === def) t.luredBy = null;
              if (Math.hypot(t.x - def.x, t.y - def.y) <= 115) {
                this.damageThreat(t, 55 + def.level * 22, def, true);
              }
            }
            toRemoveDef.push(def);
          }
          continue;
        }

        if (def.type === 'ratelimiter') {
          def.cooldown -= dt * hasteMult;
          if (def.cooldown <= 0) {
            const targets = this.threats.filter((t) => (t.revealed || !t.stealth) && Math.hypot(t.x - def.x, t.y - def.y) <= st.range);
            if (targets.length > 0) {
              def.cooldown = 1 / st.fireRate;
              def.pulseFlash = 1;
              this.rings.push({ x: def.x, y: def.y, r: 12, maxR: st.range, color: '#38bdf8', alpha: 0.75, speed: st.range * 2.2, lineWidth: 2 });
              SFX.pulseRateLimit();
              for (const t of targets) {
                t.slowTimer = Math.max(t.slowTimer, DEFENSE_TYPES.ratelimiter.slowDuration);
                t.slowFactor = Math.min(t.slowFactor, st.slowFactor);
                this.damageThreat(t, st.damage, def);
              }
            }
          }
          continue;
        }

        // Turret types: Firewall & IDS Scanner
        def.cooldown -= dt * hasteMult;
        if (def.cooldown <= 0) {
          const target = this.pickTarget(def, st.range);
          if (target) {
            def.angle = Math.atan2(target.y - def.y, target.x - def.x);
            def.cooldown = 1 / st.fireRate;
            def.pulseFlash = 0.6;
            const bType = DEFENSE_TYPES[def.type];
            this.projectiles.push({
              x: def.x + Math.cos(def.angle) * 14,
              y: def.y + Math.sin(def.angle) * 14,
              target,
              speed: bType.projectileSpeed,
              damage: st.damage,
              color: bType.color,
              sourceDef: def,
              isIds: def.type === 'ids',
              markBonus: st.markBonus || 0
            });
            if (def.type === 'ids') SFX.shootScanner();
            else SFX.shootFirewall();
          }
        }
      }

      if (toRemoveDef.length > 0) {
        for (const rem of toRemoveDef) {
          rem.pad.defense = null;
          if (this.selectedDefense === rem) this.selectedDefense = null;
          this.defenses = this.defenses.filter((d) => d.id !== rem.id);
        }
        this.emitState();
      }

      // Move threats
      for (let i = this.threats.length - 1; i >= 0; i--) {
        const t = this.threats[i];
        // Botnet carrier injects DDoS packets
        if (t.type === 'botnet' && t.stunTimer <= 0) {
          t.spawnTimer -= dt;
          if (t.spawnTimer <= 0) {
            t.spawnTimer = THREAT_TYPES.botnet.spawnInterval;
            const minion = this.spawnThreat('ddos', t.path, t.hpScale * 0.78, Math.max(0, t.dist - 18), 18);
            minion.isSplitChild = true;
            this.rings.push({ x: t.x, y: t.y, r: 8, maxR: 42, color: '#ec4899', alpha: 0.7, speed: 120 });
          }
        }

        if (t.stunTimer > 0) continue;

        const effSpeed = t.speed * (t.slowTimer > 0 ? t.slowFactor : 1);

        if (t.luredBy) {
          const hp = t.luredBy;
          if (!this.defenses.includes(hp)) {
            t.luredBy = null;
          } else {
            const dx = hp.x - t.x;
            const dy = hp.y - t.y;
            const d = Math.hypot(dx, dy);
            if (d > 26) {
              t.x += (dx / d) * effSpeed * 0.9 * dt;
              t.y += (dy / d) * effSpeed * 0.9 * dt;
              t.angle = Math.atan2(dy, dx);
            } else {
              // Orbit near decoy while taking damage
              t.angle += dt * 3.5;
              t.x = hp.x + Math.cos(t.angle) * 24;
              t.y = hp.y + Math.sin(t.angle) * 24;
            }
            continue;
          }
        }

        t.dist += effSpeed * dt;
        const pos = samplePointAtDistance(t.path.sampled, t.dist);
        t.wobblePhase += dt * 7;
        const wobble = THREAT_TYPES[t.type].wobble ? Math.sin(t.wobblePhase) * 6.5 : 0;
        t.x = pos.x - Math.sin(pos.angle) * wobble;
        t.y = pos.y + Math.cos(pos.angle) * wobble;
        t.angle = pos.angle;

        if (t.dist >= t.path.sampled.totalLength - 8) {
          this.handleServerBreach(t);
          continue;
        }

        // Explicit collision detection: Threat <-> Security Barriers
        let destroyed = false;
        for (const def of this.defenses) {
          if (def.type !== 'firewall' && def.type !== 'ratelimiter' && def.type !== 'honeypot') continue;
          if (this.circlesCollide(t.x, t.y, t.radius, def.x, def.y, 24)) {
            this.spawnParticles(t.x, t.y, DEFENSE_TYPES[def.type].color, 5, 80);
            t.dist = Math.max(0, t.dist - 12);
            this.damageThreat(t, 12, def);
            if (t.hp <= 0) {
              destroyed = true;
              break;
            }
          }
        }
        if (destroyed) continue;

        // Explicit collision detection: Threat <-> Core Servers
        for (const srv of this.servers) {
          if (!srv.alive) continue;
          if (this.circlesCollide(t.x, t.y, t.radius, srv.x, srv.y, 30)) {
            this.handleServerBreach(t);
            break;
          }
        }
      }

      // Update static hazard obstacles (threaten nearest server while active)
      for (const obs of this.obstacles) {
        if (obs.hitFlash > 0) obs.hitFlash = Math.max(0, obs.hitFlash - dt);
        if (!this.waveActive) continue;
        const srv = this.servers.find((s) => s.id === obs.targetServerId && s.alive) || this.servers.find((s) => s.alive);
        if (srv) {
          srv.hp = Math.max(1, srv.hp - obs.drainPerSec * dt);
          this.beams.push({ x1: obs.x, y1: obs.y, x2: srv.x, y2: srv.y, color: 'rgba(244, 63, 94, 0.45)', width: 1.8 });
        }
      }

      // Update moving dynamic hazards (patrolling Rogue Scanner Drones)
      const maxHazards = this.mapIndex >= 1 ? Math.min(3, Math.max(2, Math.floor(this.waveNum / 2) + 1)) : 1;
      if (this.waveActive && this.hazards.length < maxHazards) {
        const patrolXs = [420, 640, 860];
        const patrolX = patrolXs[this.hazards.length % patrolXs.length];
        this.hazards.push({
          id: Date.now() + Math.random(),
          x: patrolX,
          y: 120,
          vy: 115 + this.waveNum * 8,
          radius: 15,
          hp: 65 + this.waveNum * 12,
          maxHp: 65 + this.waveNum * 12,
          hitFlash: 0,
          reward: 40,
          score: 120
        });
      }
      for (const h of this.hazards) {
        if (h.hitFlash > 0) h.hitFlash = Math.max(0, h.hitFlash - dt);
        h.y += h.vy * dt;
        if (h.y < 110) {
          h.y = 110;
          h.vy = Math.abs(h.vy);
        } else if (h.y > WORLD_H - 125) {
          h.y = WORLD_H - 125;
          h.vy = -Math.abs(h.vy);
        }
        // Disrupt player Defender if too close
        if (this.circlesCollide(h.x, h.y, h.radius + 14, this.player.x, this.player.y, 18)) {
          this.energy = Math.max(0, this.energy - 14 * dt);
          this.beams.push({ x1: h.x, y1: h.y, x2: this.player.x, y2: this.player.y, color: 'rgba(236, 72, 153, 0.7)', width: 2 });
        }
      }

      // Update player defender avatar
      this.updatePlayer(dt);

      // Move projectiles
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        if (!p.target || p.target.hp <= 0 || !this.threats.includes(p.target)) {
          this.projectiles.splice(i, 1);
          continue;
        }
        const dx = p.target.x - p.x;
        const dy = p.target.y - p.y;
        const d = Math.hypot(dx, dy);
        const step = p.speed * dt;
        if (d <= step + 8) {
          if (p.isIds) {
            p.target.markedTimer = Math.max(p.target.markedTimer, 4.0);
            p.target.markBonus = Math.max(p.target.markBonus, p.markBonus);
            p.target.revealed = true;
            p.target.revealTimer = Math.max(p.target.revealTimer, 4.0);
          }
          this.spawnParticles(p.target.x, p.target.y, p.color, 4, 65);
          this.damageThreat(p.target, p.damage, p.sourceDef);
          this.projectiles.splice(i, 1);
        } else {
          p.x += (dx / d) * step;
          p.y += (dy / d) * step;
        }
      }

      // Update FX
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
        pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }

      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.r += r.speed * dt;
        if (r.r >= r.maxR) this.rings.splice(i, 1);
      }

      for (let i = this.floaters.length - 1; i >= 0; i--) {
        const f = this.floaters[i];
        f.y += f.vy * dt;
        f.vy *= 0.95;
        f.life -= dt;
        if (f.life <= 0) this.floaters.splice(i, 1);
      }
    }

    pickTarget(def, range) {
      let best = null;
      let bestScore = -1;
      for (const t of this.threats) {
        if (t.stealth && !t.revealed) continue;
        const d = Math.hypot(t.x - def.x, t.y - def.y);
        if (d > range) continue;
        const progress = t.dist / (t.path.sampled.totalLength || 1);
        // IDS prefers unmarked or stealth enemies; Firewalls prefer furthest progress
        let priority = progress;
        if (def.type === 'ids') {
          if (t.stealth) priority += 2.0;
          else if (t.markedTimer <= 0) priority += 0.8;
        }
        if (priority > bestScore) {
          bestScore = priority;
          best = t;
        }
      }
      return best;
    }

    updatePlayer(dt) {
      const p = this.player;
      let mx = 0;
      let my = 0;
      if (this.keys['w'] || this.keys['arrowup']) my -= 1;
      if (this.keys['s'] || this.keys['arrowdown']) my += 1;
      if (this.keys['a'] || this.keys['arrowleft']) mx -= 1;
      if (this.keys['d'] || this.keys['arrowright']) mx += 1;

      if (mx !== 0 || my !== 0) {
        const len = Math.hypot(mx, my);
        mx /= len;
        my /= len;
        p.x += mx * p.speed * dt;
        p.y += my * p.speed * dt;
        p.angle = Math.atan2(my, mx);

        // Keep inside playable server room floor
        p.x = Math.max(76, Math.min(WORLD_W - 76, p.x));
        p.y = Math.max(92, Math.min(WORLD_H - 112, p.y));

        p.trail.push({ x: p.x, y: p.y, life: 0.28 });
        if (p.trail.length > 10) p.trail.shift();
      }

      // Fade motion trail
      for (let i = p.trail.length - 1; i >= 0; i--) {
        p.trail[i].life -= dt;
        if (p.trail[i].life <= 0) p.trail.splice(i, 1);
      }

      // Reveal nearby cloaked Zero-Day exploits within scanner aura
      for (const t of this.threats) {
        if (t.stealth && Math.hypot(t.x - p.x, t.y - p.y) <= p.range * 0.9) {
          if (!t.revealed) {
            this.addFloater(t.x, t.y - 16, 'DETECTED!', '#38bdf8', 0.8);
          }
          t.revealed = true;
          t.revealTimer = Math.max(t.revealTimer, 1.0);
        }
      }

      // Auto-target nearest threat in range and fire Defense Pulse Bolts
      p.cooldown -= dt;
      let target = null;
      let bestDist = p.range;
      for (const t of this.threats) {
        if (t.stealth && !t.revealed) continue;
        const d = Math.hypot(t.x - p.x, t.y - p.y);
        if (d < bestDist) {
          bestDist = d;
          target = t;
        }
      }

      if (target) {
        p.aimAngle = Math.atan2(target.y - p.y, target.x - p.x);
        if (p.cooldown <= 0) {
          const fireMult = this.overclockTimer > 0 ? ABILITIES.overclock.fireRateMult : 1;
          p.cooldown = 1 / (p.fireRate * fireMult);
          this.projectiles.push({
            x: p.x + Math.cos(p.aimAngle) * 18,
            y: p.y + Math.sin(p.aimAngle) * 18,
            target,
            speed: 560,
            damage: p.damage,
            color: '#67e8f9',
            sourceDef: null,
            isIds: false,
            markBonus: 0
          });
          SFX.shootFirewall();
        }
      } else {
        // Also let the Defender clear nearby static hazard obstacles
        let obsTarget = null;
        let obsDist = p.range;
        for (const obs of this.obstacles) {
          const d = Math.hypot(obs.x - p.x, obs.y - p.y);
          if (d < obsDist) {
            obsDist = d;
            obsTarget = obs;
          }
        }
        if (obsTarget) {
          p.aimAngle = Math.atan2(obsTarget.y - p.y, obsTarget.x - p.x);
          if (p.cooldown <= 0) {
            const fireMult = this.overclockTimer > 0 ? ABILITIES.overclock.fireRateMult : 1;
            p.cooldown = 1 / (p.fireRate * fireMult);
            this.beams.push({ x1: p.x, y1: p.y, x2: obsTarget.x, y2: obsTarget.y, color: '#67e8f9', width: 2.5 });
            obsTarget.hp -= p.damage;
            obsTarget.hitFlash = 0.14;
            this.spawnParticles(obsTarget.x, obsTarget.y, '#fb923c', 5, 80);
            SFX.shootFirewall();
            if (obsTarget.hp <= 0) {
              this.credits += obsTarget.reward;
              this.totalEarned += obsTarget.reward;
              this.score += obsTarget.score;
              this.kills += 1;
              this.rings.push({ x: obsTarget.x, y: obsTarget.y, r: 8, maxR: 64, color: '#fb923c', alpha: 0.9, speed: 190 });
              this.spawnParticles(obsTarget.x, obsTarget.y, '#fb923c', 20, 150);
              this.addFloater(obsTarget.x, obsTarget.y - 18, `CLEARED +${obsTarget.reward} CR`, '#34d399', 1.2);
              SFX.threatKill(true);
              this.obstacles = this.obstacles.filter((o) => o.id !== obsTarget.id);
              this.emitState();
            }
          }
        }
      }
    }

    drawPlayer(ctx) {
      const p = this.player;
      ctx.save();

      // Soft motion trail
      for (const tr of p.trail) {
        const a = Math.max(0, tr.life / 0.28);
        ctx.fillStyle = `rgba(34, 211, 238, ${a * 0.28})`;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, 12 * a, 0, Math.PI * 2);
        ctx.fill();
      }

      // Radial floor glow under the Cyber Defender
      const glow = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 46);
      glow.addColorStop(0, 'rgba(34, 211, 238, 0.34)');
      glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 46, 0, Math.PI * 2);
      ctx.fill();

      // Subtle range halo
      ctx.save();
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.14)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 10]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.range, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Rotating hexagonal energy shield
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(this.time * 1.4);
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
      ctx.lineWidth = 1.8;
      this.drawHex(ctx, 0, 0, 22);
      ctx.stroke();
      ctx.restore();

      // Character chassis oriented toward aim target
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.aimAngle);

      // Shoulder stabilizer fins
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, -15);
      ctx.lineTo(8, -11);
      ctx.lineTo(6, -5);
      ctx.lineTo(-12, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-6, 15);
      ctx.lineTo(8, 11);
      ctx.lineTo(6, 5);
      ctx.lineTo(-12, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Armored torso/helmet core
      ctx.fillStyle = '#0e7490';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Glowing cyber visor
      ctx.fillStyle = '#ecfeff';
      this.roundRect(ctx, 2, -6, 7, 12, 3);
      ctx.fill();

      // Pulse cannon barrel
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(10, -2.5, 9, 5);
      ctx.restore();

      // Compact role tag underneath
      ctx.font = '700 9px monospace';
      ctx.fillStyle = '#67e8f9';
      ctx.textAlign = 'center';
      ctx.fillText('DEFENDER', p.x, p.y + 34);

      ctx.restore();
    }

    // ---------- RENDERING ----------
    render() {
      const ctx = this.ctx;
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      // Full-bleed deep space slate background
      const bgGrad = ctx.createRadialGradient(cw * 0.5, ch * 0.48, cw * 0.08, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.72);
      bgGrad.addColorStop(0, '#0f1c32');
      bgGrad.addColorStop(0.58, '#091120');
      bgGrad.addColorStop(1, '#040811');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, cw, ch);

      // Apply world scaling + micro screen shake
      const sx = this.shakeTime > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
      const sy = this.shakeTime > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
      ctx.setTransform(
        this.viewScale * this.dpr,
        0,
        0,
        this.viewScale * this.dpr,
        (this.viewOffsetX + sx) * this.dpr,
        (this.viewOffsetY + sy) * this.dpr
      );

      this.drawGrid(ctx);
      this.drawServerRoomEnv(ctx);
      this.drawCircuitTraces(ctx);
      this.drawHologramCore(ctx);
      this.drawAmbientDots(ctx);
      this.drawNodeGlows(ctx);
      this.drawPaths(ctx);
      this.drawSynergyLines(ctx);
      this.drawPads(ctx);
      this.drawRangePreview(ctx);
      this.drawGates(ctx);
      this.drawServers(ctx);
      this.drawDefenses(ctx);
      this.drawBeams(ctx);
      this.drawObstacles(ctx);
      this.drawHazards(ctx);
      this.drawThreats(ctx);
      this.drawPlayer(ctx);
      this.drawProjectiles(ctx);
      this.drawRings(ctx);
      this.drawParticles(ctx);
      this.drawFloaters(ctx);
      this.drawAbilityCursor(ctx);

      ctx.restore();
    }

    drawGrid(ctx) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.055)';
      ctx.lineWidth = 1;
      const step = 40;
      ctx.beginPath();
      for (let x = 0; x <= WORLD_W; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, WORLD_H);
      }
      for (let y = 0; y <= WORLD_H; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(WORLD_W, y);
      }
      ctx.stroke();

      // Subtle major crosshair grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
      ctx.beginPath();
      for (let x = 0; x <= WORLD_W; x += 160) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, WORLD_H);
      }
      for (let y = 0; y <= WORLD_H; y += 160) {
        ctx.moveTo(0, y);
        ctx.lineTo(WORLD_W, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    drawServerRoomEnv(ctx) {
      ctx.save();

      // Atmospheric volumetric light shafts from top-center
      const shaftGrad = ctx.createLinearGradient(WORLD_W * 0.5, 0, WORLD_W * 0.5, WORLD_H);
      shaftGrad.addColorStop(0, 'rgba(34, 211, 238, 0.09)');
      shaftGrad.addColorStop(0.55, 'rgba(14, 116, 144, 0.025)');
      shaftGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
      ctx.fillStyle = shaftGrad;
      ctx.beginPath();
      ctx.moveTo(WORLD_W * 0.28, 0);
      ctx.lineTo(WORLD_W * 0.72, 0);
      ctx.lineTo(WORLD_W * 0.92, WORLD_H);
      ctx.lineTo(WORLD_W * 0.08, WORLD_H);
      ctx.closePath();
      ctx.fill();

      // Left & right background glowing server room rack silhouettes
      const drawRackColumn = (x, width, side) => {
        ctx.fillStyle = 'rgba(6, 12, 24, 0.78)';
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.14)';
        ctx.lineWidth = 1.2;
        ctx.fillRect(x, 76, width, WORLD_H - 152);
        ctx.strokeRect(x, 76, width, WORLD_H - 152);

        const rackCount = 12;
        const unitH = (WORLD_H - 176) / rackCount;
        for (let i = 0; i < rackCount; i++) {
          const uy = 88 + i * unitH;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
          ctx.fillRect(x + 6, uy, width - 12, unitH - 6);

          // Subtle status LEDs
          for (let j = 0; j < 3; j++) {
            const phase = this.time * (1.8 + (i % 4) * 0.5) + i * 1.3 + j * 2.1 + side;
            const on = Math.sin(phase) > 0.1;
            if (!on) continue;
            ctx.fillStyle = (i + j) % 5 === 0
              ? 'rgba(52, 211, 153, 0.65)'
              : (i + j) % 7 === 0
                ? 'rgba(251, 191, 36, 0.5)'
                : 'rgba(34, 211, 238, 0.55)';
            ctx.beginPath();
            ctx.arc(x + 12 + j * 8, uy + (unitH - 6) * 0.5, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }

          // Ventilation bar
          ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
          ctx.fillRect(x + width - 22, uy + (unitH - 6) * 0.5 - 1, 12, 2);
        }
      };

      drawRackColumn(12, 46, 0);
      drawRackColumn(WORLD_W - 58, 46, 3.14);

      // Subtle glowing horizontal data streams along top & bottom edges
      const sweepX = (this.time * 180) % (WORLD_W + 260) - 130;
      const topStream = ctx.createLinearGradient(sweepX - 120, 0, sweepX + 120, 0);
      topStream.addColorStop(0, 'rgba(34, 211, 238, 0)');
      topStream.addColorStop(0.5, 'rgba(34, 211, 238, 0.35)');
      topStream.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = topStream;
      ctx.fillRect(0, 74, WORLD_W, 1.5);
      ctx.fillRect(0, WORLD_H - 96, WORLD_W, 1.5);

      ctx.restore();
    }

    drawCircuitTraces(ctx) {
      ctx.save();
      ctx.strokeStyle = 'rgba(20, 184, 166, 0.09)';
      ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
      ctx.lineWidth = 1.25;

      const traces = [
        [[110, 110], [210, 110], [250, 150], [380, 150]],
        [[1160, 115], [1040, 115], [990, 165], [880, 165]],
        [[120, 585], [260, 585], [305, 540], [450, 540]],
        [[1140, 590], [1010, 590], [960, 540], [820, 540]],
        [[480, 105], [560, 105], [590, 135]],
        [[790, 600], [710, 600], [670, 560]]
      ];

      for (const pts of traces) {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i][0], pts[i][1]);
        }
        ctx.stroke();

        const end = pts[pts.length - 1];
        ctx.beginPath();
        ctx.arc(end[0], end[1], 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawHologramCore(ctx) {
      ctx.save();
      const cx = WORLD_W * 0.5;
      const cy = WORLD_H * 0.49;

      // Rotating outer dashed ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.time * 0.14);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([18, 22]);
      ctx.beginPath();
      ctx.arc(0, 0, 210, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Counter-rotating inner ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-this.time * 0.22);
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.07)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([8, 16]);
      ctx.beginPath();
      ctx.arc(0, 0, 145, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    drawNodeGlows(ctx) {
      ctx.save();
      for (const g of this.map.gates) {
        const grad = ctx.createRadialGradient(g.x, g.y, 4, g.x, g.y, 76);
        grad.addColorStop(0, 'rgba(244, 63, 94, 0.22)');
        grad.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(g.x, g.y, 76, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const s of this.servers) {
        if (!s.alive) continue;
        const grad = ctx.createRadialGradient(s.x, s.y, 8, s.x, s.y, 88);
        grad.addColorStop(0, s.lockTimer > 0 ? 'rgba(234, 179, 8, 0.22)' : 'rgba(52, 211, 153, 0.2)');
        grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 88, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawAmbientDots(ctx) {
      ctx.save();
      for (const dot of this.ambientDots) {
        ctx.fillStyle = `rgba(34, 211, 238, ${dot.a})`;
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawPaths(ctx) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const p of this.sampledPaths) {
        const pts = p.sampled.samples;
        if (pts.length < 2) continue;

        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }

        // Outer fiber sheath
        ctx.strokeStyle = 'rgba(15, 35, 60, 0.9)';
        ctx.lineWidth = 22;
        ctx.stroke();

        // Glowing lane core
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
        ctx.lineWidth = 4;
        ctx.stroke();

        // Flowing dashed signal pulse
        ctx.save();
        ctx.setLineDash([12, 24]);
        ctx.lineDashOffset = -this.time * (this.waveActive ? 68 : 34);
        ctx.strokeStyle = this.waveActive ? 'rgba(244, 63, 94, 0.42)' : 'rgba(34, 211, 238, 0.42)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    drawSynergyLines(ctx) {
      ctx.save();
      ctx.setLineDash([5, 6]);
      ctx.lineDashOffset = -this.time * 24;
      for (const p of this.defenses) {
        if (p.type !== 'patcher') continue;
        const st = getDefenseStats('patcher', p.level);
        for (const d of this.defenses) {
          if (d.id === p.id) continue;
          if (Math.hypot(d.x - p.x, d.y - p.y) <= st.range) {
            ctx.strokeStyle = 'rgba(52, 211, 153, 0.28)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(d.x, d.y);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    drawHex(ctx, x, y, r) {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const hx = x + Math.cos(a) * r;
        const hy = y + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
    }

    drawPads(ctx) {
      const building = Boolean(this.selectedBuild);
      const canAfford = building && this.credits >= DEFENSE_TYPES[this.selectedBuild].cost && this.defenses.length < this.maxSlots;
      for (const pad of this.pads) {
        const hovered = this.hoverPad === pad;
        ctx.save();
        if (!pad.defense) {
          this.drawHex(ctx, pad.x, pad.y, hovered && building ? 23 : 20);
          ctx.fillStyle = building && hovered
            ? (canAfford ? 'rgba(34, 211, 238, 0.25)' : 'rgba(244, 63, 94, 0.25)')
            : 'rgba(15, 23, 42, 0.8)';
          ctx.fill();
          ctx.lineWidth = building ? 2 : 1.3;
          ctx.strokeStyle = building
            ? (hovered ? (canAfford ? '#22d3ee' : '#f43f5e') : 'rgba(34, 211, 238, 0.52)')
            : 'rgba(148, 163, 184, 0.28)';
          ctx.stroke();

          // Tiny inner crosshair
          ctx.strokeStyle = building ? 'rgba(34, 211, 238, 0.6)' : 'rgba(148, 163, 184, 0.28)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(pad.x - 5, pad.y);
          ctx.lineTo(pad.x + 5, pad.y);
          ctx.moveTo(pad.x, pad.y - 5);
          ctx.lineTo(pad.x, pad.y + 5);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    drawRangePreview(ctx) {
      if (this.selectedBuild && this.hoverPad && !this.hoverPad.defense) {
        const defType = DEFENSE_TYPES[this.selectedBuild];
        const st = getDefenseStats(this.selectedBuild, 1);
        const valid = this.credits >= defType.cost && this.defenses.length < this.maxSlots;
        ctx.save();
        ctx.beginPath();
        ctx.arc(this.hoverPad.x, this.hoverPad.y, st.range, 0, Math.PI * 2);
        ctx.fillStyle = valid ? 'rgba(34, 211, 238, 0.08)' : 'rgba(244, 63, 94, 0.09)';
        ctx.fill();
        ctx.strokeStyle = valid ? defType.color : '#f43f5e';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      } else if (this.selectedDefense) {
        const def = this.selectedDefense;
        const st = getDefenseStats(def.type, def.level);
        const defType = DEFENSE_TYPES[def.type];
        ctx.save();
        ctx.beginPath();
        ctx.arc(def.x, def.y, st.range, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(34, 211, 238, 0.07)';
        ctx.fill();
        ctx.strokeStyle = defType.color;
        ctx.setLineDash([6, 5]);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
    }

    drawGates(ctx) {
      for (const g of this.map.gates) {
        ctx.save();
        const pulse = 1 + Math.sin(this.time * 4.5) * 0.12;
        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 16;
        this.drawHex(ctx, g.x, g.y, 21 * pulse);
        ctx.fillStyle = 'rgba(69, 10, 28, 0.92)';
        ctx.fill();
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Warning diamond core
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.moveTo(g.x, g.y - 8);
        ctx.lineTo(g.x + 8, g.y);
        ctx.lineTo(g.x, g.y + 8);
        ctx.lineTo(g.x - 8, g.y);
        ctx.closePath();
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.font = '700 10px monospace';
        ctx.fillStyle = '#fda4af';
        ctx.textAlign = 'center';
        ctx.fillText(g.label, g.x, g.y + 36);
        ctx.restore();
      }
    }

    drawServers(ctx) {
      for (const s of this.servers) {
        ctx.save();
        const hpRatio = s.hp / s.maxHp;
        const statusColor = !s.alive ? '#475569' : s.lockTimer > 0 ? '#eab308' : hpRatio < 0.35 ? '#f43f5e' : '#34d399';

        // Integrity ring
        ctx.beginPath();
        ctx.arc(s.x, s.y, 32, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.lineWidth = 5;
        ctx.stroke();

        if (s.alive) {
          ctx.beginPath();
          ctx.arc(s.x, s.y, 32, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpRatio);
          ctx.strokeStyle = statusColor;
          ctx.lineWidth = 4.5;
          ctx.shadowColor = statusColor;
          ctx.shadowBlur = s.healGlow > 0 ? 18 : 10;
          ctx.stroke();
          ctx.shadowBlur = 0;
        }

        // Server rack chassis
        ctx.fillStyle = s.hitFlash > 0 ? '#7f1d1d' : s.alive ? '#0f172a' : '#090d16';
        ctx.strokeStyle = statusColor;
        ctx.lineWidth = 2;
        this.roundRect(ctx, s.x - 19, s.y - 22, 38, 44, 6);
        ctx.fill();
        ctx.stroke();

        // Rack blade slots + LEDs
        for (let b = 0; b < 3; b++) {
          const by = s.y - 14 + b * 11;
          ctx.fillStyle = s.alive ? '#1e293b' : '#0f172a';
          this.roundRect(ctx, s.x - 13, by, 26, 7, 2);
          ctx.fill();
          if (s.alive) {
            const blink = Math.sin(this.time * 5 + b * 2.1 + s.x) > -0.25;
            ctx.fillStyle = blink ? statusColor : 'rgba(148,163,184,0.25)';
            ctx.beginPath();
            ctx.arc(s.x + 8, by + 3.5, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Ransomware lock badge
        if (s.alive && s.lockTimer > 0) {
          ctx.fillStyle = '#eab308';
          ctx.font = '700 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('LOCKED', s.x, s.y - 38);
        }

        ctx.font = '700 10.5px monospace';
        ctx.fillStyle = s.alive ? '#e2e8f0' : '#64748b';
        ctx.textAlign = 'center';
        ctx.fillText(s.label, s.x, s.y + 46);
        ctx.font = '600 9.5px monospace';
        ctx.fillStyle = statusColor;
        ctx.fillText(s.alive ? `${Math.ceil(s.hp)}/${s.maxHp}` : 'OFFLINE', s.x, s.y + 57);

        if (s.alive) {
          const guarded = this.defenses.some((d) => Math.hypot(d.x - s.x, d.y - s.y) <= 270);
          if (!guarded && Math.sin(this.time * 6) > 0) {
            ctx.font = '700 8.5px monospace';
            ctx.fillStyle = '#fbbf24';
            ctx.fillText('EXPOSED', s.x, s.y - 38);
          } else if (guarded) {
            ctx.font = '700 8px monospace';
            ctx.fillStyle = '#34d399';
            ctx.fillText('GUARDED', s.x, s.y - 38);
          }
        }
        ctx.restore();
      }
    }

    drawDefenses(ctx) {
      for (const def of this.defenses) {
        const base = DEFENSE_TYPES[def.type];
        const isSel = this.selectedDefense === def;
        ctx.save();

        // Overclock aura
        if (this.overclockTimer > 0) {
          ctx.beginPath();
          ctx.arc(def.x, def.y, 26 + Math.sin(this.time * 12) * 2, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Base hex mount
        this.drawHex(ctx, def.x, def.y, 21);
        ctx.fillStyle = '#0c1628';
        ctx.fill();
        ctx.lineWidth = isSel ? 3 : 2;
        ctx.strokeStyle = isSel ? '#f8fafc' : base.color;
        if (def.pulseFlash > 0 || isSel) {
          ctx.shadowColor = base.color;
          ctx.shadowBlur = 14;
        }
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Distinct silhouette per defense type
        if (def.type === 'firewall') {
          ctx.save();
          ctx.translate(def.x, def.y);
          ctx.rotate(def.angle);
          ctx.fillStyle = base.color;
          this.roundRect(ctx, -8, -8, 16, 16, 3);
          ctx.fill();
          ctx.fillStyle = '#ecfeff';
          ctx.fillRect(4, -5, 11, 3.2);
          ctx.fillRect(4, 1.8, 11, 3.2);
          ctx.restore();
        } else if (def.type === 'ids') {
          const st = getDefenseStats('ids', def.level);
          // Rotating radar cone
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(def.x, def.y);
          ctx.arc(def.x, def.y, Math.min(82, st.range * 0.45), def.scanAngle, def.scanAngle + 0.65);
          ctx.closePath();
          ctx.fillStyle = 'rgba(167, 139, 250, 0.18)';
          ctx.fill();
          ctx.restore();
          ctx.strokeStyle = base.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(def.x, def.y, 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#ddd6fe';
          ctx.beginPath();
          ctx.arc(def.x, def.y, 3.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (def.type === 'ratelimiter') {
          ctx.strokeStyle = base.color;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(def.x, def.y, 11, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(def.x, def.y, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = '#bae6fd';
          ctx.fill();
        } else if (def.type === 'honeypot') {
          const st = getDefenseStats('honeypot', def.level);
          const remain = Math.max(0, st.lureCapacity - def.luredCount);
          const ratio = remain / st.lureCapacity;
          ctx.beginPath();
          ctx.arc(def.x, def.y, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 3.5;
          ctx.stroke();
          ctx.fillStyle = '#fde68a';
          ctx.beginPath();
          ctx.moveTo(def.x, def.y - 6);
          ctx.lineTo(def.x + 6, def.y);
          ctx.lineTo(def.x, def.y + 6);
          ctx.lineTo(def.x - 6, def.y);
          ctx.closePath();
          ctx.fill();
        } else if (def.type === 'patcher') {
          ctx.fillStyle = '#34d399';
          ctx.fillRect(def.x - 3.5, def.y - 9.5, 7, 19);
          ctx.fillRect(def.x - 9.5, def.y - 3.5, 19, 7);
        }

        // Level pips
        for (let lv = 0; lv < def.level; lv++) {
          const px = def.x - (def.level - 1) * 4 + lv * 8;
          ctx.fillStyle = def.level === 3 ? '#fbbf24' : '#f8fafc';
          ctx.beginPath();
          ctx.arc(px, def.y + 15, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    drawBeams(ctx) {
      ctx.save();
      for (const b of this.beams) {
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.width;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawObstacles(ctx) {
      for (const obs of this.obstacles) {
        ctx.save();
        const pulse = 1 + Math.sin(this.time * 5.2 + obs.id) * 0.08;

        // Hazard radial aura
        const grad = ctx.createRadialGradient(obs.x, obs.y, 4, obs.x, obs.y, 38 * pulse);
        grad.addColorStop(0, 'rgba(244, 63, 94, 0.34)');
        grad.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, 38 * pulse, 0, Math.PI * 2);
        ctx.fill();

        // Warning octagon block
        ctx.fillStyle = obs.hitFlash > 0 ? '#ffffff' : 'rgba(69, 10, 28, 0.92)';
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 2.4;
        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 12;
        this.drawHex(ctx, obs.x, obs.y, obs.radius * pulse);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Hazard exclamation mark
        ctx.fillStyle = '#fef08a';
        ctx.font = '700 15px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('!', obs.x, obs.y + 5);

        // HP bar
        const bw = 36;
        const bh = 4;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
        ctx.fillRect(obs.x - bw * 0.5, obs.y - obs.radius - 13, bw, bh);
        const ratio = Math.max(0, obs.hp / obs.maxHp);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(obs.x - bw * 0.5, obs.y - obs.radius - 13, bw * ratio, bh);

        // Label
        ctx.font = '700 9px monospace';
        ctx.fillStyle = '#fda4af';
        ctx.fillText(obs.label, obs.x, obs.y + obs.radius + 14);
        ctx.restore();
      }
    }

    drawHazards(ctx) {
      for (const h of this.hazards) {
        ctx.save();
        // Vertical patrol track hint
        ctx.strokeStyle = 'rgba(236, 72, 153, 0.14)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 8]);
        ctx.beginPath();
        ctx.moveTo(h.x, 110);
        ctx.lineTo(h.x, WORLD_H - 125);
        ctx.stroke();
        ctx.setLineDash([]);

        // Rotating disruption field
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(this.time * 3.2);
        ctx.strokeStyle = 'rgba(236, 72, 153, 0.65)';
        ctx.lineWidth = 2;
        this.drawHex(ctx, 0, 0, h.radius + 5);
        ctx.stroke();
        ctx.restore();

        // Drone core
        ctx.fillStyle = h.hitFlash > 0 ? '#ffffff' : '#ec4899';
        ctx.shadowColor = '#ec4899';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.font = '700 8.5px monospace';
        ctx.fillStyle = '#f9a8d4';
        ctx.textAlign = 'center';
        ctx.fillText('DRONE', h.x, h.y + h.radius + 15);
        ctx.restore();
      }
    }

    drawThreats(ctx) {
      for (const t of this.threats) {
        const base = THREAT_TYPES[t.type];
        ctx.save();
        ctx.globalAlpha = t.stealth && !t.revealed ? 0.24 : 1;

        ctx.translate(t.x, t.y);
        ctx.rotate(t.angle);

        ctx.fillStyle = t.hitFlash > 0 ? '#ffffff' : base.color;
        ctx.shadowColor = base.color;
        ctx.shadowBlur = t.type === 'botnet' ? 18 : 10;

        if (t.type === 'ddos') {
          ctx.beginPath();
          ctx.moveTo(t.radius + 3, 0);
          ctx.lineTo(-t.radius * 0.7, -t.radius * 0.85);
          ctx.lineTo(-t.radius * 0.3, 0);
          ctx.lineTo(-t.radius * 0.7, t.radius * 0.85);
          ctx.closePath();
          ctx.fill();
        } else if (t.type === 'worm') {
          ctx.beginPath();
          ctx.arc(-5, Math.sin(t.wobblePhase) * 2.5, 5.5, 0, Math.PI * 2);
          ctx.arc(1, -Math.sin(t.wobblePhase) * 2, 6.5, 0, Math.PI * 2);
          ctx.arc(7, Math.sin(t.wobblePhase) * 2.2, 5.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (t.type === 'ransomware') {
          this.drawHex(ctx, 0, 0, t.radius);
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (t.type === 'zeroday') {
          ctx.beginPath();
          ctx.moveTo(t.radius + 5, 0);
          ctx.lineTo(0, -t.radius * 0.75);
          ctx.lineTo(-t.radius, 0);
          ctx.lineTo(0, t.radius * 0.75);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#ede9fe';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else if (t.type === 'botnet') {
          this.drawHex(ctx, 0, 0, t.radius);
          ctx.fill();
          ctx.strokeStyle = '#fbcfe8';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          // Orbiting drones
          for (let k = 0; k < 3; k++) {
            const oa = this.time * 2.5 + (k * Math.PI * 2) / 3;
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath();
            ctx.arc(Math.cos(oa) * (t.radius + 7), Math.sin(oa) * (t.radius + 7), 3.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();

        // Status indicators (stun, slow, marked) & HP bar
        ctx.save();
        if (t.stunTimer > 0) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(t.x, t.y, t.radius + 5, 0, Math.PI * 2);
          ctx.stroke();
        } else if (t.slowTimer > 0) {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(t.x, t.y, t.radius + 4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (t.markedTimer > 0) {
          ctx.strokeStyle = '#c4b5fd';
          ctx.lineWidth = 1.5;
          const m = t.radius + 6;
          ctx.strokeRect(t.x - m, t.y - m, m * 2, m * 2);
        }

        if (t.hp < t.maxHp || t.type === 'botnet') {
          const bw = t.type === 'botnet' ? 44 : 24;
          const bh = t.type === 'botnet' ? 5 : 3.5;
          const bx = t.x - bw * 0.5;
          const by = t.y - t.radius - 11;
          ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
          ctx.fillRect(bx, by, bw, bh);
          const ratio = Math.max(0, t.hp / t.maxHp);
          ctx.fillStyle = ratio > 0.5 ? '#34d399' : ratio > 0.25 ? '#fbbf24' : '#f43f5e';
          ctx.fillRect(bx, by, bw * ratio, bh);
        }
        ctx.restore();
      }
    }

    drawProjectiles(ctx) {
      ctx.save();
      for (const p of this.projectiles) {
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawRings(ctx) {
      ctx.save();
      for (const r of this.rings) {
        const t = r.r / r.maxR;
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = Math.max(0, (1 - t) * r.alpha);
        ctx.lineWidth = r.lineWidth || 2.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawParticles(ctx) {
      ctx.save();
      for (const pt of this.particles) {
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawFloaters(ctx) {
      ctx.save();
      ctx.font = '700 11px monospace';
      ctx.textAlign = 'center';
      for (const f of this.floaters) {
        ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
        ctx.fillStyle = '#020617';
        ctx.fillText(f.text, f.x + 1, f.y + 1);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.restore();
    }

    drawAbilityCursor(ctx) {
      if (this.selectedAbility !== 'emp') return;
      const { x, y } = this.hoverWorld;
      if (x < 0 || y < 0 || x > WORLD_W || y > WORLD_H) return;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, ABILITIES.emp.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    getAverageIntegrity() {
      let cur = 0;
      let max = 0;
      for (const s of this.servers) {
        cur += Math.max(0, s.hp);
        max += s.maxHp;
      }
      return max > 0 ? Math.round((cur / max) * 100) : 0;
    }

    computeRating() {
      const aliveRatio = this.servers.length > 0 ? this.servers.filter((s) => s.alive).length / this.servers.length : 0;
      const integrity = this.getAverageIntegrity();
      const efficiency = aliveRatio * 50 + (integrity / 100) * 35 + Math.min(15, Math.floor(this.credits / 18));
      if (efficiency >= 92) return 'S+';
      if (efficiency >= 82) return 'S';
      if (efficiency >= 68) return 'A';
      if (efficiency >= 50) return 'B';
      return 'C';
    }

    emitState() {
      this.onStateChange({
        mode: this.mode,
        map: this.map,
        mapIndex: this.mapIndex,
        credits: Math.floor(this.credits),
        slotsUsed: this.defenses.length,
        maxSlots: this.maxSlots,
        defenseCounts: this.defenses.reduce((acc, d) => {
          acc[d.type] = (acc[d.type] || 0) + 1;
          return acc;
        }, {}),
        integrity: this.getAverageIntegrity(),
        aliveServers: this.servers.filter((s) => s.alive).length,
        totalServers: this.servers.length,
        waveNum: this.waveNum,
        maxWaves: this.map.maxWaves || MAX_STANDARD_WAVES,
        timeRemaining: Math.ceil(this.timeRemaining || 0),
        endless: this.endless,
        waveActive: this.waveActive,
        betweenWaveTimer: Math.ceil(this.betweenWaveTimer),
        score: this.score,
        rating: this.computeRating(),
        energy: Math.floor(this.energy),
        maxEnergy: this.maxEnergy,
        abilityCooldowns: { ...this.abilityCooldowns },
        selectedBuild: this.selectedBuild,
        selectedAbility: this.selectedAbility,
        selectedDefense: this.selectedDefense,
        speedMult: this.speedMult,
        kills: this.kills,
        breaches: this.breaches,
        totalEarned: this.totalEarned,
        bannerInfo: this.bannerInfo,
        muted: SFX.muted
      });
    }
  }

  global.ServerDefenderGame = ServerDefenderGame;
})(window);
