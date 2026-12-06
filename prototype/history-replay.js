import { formatPrice } from './data.js';
import { researchCalculateStats } from './research.js';
import { chinaDate, chinaDateStart, createReplaySeries, replaySeriesAt } from './research-workspace.js';
import { ChartSurface } from './vela-adapter.js';

const clockLabel = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function mountHistoryReplay(dialog) {
  const field = id => dialog.querySelector(`#replay-${id}`);
  const date = field('date'), step = field('step'), play = field('play'), speed = field('speed');
  const start = field('start'), status = field('status'), statistics = field('statistics'), canvas = field('chart');
  let session = null, timer = null;

  function updateButtons() {
    const exhausted = !session?.timeline?.[session.next];
    step.disabled = exhausted || session.busy || session.playing;
    play.disabled = !session?.playing && (exhausted || session?.busy);
    play.textContent = session?.playing ? '暂停' : '播放';
    start.disabled = !session || session.busy;
  }

  function pause() {
    clearTimeout(timer);
    timer = null;
    if (session) session.playing = false;
    updateButtons();
  }

  async function showFrame(current) {
    current.busy = true;
    updateButtons();
    const [main, ...comparisons] = current.series.map(item => replaySeriesAt(item, current.cutoff));
    canvas.hidden = !main.bars.length;
    try {
      if (main.bars.length) {
        if (current.surface) current.surface.update({ bars: main.bars, comparisons });
        else current.surface = new ChartSurface(canvas, {
          ...main, comparisons, timeframe: current.timeframe, showMA: current.showMA, readOnly: true,
        });
        await current.surface.ready();
        if (session !== current) return;
        current.surface.setVisibleBars(80);
      } else if (current.surface) {
        current.surface.destroy();
        current.surface = null;
      }
      status.textContent = `复盘时钟 ${clockLabel.format(current.cutoff * 1000)}（北京时间） · ${main.bars.length} 根已完成`;
      statistics.replaceChildren(...[main, ...comparisons].map(item => {
        const result = document.createElement('li');
        const stats = researchCalculateStats(item.bars);
        const change = stats ? `${stats.returnPercent >= 0 ? '+' : ''}${stats.returnPercent.toFixed(2)}%` : '';
        result.textContent = `${item.asset.symbol} · ${item.sourceData?.source?.name || '未取得来源'} · ${stats ? `${stats.count} 根，末收 ${formatPrice(item.asset, stats.lastClose)}，本段 ${change}` : '暂无已完成 K 线'}`;
        return result;
      }));
    } catch (error) {
      if (session === current) {
        pause();
        status.textContent = `复盘绘制失败：${error.message}`;
      }
    } finally {
      current.busy = false;
      if (session === current) updateButtons();
    }
  }

  async function advance() {
    const current = session;
    if (!current || current.busy) return;
    const next = current.timeline[current.next];
    if (next === undefined) { pause(); return; }
    current.next += 1;
    current.cutoff = next;
    await showFrame(current);
    if (session !== current || !current.playing) return;
    if (current.next < current.timeline.length) timer = setTimeout(advance, 1000 / Number(speed.value));
    else pause();
  }

  async function startOnDate() {
    if (!session || session.busy || !date.reportValidity()) return;
    pause();
    session.cutoff = chinaDateStart(date.value) / 1000;
    session.timeline = session.series[0].bars.map(bar => bar.time).filter(time => time > session.cutoff);
    session.next = 0;
    await showFrame(session);
  }

  start.addEventListener('click', startOnDate);
  step.addEventListener('click', advance);
  play.addEventListener('click', () => {
    if (session.playing) { pause(); return; }
    session.playing = true;
    updateButtons();
    void advance();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && session) pause(); });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    pause();
    session?.surface?.destroy();
    session = null;
  });

  return function open({ asset, bars, sourceData, comparisons, timeframe, showMA }) {
    if (bars.length < 2) throw Error('当前图表至少需要两根已加载的历史 K 线');
    if (session) { pause(); session.surface?.destroy(); }
    session = {
      series: [createReplaySeries({ asset, bars, sourceData }), ...comparisons.map(createReplaySeries)],
      timeframe, showMA, timeline: [], next: 0, playing: false, busy: false,
    };
    date.min = chinaDate(bars[0].time);
    date.max = chinaDate(bars.at(-1).time);
    date.value = chinaDate(bars[Math.max(0, bars.length - 24)].time);
    field('title').textContent = `${asset.symbol} · ${timeframe.toUpperCase()} 历史复盘`;
    dialog.showModal();
    void startOnDate();
  };
}
