import { ShadowAddressPolicy, type ShadowAddress } from './ShadowAddressPolicy';

export function runShadowAddressTests(): void {
  const current: ShadowAddress = {accountId:'fixture',network:'ETH',address:'fixture-a',derivationIndex:0,state:'ACTIVE'};
  const next: ShadowAddress = {...current,address:'fixture-b',derivationIndex:1,state:'RESERVED'};
  const other: ShadowAddress = {...current,network:'BASE'};
  const records = [current,next,other];
  const assert = (ok: boolean) => { if (!ok) throw new Error('Shadow lifecycle regression'); };
  const rejects = (fn: () => unknown) => { let rejected=false; try {fn();} catch {rejected=true;} assert(rejected); };
  const result = ShadowAddressPolicy.rotate(records,current,next);
  assert(result[0].state==='RETIRED' && result[1].state==='ACTIVE');
  assert(result[2]===other && current.state==='ACTIVE' && next.state==='RESERVED');
  assert(ShadowAddressPolicy.monitored(result).length===3);
  assert(ShadowAddressPolicy.monitored(records).length===2);
  rejects(()=>ShadowAddressPolicy.rotate(records,current,{...next,network:'BASE'}));
  rejects(()=>ShadowAddressPolicy.rotate(records,current,{...next,derivationIndex:0}));
  rejects(()=>ShadowAddressPolicy.rotate([current,next,next],current,next));
  rejects(()=>ShadowAddressPolicy.rotate([current,next,{...current,address:'fixture-c'}],current,next));
  rejects(()=>ShadowAddressPolicy.rotate([current],current,next));
}
