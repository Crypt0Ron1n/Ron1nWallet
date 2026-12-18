import { OfflineFundingValidationService as Funding } from './OfflineFundingValidationService';

export function runFundingTests() {
  const native = {assetBalance: 100n, feeBalance: 100n, amount: 80n, fee: 10n,
    assetReserve: 10n, feeReserve: 10n, sameFeeAsset: true};
  const token = {...native, sameFeeAsset: false, feeBalance: 20n};
  const checks = [
    ['native exact maximum', Funding.evaluate(native).maxSend === 80n && Funding.evaluate(native).funded],
    ['native overspend', !Funding.evaluate({...native, amount: 81n}).funded],
    ['native insufficient fee', Funding.evaluate({...native, fee: 91n}).maxSend === 0n],
    ['token exact gas funding', Funding.evaluate(token).funded && Funding.evaluate(token).maxSend === 90n],
    ['token insufficient gas', !Funding.evaluate({...token, feeBalance: 19n}).funded],
    ['zero transfer', !Funding.evaluate({...native, amount: 0n}).funded],
    ['reserve exceeds balance', Funding.evaluate({...native, assetReserve: 101n, feeReserve: 101n}).maxSend === 0n],
    ['large integer precision', Funding.evaluate({...native, assetBalance: 900719925474099300n, feeBalance: 900719925474099300n}).maxSend === 900719925474099280n],
  ] as const;
  for (const [name, passed] of checks) if (!passed) throw new Error('Funding regression: ' + name);
  for (const input of [{...native, fee: -1n}, {...native, feeBalance: 99n}]) {
    let rejected = false;
    try { Funding.evaluate(input); } catch { rejected = true; }
    if (!rejected) throw new Error('Invalid funding input accepted');
  }
  return checks.length + 2;
}
