import test from 'node:test';
import assert from 'node:assert/strict';
import {CONFIG,isoDate,parseCSV,parseChart,generateAll,beatArticlePath} from './build-chart-beat.mjs';
const dates=['2017-06-24','2017-07-01','2017-07-08','2017-07-15','2017-07-29','2017-08-05'];
function fixture(){
  const all={};
  for(const [id,c] of Object.entries(CONFIG)){
    const header=c.kind==='Artist'?'Chart Date,Rank,Artist,'+c.metric:'Chart Date,Rank,'+c.kind+',Artist,'+c.metric;
    const rows=[];
    for(let i=0;i<dates.length;i++){
      const names=i===0?['A','B','C']:i===1?['B','A','C']:i===2?['B','D','A']:i===3?['B','A','D']:i===4?['B','A','D']:['D','B','A'];
      for(let j=0;j<names.length;j++){
        const name=c.kind==='Artist'?'Singer '+names[j]:names[j],artist=c.kind==='Artist'?name:'Singer '+name;
        const value=(i===5&&j===0)?500:100+i*10-j;
        rows.push([dates[i],j+1,name,...(c.kind==='Artist'?[]:[artist]),value].join(','));
      }
    }
    all[id]=parseChart([header,...rows].join('\n'),c);
  }
  return all;
}
test('parses localized CSV and normalizes chart dates',()=>{
  assert.equal(isoDate('1/7/2017'),'2017-07-01');
  assert.equal(isoDate('31/2/2017'),'');
  assert.deepEqual(parseCSV('a,b\r\n"Hi, ""world""",3\n'),[['a','b'],['Hi, "world"','3']]);
  const rows=parseChart('Date,Rank,Song,Artist,Points\n24/06/2017,1,A,Artist,1.234\n1/7/2017,1,B,Artist,"1.234,50"',CONFIG.hot100);
  assert.equal(rows.get('2017-06-24')[0].metric,1234);
  assert.equal(rows.get('2017-07-01')[0].metric,1234.5);
  assert.throws(()=>parseChart('Date,Rank,Song,Artist,Points\n24/06/2017,1,A,X,5\n24/06/2017,1,B,Y,4',CONFIG.hot100),/duplicated ranks/);
});
test('all eight charts and every unique week; no future knowledge',()=>{
  const all=fixture(), posts=generateAll(all);
  assert.equal(Object.keys(posts).length,8);
  for(const [id,items] of Object.entries(posts)){
    assert.equal(items.length,dates.length);
    assert.equal(new Set(items.map(p=>p.key)).size,dates.length);
    assert.match(items[0].chartLink,/2017-08-05$/);
    assert.match(items[0].text,/500/);
    assert.ok(!items.at(-1).text.includes('500'));
    assert.match(items.at(-1).text,/first available edition/i);
    assert.match(items[1].text,/intervening weeks are not present/);
    assert.doesNotMatch(items[1].text,/consecutive week/);
    assert.ok(items.every(p=>p.text.split('\n\n').length>=2&&p.subtitle&&p.artist&&p.title));
  }
  assert.match(posts.hot100.find(x=>x.date==='08/07/2017').text,/consecutive week/);
  assert.match(posts.hot100.find(x=>x.date==='01/07/2017').text,/reaches No. 1 for the first time/);
  assert.match(posts.hot100[0].text,/new archive record/);
});
test('reports first top ten, original chart positions and cross-chart match',()=>{
  const posts=generateAll(fixture());
  assert.match(posts.hot100[0].text,/No\. 1 on Artist 50/);
  assert.match(posts.hot100[0].text,/No\. 1 on Radio Songs/);
});
test('article page path is stable date plus headline slug',()=>{
  assert.equal(beatArticlePath('hot100',{date:'26/12/2026',title:'Sia’s “Snowman” Reaches No. 1 on Daegon 100'}),
    '/chart-beat/hot100/2026-12-26-sia-s-snowman-reaches-no-1-on-daegon-100/');
  assert.ok(beatArticlePath('artists',{date:'01/01/2027',title:'A '.repeat(80)}).length<110);
});
