<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NModal, NSpin } from 'naive-ui';
import { Check, Copy, Download, Image as ImageIcon } from 'lucide-vue-next';
import type { GameDataBundle } from '@/contracts/game-data';
import type { GuildSummary, ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { formatSpeciesDisplayName } from '@/utils/display-names';
import { useToast } from '@/utils/toast';

const props = defineProps<{
  show: boolean;
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  guild?: GuildSummary;
  gameData: GameDataBundle;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'update:show', val: boolean): void;
}>();

const rendering = ref(false);
const posterDataUrl = ref<string | null>(null);
const copied = ref(false);
const toast = useToast();

const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));
const isZh = computed(() => props.lang === 'zh');

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function scorePalForShowcase(pal: ParsedPalInstance): number {
  const avgIv = (pal.ivs.hp + pal.ivs.shot + pal.ivs.defense) / 3;
  const rainbowCount = pal.passiveIds.filter((id) => passiveMap.value.get(id)?.tier === 'rainbow').length;
  const goldCount = pal.passiveIds.filter((id) => passiveMap.value.get(id)?.tier === 'gold').length;
  return (
    pal.awakeningTier * 80 +
    pal.condensationStar * 55 +
    (pal.isMutated ? 60 : 0) +
    rainbowCount * 40 +
    goldCount * 20 +
    avgIv +
    pal.level * 0.6
  );
}

