/** Pure policy; does not derive keys, persist addresses or move funds. */
export type ShadowAddressState = 'RESERVED' | 'ACTIVE' | 'RETIRED';
export type ShadowAddress = Readonly<{
  accountId: string;
  network: string;
  address: string;
  derivationIndex: number;
  state: ShadowAddressState;
}>;
export class ShadowAddressPolicy {
  static rotate(records: readonly ShadowAddress[], current: ShadowAddress, next: ShadowAddress): ShadowAddress[] {
    if (!current.accountId || !current.network || !current.address || !next.address ||
        current.accountId !== next.accountId || current.network !== next.network ||
        current.state !== 'ACTIVE' || next.state !== 'RESERVED' ||
        !Number.isSafeInteger(next.derivationIndex) || next.derivationIndex < 0 ||
        next.derivationIndex <= current.derivationIndex ||
        current.address === next.address) throw new Error('Invalid rotation');
    const scoped = records.filter(r => r.accountId === current.accountId && r.network === current.network);
    const matches = (a: ShadowAddress, b: ShadowAddress) =>
      a.accountId === b.accountId && a.network === b.network &&
      a.address === b.address && a.derivationIndex === b.derivationIndex && a.state === b.state;
    if (scoped.filter(r => r.state === 'ACTIVE').length !== 1 ||
        scoped.filter(r => matches(r,current)).length !== 1 ||
        scoped.filter(r => matches(r,next)).length !== 1 ||
        scoped.filter(r => r.address === next.address || r.derivationIndex === next.derivationIndex).length !== 1)
      throw new Error('Inconsistent address registry');
    return records.map(r => matches(r,current) ? {...r,state:'RETIRED'} :
      matches(r,next) ? {...r,state:'ACTIVE'} : r);
  }
  static monitored(records: readonly ShadowAddress[]): readonly ShadowAddress[] {
    return records.filter(r => r.state === 'ACTIVE' || r.state === 'RETIRED');
  }
}
