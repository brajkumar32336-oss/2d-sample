// UI bindings, HUD rendering, and keyboard controls for Server Defender
(function () {
  'use strict';

  const { MAPS } = window.MapData;
  const { THREAT_TYPES, DEFENSE_TYPES, DEFENSE_ORDER, ABILITIES, ABILITY_ORDER, getDefenseStats } = window.GameData;
  const SFX = window.SoundEngine;

  const canvas = document.getElementById('gameCanvas');
  const hudTop = document.getElementById('hudTop');
  const hudBottom = document.getElementById('hudBottom');
  const hudMapName = document.getElementById('hudMapName');
  const hudCredits = document.getElementById('hudCredits');
  const hudSlots = document.getElementById('hudSlots');
  const hudServers = document.getElementById('hudServers');
  const hudIntegrity = document.getElementById('hudIntegrity');
  const hudWave = document.getElementById('hudWave');
  const hudTimer = document.getElementById('hudTimer');
  const hudScore = document.getElementById('hudScore');

  const btnWaveSend = document.getElementById('btnWaveSend');
  const btnWaveLabel = document.getElementById('btnWaveLabel');
  const btnSpeed = document.getElementById('btnSpeed');
  const speedLabel = document.getElementById('speedLabel');
  const btnMute = document.getElementById('btnMute');
  const muteLabel = document.getElementById('muteLabel');
  const btnPause = document.getElementById('btnPause');

  const waveBanner = document.getElementById('waveBanner');
  const waveBannerTitle = document.getElementById('waveBannerTitle');
  const waveBannerSub = document.getElementById('waveBannerSub');

  const inspectorPanel = document.getElementById('inspectorPanel');
  const inspName = document.getElementById('inspName');
  const inspLevel = document.getElementById('inspLevel');
  const inspStats = document.getElementById('inspStats');
  const inspDesc = document.getElementById('inspDesc');
  const inspClose = document.getElementById('inspClose');
  const btnUpgrade = document.getElementById('btnUpgrade');
  const btnUpgradeLabel = document.getElementById('btnUpgradeLabel');
  const btnSell = document.getElementById('btnSell');
  const btnSellLabel = document.getElementById('btnSellLabel');

  const defensePalette = document.getElementById('defensePalette');
  const abilityPalette = document.getElementById('abilityPalette');
  const energyText = document.getElementById('energyText');
  const energyFill = document.getElementById('energyFill');
  const targetingHint = document.getElementById('targetingHint');
  const targetingHintText = document.getElementById('targetingHintText');

  const titleScreen = document.getElementById('titleScreen');
  const intelScreen = document.getElementById('intelScreen');
  const pauseScreen = document.getElementById('pauseScreen');
  const endScreen = document.getElementById('endScreen');

  const mapSelector = document.getElementById('mapSelector');
  const intelThreats = document.getElementById('intelThreats');

  const endBadge = document.getElementById('endBadge');
  const endTitle = document.getElementById('endTitle');
  const endSubtitle = document.getElementById('endSubtitle');
  const endStats = document.getElementById('endStats');
  const btnEndless = document.getElementById('btnEndless');

  let chosenMapIndex = 0;

  // Build static Map Selector Cards
  function buildMapCards() {
    mapSelector.innerHTML = '';
    MAPS.forEach((m, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'map-card' + (idx === chosenMapIndex ? ' selected' : '');
      card.innerHTML = `
        <div class="map-card-head">
          <span class="map-code">${m.code}</span>
          <span class="map-diff ${m.difficultyClass}">${m.difficulty}</span>
        </div>
        <div class="map-name">${m.name}</div>
        <div class="map-desc">${m.desc}</div>
        <div class="map-meta">
          <span>${m.startingCredits} CR</span>
          <span>${m.maxSlots} SLOTS</span>
          <span>${m.servers.length} SRV</span>
        </div>
      `;
      card.addEventListener('click', () => {
        chosenMapIndex = idx;
        game.loadMap(idx, true);
        mapSelector.querySelectorAll('.map-card').forEach((el, i) => {
          el.classList.toggle('selected', i === idx);
        });
      });
      mapSelector.appendChild(card);
    });
  }

  // Build Threat Intel Guide list
  function buildIntelList() {
    intelThreats.innerHTML = '';
    Object.values(THREAT_TYPES).forEach((t) => {
      const row = document.createElement('div');
      row.className = 'intel-row';
      row.innerHTML = `
        <div class="intel-swatch" style="background:${t.color};box-shadow:0 0 8px ${t.color}"></div>
        <div>
          <strong>${t.name} <span style="color:#64748b;font-weight:400;">· HP ${t.hp} · +${t.reward} CR</span></strong>
          <p>${t.desc}</p>
        </div>
      `;
      intelThreats.appendChild(row);
    });
  }

  // Build Defense Cards
  const defenseButtons = {};
  function buildDefensePalette() {
    defensePalette.innerHTML = '';
    DEFENSE_ORDER.forEach((id) => {
      const d = DEFENSE_TYPES[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'build-card';
      btn.title = d.desc;
      btn.innerHTML = `
        <div class="build-card-top">
          <span class="card-hotkey">${d.hotkey}</span>
          <span class="card-dot" style="background:${d.color};box-shadow:0 0 8px ${d.color}"></span>
        </div>
        <div class="card-name">${d.shortName}</div>
        <div class="card-meta">
          <span>${d.cost} CR</span>
          <span class="card-role card-stock">0/${d.maxCount}</span>
        </div>
      `;
      btn.addEventListener('click', () => game.selectBuild(id));
      defensePalette.appendChild(btn);
      defenseButtons[id] = btn;
    });
  }

  // Build Ability Cards
  const abilityButtons = {};
  function buildAbilityPalette() {
    abilityPalette.innerHTML = '';
    ABILITY_ORDER.forEach((id) => {
      const a = ABILITIES[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'build-card';
      btn.innerHTML = `
        <div class="build-card-top">
          <span class="card-hotkey">${a.hotkey}</span>
          <span class="card-dot" style="background:${a.color};box-shadow:0 0 8px ${a.color}"></span>
        </div>
        <div class="card-name">${a.shortName}</div>
        <div class="card-meta">
          <span>${a.cost} PWR</span>
          <span class="card-role">${a.role}</span>
        </div>
        <div class="cooldown-mask hidden"></div>
      `;
      btn.addEventListener('click', () => game.selectAbility(id));
      abilityPalette.appendChild(btn);
      abilityButtons[id] = btn;
    });
  }

  function renderInspector(def, credits) {
    if (!def) {
      inspectorPanel.classList.add('hidden');
      return;
    }
    const base = DEFENSE_TYPES[def.type];
    const st = getDefenseStats(def.type, def.level);
    inspectorPanel.classList.remove('hidden');
    inspName.textContent = base.name.toUpperCase();
    inspName.style.color = base.color;
    inspLevel.textContent = `LEVEL ${def.level} / ${base.maxLevel} · ${def.totalKills} NEUTRALIZED`;
    inspDesc.textContent = base.desc;

    const rows = [];
    rows.push(['RANGE', `${st.range}px`]);
    if (st.damage > 0) rows.push(['DAMAGE', st.damage]);
    if (st.fireRate > 0) rows.push(['RATE', `${st.fireRate}/s`]);
    if (st.markBonus > 0) rows.push(['MARK AMP', `+${Math.round(st.markBonus * 100)}%`]);
    if (st.slowFactor > 0) rows.push(['SLOW', `-${Math.round((1 - st.slowFactor) * 100)}%`]);
    if (st.healPerSec > 0) rows.push(['REPAIR', `${st.healPerSec}/s`]);
    if (st.hasteBonus > 0) rows.push(['HASTE', `+${Math.round(st.hasteBonus * 100)}%`]);
    if (st.lureCapacity > 0) rows.push(['LURED', `${def.luredCount}/${st.lureCapacity}`]);
    if (st.baitBonusCR > 0) rows.push(['INTEL', `+${st.baitBonusCR} CR`]);

    inspStats.innerHTML = rows.slice(0, 4).map(([k, v]) => `
      <div class="insp-stat"><span>${k}</span><span>${v}</span></div>
    `).join('');

    if (def.level >= base.maxLevel) {
      btnUpgrade.disabled = true;
      btnUpgradeLabel.textContent = 'MAX LEVEL';
    } else {
      const cost = base.upgradeCosts[def.level - 1];
      btnUpgrade.disabled = credits < cost;
      btnUpgradeLabel.textContent = `UPGRADE · ${cost} CR`;
    }
    const refund = Math.round(def.invested * 0.72);
    btnSellLabel.textContent = `DECOMMISSION · +${refund} CR`;
  }

  function syncUI(state) {
    const inRun = state.mode === 'playing' || state.mode === 'paused';
    hudTop.classList.toggle('hidden', !inRun);
    hudBottom.classList.toggle('hidden', !inRun);

    titleScreen.classList.toggle('hidden', state.mode !== 'title');
    pauseScreen.classList.toggle('hidden', state.mode !== 'paused');
    endScreen.classList.toggle('hidden', state.mode !== 'gameover' && state.mode !== 'victory');

    if (inRun) {
      hudMapName.textContent = `${state.map.code} · ${state.map.name.toUpperCase()}`;
      hudCredits.textContent = `${state.credits} CR`;
      hudSlots.textContent = `${state.slotsUsed} / ${state.maxSlots}`;
      hudSlots.className = 'stat-value ' + (state.slotsUsed >= state.maxSlots ? 'accent-red' : 'accent-amber');

      if (hudServers) {
        hudServers.textContent = `${state.aliveServers} / ${state.totalServers}`;
        hudServers.className = 'stat-value ' + (state.aliveServers < state.totalServers ? 'accent-amber' : 'accent-green');
      }
      hudIntegrity.textContent = `${state.integrity}%`;
      hudIntegrity.className = 'stat-value ' + (state.integrity < 40 ? 'accent-red' : state.integrity < 75 ? 'accent-amber' : 'accent-green');

      hudWave.textContent = state.endless
        ? `${state.waveNum} ∞`
        : `${Math.max(1, state.waveNum)} / ${state.maxWaves}`;
      if (hudTimer) {
        const secs = Math.max(0, state.timeRemaining || 0);
        const mm = String(Math.floor(secs / 60)).padStart(2, '0');
        const ss = String(secs % 60).padStart(2, '0');
        hudTimer.textContent = state.endless ? '∞' : `${mm}:${ss}`;
        hudTimer.className = 'stat-value ' + (!state.endless && secs <= 15 ? 'accent-red' : !state.endless && secs <= 45 ? 'accent-amber' : 'accent-cyan');
      }
      hudScore.textContent = state.score.toLocaleString();

      if (state.waveActive) {
        btnWaveSend.disabled = true;
        btnWaveLabel.textContent = 'WAVE ACTIVE';
      } else if (state.waveNum === 0) {
        btnWaveSend.disabled = false;
        btnWaveLabel.textContent = 'START WAVE 1';
      } else {
        btnWaveSend.disabled = false;
        btnWaveLabel.textContent = `NEXT (${state.betweenWaveTimer}s)`;
      }

      speedLabel.textContent = `${state.speedMult}×`;
      btnSpeed.classList.toggle('active', state.speedMult > 1);
      muteLabel.textContent = state.muted ? 'SFX OFF' : 'SFX ON';

      // Energy
      energyText.textContent = `${state.energy}%`;
      energyFill.style.width = `${Math.round((state.energy / state.maxEnergy) * 100)}%`;

      // Defense cards state
      DEFENSE_ORDER.forEach((id) => {
        const btn = defenseButtons[id];
        const d = DEFENSE_TYPES[id];
        const used = (state.defenseCounts && state.defenseCounts[id]) || 0;
        const maxC = d.maxCount || 99;
        const atLimit = used >= maxC;
        const cant = state.credits < d.cost || state.slotsUsed >= state.maxSlots || atLimit;
        btn.classList.toggle('selected', state.selectedBuild === id);
        btn.classList.toggle('cant-afford', cant);
        const stockEl = btn.querySelector('.card-stock');
        if (stockEl) {
          stockEl.textContent = `${used}/${maxC}`;
          stockEl.style.color = atLimit ? '#f43f5e' : '#94a3b8';
        }
      });

      // Ability cards state
      ABILITY_ORDER.forEach((id) => {
        const btn = abilityButtons[id];
        const a = ABILITIES[id];
        const cd = state.abilityCooldowns[id] || 0;
        const mask = btn.querySelector('.cooldown-mask');
        btn.classList.toggle('selected', state.selectedAbility === id);
        btn.classList.toggle('cant-afford', cd <= 0 && state.energy < a.cost);
        if (cd > 0) {
          mask.classList.remove('hidden');
          mask.textContent = `${Math.ceil(cd)}s`;
        } else {
          mask.classList.add('hidden');
        }
      });

      // Targeting hint
      if (state.selectedAbility === 'emp') {
        targetingHint.classList.remove('hidden');
        targetingHintText.textContent = 'Click anywhere on the network to trigger EMP Scrub · Right-click or Esc to cancel';
      } else if (state.selectedBuild) {
        const name = DEFENSE_TYPES[state.selectedBuild].name;
        targetingHint.classList.remove('hidden');
        targetingHintText.textContent = `Click a hex pad or a server to assign ${name} · Right-click or Esc to cancel`;
      } else {
        targetingHint.classList.add('hidden');
      }

      // Banner
      if (state.bannerInfo) {
        waveBanner.classList.remove('hidden');
        waveBanner.classList.toggle('calm', Boolean(state.bannerInfo.calm));
        waveBannerTitle.textContent = state.bannerInfo.title;
        waveBannerSub.textContent = state.bannerInfo.sub;
      } else {
        waveBanner.classList.add('hidden');
      }

      renderInspector(state.selectedDefense, state.credits);
    } else {
      inspectorPanel.classList.add('hidden');
      targetingHint.classList.add('hidden');
      waveBanner.classList.add('hidden');
    }

    if (state.mode === 'gameover' || state.mode === 'victory') {
      const won = state.mode === 'victory';
      endBadge.textContent = won ? 'PERIMETER SECURED' : 'SYSTEM BREACH';
      endBadge.className = 'title-badge ' + (won ? 'victory' : 'danger');
      endTitle.textContent = won ? 'CLUSTER DEFENDED' : 'SERVERS COMPROMISED';
      endSubtitle.textContent = won
        ? `You repelled all ${state.maxWaves} attack waves on ${state.map.name}. Continue into Endless Mode or try a harder topology.`
        : `All critical servers fell on Wave ${state.waveNum}. Combine Rate Limiters, IDS Scanners, and Firewalls at choke points.`;
      btnEndless.classList.toggle('hidden', !won);
      endStats.innerHTML = `
        <div class="end-stat"><span>FINAL SCORE</span><strong>${state.score.toLocaleString()}</strong></div>
        <div class="end-stat"><span>SECURITY RANK</span><strong style="color:#fbbf24">${state.rating || 'B'}</strong></div>
        <div class="end-stat"><span>THREATS BLOCKED</span><strong>${state.kills}</strong></div>
        <div class="end-stat"><span>SERVERS ONLINE</span><strong>${state.aliveServers} / ${state.totalServers}</strong></div>
      `;
    }
  }

  buildMapCards();
  buildIntelList();
  buildDefensePalette();
  buildAbilityPalette();

  const game = new window.ServerDefenderGame(canvas, syncUI);

  window.addEventListener('resize', () => game.resize());

  // Button event wiring
  document.getElementById('btnStartGame').addEventListener('click', () => game.startGame(chosenMapIndex));
  document.getElementById('btnHowTo').addEventListener('click', () => intelScreen.classList.remove('hidden'));
  document.getElementById('btnCloseIntel').addEventListener('click', () => intelScreen.classList.add('hidden'));
  const exitScreen = document.getElementById('exitScreen');
  document.getElementById('btnExitGame').addEventListener('click', () => {
    titleScreen.classList.add('hidden');
    exitScreen.classList.remove('hidden');
  });
  document.getElementById('btnReturnMenu').addEventListener('click', () => {
    exitScreen.classList.add('hidden');
    titleScreen.classList.remove('hidden');
  });

  btnWaveSend.addEventListener('click', () => game.startNextWave(true));
  btnSpeed.addEventListener('click', () => game.toggleSpeed());
  btnMute.addEventListener('click', () => {
    SFX.toggleMute();
    game.emitState();
  });
  btnPause.addEventListener('click', () => game.togglePause());

  inspClose.addEventListener('click', () => game.cancelSelection());
  btnUpgrade.addEventListener('click', () => game.upgradeSelected());
  btnSell.addEventListener('click', () => game.sellSelected());

  document.getElementById('btnResume').addEventListener('click', () => game.togglePause());
  document.getElementById('btnRestartPause').addEventListener('click', () => game.startGame(chosenMapIndex));
  document.getElementById('btnMainMenuPause').addEventListener('click', () => game.returnToMenu());

  document.getElementById('btnEndless').addEventListener('click', () => game.continueEndless());
  document.getElementById('btnRetry').addEventListener('click', () => game.startGame(chosenMapIndex));
  document.getElementById('btnEndMenu').addEventListener('click', () => game.returnToMenu());

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    const key = e.key.toLowerCase();

    if (key === 'm') {
      SFX.toggleMute();
      game.emitState();
      return;
    }

    if (key === 'escape') {
      if (!intelScreen.classList.contains('hidden')) {
        intelScreen.classList.add('hidden');
        return;
      }
      if (game.mode === 'playing' && game.cancelSelection()) return;
      game.togglePause();
      return;
    }

    if (key === 'p') {
      game.togglePause();
      return;
    }

    if (game.mode !== 'playing') return;

    if (key === ' ') {
      e.preventDefault();
      game.startNextWave(true);
    } else if (key === 'f') {
      game.toggleSpeed();
    } else if (key === 'u') {
      game.upgradeSelected();
    } else if (key === 'x' || key === 'delete' || key === 'backspace') {
      game.sellSelected();
    } else if (key >= '1' && key <= '5') {
      const idx = parseInt(key, 10) - 1;
      if (DEFENSE_ORDER[idx]) game.selectBuild(DEFENSE_ORDER[idx]);
    } else if (key === 'q') {
      game.selectAbility('emp');
    } else if (key === 'e') {
      game.selectAbility('patch');
    } else if (key === 'r') {
      game.selectAbility('overclock');
    }
  });
})();
