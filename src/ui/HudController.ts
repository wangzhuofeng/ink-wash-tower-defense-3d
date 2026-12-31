import { ATMOSPHERE_PRESETS } from '../game/atmosphere';
import { GameEngine } from '../game/GameEngine';
import { MAP_DEFINITIONS, MAP_ORDER } from '../game/maps';
import {
  DIFFICULTY_CONFIGS,
  DIFFICULTY_ORDER,
  DifficultyId,
  ENEMY_CONFIGS,
  GameSnapshot,
  MapId,
  STRATAGEM_CONFIGS,
  STRATAGEM_ORDER,
  ScrollBannerEvent,
  StratagemId,
  TOWER_CONFIGS,
  TargetMode,
  TowerOverlayMetric,
  TowerType,
} from '../game/types';
import { toChineseNumeral } from '../game/waveRules';
import { getMapPreviewUrl } from './mapPreviews';

const TOWER_ORDER: readonly TowerType[] = [
  'archer',
  'frost',
  'cannon',
  'lightning',
  'bagua',
  'furnace',
];

const TARGET_MODE_LABELS: Record<TargetMode, string> = {
  smart_frost: '未冻',
  smart_burn: '未燃',
  first: '最前',
  strongest: '高血',
  weakest: '残血',
  closest: '最近',
};

const KILL_ICON_SVG = `<svg class="tbadge-ico kill" viewBox="0 0 16 16" aria-hidden="true"><path d="M13.6 2.4L9.2 6.8l1.2 1.2-1 1-1.2-1.2-3.4 3.4-1.4.4.4-1.4 3.4-3.4-1.2-1.2 1-1 1.2 1.2 4.4-4.4 1.2-.2-.2 1.2z" fill="currentColor"/><path d="M2.4 2.4l4.4 4.4-1.1 1.1L2.6 4.8 2.4 2.4zm7.4 7.4l3.8 3.8-1.2.2-3.7-2.9 1.1-1.1z" fill="currentColor" opacity="0.72"/></svg>`;

const DMG_ICON_SVG = `<svg class="tbadge-ico dmg" viewBox="0 0 16 16" aria-hidden="true"><path d="M8.7 1.6c.4 2.2-.8 3.6-1.8 4.6-.7.7-1.1 1.4-1.1 2.3 0 1 .7 1.8 1.6 2-.3-.6-.2-1.4.4-2.1.6-.7 1.3-1.4 1.4-2.7 1.7 1.2 2.9 3 2.9 5 0 2.4-1.8 4.1-4.1 4.1S3.9 13.1 3.9 10.6c0-2.6 1.8-4.9 3.6-6.9.5-.6 1-1.3 1.2-2.1z" fill="currentColor"/></svg>`;

const AURA_ICON_SVG = `<svg class="tbadge-ico aura" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 1.7a6.3 6.3 0 0 1 0 12.6 3.15 3.15 0 0 1 0-6.3 3.15 3.15 0 0 0 0-6.3z" fill="currentColor"/><circle cx="8" cy="4.85" r="1" fill="#f7f1e3"/><circle cx="8" cy="11.15" r="1" fill="currentColor"/></svg>`;