async function generatePoster() {
  rendering.value = true;
  try {
    const W = 1080;
    const H = 1260;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 世界树秘境 · 翠金暗调背景渐变
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#081012');
    bgGrad.addColorStop(0.55, '#0c171a');
    bgGrad.addColorStop(1, '#060b0c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 顶部世界树氛围图与柔光衔接
    const [heroImg, logoImg] = await Promise.all([
      loadImageSafe('./brand/hero_backdrop.webp'),
      loadImageSafe('./brand/logo.webp'),
    ]);
    if (heroImg) {
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.drawImage(heroImg, 0, 0, W, 320);
      const fade = ctx.createLinearGradient(0, 60, 0, 320);
      fade.addColorStop(0, 'rgba(8,16,18,0)');
      fade.addColorStop(1, 'rgba(8,16,18,1)');
      ctx.fillStyle = fade;
      ctx.globalAlpha = 1;
      ctx.fillRect(0, 0, W, 320);
      ctx.restore();
    }

    // 顶部品牌与世界名
    if (logoImg) {
      ctx.save();
      drawRoundedRect(ctx, 56, 52, 68, 68, 16);
      ctx.clip();
      ctx.drawImage(logoImg, 56, 52, 68, 68);
      ctx.restore();
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText(isZh.value ? '《帕洛斯图志》 · 1.1 牧场毕业战绩卡' : 'Palpagos Atlas · 1.1 Ranch Report', 142, 86);

    const worldClean = props.save.worldMeta.worldName.replace(/（Skeleton Demo）|\(Skeleton Demo\)/g, '').trim();
    const playerClean = props.player.nickname.replace(/（Lv\.\d+）/g, '').trim();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '20px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      isZh.value
        ? `${worldClean} · Lv.${props.player.level} ${playerClean} · 第 ${props.save.worldMeta.inGameDay} 天`
        : `${worldClean} · Lv.${props.player.level} ${playerClean} · Day ${props.save.worldMeta.inGameDay}`,
      142,
      118
    );

    // 统计计算
    const relicMarkers = props.gameData.markers.filter((m) => m.type === 'lifmunk_effigy');
    const relSet = new Set(props.player.obtainedRelicGuids.map((g) => g.toUpperCase()));
    const relicMatched = relicMarkers.filter((m) => m.guid && relSet.has(m.guid.toUpperCase())).length;
    const relicTotal = relicMatched;

    const guildCamps = props.guild
      ? props.save.baseCamps.filter((b) => b.guildId === props.guild?.guildId)
      : props.save.baseCamps;
    const ownedBp = new Set<string>(props.player.ownedSchematicItemIds);
    for (const c of guildCamps) for (const s of c.storedSchematicItemIds) ownedBp.add(s);
    const bpCount = props.gameData.schematics.filter((s) => ownedBp.has(s.itemId)).length;

    const towerDone = props.gameData.questChains.filter((q) => {
      if (q.category !== 'tower_recruit') return false;
      const qp = props.player.questProgress[q.id];
      return qp?.status === 'completed' || qp?.completedStepIds?.includes('defeat_tower');
    }).length;
    const towerTotal = props.gameData.questChains.filter((q) => q.category === 'tower_recruit').length || 8;
    const twelveMaxed = Object.values(props.player.palCaptureCounts).filter((c) => c >= 12).length;

    const kpis = [
      {
        label: isZh.value ? '1.1 高塔首领首通' : '1.1 Towers Cleared',
        val: `${towerDone} / ${towerTotal}`,
        accent: '#2dd4bf',
      },
      {
        label: isZh.value ? '翠叶鼠雕像收集' : 'Lifmunk Effigies',
        val: `${relicTotal} / ${relicMarkers.length || 155}`,
        accent: '#34d399',
      },
      {
        label: isZh.value ? '传奇/史诗设计图' : 'High-Tier Schematics',
        val: `${bpCount} / ${props.gameData.schematics.length}`,
        accent: '#eab64d',
      },
      {
        label: isZh.value ? '已满 12 捕物种' : '12-Cap Maxed',
        val: `${twelveMaxed} ${isZh.value ? '种' : ''}`,
        accent: '#b794f4',
      },
    ];

    const cardW = 228;
    const gap = 18;
    const startX = 56;
    const kpiY = 165;
    kpis.forEach((k, idx) => {
      const cx = startX + idx * (cardW + gap);
      drawRoundedRect(ctx, cx, kpiY, cardW, 118, 16);
      ctx.fillStyle = 'rgba(14, 24, 27, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 179, 174, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = k.accent;
      ctx.fillRect(cx + 22, kpiY, cardW - 44, 3);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '18px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillText(k.label, cx + 20, kpiY + 42);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 34px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillText(k.val, cx + 20, kpiY + 90);
    });

    // 主力毕业帕鲁展示区（Top 3）
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 24px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      isZh.value ? `仓库 Top 3 毕业战力代表（共 ${props.save.pals.length} 只持宠）` : `Top 3 Showcase Pals (${props.save.pals.length} Total)`,
      56,
      344
    );

    const topPals = [...props.save.pals]
      .sort((a, b) => scorePalForShowcase(b) - scorePalForShowcase(a))
      .slice(0, 3);

    const avatarImgs = await Promise.all(
      topPals.map((pal) => {
        const sp = speciesMap.value.get(pal.speciesId);
        return loadImageSafe(sp?.iconPath ?? '');
      })
    );

    topPals.forEach((pal, idx) => {
      const y = 372 + idx * 255;
      drawRoundedRect(ctx, 56, y, W - 112, 232, 18);
      ctx.fillStyle = 'rgba(14, 24, 27, 0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 头像框
      const avX = 88;
      const avY = y + 36;
      ctx.save();
      ctx.beginPath();
      ctx.arc(avX + 64, avY + 64, 64, 0, Math.PI * 2);
      ctx.fillStyle = '#091214';
      ctx.fill();
      ctx.strokeStyle = idx === 0 ? '#eab64d' : '#2dd4bf';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.clip();
      const av = avatarImgs[idx];
      if (av) ctx.drawImage(av, avX, avY, 128, 128);
      ctx.restore();

      const tx = 248;
      const spName = formatSpeciesDisplayName(pal.speciesId, speciesMap.value, props.lang);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 28px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillText(`#${idx + 1} ${spName}`, tx, y + 66);

      ctx.fillStyle = '#fcd34d';
      ctx.font = 'bold 20px "Segoe UI", "Microsoft YaHei", sans-serif';
      const rankLine = `Lv.${pal.level}  ·  ${'★'.repeat(pal.condensationStar)}${'☆'.repeat(4 - pal.condensationStar)}  ·  ${
        isZh.value ? `觉醒 +${pal.awakeningTier}` : `Awaken +${pal.awakeningTier}`
      }${pal.mutationTag ? `  ·  ${pal.mutationTag}` : ''}`;
      ctx.fillText(rankLine, tx, y + 104);

      const ivAvg = Math.round((pal.ivs.hp + pal.ivs.shot + pal.ivs.defense) / 3);
      ctx.fillStyle = '#6ee7b7';
      ctx.font = '19px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillText(
        `IV ${pal.ivs.hp} / ${pal.ivs.shot} / ${pal.ivs.defense}  (AVG ${ivAvg})`,
        tx,
        y + 138
      );

      // 词条胶囊
      let pxOff = tx;
      for (const pid of pal.passiveIds.slice(0, 4)) {
        const sk = passiveMap.value.get(pid);
        const label = sk ? (isZh.value ? sk.nameZh : sk.nameEn) : pid;
        ctx.font = 'bold 17px "Segoe UI", "Microsoft YaHei", sans-serif';
        const tw = ctx.measureText(label).width + 26;
        drawRoundedRect(ctx, pxOff, y + 162, tw, 36, 9);
        const tier = sk?.tier ?? 'white';
        if (tier === 'rainbow') {
          const bgGrad = ctx.createLinearGradient(pxOff, y + 162, pxOff + tw, y + 198);
          bgGrad.addColorStop(0, 'rgba(66, 212, 164, 0.32)');
          bgGrad.addColorStop(0.48, 'rgba(56, 189, 248, 0.28)');
          bgGrad.addColorStop(1, 'rgba(98, 92, 224, 0.44)');
          ctx.fillStyle = bgGrad;
          ctx.fill();
          ctx.strokeStyle = '#5cf1e2';
          ctx.lineWidth = 1.4;
          ctx.stroke();

          ctx.fillStyle = '#68ffd8';
          ctx.fillRect(pxOff + 1, y + 165, 3, 30);
          ctx.fillStyle = '#86ffea';
        } else {
          ctx.fillStyle =
            tier === 'gold'
              ? 'rgba(255, 216, 63, 0.18)'
              : tier === 'negative'
                ? 'rgba(248, 113, 113, 0.2)'
                : 'rgba(148, 179, 174, 0.14)';
          ctx.fill();
          ctx.strokeStyle =
            tier === 'gold'
              ? 'rgba(255, 216, 63, 0.65)'
              : tier === 'negative'
                ? 'rgba(248, 113, 113, 0.6)'
                : 'rgba(148,179,174,0.36)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = tier === 'gold' ? '#ffe169' : tier === 'negative' ? '#fca5a5' : '#f8fafc';
        }

        ctx.fillText(label, pxOff + 13, y + 186);
        pxOff += tw + 10;
      }
    });

    // 底部据点 & 存档健康摘要（紧凑贴合第 3 张主力卡片）
    drawRoundedRect(ctx, 56, 1106, W - 112, 86, 14);
    ctx.fillStyle = 'rgba(14, 24, 27, 0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 179, 174, 0.2)';
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '19px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      isZh.value
        ? `公会据点：${guildCamps.length} 座   ·   全局帕鲁箱：${props.save.pals.filter((p) => p.location.kind === 'global_storage').length} 只   ·   世界规则：工人上限 ${props.save.worldMeta.baseCampWorkerMaxNum ?? 15} / 孵蛋 ${props.save.worldMeta.palEggDefaultHatchingTimeHours ?? 2}h`
        : `Guild Bases: ${guildCamps.length}   ·   Global Storage: ${props.save.pals.filter((p) => p.location.kind === 'global_storage').length}   ·   Workers Max ${props.save.worldMeta.baseCampWorkerMaxNum ?? 15}`,
      82,
      1156
    );

    ctx.fillStyle = '#7a9691';
    ctx.font = '17px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText('Palpagos Atlas · 100% Local Read-Only Workbench · Generated in Browser Canvas', 56, 1230);

    posterDataUrl.value = canvas.toDataURL('image/png');
  } finally {
    rendering.value = false;
  }
}

