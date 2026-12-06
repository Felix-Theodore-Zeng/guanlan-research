import test from 'node:test';
import assert from 'node:assert/strict';
import { captureResearchTemplate, chinaDateStart, createReplaySeries, findFixedComparisonTime, replaySeriesAt } from '../prototype/research-workspace.js';
import { researchCalculateStats } from '../prototype/research.js';

const start=chinaDateStart('2026-12-03')/1000;
const bar=(minute,close)=>({time:start+minute*60,open:close,high:close+1,low:close-1,close});
const item=(symbol,bars)=>({asset:{id:symbol,symbol,price:999999},bars,sourceData:{source:{id:'synthetic',name:'synthetic'},quote:{price:999999},asOf:Infinity}});

test('replay freezes real observations and hides unfinished OHLC across a lunch gap',()=>{
  const market=item('MAIN',[bar(689,100),bar(690,123456),bar(780,101),bar(781,999999)]);
  const other=item('OTHER',[bar(688,200),bar(689,210),bar(691,239999),bar(781,290001)]);
  const frozen=createReplaySeries(market), overlay=createReplaySeries(other);
  market.bars[0].close=555; // a live update after starting the replay
  assert.equal('price' in frozen.asset,false);
  assert.equal('quote' in frozen.sourceData,false);
  assert.equal('asOf' in frozen.sourceData,false);
  const noon=start+690*60;
  assert.deepEqual(replaySeriesAt(frozen,noon).bars.map(b=>b.close),[100]);
  assert.deepEqual(replaySeriesAt(overlay,noon).bars.map(b=>b.close),[200]);
  assert.equal(researchCalculateStats(replaySeriesAt(frozen,noon).bars).lastClose,100);
  assert.deepEqual(replaySeriesAt(frozen,start+779*60).bars.map(b=>b.close),[100]);
  assert.deepEqual(replaySeriesAt(frozen,start+24*3600).bars.map(b=>b.close),[100,123456,101]);
});

test('fixed date requires an exact completed shared observation and does not spill to next day',()=>{
  const primary=[bar(550,95),bar(560,100),bar(580,110),bar(1440+560,112)];
  const other=[bar(545,195),bar(560,200),bar(581,210),bar(1440+560,211),bar(1440+580,215)];
  assert.equal(findFixedComparisonTime([primary,other],'2026-12-03'),primary[1].time*1000);
  assert.equal(findFixedComparisonTime([primary,other],'2026-12-02'),null);
  assert.equal(findFixedComparisonTime([primary,other],'2026-12-04'),null);
  assert.equal(findFixedComparisonTime([primary,other],'2026-02-31'),null);
  assert.equal(findFixedComparisonTime([primary,[bar(560,0),bar(581,205)]],'2026-12-03'),null);
});

test('research templates capture scoped configuration without notes, drawings or live bars',()=>{
  const config={assetId:'spx',source:'yahoo',timeframe:'1h',comparisons:['gold'],comparisonSources:{gold:'yahoo',dxy:'tradingview'},showMA:true,bars:[bar(560,100)]};
  const state={workspace:'global',layout:2,active:1,global:[config,config],compare:[config],panelLayout:{layouts:{global:{panels:{ai:false}}}},notes:[{secret:'local research'}],drawings:{private:[]}};
  const indicators={0:{manifest:[],natives:[{type:'rsi',inputs:{length:9,source:'High'}}]}};
  const template=captureResearchTemplate(state,indicators);
  config.comparisons.length=0;indicators[0].natives[0].inputs.length=25;state.panelLayout.layouts.global.panels.ai=true;
  assert.deepEqual(template.global[0].comparisonSources,{gold:'yahoo'});
  assert.deepEqual(template.global[0].comparisons,['gold']);
  assert.equal(template.indicators[0].natives[0].inputs.length,9);
  assert.equal(template.panelLayout.layouts.global.panels.ai,false);
  assert.equal('notes' in template,false);
  assert.equal('drawings' in template,false);
  assert.equal('bars' in template.global[0],false);
});
