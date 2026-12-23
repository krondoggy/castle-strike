import test from 'node:test';
import assert from 'node:assert/strict';
import { DUEL_SKILLS, DASH } from '../skirmish/duel-skills.js';
import { ALTERNATES } from '../skirmish/alternate-ultimates.js';
import { fighterKit, options, laneUltimate } from '../skirmish/evolution.js';
import { rune } from '../skirmish/spell-art.js';
import { spellList, laneBasics } from '../skirmish/spellbook.js';

test('every hero spell, passive and alternate has its own embedded illustration',()=>{
  const images=new Set();
  function check(spell,expected){
    assert.equal(spell.icon,expected);
    const html=rune(spell);
    assert.ok(html.includes('data-spell-icon="'+expected+'"'));
    const src=html.match(/src="data:image\/svg\+xml,([^"]+)"/)?.[1];
    assert.ok(src,expected);
    const svg=decodeURIComponent(src);
    assert.doesNotMatch(svg,/undefined|NaN/);
    assert.ok(!images.has(svg),'Repeated illustration for '+expected);
    images.add(svg);
  }
  check(DASH,'dash');
  for(const [id,hero] of Object.entries(DUEL_SKILLS)){
    for(const key of ['q','w','e','r','trait'])check(hero[key],id+'-'+key);
    check(ALTERNATES[id],id+'-alt');
    assert.equal(hero.dash.icon,DASH.icon);
  }
});

test('spellbook, talent choices, lane and duel keep the same art as the active ability',()=>{
  for(const [id,hero] of Object.entries(DUEL_SKILLS)){
    for(const choice of [1,2]){
      const build=[1,2,choice,3,1],kit=fighterKit({unitId:id,build});
      const ult=choice===2?ALTERNATES[id]:hero.r;
      const book=spellList(id,build),strip=laneBasics(id,build);
      for(const d of [kit.r,laneUltimate(id,build),options(id,2,build)[choice-1]]){
        assert.equal(d.icon,ult.icon);
        assert.equal(d.name,ult.name);
      }
      assert.ok(book.includes(rune(ult)));
      assert.ok(!book.includes(rune(choice===2?hero.r:ALTERNATES[id])));
      assert.ok(book.includes(rune(kit.trait)));
      const talents=options(id,1,build);
      for(const [i,key] of ['q','w','e'].entries()){
        assert.equal(kit[key].icon,talents[i].icon);
        assert.ok(strip.includes(rune(kit[key])));
        assert.ok(book.includes(rune(kit[key])));
      }
    }
  }
});