watch(
  () => props.show,
  (open) => {
    if (open) {
      copied.value = false;
      void generatePoster();
    }
  }
);

function downloadPoster() {
  if (!posterDataUrl.value) return;
  const a = document.createElement('a');
  a.href = posterDataUrl.value;
  a.download = `palpagos-atlas-report.png`;
  a.click();
  toast.success(isZh.value ? '高清一图流名片已保存为 PNG' : 'Poster saved as PNG');
}

async function copyPoster() {
  if (!posterDataUrl.value) return;
  try {
    const resp = await fetch(posterDataUrl.value);
    const blob = await resp.blob();
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      copied.value = true;
      toast.success(isZh.value ? '已复制高清名片图片到剪贴板' : 'Poster copied to clipboard');
      window.setTimeout(() => (copied.value = false), 2000);
    }
  } catch {
    // 某些浏览器或非 HTTPS 上下文不支持写入图片剪贴板，回退下载即可
    toast.info(isZh.value ? '当前浏览器不支持直接写入图片剪贴板，已自动转为下载 PNG' : 'Clipboard image blocked—downloaded PNG instead');
    downloadPoster();
  }
}
</script>

<template>
  <n-modal
    :show="show"
    preset="card"
    style="width: min(640px, 94vw);"
    :title="isZh ? '生成高清一图流毕业名片' : 'Export HD Ranch Poster'"
    @update:show="(v) => emit('update:show', v)"
  >
    <div style="display: flex; flex-direction: column; gap: 14px; align-items: center;">
      <div
        style="width: 100%; max-height: 68vh; overflow: auto; display: flex; justify-content: center; background: #050911; border-radius: 12px; border: 1px solid var(--wb-border); padding: 10px;"
      >
        <n-spin v-if="rendering" />
        <img
          v-else-if="posterDataUrl"
          :src="posterDataUrl"
          alt="Palpagos Poster"
          style="width: 100%; max-width: 440px; height: auto; border-radius: 10px; box-shadow: 0 12px 32px rgba(0,0,0,0.6);"
        />
      </div>
      <div style="display: flex; justify-content: space-between; align-items: center; width: 100%; gap: 10px;">
        <span class="wb-muted" style="font-size: 12px;">
          <ImageIcon :size="13" style="vertical-align: -2px; margin-right: 4px;" />
          1080 × 1260 PNG · {{ isZh ? '纯本地浏览器绘制，不上传存档' : 'Rendered locally in Canvas' }}
        </span>
        <div style="display: flex; gap: 8px;">
          <n-button size="small" secondary :disabled="!posterDataUrl" @click="copyPoster">
            <template #icon><component :is="copied ? Check : Copy" :size="13" /></template>
            {{ copied ? (isZh ? '已复制图片' : 'Copied') : (isZh ? '复制图片' : 'Copy Image') }}
          </n-button>
          <n-button size="small" type="primary" :disabled="!posterDataUrl" @click="downloadPoster">
            <template #icon><Download :size="13" /></template>
            {{ isZh ? '下载 PNG' : 'Download PNG' }}
          </n-button>
        </div>
      </div>
    </div>
  </n-modal>
</template>
