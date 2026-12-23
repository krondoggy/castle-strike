import test from 'node:test';
import assert from 'node:assert/strict';
import {CARDS} from '../skirmish/armies.js';
import {SPECIALS,LESSONS} from '../skirmish/specials.js';
import {abilityIcon} from '../skirmish/ability-art.js';
import {designs} from '../skirmish/ability-designs.js';
import {motifs} from '../skirmish/ability-motifs.js';

test('Every trait, signature and Academy lesson has its own self-contained illustration',()=>{
  const art=new Set(),used=new Set();
  assert.deepEqual(Object.keys(designs).sort(),Object.keys(CARDS).sort());
  for(const [id,d] of Object.entries(CARDS)){
    const names=[d.ability,SPECIALS[id].name,...(LESSONS[id]||[]).map(m=>m.name)];
    assert.equal(designs[id].length,names.length,id);
    for(const [i,name] of names.entries()){
      const move=i===0?'trait':i-1,key=id+'-'+move;
      const icon=abilityIcon(id,move);
      assert.equal(icon,abilityIcon(id,move),name);
      if(!i)assert.equal(icon,abilityIcon(id));
      assert.ok(icon.includes('data-ability-icon="'+key+'"'),name);
      const svg=decodeURIComponent(icon.match(/src="data:image\/svg\+xml,([^"]+)"/)[1]);
      assert.match(svg,/^<svg .*viewBox="0 0 64 64">.*<\/svg>$/,name);
      assert.doesNotMatch(svg,/undefined|null|NaN|<script|href=/,name);
      assert.ok(!art.has(svg),'Duplicate illustration for '+id+' · '+name);
      art.add(svg);
      used.add(designs[id][i].split(' ')[0]);
    }
  }
  assert.equal(art.size,432);
  assert.deepEqual([...used].sort(),Object.keys(motifs).sort());
});
