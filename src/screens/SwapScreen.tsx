// src/screens/SwapScreen.tsx
// Swap MVP (docs/swap-plan.md) - ERC-20-to-ERC-20 only, same EVM chain
// (Ethereum mainnet), via Uniswap V3 SwapRouter02/QuoterV2. Deliberately
// does NOT support native ETH as tokenIn/tokenOut in this pass (that needs
// WETH wrap/unwrap handling, which is a separate, not-yet-designed piece -
// see docs/swap-plan.md's scope notes). Reuses the exact same security
// pipeline as SendScreen: TransactionSecurityGateService,
// ProtectBeforeSendService (Rotate Before Send), SigningAuthorizationService,
// TransactionSigningService, BroadcastAuthorizationService, BroadcastService.
// A swap is two separate on-chain transactions (approve, then swap), each
// going through its own full review -> confirm -> biometric-sign ->
// biometric-broadcast cycle - never auto-chained, so the user always sees
// and approves each step individually, and a reverted/pending approve can
// never silently lead into a swap attempt.
import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ron1nScreen from '../components/Ron1nScreen';
import Ron1nCard from '../components/Ron1nCard';
import Ron1nScreenHeader from '../components/Ron1nScreenHeader';
import Ron1nButton from '../components/Ron1nButton';
import Ron1nStatusBadge from '../components/Ron1nStatusBadge';
import { RON1N_ASSETS, type Ron1nAssetConfig } from '../config/assetCatalog';
import { getTokenMetadata } from '../config/tokenMetadata';
import { getSwapContracts, UNISWAP_V3_FEE_TIERS, DEFAULT_SLIPPAGE_BPS } from '../config/swapContracts';
import { AssetAmountService } from '../services/assets/AssetAmountService';
import { ProviderFactory } from '../services/providers/ProviderFactory';
import { EvmProvider } from '../services/providers/EvmProvider';
import { TransactionSecurityGateService } from '../services/transactions/TransactionSecurityGateService';
import { TransactionConstructionService } from '../services/transactions/TransactionConstructionService';
import { SigningAuthorizationService } from '../services/crypto/SigningAuthorizationService';
import { TransactionSigningService } from '../services/crypto/TransactionSigningService';
import { BroadcastAuthorizationService } from '../services/crypto/BroadcastAuthorizationService';
import { BroadcastService } from '../services/transactions/BroadcastService';
import { ProtectBeforeSendService } from '../services/security/ProtectBeforeSendService';
import { IdentityRegistryService } from '../services/identity/IdentityRegistryService';
import { ActivityService } from '../services/transactions/ActivityService';
import type { TransactionIntent } from '../services/transactions/TransactionIntent';
import type { SecurityPolicyResult } from '../services/SecurityPolicyEngine';
import type { SignedPayload } from '../services/crypto/types';
import { Ron1nColors, Ron1nGlass, Ron1nRadii } from '../theme/ron1nTheme';

// Swappable set: ETH-mainnet ERC-20 tokens with verified metadata
// (tokenMetadata.ts) and a verified router/quoter on their base chain
// (swapContracts.ts). Native ETH is deliberately excluded - see header note.
const SWAPPABLE_SYMBOLS = RON1N_ASSETS.filter((a) => {
  if (a.category !== 'Token' || !a.baseChainSymbol) return false;
  return Boolean(getTokenMetadata(a.symbol)) && Boolean(getSwapContracts(a.baseChainSymbol));
});

function normalizeAmount(value: string, symbol: string): string {
  let normalized = value.trim().replace(/[$,\s]/g, '').replace(/[A-Za-z]+$/g, '').trim();
  if (normalized.startsWith('.')) normalized = `0${normalized}`;
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(normalized)) {
    throw new Error(`Invalid ${symbol} amount: ${JSON.stringify(value)}`);
  }
  const [whole, fraction = ''] = normalized.split('.');
  const significant = `${whole}${fraction}`.replace(/^0+/, '');
  if (!significant || BigInt(significant) <= 0n) {
    throw new Error(`Invalid ${symbol} amount: ${JSON.stringify(value)}`);
  }
  return normalized;
}

type StepKind = 'APPROVE' | 'SWAP';

