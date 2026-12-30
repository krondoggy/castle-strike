import assert from 'node:assert/strict';
import test from 'node:test';
import { CARDS, DIRECT_CARDS, FIELD_CARDS as cards, FACTION, TROOPS, cardsOf, noCommander, odds, showRules } from '../skirmish/armies.js';
import { beats, counterAdvice, counterFor, enemyField, namedCounter, outlook, showSides } from '../skirmish/matchups.js';
import { adviceText, matchText } from '../skirmish/scout.js';
import { FIELD_ODDS } from '../skirmish/field-odds.js';
import { ODDS } from '../skirmish/odds.js';

const commander=(faction,keep)=>({faction,keep,goldMines:0,fieldV2:true,slots:[null]});

test('the guide follows the selected rules even without an active commander',()=>{
  try{
    for(const [muster,expected] of [[{direct:true,fieldV2:true},cards],[{direct:true},DIRECT_CARDS],[null,CARDS]]){
      showRules(muster);
      assert.equal(cardsOf(noCommander()),expected);
    }
  }finally{showRules(null);}
});

test('a new match reads the new matrix, while old bots retain their exact table and ordering',()=>{
  for(const table of [FIELD_ODDS,ODDS]){
    const ids=Object.keys(table),current=table===FIELD_ODDS;
    for(const a of ids){
      assert.equal(table[a].length,ids.length);
      for(const [i,b] of ids.entries()){
        const n=current?table[a][i]:parseInt(table[a][i],36)/17.5-1;
        assert.equal(odds(a,b,current),current&&a===b?0:n);
      }
    }
  }
  assert.equal(counterFor('briarshot',{goldMines:0,faction:'alliance',keep:2}),'spearman');
  assert.equal(counterFor('knight',{goldMines:0,faction:'grove',keep:2}),'moth');
});

test('each scout pick can fight the target, prefers clear wins and identifies the earliest better Keep',()=>{
  showRules({direct:true,fieldV2:true});
  try{
    for(const faction of FACTION)for(const keep of [1,2,3]){
      const leader=commander(faction,keep),roster=TROOPS[faction].map(t=>cards[t.id]).filter(t=>!t.hero);
      for(const enemy of Object.values(cards)){
        const advice=counterAdvice(enemy.id,leader),d=cards[advice.pick];
        const label=faction+' at '+keep+' vs '+enemy.id;
        assert.ok(roster.includes(d)&&d.tier<=keep,label);
        if(enemy.role==='flying')assert.ok(d.canHitAir,label);
        const text=adviceText(advice,enemy);
        assert.doesNotMatch(text,/undefined|NaN/);
        if(enemy.hero||enemy.camp||enemy.legendary){
          assert.equal(advice.verdict,'estimate',label);
          assert.doesNotMatch(text,/equal gold/);
          continue;
        }
        const wins=roster.filter(t=>beats(t.id,enemy.id)&&(enemy.role!=='flying'||t.canHitAir));
        assert.equal(advice.verdict==='win',wins.some(t=>t.tier<=keep),label);
        if(advice.verdict==='win')assert.ok(wins.includes(d),label);
        else if(wins.length){
          assert.equal(advice.keep,Math.min(...wins.map(t=>t.tier)),label);
          assert.ok(wins.includes(cards[advice.next])&&advice.keep>keep,label);
          assert.ok(text.includes(cards[advice.next].name),label);
        }else assert.equal(advice.next,undefined,label);
      }
    }
  }finally{showRules(null);}
});

test('scouting never counts unknown matchups as evidence for a whole army',()=>{
  const first=Object.keys(FIELD_ODDS).find(id=>beats('archer',id));
  assert.ok(first);
  const field=ids=>enemyField({muster:{direct:true,fieldV2:true,teamSize:1,
    leaders:[null,null,null,{lastMarch:{troops:ids.map(id=>({id}))}}]}});
  assert.equal(outlook('archer',field(['paladin'])),null);
  assert.equal(outlook('archer',field([first])).verdict,'good');
  assert.equal(outlook('archer',field([first,'colossus','paladin','slayer'])).verdict,'even');
  assert.match(matchText(cards.gryphon,cards.footman),/cannot hit flyers/);
  assert.match(matchText(cards.footman,cards.paladin),/Kingslayer/);
});

test('in-match guide uses a local answer without consulting enemy purchases',()=>{
  const player=commander('alliance',1),enemy=commander('horde',3);
  Object.defineProperty(enemy,'keep',{get(){throw Error('hidden Keep');}});
  showSides({direct:true,fieldV2:true,leaders:[player,null,null,enemy]});
  try{
    const vsAir=cards[namedCounter(cards.leviathan)];
    assert.equal(vsAir.faction,player.faction);
    assert.ok(vsAir.canHitAir);
    assert.equal(cards[namedCounter(cards.footman)||cards.footman.counter].hero,false);
  }finally{showSides(null);}
});