function formatCompactNum(n: number): string {
  const v = Math.max(0, Math.round(n));
  if (v < 1000) return String(v);
  if (v < 100000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  if (v < 1000000) return `${Math.round(v / 1000)}k`;
  return `${(v / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
}

interface TowerBadgeDomNode {
  el: HTMLDivElement;
  type: TowerType;
  killsEl?: HTMLSpanElement;
  dmgEl?: HTMLSpanElement;
  auraEl?: HTMLSpanElement;
  lastKills: number;
  lastDmgText: string;
  lastAuraText: string;
}

export class HudController {
  private readonly root: HTMLElement;
  private engine: GameEngine | null = null;
  private showCodex = false;
  private showAudioMixer = false;
  private showTowerBadges = true;
  private dockCollapsed = false;
  private showStageSelect = true;
  private showExitConfirm = false;
  private wasPausedBeforeExitConfirm = false;
  private lastPausedState = false;
  private noticeTimer: number | null = null;
  private scrollTimer: number | null = null;
  private readonly towerBadgeNodes = new Map<string, TowerBadgeDomNode>();

  // Cached DOM references
  private atmosphereOverlayEl!: HTMLElement;
  private scrollBannerEl!: HTMLElement;
  private scrollSealEl!: HTMLElement;
  private scrollTitleEl!: HTMLElement;
  private scrollSubEl!: HTMLElement;
  private goldEl!: HTMLElement;
  private livesEl!: HTMLElement;
  private waveEl!: HTMLElement;
  private bestWaveEl!: HTMLElement;
  private waveDescEl!: HTMLElement;
  private enemiesEl!: HTMLElement;
  private codexFormulaEl!: HTMLElement;
  private startWaveBtn!: HTMLButtonElement;
  private autoWaveBtn!: HTMLButtonElement;
  private speedBtn!: HTMLButtonElement;
  private pauseBtn!: HTMLButtonElement;
  private stageBadgeEl!: HTMLElement;
  private difficultyBadgeEl!: HTMLElement;
  private exitBtn!: HTMLButtonElement;
  private stageSelectBackdropEl!: HTMLElement;
  private stageDiffHintEl!: HTMLElement;
  private resumeBannerEl!: HTMLElement;
  private exitConfirmBackdropEl!: HTMLElement;
  private atmosphereBtn!: HTMLButtonElement;
  private qualityBtn!: HTMLButtonElement;
  private audioMixerBtn!: HTMLButtonElement;
  private audioPopoverEl!: HTMLElement;
  private muteBtn!: HTMLButtonElement;
  private volumeSliderEl!: HTMLInputElement;
  private volumeValueEl!: HTMLElement;
  private bgmMuteBtn!: HTMLButtonElement;
  private bgmSliderEl!: HTMLInputElement;
  private bgmValueEl!: HTMLElement;
  private buildDockEl!: HTMLElement;
  private dockToggleBtn!: HTMLButtonElement;
  private badgesToggleBtn!: HTMLButtonElement;
  private towerBadgesLayerEl!: HTMLElement;
  private bossBarEl!: HTMLElement;
  private stratagemButtons!: Record<StratagemId, HTMLButtonElement>;
  private buildButtons!: Record<TowerType, HTMLButtonElement>;
  private cancelBuildBtn!: HTMLButtonElement;
  private inspectorEl!: HTMLElement;
  private codexEl!: HTMLElement;
  private noticeEl!: HTMLElement;
  private modalEl!: HTMLElement;
  private modalTitleEl!: HTMLElement;
  private modalBodyEl!: HTMLElement;
  private modalRecapEl!: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    try {
      const saved = window.localStorage.getItem('ink_td_show_badges');
      if (saved === '0') this.showTowerBadges = false;
    } catch {
      // Ignore storage failures
    }
    this.renderShell();
    this.syncBadgesToggleUi();
  }

  public bindEngine(engine: GameEngine): void {
    this.engine = engine;
  }

  public updateTowerBadges(items: TowerOverlayMetric[]): void {
    const shouldShowLayer = this.showTowerBadges && !this.showStageSelect;
    this.towerBadgesLayerEl.style.display = shouldShowLayer ? 'block' : 'none';
    if (!shouldShowLayer) return;

    const aliveIds = new Set<string>();
    for (const item of items) {
      aliveIds.add(item.id);
      let node = this.towerBadgeNodes.get(item.id);
      if (!node || node.type !== item.type) {
        if (node) node.el.remove();
        node = this.createTowerBadgeNode(item.type);
        this.towerBadgesLayerEl.appendChild(node.el);
        this.towerBadgeNodes.set(item.id, node);
      }

      if (!item.visible) {
        node.el.style.display = 'none';
        continue;
      }

      node.el.style.display = 'inline-flex';
      node.el.style.transform = `translate3d(${Math.round(item.screenX)}px, ${Math.round(item.screenY)}px, 0) translate(-50%, -100%)`;

      if (item.type === 'bagua') {
        const auraText = `${item.buffedAlliesCount}塔`;
        if (node.auraEl && node.lastAuraText !== auraText) {
          node.auraEl.textContent = auraText;
          node.lastAuraText = auraText;
        }
      } else {
        if (node.killsEl && node.lastKills !== item.kills) {
          const increased = item.kills > node.lastKills && node.lastKills >= 0;
          node.killsEl.textContent = String(item.kills);
          node.lastKills = item.kills;
          if (increased) {
            node.el.classList.remove('pop');
            void node.el.offsetWidth;
            node.el.classList.add('pop');
          }
        }
        const dmgText = formatCompactNum(item.damageDealt);
        if (node.dmgEl && node.lastDmgText !== dmgText) {
          node.dmgEl.textContent = dmgText;
          node.lastDmgText = dmgText;
        }
      }
    }

    // Remove DOM elements for sold / cleared towers
    for (const [id, node] of this.towerBadgeNodes) {
      if (!aliveIds.has(id)) {
        node.el.remove();
        this.towerBadgeNodes.delete(id);
      }
    }
  }

  private createTowerBadgeNode(type: TowerType): TowerBadgeDomNode {
    const el = document.createElement('div');
    el.className = `tower-stat-badge ${type}`;
    if (type === 'bagua') {
      el.innerHTML = `<span class="tbadge-part aura">${AURA_ICON_SVG}<span data-role="aura">0塔</span></span>`;
      const auraEl = el.querySelector('[data-role="aura"]') as HTMLSpanElement;
      return {
        el,
        type,
        auraEl,
        lastKills: -1,
        lastDmgText: '',
        lastAuraText: '0塔',
      };
    }

    el.innerHTML = `
      <span class="tbadge-part kill">${KILL_ICON_SVG}<span data-role="kills">0</span></span>
      <span class="tbadge-sep" aria-hidden="true"></span>
      <span class="tbadge-part dmg">${DMG_ICON_SVG}<span data-role="dmg">0</span></span>
    `;
    const killsEl = el.querySelector('[data-role="kills"]') as HTMLSpanElement;
    const dmgEl = el.querySelector('[data-role="dmg"]') as HTMLSpanElement;
    return {
      el,
      type,
      killsEl,
      dmgEl,
      lastKills: 0,
      lastDmgText: '0',
      lastAuraText: '',
    };
  }

  private syncBadgesToggleUi(): void {
    this.badgesToggleBtn.classList.toggle('active', this.showTowerBadges);
    this.badgesToggleBtn.textContent = this.showTowerBadges ? '战标开' : '战标关';
  }

  public showNotice(text: string, tone: 'info' | 'warn' | 'good' = 'info'): void {
    this.noticeEl.textContent = text;
    this.noticeEl.dataset.tone = tone;
    this.noticeEl.classList.add('visible');

    if (this.noticeTimer !== null) {
      window.clearTimeout(this.noticeTimer);
    }
    this.noticeTimer = window.setTimeout(() => {
      this.noticeEl.classList.remove('visible');
    }, 2600);
  }

  public showScrollBanner(event: ScrollBannerEvent): void {
    this.scrollSealEl.textContent = event.seal;
    this.scrollTitleEl.textContent = event.title;
    this.scrollSubEl.textContent = event.subtitle;
    this.scrollBannerEl.dataset.tone = event.tone;
    this.scrollBannerEl.classList.remove('visible');
    // Force reflow so rapid consecutive unfurls replay the ink-bloom animation cleanly
    void this.scrollBannerEl.offsetWidth;
    this.scrollBannerEl.classList.add('visible');

    if (this.scrollTimer !== null) {
      window.clearTimeout(this.scrollTimer);
    }
    this.scrollTimer = window.setTimeout(() => {
      this.scrollBannerEl.classList.remove('visible');
    }, 2700);
  }

  public update(state: GameSnapshot): void {
    const wave = state.currentWave;
    this.goldEl.textContent = `${state.gold}`;
    this.livesEl.textContent = `${state.lives} / ${state.maxLives}`;
    this.waveEl.textContent = `第 ${state.waveNumber} 波`;
    this.bestWaveEl.textContent =
      state.bestWave > 0 ? `本关纪录 ${state.bestWave} 波` : '本关无纪录';

    const scaleTag =
      wave.hpMultiplier > 1
        ? ` · 气血 ×${wave.hpMultiplier.toFixed(wave.hpMultiplier >= 10 ? 1 : 2)}`
        : '';
    this.waveDescEl.textContent = state.waveActive
      ? `${wave.name}${scaleTag}`
      : `待发：${wave.name}${scaleTag}`;

    const totalWaveCount = wave.groups.reduce((sum, g) => sum + g.count, 0);
    this.enemiesEl.textContent = state.waveActive
      ? `余妖 ${state.enemiesRemaining}`
      : `本波 ${totalWaveCount} 妖`;

    // Live formula readout in Codex drawer
    const diffCfg = DIFFICULTY_CONFIGS[state.difficulty];
    this.codexFormulaEl.innerHTML = `
      <div class="formula-grid">
        <div><span>当前难度</span><strong>${diffCfg.name} · ${diffCfg.tierLabel}</strong></div>
        <div><span>赏银倍率</span><strong>${Math.round(diffCfg.goldMultiplier * 100)}%</strong></div>
        <div><span>当前波次</span><strong>第 ${wave.waveNumber} 波</strong></div>
        <div><span>本波妖数</span><strong>${totalWaveCount} 只</strong></div>
        <div><span>气血倍率</span><strong>×${wave.hpMultiplier.toFixed(2)}</strong></div>
        <div><span>移速倍率</span><strong>×${wave.speedMultiplier.toFixed(2)}</strong></div>
      </div>
      <p class="formula-note">
        无尽公式随波次持续推演：气血复利递增、数量平滑增至 64 封顶、每 5 波为「大阵」总攻（过关修缮城防 +1）。难度主要调节初始银两与杀敌/清波赏银倍率。
      </p>
    `;

    // Start wave button
    const canStartWave = !state.waveActive && state.status !== 'defeat';
    this.startWaveBtn.disabled = !canStartWave;
    if (state.waveNumber === 1 && !state.waveActive && state.status === 'ready') {
      this.startWaveBtn.textContent = '击鼓开阵';
    } else if (state.waveActive) {
      this.startWaveBtn.textContent = '激战中…';
    } else if (state.autoWave && state.autoWaveCountdown !== null) {
      this.startWaveBtn.textContent = `下波 (${state.autoWaveCountdown}s)`;
    } else {
      this.startWaveBtn.textContent = '迎战下波';
    }

    this.autoWaveBtn.classList.toggle('active', state.autoWave);
    this.autoWaveBtn.textContent = state.autoWave ? '连波开' : '连波关';

    this.speedBtn.textContent = `${state.gameSpeed}× 速`;
    this.speedBtn.classList.toggle('active', state.gameSpeed > 1);

    this.pauseBtn.textContent = state.paused ? '继续' : '暂停';
    this.pauseBtn.classList.toggle('active', state.paused);
    this.lastPausedState = state.paused;

    const mapDef = MAP_DEFINITIONS[state.mapId];
    this.stageBadgeEl.textContent = mapDef.name;
    this.difficultyBadgeEl.textContent = `${diffCfg.name}·${diffCfg.tierLabel}`;
    this.difficultyBadgeEl.dataset.diff = state.difficulty;
    this.difficultyBadgeEl.title = `当前难度：${diffCfg.name}（${diffCfg.tierLabel}）· ${diffCfg.summary}\n如需切换难度或关卡，请点击右上角最右侧「退出」返回选关首页`;
    this.stageDiffHintEl.textContent = `${diffCfg.summary}`;
    this.stageSelectBackdropEl
      .querySelectorAll<HTMLElement>('[data-select-difficulty]')
      .forEach((el) => {
        el.classList.toggle(
          'active',
          el.dataset.selectDifficulty === state.difficulty
        );
      });
    this.stageSelectBackdropEl
      .querySelectorAll<HTMLElement>('[data-record-map]')
      .forEach((el) => {
        const id = el.dataset.recordMap as MapId | undefined;
        const best = id ? (state.bestWavesByMap[id] ?? 0) : 0;
        if (best > 0) {
          el.textContent = `纪录 ${best} 波`;
          el.classList.add('visible');
        } else {
          el.textContent = '';
          el.classList.remove('visible');
        }
      });

    const atmoPreset = ATMOSPHERE_PRESETS[state.activeAtmosphere];
    this.atmosphereBtn.textContent =
      state.atmosphereMode === 'auto'
        ? `天时·${atmoPreset.sealText}`
        : `定格·${atmoPreset.name.slice(0, 2)}`;
    this.atmosphereBtn.title = `当前天时：${atmoPreset.name}（${atmoPreset.poetry}）\n点击切换：自动流转 / 晨雾 / 烟雨 / 残阳 / 夜战`;
    this.atmosphereBtn.classList.toggle('active', state.atmosphereMode !== 'auto');

    this.qualityBtn.textContent = state.quality === 'high' ? '高画质' : '流畅';
    this.qualityBtn.classList.toggle('active', state.quality === 'smooth');

    // Sync Xuan-paper grain & ink vignette overlay with active atmosphere & quality
    this.atmosphereOverlayEl.dataset.atmo = state.activeAtmosphere;
    this.atmosphereOverlayEl.dataset.quality = state.quality;
    this.atmosphereOverlayEl.style.setProperty(
      '--vignette-color',
      atmoPreset.vignetteColor
    );

    this.muteBtn.textContent = state.muted ? '已静音' : '开启';
    this.muteBtn.classList.toggle('muted', state.muted);

    const pct = Math.round(state.volume * 100);
    if (Number(this.volumeSliderEl.value) !== pct) {
      this.volumeSliderEl.value = String(pct);
    }
    this.volumeSliderEl.style.setProperty('--vol-pct', `${pct}%`);
    this.volumeValueEl.textContent = `${pct}%`;

    this.bgmMuteBtn.textContent = state.bgmMuted ? '已静音' : '开启';
    this.bgmMuteBtn.classList.toggle('muted', state.bgmMuted);
    const bgmPct = Math.round(state.bgmVolume * 100);
    if (Number(this.bgmSliderEl.value) !== bgmPct) {
      this.bgmSliderEl.value = String(bgmPct);
    }
    this.bgmSliderEl.style.setProperty('--vol-pct', `${bgmPct}%`);
    this.bgmValueEl.textContent = `${bgmPct}%`;

    const allSilent = state.muted && state.bgmMuted;
    this.audioMixerBtn.textContent = allSilent ? '音律·静' : '音律';
    this.audioMixerBtn.classList.toggle('muted', allSilent);

    // Resume saved run banner inside FrontPage Stage Select modal
    const saved = state.savedRunSummary;
    if (saved) {
      const savedMap = MAP_DEFINITIONS[saved.mapId];
      const savedDiff = DIFFICULTY_CONFIGS[saved.difficulty];
      this.resumeBannerEl.innerHTML = `
        <div class="resume-info">
          <span class="resume-seal">续</span>
          <div>
            <strong>检测到未竟战局：${savedMap.name} · 第 ${saved.waveNumber} 波</strong>
            <span>${savedDiff.name}（${savedDiff.tierLabel}）· 已筑 ${saved.towerCount} 座古塔 · 余银 ${saved.gold}</span>
          </div>
        </div>
        <div class="resume-actions">
          <button class="ink-btn seal-btn" data-action="resumeSave">续守前局</button>
          <button class="ink-btn" data-action="clearSave">清除存档</button>
        </div>
      `;
      this.resumeBannerEl.classList.add('visible');
    } else {
      this.resumeBannerEl.classList.remove('visible');
      this.resumeBannerEl.innerHTML = '';
    }

    // Build cards active & affordability state
    for (const type of TOWER_ORDER) {
      this.updateBuildButton(
        this.buildButtons[type],
        type,
        state.selectedBuildType,
        state.gold
      );
    }
    this.cancelBuildBtn.style.display =
      state.selectedBuildType !== null ? 'inline-flex' : 'none';

    // Boss HP Banner (visible whenever a 10-wave Shanhai Boss is alive)
    if (state.activeBoss) {
      const b = state.activeBoss;
      const pct = Math.max(0, Math.min(100, (b.hp / Math.max(1, b.maxHp)) * 100));
      const phaseTag = b.phase2Triggered ? '狂暴召唤' : '镇关威压';
      this.bossBarEl.innerHTML = `
        <div class="boss-seal">王</div>
        <div class="boss-meta">
          <div class="boss-head">
            <strong>${b.name}</strong>
            <span class="boss-phase ${b.phase2Triggered ? 'enraged' : ''}">${phaseTag}</span>
            <span class="boss-hp-text">${b.hp.toLocaleString()} / ${b.maxHp.toLocaleString()}</span>
          </div>
          <div class="boss-track">
            <div class="boss-fill" style="width:${pct.toFixed(1)}%"></div>
          </div>
        </div>
      `;
      this.bossBarEl.classList.add('visible');
    } else {
      this.bossBarEl.classList.remove('visible');
    }

    // Active Stratagems dock state
    for (const s of state.stratagems) {
      const btn = this.stratagemButtons[s.id];
      const cfg = STRATAGEM_CONFIGS[s.id];
      const onCooldown = s.cooldownRemaining > 0.05;
      const unaffordable = cfg.cost > 0 && state.gold < cfg.cost;
      const armed = state.activeStratagemTarget === s.id;
      const activeBuff = s.activeRemaining > 0.05;
      btn.disabled = state.status === 'defeat' || onCooldown || unaffordable;
      btn.classList.toggle('armed', armed);
      btn.classList.toggle('buff-active', activeBuff);
      btn.classList.toggle('on-cooldown', onCooldown);
      const statusEl = btn.querySelector('.strat-status');
      if (statusEl) {
        statusEl.textContent = activeBuff
          ? `生效 ${Math.ceil(s.activeRemaining)}s`
          : onCooldown
            ? `冷却 ${Math.ceil(s.cooldownRemaining)}s`
            : armed
              ? '点地施放'
              : cfg.cost > 0
                ? `${cfg.cost} 银`
                : '就绪';
      }
    }

    // Selected tower inspector
    this.renderInspector(state);

    // Defeat modal with Battle Recap & Top-5 Leaderboard
    if (state.status === 'defeat') {
      this.modalEl.classList.add('visible');
      this.modalTitleEl.textContent = '关隘失守 · 山河复盘';
      const recordNote =
        state.wavesCleared > 0 && state.wavesCleared >= state.bestWave
          ? `（刷新本关最高纪录：守住 ${state.wavesCleared} 波！）`
          : state.bestWave > 0
            ? `（本关历史最高：守住 ${state.bestWave} 波）`
            : '';
      this.modalBodyEl.textContent = `妖潮于第 ${state.waveNumber} 波攻破城门，本局（${mapDef.name} · ${diffCfg.name}）共守住 ${state.wavesCleared} 波、斩妖 ${state.kills} 只${recordNote}。`;

      const recap = state.recap;
      if (recap) {
        const mvpHtml = recap.mvp
          ? `<div class="recap-mvp">
               <span class="recap-badge">本局 MVP</span>
               <strong>${TOWER_CONFIGS[recap.mvp.type].name} · ${toChineseNumeral(recap.mvp.level)}阶</strong>
               <span>输出 ${recap.mvp.damageDealt.toLocaleString()} · 斩妖 ${recap.mvp.kills}</span>
             </div>`
          : '';
        const barsHtml =
          recap.damageByType.length > 0
            ? `<div class="recap-section">
                 <div class="recap-title">总输出 ${recap.totalDamage.toLocaleString()} · 各塔伤害占比</div>
                 <div class="recap-bars">
                   ${recap.damageByType
                     .map(
                       (d) => `
                     <div class="recap-bar-row">
                       <span class="recap-bar-name">${TOWER_CONFIGS[d.type].name}</span>
                       <div class="recap-bar-track"><div class="recap-bar-fill ${d.type}" style="width:${Math.max(4, d.share)}%"></div></div>
                       <span class="recap-bar-val">${d.share}%</span>
                     </div>`
                     )
                     .join('')}
                 </div>
               </div>`
            : '';
        const boardHtml =
          recap.leaderboard.length > 0
            ? `<div class="recap-section">
                 <div class="recap-title">山河战绩榜（历史前五）</div>
                 <div class="recap-board">
                   ${recap.leaderboard
                     .map(
                       (row, idx) => `
                     <div class="recap-board-row">
                       <span class="rank">#${idx + 1}</span>
                       <span>${MAP_DEFINITIONS[row.mapId]?.name ?? row.mapId} · ${DIFFICULTY_CONFIGS[row.difficulty]?.name ?? ''}</span>
                       <strong>${row.wavesCleared} 波 / ${row.kills} 妖</strong>
                     </div>`
                     )
                     .join('')}
                 </div>
               </div>`
            : '';
        this.modalRecapEl.innerHTML = `${mvpHtml}${barsHtml}${boardHtml}`;
      } else {
        this.modalRecapEl.innerHTML = '';
      }
    } else {
      this.modalEl.classList.remove('visible');
    }
  }

  private updateBuildButton(
    btn: HTMLButtonElement,
    type: TowerType,
    selected: TowerType | null,
    gold: number
  ): void {
    const cfg = TOWER_CONFIGS[type];
    btn.classList.toggle('selected', selected === type);
    btn.classList.toggle('unaffordable', gold < cfg.cost);
  }

  private renderInspector(state: GameSnapshot): void {
    const tower = state.selectedTower;
    if (!tower) {
      this.inspectorEl.classList.remove('visible');
      return;
    }

    const cfg = TOWER_CONFIGS[tower.type];
    const canUpgrade = state.gold >= tower.stats.upgradeCost;
    const tierLabel = `${toChineseNumeral(tower.level)}阶`;
    const upgradeActionLabel =
      tower.level >= 3
        ? `淬炼 · ${tower.stats.upgradeCost} 银`
        : `进阶 · ${tower.stats.upgradeCost} 银`;

    const hasBuff =
      tower.auraBuff.damageBonus > 0 ||
      tower.auraBuff.rateBonus > 0 ||
      tower.auraBuff.rangeBonus > 0;
    const buffTagHtml = hasBuff
      ? `<div class="inspector-buff-tag">八卦增幅：攻击 +${Math.round(tower.auraBuff.damageBonus * 100)}% · 攻速 +${Math.round(tower.auraBuff.rateBonus * 100)}% · 射程 +${Math.round(tower.auraBuff.rangeBonus * 100)}%</div>`
      : '';

    let statsGridHtml: string;
    if (tower.type === 'bagua') {
      statsGridHtml = `
        <div><span>增伤光环</span><strong>+${Math.round((tower.stats.auraDamageBonus ?? 0.2) * 100)}%</strong></div>
        <div><span>增速光环</span><strong>+${Math.round((tower.stats.auraRateBonus ?? 0.16) * 100)}%</strong></div>
        <div><span>增程光环</span><strong>+${Math.round((tower.stats.auraRangeBonus ?? 0.08) * 100)}%</strong></div>
        <div><span>阵域 / 友塔</span><strong>${tower.stats.range.toFixed(1)} · ${tower.buffedAlliesCount}座</strong></div>
      `;
    } else {
      const effDmg = Math.round(tower.stats.damage * (1 + tower.auraBuff.damageBonus));
      const effRate = tower.stats.fireRate * (1 + tower.auraBuff.rateBonus);
      const effRange = tower.stats.range * (1 + tower.auraBuff.rangeBonus);

      let extraStatsHtml = '';
      let thirdStatHtml: string;
      if (tower.type === 'archer') {
        thirdStatHtml = `<div><span>齐射</span><strong>${tower.stats.projectileCount} 箭</strong></div>`;
      } else if (tower.type === 'frost') {
        const pct = Math.round((tower.stats.slowFactor ?? 0.32) * 100);
        const dur = (tower.stats.slowDuration ?? 2.4).toFixed(1);
        thirdStatHtml = `<div><span>寒霜减速</span><strong>-${pct}% (${dur}秒)</strong></div>`;
      } else if (tower.type === 'lightning') {
        thirdStatHtml = `<div><span>连锁</span><strong>${tower.stats.chainCount ?? 2} 目标</strong></div>`;
      } else if (tower.type === 'furnace') {
        const pctHp = ((tower.stats.burnPercentHp ?? 0.018) * 100).toFixed(1);
        const burnDur = (tower.stats.burnDuration ?? 3.5).toFixed(1);
        thirdStatHtml = `<div><span>业火灼烧</span><strong>${Math.round((tower.stats.burnDps ?? 14) * (1 + tower.auraBuff.damageBonus))}+${pctHp}%/s</strong></div>`;
        extraStatsHtml = `
          <div><span>灼烧时长</span><strong>${burnDur}秒·异塔可叠</strong></div>
          <div><span>溅射半径</span><strong>${tower.stats.splashRadius.toFixed(1)}</strong></div>
        `;
      } else {
        thirdStatHtml = `<div><span>爆炸范围</span><strong>${tower.stats.splashRadius.toFixed(1)}</strong></div>`;
      }

      statsGridHtml = `
        <div><span>攻击</span><strong>${effDmg}</strong></div>
        <div><span>攻速</span><strong>${effRate.toFixed(2)}/秒</strong></div>
        ${thirdStatHtml}
        <div><span>射程</span><strong>${effRange.toFixed(1)}</strong></div>
        ${extraStatsHtml}
      `;
    }

    const modeOptions: TargetMode[] =
      tower.type === 'frost'
        ? ['smart_frost', 'first', 'strongest', 'weakest', 'closest']
        : tower.type === 'furnace'
          ? ['smart_burn', 'first', 'strongest', 'weakest', 'closest']
          : ['first', 'strongest', 'weakest', 'closest'];
    const targetModeHtml =
      tower.type === 'bagua'
        ? ''
        : `<div class="inspector-target-row">
             <span class="target-label">索敌</span>
             <div class="target-pills">
               ${modeOptions
                 .map(
                   (m) =>
                     `<button class="target-pill ${tower.targetMode === m ? 'active' : ''}" data-target-mode="${m}">${TARGET_MODE_LABELS[m]}</button>`
                 )
                 .join('')}
             </div>
           </div>`;

    const subMetrics =
      tower.type === 'bagua'
        ? `${cfg.subtitle} · 覆盖 ${tower.buffedAlliesCount} 塔`
        : `${cfg.subtitle} · 斩妖 ${tower.kills} · 伤害 ${tower.damageDealt.toLocaleString()}`;

    this.inspectorEl.innerHTML = `
      <div class="inspector-header">
        <div class="seal-chip ${tower.type}">${cfg.sealText}</div>
        <div>
          <div class="inspector-title">${cfg.name} <span class="tier-tag">${tierLabel}</span></div>
          <div class="inspector-sub">${subMetrics}</div>
        </div>
        <button class="icon-close" data-action="close" title="关闭">✕</button>
      </div>
      ${buffTagHtml}
      <div class="inspector-stats">
        ${statsGridHtml}
      </div>
      ${targetModeHtml}
      <div class="inspector-actions">
        <button class="ink-btn primary" data-action="upgrade" ${!canUpgrade ? 'disabled' : ''}>
          ${upgradeActionLabel}
        </button>
        <button class="ink-btn" data-action="focus" title="拉近视角环视此塔 (F)">近观</button>
        <button class="ink-btn danger" data-action="sell">拆除 +${tower.sellValue}</button>
      </div>
    `;
    this.inspectorEl.classList.add('visible');
  }

  private renderShell(): void {
    const buildCardsHtml = TOWER_ORDER.map((type, idx) => {
      const cfg = TOWER_CONFIGS[type];
      return `
        <button class="build-card" data-ref="build-${type}" data-build="${type}" title="${cfg.description}">
          <div class="card-seal ${type}">${cfg.sealText}</div>
          <div class="card-info">
            <div class="card-title">${cfg.name} <kbd>${idx + 1}</kbd></div>
            <div class="card-sub">${cfg.subtitle}</div>
            <div class="card-cost">${cfg.cost} 银两</div>
          </div>
        </button>`;
    }).join('');

    const enemyCardsHtml = Object.values(ENEMY_CONFIGS)
      .map(
        (e) => `
      <div class="codex-item">
        <div class="codex-item-head">
          <strong>${e.name}</strong>
          <span class="codex-tag">${e.title}</span>
        </div>
        <p>${e.description}</p>
        <div class="codex-meta">基础气血 ${e.maxHp} · 移速 ${e.speed} · 赏银 ${e.reward}</div>
      </div>`
      )
      .join('');

    const stageCardsHtml = MAP_ORDER.map((id) => {
      const m = MAP_DEFINITIONS[id];
      const atmo = ATMOSPHERE_PRESETS[m.defaultAtmosphere];
      const [placeLabel, featureLabel] = m.subtitle.split(' · ');
      const routeBadge =
        m.paths.length > 1
          ? '双路分合'
          : id === 'jianmen'
            ? '立体攀升'
            : id === 'dunhuang'
              ? '环泉回环'
              : '古道迂回';
      return `
        <button class="stage-card" data-select-map="${id}" title="${m.story}">
          <div class="stage-roller top" aria-hidden="true"></div>
          <div class="stage-preview">
            <img
              class="stage-photo"
              src="${getMapPreviewUrl(id)}"
              alt="${m.name} 3D 实景"
              loading="eager"
              decoding="async"
            />
            <div class="stage-photo-vignette" aria-hidden="true"></div>
            <div class="stage-colophon">
              <span class="stage-seal ${id}">${m.sealText}</span>
              <h3 class="stage-vertical-title">${m.name}</h3>
            </div>
            <span class="stage-atmo-pill">${atmo.name}</span>
            <span class="stage-record-badge" data-record-map="${id}"></span>
          </div>
          <div class="stage-body">
            <div class="stage-meta-row">
              <span class="stage-sub">${placeLabel}</span>
              <span class="stage-pads">${routeBadge}</span>
            </div>
            <div class="stage-feature">${featureLabel ?? m.subtitle}</div>
            <div class="stage-footer">
              <span class="stage-cta">择此出征</span>
            </div>
          </div>
          <div class="stage-roller bottom" aria-hidden="true"></div>
        </button>`;
    }).join('');

    const difficultyBtnsHtml = DIFFICULTY_ORDER.map((id) => {
      const d = DIFFICULTY_CONFIGS[id];
      return `
        <button class="diff-tab ${id}" data-select-difficulty="${id}" title="${d.summary}">
          <span class="diff-seal">${d.sealText}</span>
          <span class="diff-label">${d.name}<em>${d.tierLabel}</em></span>
        </button>`;
    }).join('');

    const stratagemsHtml = STRATAGEM_ORDER.map((id) => {
      const cfg = STRATAGEM_CONFIGS[id];
      return `
        <button class="strat-btn ${id}" data-ref="strat-${id}" data-stratagem="${id}" title="${cfg.description}">
          <span class="strat-seal">${cfg.sealText}</span>
          <span class="strat-info">
            <span class="strat-name">${cfg.name} <kbd>${cfg.hotkey}</kbd></span>
            <span class="strat-status">${cfg.cost > 0 ? `${cfg.cost} 银` : '就绪'}</span>
          </span>
        </button>`;
    }).join('');

    this.root.innerHTML = `
      <div class="ink-atmosphere-overlay" data-ref="atmoOverlay" data-atmo="dawn" data-quality="high">
        <div class="xuan-paper-grain"></div>
        <div class="ink-vignette"></div>
      </div>

      <div class="tower-badges-layer" data-ref="towerBadgesLayer" aria-hidden="true"></div>

      <div class="scroll-banner" data-ref="scrollBanner" data-tone="atmosphere">
        <div class="scroll-roller left"></div>
        <div class="scroll-canvas">
          <div class="scroll-seal" data-ref="scrollSeal">晨</div>
          <div class="scroll-text">
            <div class="scroll-title" data-ref="scrollTitle"></div>
            <div class="scroll-sub" data-ref="scrollSub"></div>
          </div>
        </div>
        <div class="scroll-roller right"></div>
      </div>

      <header class="hud-top">
        <div class="hud-brand ink-panel">
          <div class="brand-seal">墨</div>
          <div class="brand-text">
            <div class="brand-title-row">
              <h1>墨守山河</h1>
              <span class="hud-stage-tag" data-ref="stageBadge">溪桥古道</span>
              <span class="hud-diff-badge" data-ref="difficultyBadge" data-diff="normal">问道·普通</span>
            </div>
            <span class="wave-desc" data-ref="waveDesc">待发</span>
          </div>
          <div class="hud-divider"></div>
          <div class="stat-pill">
            <span class="stat-label" data-ref="bestWave">无尽模式</span>
            <strong data-ref="wave">第 1 波</strong>
          </div>
          <div class="stat-pill">
            <span class="stat-label">银两</span>
            <strong class="gold-val" data-ref="gold">200</strong>
          </div>
          <div class="stat-pill">
            <span class="stat-label">城防</span>
            <strong class="life-val" data-ref="lives">15 / 15</strong>
          </div>
          <div class="stat-pill subtle">
            <strong data-ref="enemies">休整布防</strong>
          </div>
        </div>

        <div class="hud-controls ink-panel">
          <button class="ink-btn seal-btn" data-ref="startWave">击鼓开阵</button>
          <button class="ink-btn" data-ref="autoWave" title="清剿一波后自动倒计时进入下一波">连波关</button>
          <button class="ink-btn" data-ref="speed" title="循环切换 1× / 1.25× / 1.5× / 2×">1× 速</button>
          <button class="ink-btn" data-ref="pause">暂停</button>
          <button class="ink-btn" data-ref="atmosphere" title="切换天时天气">天时·晨</button>
          <button class="ink-btn" data-ref="quality" title="切换高画质 / 流畅模式">高画质</button>
          <button class="ink-btn" data-action="resetCam" title="快捷键 R">重置视角</button>
          <button class="ink-btn" data-ref="audioMixerBtn" data-action="toggleAudioMixer" title="独立调节古风背景音乐与战斗音效音量">音律</button>
          <button class="ink-btn active" data-ref="badgesToggleBtn" data-action="toggleBadges" title="显示/隐藏每座防御塔头顶的斩杀与伤害浮标">战标开</button>
          <button class="ink-btn" data-action="toggleCodex">图鉴</button>
          <span class="hud-ctrl-sep" aria-hidden="true"></span>
          <button class="ink-btn exit-stage-btn" data-ref="exitBtn" data-action="requestExit" title="退出当前关卡并返回选关首页">退出</button>
        </div>
      </header>

      <div class="notice-banner" data-ref="notice"></div>
      <div class="boss-bar ink-panel" data-ref="bossBar"></div>

      <div class="stage-select-backdrop visible" data-ref="stageSelectBackdrop">
        <div class="stage-select-modal ink-panel">
          <div class="stage-modal-header">
            <div class="stage-brand">
              <div class="brand-seal">墨</div>
              <div>
                <h2>墨守山河 · 择关出征</h2>
                <p>择一古风名胜战场布防，支持 360° 自由环视与无尽妖潮挑战</p>
              </div>
            </div>
            <div class="stage-header-right">
              <div class="difficulty-picker">
                <div class="difficulty-bar" role="radiogroup" aria-label="难度选择">
                  ${difficultyBtnsHtml}
                </div>
                <div class="difficulty-hint" data-ref="stageDiffHint">初始 200 银 · 标准赏银</div>
              </div>
            </div>
          </div>
          <div class="resume-banner" data-ref="resumeBanner"></div>
          <div class="stage-scroll-row">
            ${stageCardsHtml}
          </div>
        </div>
      </div>

      <div class="audio-popover ink-panel" data-ref="audioPopover">
        <div class="mixer-header">
          <strong>古韵音律</strong>
          <button class="icon-close" data-action="toggleAudioMixer" title="关闭">✕</button>
        </div>
        <div class="mixer-row">
          <span class="mixer-label">古风配乐</span>
          <button class="ink-btn xs" data-ref="bgmMute">开启</button>
          <input type="range" class="volume-slider" data-ref="bgmSlider" min="0" max="100" step="1" value="45" aria-label="背景音乐音量" />
          <span class="volume-pct" data-ref="bgmPct">45%</span>
        </div>
        <div class="mixer-row">
          <span class="mixer-label">战斗音效</span>
          <button class="ink-btn xs" data-ref="mute">开启</button>
          <input type="range" class="volume-slider" data-ref="volumeSlider" min="0" max="100" step="1" value="85" aria-label="战斗音效音量" />
          <span class="volume-pct" data-ref="volumePct">85%</span>
        </div>
      </div>

      <aside class="codex-drawer ink-panel" data-ref="codex">
        <div class="codex-header">
          <h2>山海妖录 · 无尽法则</h2>
          <button class="icon-close" data-action="toggleCodex">✕</button>
        </div>
        <div class="codex-section">
          <h3>无尽推演公式</h3>
          <div data-ref="codexFormula"></div>
        </div>
        <div class="codex-section">
          <h3>三类妖魔</h3>
          ${enemyCardsHtml}
        </div>
        <div class="codex-section">
          <h3>自由 3D 视角</h3>
          <ul class="controls-list">
            <li><b>左键拖拽</b>：360° 自由环绕旋转与俯仰</li>
            <li><b>鼠标滚轮</b>：拉近细观建筑/妖怪，或拉远纵览山河</li>
            <li><b>右键拖拽 / WASD</b>：沿山谷自由平移视角</li>
            <li><b>点击防御塔 + F</b>：聚焦环视该防御塔</li>
            <li><b>快捷键</b>：1-6 切塔 · Z/X/C 兵法锦囊 · 空格暂停 · R 重置</li>
            <li><b>触控手势</b>：单指拖拽旋转视角 · 双指捏合缩放与平移 · 轻点阵位筑塔</li>
          </ul>
        </div>
      </aside>

      <section class="tower-inspector ink-panel" data-ref="inspector"></section>

      <div class="stratagem-dock ink-panel" aria-label="兵法锦囊">
        <div class="strat-dock-title">锦囊</div>
        ${stratagemsHtml}
      </div>

      <footer class="hud-bottom">
        <button class="ink-btn mobile-dock-toggle" data-ref="dockToggle" data-action="toggleDock">收起建造栏</button>
        <div class="build-dock ink-panel" data-ref="buildDock">
          ${buildCardsHtml}
          <button class="ink-btn ghost-cancel" data-ref="cancelBuild" title="取消建塔模式 (Esc)">
            取消选塔
          </button>
        </div>
        <div class="camera-hint">
          左键/单指 360° 环视 · 滚轮/双指缩放平移 · 点击「阵」位筑塔 · 1-6 切塔
        </div>
      </footer>

      <div class="confirm-modal-backdrop" data-ref="exitConfirmBackdrop">
        <div class="confirm-modal ink-panel">
          <div class="confirm-seal">退</div>
          <h2>退出当前关卡？</h2>
          <p>退出后将结束本局进度，返回选关首页重新选择难度与名胜关卡。</p>
          <div class="confirm-actions">
            <button class="ink-btn" data-action="cancelExit">继续守关</button>
            <button class="ink-btn seal-btn" data-action="confirmExit">确认退出</button>
          </div>
        </div>
      </div>

      <div class="end-modal-backdrop" data-ref="modal">
        <div class="end-modal ink-panel">
          <div class="end-seal">印</div>
          <h2 data-ref="modalTitle">关隘失守</h2>
          <p data-ref="modalBody"></p>
          <div class="end-recap" data-ref="modalRecap"></div>
          <div class="end-actions">
            <button class="ink-btn" data-action="exitToFrontPage">返回选关</button>
            <button class="ink-btn seal-btn lg" data-action="restart">再守此关</button>
          </div>
        </div>
      </div>
    `;

    // Bind element refs
    this.atmosphereOverlayEl = this.q('[data-ref="atmoOverlay"]');
    this.scrollBannerEl = this.q('[data-ref="scrollBanner"]');
    this.scrollSealEl = this.q('[data-ref="scrollSeal"]');
    this.scrollTitleEl = this.q('[data-ref="scrollTitle"]');
    this.scrollSubEl = this.q('[data-ref="scrollSub"]');
    this.goldEl = this.q('[data-ref="gold"]');
    this.livesEl = this.q('[data-ref="lives"]');
    this.waveEl = this.q('[data-ref="wave"]');
    this.bestWaveEl = this.q('[data-ref="bestWave"]');
    this.waveDescEl = this.q('[data-ref="waveDesc"]');
    this.enemiesEl = this.q('[data-ref="enemies"]');
    this.codexFormulaEl = this.q('[data-ref="codexFormula"]');
    this.startWaveBtn = this.q('[data-ref="startWave"]') as HTMLButtonElement;
    this.autoWaveBtn = this.q('[data-ref="autoWave"]') as HTMLButtonElement;
    this.speedBtn = this.q('[data-ref="speed"]') as HTMLButtonElement;
    this.pauseBtn = this.q('[data-ref="pause"]') as HTMLButtonElement;
    this.stageBadgeEl = this.q('[data-ref="stageBadge"]');
    this.difficultyBadgeEl = this.q('[data-ref="difficultyBadge"]');
    this.exitBtn = this.q('[data-ref="exitBtn"]') as HTMLButtonElement;
    this.stageSelectBackdropEl = this.q('[data-ref="stageSelectBackdrop"]');
    this.stageDiffHintEl = this.q('[data-ref="stageDiffHint"]');
    this.resumeBannerEl = this.q('[data-ref="resumeBanner"]');
    this.exitConfirmBackdropEl = this.q('[data-ref="exitConfirmBackdrop"]');
    this.atmosphereBtn = this.q('[data-ref="atmosphere"]') as HTMLButtonElement;
    this.qualityBtn = this.q('[data-ref="quality"]') as HTMLButtonElement;
    this.audioMixerBtn = this.q('[data-ref="audioMixerBtn"]') as HTMLButtonElement;
    this.audioPopoverEl = this.q('[data-ref="audioPopover"]');
    this.muteBtn = this.q('[data-ref="mute"]') as HTMLButtonElement;
    this.volumeSliderEl = this.q('[data-ref="volumeSlider"]') as HTMLInputElement;
    this.volumeValueEl = this.q('[data-ref="volumePct"]');
    this.bgmMuteBtn = this.q('[data-ref="bgmMute"]') as HTMLButtonElement;
    this.bgmSliderEl = this.q('[data-ref="bgmSlider"]') as HTMLInputElement;
    this.bgmValueEl = this.q('[data-ref="bgmPct"]');
    this.buildDockEl = this.q('[data-ref="buildDock"]');
    this.dockToggleBtn = this.q('[data-ref="dockToggle"]') as HTMLButtonElement;
    this.badgesToggleBtn = this.q('[data-ref="badgesToggleBtn"]') as HTMLButtonElement;
    this.towerBadgesLayerEl = this.q('[data-ref="towerBadgesLayer"]');
    this.bossBarEl = this.q('[data-ref="bossBar"]');
    this.stratagemButtons = {
      ink_rain: this.q('[data-ref="strat-ink_rain"]') as HTMLButtonElement,
      war_drums: this.q('[data-ref="strat-war_drums"]') as HTMLButtonElement,
      fortify: this.q('[data-ref="strat-fortify"]') as HTMLButtonElement,
    };
    this.buildButtons = {
      archer: this.q('[data-ref="build-archer"]') as HTMLButtonElement,
      frost: this.q('[data-ref="build-frost"]') as HTMLButtonElement,
      cannon: this.q('[data-ref="build-cannon"]') as HTMLButtonElement,
      lightning: this.q('[data-ref="build-lightning"]') as HTMLButtonElement,
      bagua: this.q('[data-ref="build-bagua"]') as HTMLButtonElement,
      furnace: this.q('[data-ref="build-furnace"]') as HTMLButtonElement,
    };
    this.cancelBuildBtn = this.q(
      '[data-ref="cancelBuild"]'
    ) as HTMLButtonElement;
    this.inspectorEl = this.q('[data-ref="inspector"]');
    this.codexEl = this.q('[data-ref="codex"]');
    this.noticeEl = this.q('[data-ref="notice"]');
    this.modalEl = this.q('[data-ref="modal"]');
    this.modalTitleEl = this.q('[data-ref="modalTitle"]');
    this.modalBodyEl = this.q('[data-ref="modalBody"]');
    this.modalRecapEl = this.q('[data-ref="modalRecap"]');

    // Event listeners
    this.startWaveBtn.addEventListener('click', () =>
      this.engine?.startNextWave()
    );
    this.autoWaveBtn.addEventListener('click', () =>
      this.engine?.toggleAutoWave()
    );
    this.speedBtn.addEventListener('click', () => this.engine?.toggleSpeed());
    this.pauseBtn.addEventListener('click', () => this.engine?.togglePause());
    this.atmosphereBtn.addEventListener('click', () =>
      this.engine?.cycleAtmosphereMode()
    );
    this.qualityBtn.addEventListener('click', () =>
      this.engine?.toggleQuality()
    );
    this.muteBtn.addEventListener('click', () => this.engine?.toggleMute());
    this.volumeSliderEl.addEventListener('input', () => {
      const pct = Number(this.volumeSliderEl.value);
      this.engine?.setVolume(pct / 100);
    });
    this.bgmMuteBtn.addEventListener('click', () => this.engine?.toggleBgmMute());
    this.bgmSliderEl.addEventListener('input', () => {
      const pct = Number(this.bgmSliderEl.value);
      this.engine?.setBgmVolume(pct / 100);
    });

    for (const type of TOWER_ORDER) {
      this.buildButtons[type].addEventListener('click', () =>
        this.engine?.selectBuildType(type)
      );
    }
    this.cancelBuildBtn.addEventListener('click', () =>
      this.engine?.selectBuildType(null)
    );

    this.root.addEventListener('click', (e) => {
      if (e.target === this.exitConfirmBackdropEl && this.showExitConfirm) {
        this.closeExitConfirm(true);
        return;
      }

      const diffTarget = (e.target as HTMLElement).closest(
        '[data-select-difficulty]'
      ) as HTMLElement | null;
      if (diffTarget && diffTarget.dataset.selectDifficulty) {
        this.engine?.setDifficulty(
          diffTarget.dataset.selectDifficulty as DifficultyId
        );
        return;
      }

      const mapTarget = (e.target as HTMLElement).closest(
        '[data-select-map]'
      ) as HTMLElement | null;
      if (mapTarget && mapTarget.dataset.selectMap) {
        const chosen = mapTarget.dataset.selectMap as MapId;
        this.setStageSelectVisible(false);
        this.engine?.selectMap(chosen);
        return;
      }

      const stratTarget = (e.target as HTMLElement).closest(
        '[data-stratagem]'
      ) as HTMLElement | null;
      if (stratTarget && stratTarget.dataset.stratagem) {
        this.engine?.activateStratagem(stratTarget.dataset.stratagem as StratagemId);
        return;
      }

      const modeTarget = (e.target as HTMLElement).closest(
        '[data-target-mode]'
      ) as HTMLElement | null;
      if (modeTarget && modeTarget.dataset.targetMode) {
        this.engine?.setSelectedTowerTargetMode(
          modeTarget.dataset.targetMode as TargetMode
        );
        return;
      }

      const target = (e.target as HTMLElement).closest(
        '[data-action]'
      ) as HTMLElement | null;
      if (!target) return;
      const action = target.dataset.action;
      if (action === 'resetCam') {
        this.engine?.resetCamera();
      } else if (action === 'resumeSave') {
        if (this.engine?.resumeSavedRun()) {
          this.setStageSelectVisible(false);
        }
      } else if (action === 'clearSave') {
        this.engine?.clearSavedRun();
        this.showNotice('已清除断点存档', 'info');
      } else if (action === 'toggleAudioMixer') {
        this.showAudioMixer = !this.showAudioMixer;
        this.audioPopoverEl.classList.toggle('visible', this.showAudioMixer);
        this.audioMixerBtn.classList.toggle('active', this.showAudioMixer);
      } else if (action === 'toggleBadges') {
        this.showTowerBadges = !this.showTowerBadges;
        try {
          window.localStorage.setItem(
            'ink_td_show_badges',
            this.showTowerBadges ? '1' : '0'
          );
        } catch {
          // Ignore storage failures
        }
        this.syncBadgesToggleUi();
        this.towerBadgesLayerEl.style.display =
          this.showTowerBadges && !this.showStageSelect ? 'block' : 'none';
      } else if (action === 'toggleDock') {
        this.dockCollapsed = !this.dockCollapsed;
        this.buildDockEl.classList.toggle('collapsed', this.dockCollapsed);
        this.dockToggleBtn.textContent = this.dockCollapsed
          ? '展开建造栏'
          : '收起建造栏';
      } else if (action === 'requestExit') {
        this.requestExitToFrontPage();
      } else if (action === 'cancelExit') {
        this.closeExitConfirm(true);
      } else if (action === 'confirmExit' || action === 'exitToFrontPage') {
        this.closeExitConfirm(false);
        this.returnToFrontPage();
      } else if (action === 'toggleCodex') {
        this.showCodex = !this.showCodex;
        this.codexEl.classList.toggle('visible', this.showCodex);
      } else if (action === 'upgrade') {
        this.engine?.upgradeSelectedTower();
      } else if (action === 'sell') {
        this.engine?.sellSelectedTower();
      } else if (action === 'focus') {
        this.engine?.focusSelectedTower();
      } else if (action === 'close') {
        this.engine?.selectBuildType(null);
      } else if (action === 'restart') {
        this.engine?.restartGame();
      }
    });
  }

  private setStageSelectVisible(visible: boolean): void {
    this.showStageSelect = visible;
    this.stageSelectBackdropEl.classList.toggle('visible', visible);
    this.exitBtn.disabled = visible;
  }

  private requestExitToFrontPage(): void {
    if (this.showStageSelect) return;
    if (!this.engine?.hasActiveProgress()) {
      this.returnToFrontPage();
      return;
    }
    this.wasPausedBeforeExitConfirm = this.lastPausedState;
    this.engine.setPaused(true);
    this.showExitConfirm = true;
    this.exitConfirmBackdropEl.classList.add('visible');
  }

  private closeExitConfirm(restorePause: boolean): void {
    if (!this.showExitConfirm) return;
    this.showExitConfirm = false;
    this.exitConfirmBackdropEl.classList.remove('visible');
    if (restorePause) {
      this.engine?.setPaused(this.wasPausedBeforeExitConfirm);
    }
  }

  private returnToFrontPage(): void {
    this.showCodex = false;
    this.codexEl.classList.remove('visible');
    this.modalEl.classList.remove('visible');
    this.engine?.exitToFrontPage();
    this.setStageSelectVisible(true);
  }

  private q(selector: string): HTMLElement {
    const el = this.root.querySelector(selector);
    if (!el) throw new Error(`Missing HUD element: ${selector}`);
    return el as HTMLElement;
  }
}
