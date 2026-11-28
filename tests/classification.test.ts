import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classify} from '../src/lib/classify';
import {findingSchema} from '../src/lib/validation';
import type {Item} from '../src/lib/types';
const item:Item={url:'https://example.org/simulated',title:'SIMULATED Batanes congressional poll set Nov. 28',text:'SIMULATED TEST ONLY. Election materials were deployed last week. Voters mark their official ballot and drop it in the ballot box. Electoral Boards count the ballots and transport election returns.',publishedAt:null,publisher:'TEST ONLY',access:'full content'};
test('routine ballot instructions and materials deployment remain low-priority schedule background',()=>{
 const f=classify(item,{scope:'regional'})!;assert.equal(f.category,'Official schedule or instructions');assert.equal(f.record_type,'Operational advisory or forecast');assert.equal(f.urgency,'LOW');assert.equal(findingSchema.safeParse(f).success,true);
});
test('actual materials problems remain incident leads even alongside routine schedule wording',()=>{
 for(const text of ['The scheduled Batanes election has delayed ballots.','Batanes election materials were damaged during transport.','Officials reported missing ballot boxes in Batanes.','Batanes ballots were allegedly tampered with.']){
  const f=classify({...item,text},{scope:'regional'})!;assert.equal(f.category,'Election materials',text);assert.equal(f.record_type,'Unverified lead');assert.equal(f.urgency,'MEDIUM');
 }
 for(const text of ['Batanes election ballots were not missing.','No damaged election materials were reported in Batanes.'])assert.notEqual(classify({...item,text},{scope:'regional'})?.category,'Election materials',text);
});
test('schedule changes and digital threats are not downgraded to routine background',()=>{
 const changed=classify({...item,text:'SIMULATED: Batanes election rescheduled by a reported notice.'},{scope:'regional'})!;assert.equal(changed.record_type,'Operational advisory or forecast');assert.equal(changed.urgency,'MEDIUM');
 const cyber=classify({...item,text:'SIMULATED: Batanes phishing warning related to the election schedule.'},{scope:'regional'})!;assert.equal(cyber.urgency,'HIGH');assert.equal(cyber.record_type,'Unverified lead');
});
