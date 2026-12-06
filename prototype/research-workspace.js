import { assetFromId } from './market-symbols.js';

export function chinaDateStart(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const midnight = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== date) return NaN;
  return midnight - 8 * 60 * 60 * 1000;
}

export function chinaDate(seconds) {
  return new Date((seconds + 8 * 60 * 60) * 1000).toISOString().slice(0, 10);
}

export function comparisonSource(config, assetId) {
  const selected = Object.hasOwn(config?.comparisonSources || {}, assetId) ? config.comparisonSources[assetId] : null;
  return selected && selected !== 'auto' ? selected : assetFromId(assetId)?.sources[0]?.id || 'auto';
}

export function comparisonIdentity(assetId, source) {
  return source?.id && source.symbol ? JSON.stringify([assetId, source.id, source.symbol, source.customRevision ?? null]) : null;
}

// The first instant in the selected date with a positive, observed close in every series.
// Returns epoch milliseconds for the renderer. Provider bars use epoch seconds.
export function findFixedComparisonTime(series, date) {
  const start = chinaDateStart(date) / 1000;
  const end = start + 86400;
  if (!Number.isFinite(start) || series.length < 2) return null;
  const times = series.map(bars => new Set(bars.slice(0, -1).filter(bar =>
    bar.time >= start && bar.time < end && Number.isFinite(bar.close) && bar.close > 0
  ).map(bar => bar.time)));
  const first = [...times[0]].sort((a, b) => a - b).find(time => times.every(set => set.has(time)));
  return first === undefined ? null : first * 1000;
}

export function createReplaySeries(data) {
  const source = data.sourceData?.source;
  const { id, symbol, decimals, name, color } = data.asset;
  return {
    asset: { id, symbol, decimals, name, color },
    sourceData: source ? { source: structuredClone(source) } : undefined,
    bars: structuredClone(data.bars),
  };
}

export function replaySeriesAt(series, cutoff) {
  // Provider timestamps mark opens. The next observed open is a conservative
  // completion boundary, including around session breaks and calendar bars.
  return { ...series, bars: series.bars.filter((_, index, bars) => bars[index + 1]?.time <= cutoff) };
}

export function captureResearchTemplate(state, indicatorsByIndex = {}) {
  const chart = config => ({
    assetId: config.assetId,
    source: config.source || 'auto',
    timeframe: config.timeframe,
    comparisons: [...config.comparisons],
    comparisonSources: Object.fromEntries(config.comparisons.map(id => [id, comparisonSource(config, id)])),
    fixedComparison: config.fixedComparison ? { ...config.fixedComparison } : null,
    showMA: Boolean(config.showMA),
  });
  return {
    version: 1,
    workspace: state.workspace,
    layout: state.layout,
    active: state.active,
    panelLayout: structuredClone(state.panelLayout),
    global: state.global.map(chart),
    compare: state.compare.map(chart),
    indicators: structuredClone(indicatorsByIndex),
  };
}