export default function SwapScreen() {
  const [tokenIn, setTokenIn] = useState<Ron1nAssetConfig>(SWAPPABLE_SYMBOLS[0]);
  const [tokenOut, setTokenOut] = useState<Ron1nAssetConfig>(SWAPPABLE_SYMBOLS[1]);
  const [amountIn, setAmountIn] = useState('');
  const [slippageBps, setSlippageBps] = useState(DEFAULT_SLIPPAGE_BPS);

  const [quoting, setQuoting] = useState(false);
  const [quotedAmountOut, setQuotedAmountOut] = useState<bigint | null>(null);
  const [feeTierUsed, setFeeTierUsed] = useState<number | null>(null);
  const [currentAllowance, setCurrentAllowance] = useState<bigint | null>(null);
  const [currentAddress, setCurrentAddress] = useState<string | null>(null);

  const [reviewStep, setReviewStep] = useState<StepKind | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [policyResult, setPolicyResult] = useState<SecurityPolicyResult | null>(null);
  const [intent, setIntent] = useState<TransactionIntent | null>(null);
  const [construction, setConstruction] = useState<Awaited<ReturnType<typeof TransactionConstructionService.prepare>> | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (tokenOut.symbol === tokenIn.symbol) {
      const alt = SWAPPABLE_SYMBOLS.find((a) => a.symbol !== tokenIn.symbol);
      if (alt) setTokenOut(alt);
    }
  }, [tokenIn]);

  const resolveAddress = async (): Promise<string> => {
    const active = await IdentityRegistryService.findActive('primary', 'EVM', 'SPEND');
    if (!active) throw new Error('No active EVM SPEND identity. Visit Wallet first.');
    return active.address;
  };

  const runQuote = async () => {
    try {
      const normalized = normalizeAmount(amountIn, tokenIn.symbol);
      const tokenInMeta = getTokenMetadata(tokenIn.symbol);
      const tokenOutMeta = getTokenMetadata(tokenOut.symbol);
      if (!tokenInMeta || !tokenOutMeta) throw new Error('Token metadata unresolved.');
      const contracts = getSwapContracts(tokenInMeta.network);
      if (!contracts) throw new Error('No verified swap contracts for this network.');

      const provider = ProviderFactory.getProvider(tokenIn.symbol);
      if (!(provider instanceof EvmProvider)) throw new Error('No EVM provider configured.');

      const address = await resolveAddress();
      setCurrentAddress(address);

      const amountInBaseUnits = AssetAmountService.decimalToBaseUnits(normalized, tokenInMeta.decimals);

      setQuoting(true);
      let lastError: unknown = null;
      for (const fee of UNISWAP_V3_FEE_TIERS) {
        try {
          const amountOut = await provider.quoteExactInputSingle({
            quoterAddress: contracts.quoter,
            tokenIn: tokenInMeta.tokenContract,
            tokenOut: tokenOutMeta.tokenContract,
            amountIn: amountInBaseUnits,
            fee,
          });
          setQuotedAmountOut(amountOut);
          setFeeTierUsed(fee);
          lastError = null;
          break;
        } catch (error) {
          lastError = error;
        }
      }

      if (lastError) {
        throw new Error('No liquid Uniswap V3 pool found for this pair at any standard fee tier.');
      }

      const allowance = await provider.getErc20Allowance(tokenInMeta.tokenContract, address, contracts.router);
      setCurrentAllowance(allowance);

      await ActivityService.addActivity(
        'SEND_REVIEW',
        'Swap Quote Fetched',
        `${normalized} ${tokenIn.symbol} -> ${tokenOut.symbol}, fee tier resolved on-chain.`
      );
    } catch (error) {
      console.error('Swap quote failed:', error);
      Alert.alert('Quote Failed', error instanceof Error ? error.message : String(error));
      setQuotedAmountOut(null);
    } finally {
      setQuoting(false);
    }
  };

  const amountOutMinimum = (): bigint | null => {
    if (quotedAmountOut === null) return null;
    const bps = BigInt(10000 - slippageBps);
    return (quotedAmountOut * bps) / 10000n;
  };

  const needsApprove = (): boolean => {
    if (currentAllowance === null) return true;
    try {
      const tokenInMeta = getTokenMetadata(tokenIn.symbol);
      if (!tokenInMeta) return true;
      const amountInBaseUnits = AssetAmountService.decimalToBaseUnits(normalizeAmount(amountIn, tokenIn.symbol), tokenInMeta.decimals);
      return currentAllowance < amountInBaseUnits;
    } catch {
      return true;
    }
  };

  const openReview = async (step: StepKind) => {
    try {
      if (!currentAddress) throw new Error('Resolve a quote first.');
      const tokenInMeta = getTokenMetadata(tokenIn.symbol);
      const tokenOutMeta = getTokenMetadata(tokenOut.symbol);
      const contracts = tokenInMeta ? getSwapContracts(tokenInMeta.network) : null;
      if (!tokenInMeta || !tokenOutMeta || !contracts) throw new Error('Token or contract metadata unresolved.');

      const normalized = normalizeAmount(amountIn, tokenIn.symbol);

      const gate = await TransactionSecurityGateService.evaluate({
        accountId: 'primary',
        assetSymbol: tokenIn.symbol,
        network: tokenInMeta.network,
        from: currentAddress,
        to: step === 'APPROVE' ? tokenInMeta.tokenContract : contracts.router,
        amount: normalized,
        amountUnit: 'TOKEN',
        sendMode: 'EXACT_SEND',
        securityProfile: 'STANDARD',
      });

      if (!gate.canProceedToReview) {
        Alert.alert('Blocked', gate.policy.reasonCodes.join(' • ') || 'This swap cannot proceed.');
        return;
      }

      let fullIntent: TransactionIntent = gate.intent;

      if (step === 'APPROVE') {
        fullIntent = { ...fullIntent, metadata: { swapAction: 'APPROVE', approveSpender: contracts.router } };
      } else {
        const minOut = amountOutMinimum();
        if (minOut === null || feeTierUsed === null) throw new Error('Quote is required before swapping.');
        fullIntent = {
          ...fullIntent,
          metadata: {
            swapAction: 'SWAP',
            tokenOut: tokenOutMeta.tokenContract,
            feeTier: String(feeTierUsed),
            amountOutMinimumBaseUnits: minOut.toString(),
          },
        };
      }

      const prepared = await TransactionConstructionService.prepare(fullIntent);

      setIntent(fullIntent);
      setConstruction(prepared);
      setPolicyResult(gate.policy);
      setReviewStep(step);
      setAcknowledged(false);
    } catch (error) {
      console.error('Swap review failed:', error);
      Alert.alert('Review Failed', error instanceof Error ? error.message : String(error));
    }
  };

  const confirmStep = async () => {
    if (!intent || !construction || !policyResult || !currentAddress) return;
    if (!acknowledged) {
      Alert.alert('Confirmation Required', 'Acknowledge the transaction details first.');
      return;
    }
    if (policyResult.decision === 'BLOCK') {
      Alert.alert('Security Policy Blocked', policyResult.reasonCodes.join(' • '));
      return;
    }

    const protection = await ProtectBeforeSendService.assess('primary', 'EVM', currentAddress);
    const rotationRequired =
      protection.status === 'REQUIRED' ||
      protection.status === 'UNREGISTERED' ||
      protection.status === 'BLOCKED' ||
      policyResult.requiresRotation ||
      policyResult.requiresMigration;

    if (rotationRequired) {
      Alert.alert('Rotate Address First', 'This address must be rotated before it can sign. Visit Security to rotate, then try again.');
      return;
    }

    const sourceIdentity = protection.sourceIdentity;
    if (!sourceIdentity || sourceIdentity.purpose !== 'SPEND') {
      Alert.alert('Outbound Blocked', 'An active SPEND identity is required before outbound authorization.');
      return;
    }

    setReviewStep(null);
    setAcknowledged(false);
    setBusy(true);

    try {
      const authorizationResult = await SigningAuthorizationService.authorize(intent, policyResult, construction.transactionDigest);

      if (!authorizationResult.authorized) {
        await ActivityService.addActivity('SEND_BLOCKED', 'Swap Signing Authorization Blocked', authorizationResult.reason);
        Alert.alert('Authorization Blocked', authorizationResult.reason);
        return;
      }

      const signed: SignedPayload = await TransactionSigningService.sign({
        intent,
        construction,
        authorization: authorizationResult.authorization,
        derivationRef: { index: sourceIdentity.index ?? 0 },
      });

      if (signed.chain !== 'EVM' || signed.kind !== 'RAW_TRANSACTION') {
        throw new Error('Unexpected EVM signing result.');
      }

      const broadcastAuthorizationResult = await BroadcastAuthorizationService.authorize(intent, signed);

      if (!broadcastAuthorizationResult.authorized) {
        await ActivityService.addActivity('SEND_BLOCKED', 'Swap Broadcast Authorization Blocked', broadcastAuthorizationResult.reason);
        Alert.alert('Broadcast Not Authorized', broadcastAuthorizationResult.reason);
        return;
      }

      const broadcastResult = await BroadcastService.broadcast(intent, signed, broadcastAuthorizationResult.authorization);
      const reconciliation = broadcastResult.reconciliation;
      const stepLabel = intent.metadata?.swapAction === 'APPROVE' ? 'Approve' : 'Swap';

      await ActivityService.addActivity(
        'SEND_REVIEW',
        `${stepLabel} Broadcast`,
        `${stepLabel} ${tokenIn.symbol}${stepLabel === 'Swap' ? ` -> ${tokenOut.symbol}` : ''}: ${broadcastResult.transactionHash}, status ${reconciliation.status}.`
      );

      Alert.alert(
        `${stepLabel} Submitted`,
        `TX: ${broadcastResult.transactionHash}\nStatus: ${reconciliation.status}\n\n${
          stepLabel === 'Approve'
            ? 'Wait for this to confirm (check Activity > SIGNED), then come back and tap Swap.'
            : 'Check Activity > SIGNED for confirmation status.'
        }`
      );

      setIntent(null);
      setConstruction(null);
      setQuotedAmountOut(null);
      setCurrentAllowance(null);
    } catch (error) {
      console.error('Swap execution failed:', error);
      Alert.alert('Execution Failed', error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const minOut = amountOutMinimum();
  const tokenOutMetaForDisplay = getTokenMetadata(tokenOut.symbol);

  return (
    <Ron1nScreen>
      <SafeAreaView style={styles.safe}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <Ron1nScreenHeader title="SWAP" subtitle="UNISWAP V3 · ETHEREUM MAINNET" accent="purple" />

          <Ron1nCard>
            <Text style={styles.label}>YOU PAY</Text>
            <View style={styles.pickerRow}>
              {SWAPPABLE_SYMBOLS.map((a) => (
                <TouchableOpacity
                  key={a.symbol}
                  onPress={() => { setTokenIn(a); setQuotedAmountOut(null); }}
                  style={[styles.pill, tokenIn.symbol === a.symbol && styles.pillActive]}
                >
                  <Text style={[styles.pillText, tokenIn.symbol === a.symbol && styles.pillTextActive]}>{a.symbol}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              value={amountIn}
              onChangeText={(v) => { setAmountIn(v); setQuotedAmountOut(null); }}
              placeholder={`0.00 ${tokenIn.symbol}`}
              placeholderTextColor={Ron1nColors.muted}
              keyboardType="decimal-pad"
              style={styles.input}
            />
          </Ron1nCard>

          <Ron1nCard>
            <Text style={styles.label}>YOU RECEIVE (estimated)</Text>
            <View style={styles.pickerRow}>
              {SWAPPABLE_SYMBOLS.filter((a) => a.symbol !== tokenIn.symbol).map((a) => (
                <TouchableOpacity
                  key={a.symbol}
                  onPress={() => { setTokenOut(a); setQuotedAmountOut(null); }}
                  style={[styles.pill, tokenOut.symbol === a.symbol && styles.pillActive]}
                >
                  <Text style={[styles.pillText, tokenOut.symbol === a.symbol && styles.pillTextActive]}>{a.symbol}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.quoteValue}>
              {quotedAmountOut !== null && tokenOutMetaForDisplay
                ? `${AssetAmountService.baseUnitsToDecimal(quotedAmountOut, tokenOutMetaForDisplay.decimals)} ${tokenOut.symbol}`
                : '—'}
            </Text>
            {minOut !== null && tokenOutMetaForDisplay ? (
              <Text style={styles.body}>
                Minimum received after {(slippageBps / 100).toFixed(2)}% slippage:{' '}
                {AssetAmountService.baseUnitsToDecimal(minOut, tokenOutMetaForDisplay.decimals)} {tokenOut.symbol}
              </Text>
            ) : null}
          </Ron1nCard>

          <Ron1nCard>
            <Text style={styles.label}>SLIPPAGE TOLERANCE</Text>
            <View style={styles.pickerRow}>
              {[10, 50, 100].map((bps) => (
                <TouchableOpacity
                  key={bps}
                  onPress={() => setSlippageBps(bps)}
                  style={[styles.pill, slippageBps === bps && styles.pillActive]}
                >
                  <Text style={[styles.pillText, slippageBps === bps && styles.pillTextActive]}>{(bps / 100).toFixed(2)}%</Text>
                </TouchableOpacity>
              ))}
            </View>
          </Ron1nCard>

          <Ron1nButton
            label={quoting ? 'FETCHING QUOTE…' : 'GET QUOTE'}
            variant="outline"
            busy={quoting}
            disabled={quoting || !amountIn.trim()}
            onPress={() => void runQuote()}
          />

          {quotedAmountOut !== null ? (
            <View style={styles.actionSpacer}>
              <Ron1nButton
                label={needsApprove() ? `APPROVE ${tokenIn.symbol}` : `SWAP`}
                variant="primary"
                disabled={busy}
                busy={busy}
                onPress={() => void openReview(needsApprove() ? 'APPROVE' : 'SWAP')}
              />
            </View>
          ) : null}

          <Ron1nCard>
            <Text style={styles.body}>
              Exact-amount approval only (never unlimited). Each step - approve,
              then swap - requires its own biometric authorization, same as a
              regular Send. Token-to-token swaps only; native ETH is not yet
              supported as an input or output.
            </Text>
          </Ron1nCard>
        </ScrollView>

        {reviewStep ? (
          <View style={styles.reviewOverlay}>
            <View style={styles.reviewSheet}>
              <Text style={styles.reviewTitle}>{reviewStep === 'APPROVE' ? 'APPROVE' : 'CONFIRM SWAP'}</Text>
              <Text style={styles.body}>
                {reviewStep === 'APPROVE'
                  ? `Allow Uniswap's router to spend ${amountIn} ${tokenIn.symbol} (exact amount only).`
                  : `Swap ${amountIn} ${tokenIn.symbol} for at least ${
                      minOut !== null && tokenOutMetaForDisplay
                        ? AssetAmountService.baseUnitsToDecimal(minOut, tokenOutMetaForDisplay.decimals)
                        : '—'
                    } ${tokenOut.symbol}.`}
              </Text>
              {policyResult ? (
                <Ron1nStatusBadge
                  tone={policyResult.decision === 'ALLOW' ? 'success' : policyResult.decision === 'BLOCK' ? 'danger' : 'warning'}
                  label={policyResult.decision}
                />
              ) : null}
              <TouchableOpacity onPress={() => setAcknowledged(!acknowledged)} style={styles.ackRow}>
                <Text style={styles.checkText}>
                  {acknowledged ? '✓ ' : ''}I understand this is an on-chain transaction and network fees apply.
                </Text>
              </TouchableOpacity>
              <Ron1nButton
                label="BIOMETRIC CONFIRM"
                variant="primary"
                icon="finger-print-outline"
                disabled={!acknowledged || policyResult?.decision === 'BLOCK'}
                onPress={() => void confirmStep()}
              />
              <View style={styles.cancelButtonWrap}>
                <Ron1nButton label="CANCEL" variant="outline" onPress={() => setReviewStep(null)} />
              </View>
            </View>
          </View>
        ) : null}
      </SafeAreaView>
    </Ron1nScreen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingBottom: 140 },
  label: { color: Ron1nColors.gray, fontSize: 9, fontWeight: '900', letterSpacing: 1.5, marginBottom: 8 },
  body: { color: Ron1nColors.gray, fontSize: 11, lineHeight: 16, marginTop: 6 },
  pickerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Ron1nRadii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Ron1nGlass.borderSky,
    backgroundColor: Ron1nColors.sapphireSurface,
  },
  pillActive: {
    backgroundColor: `${Ron1nColors.neonPurple}29`,
    borderColor: `${Ron1nColors.neonPurple}99`,
  },
  pillText: { color: Ron1nColors.gray, fontSize: 11, fontWeight: '800' },
  pillTextActive: { color: Ron1nColors.white },
  input: {
    color: Ron1nColors.white,
    fontSize: 20,
    fontWeight: '800',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Ron1nGlass.borderSky,
    borderRadius: Ron1nRadii.input,
    padding: 12,
    backgroundColor: Ron1nColors.sapphireSurface,
  },
  quoteValue: { color: Ron1nColors.neonGreen, fontSize: 22, fontWeight: '900' },
  actionSpacer: { marginBottom: 12 },
  reviewOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    top: 0,
    backgroundColor: 'rgba(3,8,22,0.8)',
    justifyContent: 'flex-end',
  },
  reviewSheet: {
    backgroundColor: Ron1nColors.sapphireModal,
    borderTopLeftRadius: Ron1nRadii.modal,
    borderTopRightRadius: Ron1nRadii.modal,
    padding: 20,
    gap: 10,
  },
  reviewTitle: { color: Ron1nColors.white, fontSize: 16, fontWeight: '900' },
  ackRow: { marginVertical: 10 },
  checkText: { color: Ron1nColors.gray, fontSize: 11 },
  cancelButtonWrap: { marginTop: 8 },
});
