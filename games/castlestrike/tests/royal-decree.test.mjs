import test from 'node:test';
import assert from 'node:assert/strict';
import {ARMIES,HERO_OPTIONS} from '../skirmish/armies.js';
import {herald,SUMMON} from '../skirmish/royal-decree.js';
import {KINGS,OATHS,decree,rumor,verdict} from '../skirmish/lore.js';

const leaders=(west,east)=>[{faction:west},null,null,{faction:east}];

test('every army has a king and every hero has an oath',()=>{
  for(const [house,heroes] of Object.entries(HERO_OPTIONS)){
    assert.ok(ARMIES[house]&&KINGS[house],house);
    for(const d of heroes)assert.ok(OATHS[d.id],d.id);
  }
});
test('heralds announce each duel with a rumor, a decree and a last call',()=>{
  const at=(wave,seconds)=>herald({wave},seconds);
  for(const duel of [20,30,40]){
    assert.equal(at(duel-3,20),null);
    assert.equal(at(duel-2,35),'rumor');
    assert.equal(at(duel-1,35),'decree');
    assert.equal(at(duel-1,SUMMON+1),'decree');
    assert.equal(at(duel-1,SUMMON),'summon');
    assert.equal(at(duel,20),null);
  }
  assert.equal(at(8,35),null);
  assert.equal(at(9,35),null);
});
test('the first decree is plain and no line leaves a blank to fill',()=>{
  for(const seed of [0,1,42,4294967295])
    assert.equal(decree(leaders('alliance','horde'),20,seed),
      'King Edmar and King Grask have decided. A duel will be fought between champions.');
  for(const east of ['horde','alliance'])for(let wave=20;wave<=120;wave+=10)for(const seed of [0,3,4294967295]){
    const lines=[decree(leaders('alliance',east),wave,seed),rumor(wave,seed),
      ...['player','enemy','draw'].map(w=>verdict(w,'alliance',wave))];
    for(const line of lines)assert.match(line,/^[A-Z“][^{}]+\.$/);
  }
  assert.notEqual(decree(leaders('oath','storm'),30),decree(leaders('oath','storm'),40));
});
