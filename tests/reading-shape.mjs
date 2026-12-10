import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {anchor,findChart,findReader,validateChartRows,validateReaderRows,direction} from '../protocol.mjs';
const chart=JSON.parse(readFileSync(new URL('../chart/readings.json',import.meta.url)));
const reader=JSON.parse(readFileSync(new URL('../reader/readings.json',import.meta.url)));
const gap=anchor('CE02SHSM','2017-08-02T09:00');
const peer=anchor('CP03ISSM',gap.time);
test('the published shapes preserve all 47 values and their real gap',()=>{
 assert.equal(validateChartRows(chart),chart);assert.equal(validateReaderRows(reader),reader);
 let count=0;
 for(const [s,rows] of Object.entries(chart))for(const [t,v] of rows){assert.equal(findReader(reader,anchor(s,t)),v);count++;}
 assert.equal(count,47);assert.equal(Object.values(reader).reduce((sum,r)=>sum+Object.keys(r).length,0),47);
 assert.throws(()=>findChart(chart,gap),/exact reading/);assert.throws(()=>findReader(reader,gap),/exact reading/);
 assert.equal(findChart(chart,peer),'2.25E-09');assert.equal(findReader(reader,peer),'2.25E-09');
});
test('blank, non-decimal and out-of-range readings fail closed, while zero stays neutral',()=>{
 for(const value of ['',' ','0x10','NaN','1e308',null,0,'0','-0E2','+1.2E-6','.5']){
  const c={CE02SHSM:[[gap.time,value]]},r={[gap.time]:{CE02SHSM:value}};
  const ops=[()=>validateChartRows(c),()=>validateReaderRows(r),()=>findChart(c,gap),()=>findReader(r,gap)];
  if(['0','-0E2','+1.2E-6','.5'].includes(value)){for(const fn of ops)assert.doesNotThrow(fn);}
  else for(const fn of ops)assert.throws(fn);
 }
 assert.equal(direction(findChart({CE02SHSM:[[gap.time,'0']]},gap)),'No net exchange');
});
test('reject records that cannot render, duplicate hours, unknown station and non-source hour',()=>{
 for(const c of [{CE02SHSM:[null]},{CE02SHSM:[[gap.time,'0'],[gap.time,'0']]},{Other:[[gap.time,'0']]},{CE02SHSM:[['x','0']]}])assert.throws(()=>validateChartRows(c));
 for(const r of [{[gap.time]:null},{[gap.time]:{}},{[gap.time]:{Other:'0'}},{x:{CE02SHSM:'0'}}])assert.throws(()=>validateReaderRows(r));
});
