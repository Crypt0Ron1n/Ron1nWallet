import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';

import ManualSyncConsentModal from '../components/ManualSyncConsentModal';
import { PrivacyModeService } from '../services/PrivacyModeService';
import { PortfolioCacheService } from '../services/PortfolioCacheService';
import { PriceService } from '../services/PriceService';
import ReceiveModal, { type AssetInfo } from '../components/ReceiveModal';
import KeyRotationModal from '../components/KeyRotationModal';
import Ron1nAssetCard from '../components/Ron1nAssetCard';
import Ron1nAnimatedBalance from '../components/Ron1nAnimatedBalance';
import Ron1nButton from '../components/Ron1nButton';
import Ron1nCard from '../components/Ron1nCard';
import Ron1nScreen from '../components/Ron1nScreen';
import Ron1nEmptyState from '../components/Ron1nEmptyState';
import Ron1nStatusBadge from '../components/Ron1nStatusBadge';
import { ProtectBeforeSendService } from '../services/security/ProtectBeforeSendService';
import { IdentityRegistryService } from '../services/identity/IdentityRegistryService';
import { getAssetConfig } from '../config/assetCatalog';
import { getAssetVisual } from '../config/assetVisuals';
import {
  BalanceService,
  type BalanceSyncResult,
} from '../services/balances/BalanceService';
import { Ron1nBalance } from '../services/balances/types';
import {
  TransactionService,
  type TransactionSyncResult,
} from '../services/transactions/TransactionService';
import { ChainActivityCacheService } from '../services/transactions/ChainActivityCacheService';
import { Ron1nTransaction } from '../services/transactions/types';
import { ActivityService } from '../services/transactions/ActivityService';
import { VaultService } from '../services/VaultService';
import { WalletService, EVM_FAMILY_SYMBOLS } from '../services/WalletService';
import { ReceiveIdentityService } from '../services/identity/ReceiveIdentityService';
import type { SupportedChain } from '../services/crypto/types';
import { Ron1nColors, Ron1nGradients, Ron1nMonospace, Ron1nRadii, Ron1nSpacing, Ron1nTypography, ron1nLift } from '../theme/ron1nTheme';

type WalletAsset = {
  symbol: string;
  name: string;
  address: string;
};

type SyncIssue = {
  symbol: string;
  type: 'BALANCE' | 'HISTORY';
  message: string;
};

function shortAddress(address: string) {
  if (address.length <= 18) return address;
  return `${address.slice(0, 8)}…${address.slice(-6)}`;
}

export default function WalletScreen() {
  const navigation = useNavigation<any>();

  const [privacyMode, setPrivacyMode] = useState(true);
  const [syncConsentVisible, setSyncConsentVisible] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [assets, setAssets] = useState<WalletAsset[]>([]);
  const [balances, setBalances] = useState<Record<string, Ron1nBalance>>({});
  const [history, setHistory] = useState<Record<string, Ron1nTransaction[]>>({});
  const [selectedAsset, setSelectedAsset] = useState<AssetInfo | null>(null);
  const [receiveModalVisible, setReceiveModalVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncIssues, setSyncIssues] = useState<SyncIssue[]>([]);
  const [rotationNeeded, setRotationNeeded] = useState(false);
  const [rotationTarget, setRotationTarget] = useState<{ symbol: string; address: string } | null>(
    null
  );
  const [totalBalanceUsd, setTotalBalanceUsd] = useState<number | null>(null);
  const [unpricedAssetCount, setUnpricedAssetCount] = useState(0);
  const [portfolioCachedAt, setPortfolioCachedAt] = useState<string | null>(null);

  const autoSyncedRef = useRef(false);
  const lastSyncAtRef = useRef(0);
  const AUTO_SYNC_MIN_INTERVAL_MS = 60_000;
  const STALE_AFTER_MS = 5 * 60_000;

  // Drives the relative "Synced 3m ago" label without triggering any
  // network activity - purely a local clock tick, never a sync trigger.
  const [clockTick, setClockTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setClockTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const syncFreshness = useMemo<'hidden' | 'never' | 'live' | 'stale' | 'partial' | 'cached'>(() => {
    void clockTick;
    if (privacyMode) return 'hidden';
    if (!lastSyncedAt) return portfolioCachedAt ? 'cached' : 'never';
    if (syncIssues.length > 0) return 'partial';
    const age = Date.now() - new Date(lastSyncedAt).getTime();
    return age > STALE_AFTER_MS ? 'stale' : 'live';
  }, [privacyMode, lastSyncedAt, syncIssues, clockTick, STALE_AFTER_MS, portfolioCachedAt]);

  const syncFreshnessLabel = useMemo(() => {
    if (isSyncing) return 'Syncing';
    switch (syncFreshness) {
      case 'hidden':
        return 'Sync';
      case 'never':
        return 'Sync';
      case 'live':
        return 'Live';
      case 'stale': {
        const minutes = Math.round((Date.now() - new Date(lastSyncedAt!).getTime()) / 60_000);
        return `Synced ${minutes}m ago`;
      }
      case 'partial':
        return 'Partial sync';
      case 'cached':
        return 'Offline — cached';
      default:
        return 'Sync';
    }
  }, [isSyncing, syncFreshness, lastSyncedAt]);

  useEffect(() => {
    void (async () => {
      const enabled = await PrivacyModeService.isEnabled();
      setPrivacyMode(enabled);

      if (!enabled) {
        const cached = await PortfolioCacheService.load();
        if (cached) {
          setBalances(cached.balances);
          setPortfolioCachedAt(cached.cachedAt);
        }
      }

      await loadWalletAssets();
    })();
  }, []);

  // Auto-refresh whenever Privacy Mode is off, like any other wallet app -
  // no manual button or per-sync prompt required once the user has opted
  // into public-chain sync via the Privacy Mode toggle itself.
  useEffect(() => {
    if (!privacyMode && assets.length > 0 && !autoSyncedRef.current) {
      autoSyncedRef.current = true;
      void performSync({ silent: true });
    }

    if (privacyMode) {
      autoSyncedRef.current = false;
    }
  }, [privacyMode, assets.length]);

  // Refresh again whenever the user returns to this tab, same as a normal
  // wallet re-checking balances when you open it. Also re-read Privacy Mode
  // in case it was changed from the Settings screen while this tab stayed
  // mounted in the background.
  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const enabled = await PrivacyModeService.isEnabled();
        setPrivacyMode(enabled);

        if (!enabled && assets.length > 0) {
          void performSync({ silent: true });
        }
      })();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [assets.length])
  );

  // Recompute the portfolio total whenever synced balances change.
  useEffect(() => {
    const symbolsWithBalance = Object.keys(balances);

    if (symbolsWithBalance.length === 0) {
      setTotalBalanceUsd(null);
      setUnpricedAssetCount(0);
      return;
    }

    void (async () => {
      const prices = await PriceService.getUsdPrices(symbolsWithBalance);
      let total = 0;
      let unpriced = 0;

      for (const symbol of symbolsWithBalance) {
        const balance = balances[symbol];
        const confirmed = Number(balance?.confirmed);
        const price = prices[symbol.toUpperCase()];

        if (!Number.isFinite(confirmed) || confirmed <= 0) {
          continue;
        }

        if (typeof price === 'number') {
          total += confirmed * price;
        } else {
          unpriced += 1;
        }
      }

      setTotalBalanceUsd(total);
      setUnpricedAssetCount(unpriced);

      // Only persist a cache snapshot once a real sync has populated these
      // balances this session - otherwise a cache-seeded initial render
      // would just rewrite the same snapshot it was loaded from.
      if (lastSyncedAt) {
        setPortfolioCachedAt(null);
        await PortfolioCacheService.save(balances, prices);
      }
    })();
  }, [balances, lastSyncedAt]);

  const loadWalletAssets = async () => {
    try {
      setLoading(true);

      const hasVault = await VaultService.hasVault();

      if (!hasVault) {
        setAssets([]);
        return;
      }

      const [ethDefault, btc, ltc, sol, xrp, xlm, algo] = await Promise.all([
        WalletService.getEthereumWallet(),
        WalletService.getBitcoinWallet(),
        WalletService.getLitecoinWallet(),
        WalletService.getSolanaWallet(),
        WalletService.getXrpWallet(),
        WalletService.getStellarWallet(),
        WalletService.getAlgorandWallet(),
      ]);

      // ETH (and every EVM network sharing its address) can be rotated -
      // use whichever address is currently the active SPEND identity so a
      // rotated wallet doesn't keep showing balances/addresses for the
      // retired original address.
      const activeSpendIdentity = await IdentityRegistryService.findActive(
        'primary',
        'EVM',
        'SPEND'
      );
      const ethAddress = activeSpendIdentity?.address ?? ethDefault.address;

      const nativeAssets: WalletAsset[] = [
        { symbol: 'BTC', name: 'Bitcoin', address: btc.address },
        { symbol: 'LTC', name: 'Litecoin', address: ltc.address },
        { symbol: 'ETH', name: 'Ethereum', address: ethAddress },
        { symbol: 'SOL', name: 'Solana', address: sol.address },
        { symbol: 'XRP', name: 'XRP Ledger', address: xrp.address },
        { symbol: 'XLM', name: 'Stellar', address: xlm.address },
        { symbol: 'ALGO', name: 'Algorand', address: algo.address },
      ];

      // Keep every EVM/network symbol already defined by WalletService.
      // The UI resolves its logo/accent through assetVisuals rather than
      // replacing the project's existing crypto symbols.
      const evmAssets: WalletAsset[] = WalletService.getEvmNetworks(ethAddress)
        .filter((network) => network.symbol !== 'ETH')
        .map((network) => ({
          symbol: network.symbol,
          name: network.name,
          address: network.address,
        }));

      setAssets([...nativeAssets, ...evmAssets]);
      await checkEthRotationStatus();

      await ActivityService.addActivity(
        'RESTORE',
        'Wallet Assets Loaded',
        'Wallet assets restored from local vault'
      );
    } catch (error) {
      console.error('Failed to load wallet assets:', error);
      Alert.alert('Wallet Error', 'Unable to load wallet assets.');
    } finally {
      setLoading(false);
    }
  };

  const checkEthRotationStatus = async () => {
    try {
      const activeSpendIdentity = await IdentityRegistryService.findActive(
        'primary',
        'EVM',
        'SPEND'
      );

      const currentAddress = activeSpendIdentity
        ? activeSpendIdentity.address
        : (await WalletService.getEthereumWallet(0)).address;

      const protection = await ProtectBeforeSendService.assess('primary', 'EVM', currentAddress);
      const needsRotation =
        protection.status === 'REQUIRED' ||
        protection.status === 'UNREGISTERED' ||
        protection.status === 'BLOCKED';

      setRotationNeeded(needsRotation);
    } catch (error) {
      console.error('Failed to check ETH rotation status:', error);
      setRotationNeeded(false);
    }
  };

  const togglePrivacyMode = () => {
    void Haptics.selectionAsync().catch(() => {});

    if (privacyMode) {
      // Turning privacy mode OFF means the wallet will start auto-syncing
      // public-chain data. That's the one moment that deserves a heads-up.
      setSyncConsentVisible(true);
      return;
    }

    // Turning privacy mode back ON is always safe to do immediately.
    setPrivacyMode(true);
    void PrivacyModeService.setEnabled(true);
  };

  const confirmDisablePrivacyMode = () => {
    setSyncConsentVisible(false);
    setPrivacyMode(false);
    void PrivacyModeService.setEnabled(false);
  };

  const requestManualSync = () => {
    if (privacyMode) {
      Alert.alert(
        'Privacy Mode Active',
        'Disable Privacy Mode to sync public-chain balances and activity.'
      );
      return;
    }

    if (assets.length === 0) {
      Alert.alert('No Assets', 'Create or restore a vault before syncing.');
      return;
    }

    void Haptics.selectionAsync().catch(() => {});
    void performSync({ silent: false });
  };

  const performSync = async ({ silent }: { silent: boolean }) => {
    if (privacyMode || assets.length === 0 || isSyncing) {
      return;
    }

    // Silent (automatic) syncs are throttled so switching tabs quickly
    // doesn't hammer the free public block explorers. A manual SYNC button
    // press always bypasses this - that's an explicit user request.
    if (silent && Date.now() - lastSyncAtRef.current < AUTO_SYNC_MIN_INTERVAL_MS) {
      return;
    }

    lastSyncAtRef.current = Date.now();

    try {
      setIsSyncing(true);
      setSyncIssues([]);

      const requests = assets.map((asset) => ({
        symbol: asset.symbol,
        address: asset.address,
      }));

      const balanceResults =
        await BalanceService.getBalancesDetailed(requests);
      const historyResults =
        await TransactionService.getTransactionHistoryDetailed(requests);

      const nextBalances: Record<string, Ron1nBalance> = {};
      const nextHistory: Record<string, Ron1nTransaction[]> = {};
      const nextIssues: SyncIssue[] = [];
      const chainCacheRecords: Record<string, any> = {};

      Object.entries(balanceResults).forEach(
        ([symbol, result]: [string, BalanceSyncResult]) => {
          if (result.status === 'OK' && result.balance) {
            nextBalances[symbol] = result.balance;
          } else {
            nextIssues.push({
              symbol,
              type: 'BALANCE',
              message: result.error || 'Balance sync failed',
            });
          }
        }
      );

      Object.entries(historyResults).forEach(
        ([symbol, result]: [string, TransactionSyncResult]) => {
          if (result.status === 'OK') {
            nextHistory[symbol] = result.transactions;
            chainCacheRecords[symbol] = {
              symbol,
              transactions: result.transactions,
              syncedAt: new Date().toISOString(),
              status: 'OK',
            };
          } else {
            nextIssues.push({
              symbol,
              type: 'HISTORY',
              message: result.error || 'History sync failed',
            });
            chainCacheRecords[symbol] = {
              symbol,
              transactions: [],
              syncedAt: new Date().toISOString(),
              status: 'FAILED',
              error: result.error || 'History sync failed',
            };
          }
        }
      );

      setBalances(nextBalances);
      setHistory(nextHistory);
      setSyncIssues(nextIssues);
      setLastSyncedAt(new Date().toISOString());
      await ChainActivityCacheService.mergeCache(chainCacheRecords);

      const failedSymbols = new Set(nextIssues.map((issue) => issue.symbol));
      const failedCount = failedSymbols.size;
      const okCount = requests.length - failedCount;

      await ActivityService.addActivity(
        failedCount > 0 ? 'SECURITY' : 'SYNC',
        failedCount > 0 ? 'Sync Partially Completed' : 'Sync Complete',
        failedCount > 0
          ? `${okCount} assets synced. ${failedCount} assets had provider issues.`
          : 'Public-chain balance and activity sync completed'
      );

      if (!silent) {
        if (failedCount > 0) {
          Alert.alert(
            'Partial Sync Complete',
            `${okCount} assets synced. ${failedCount} assets had provider issues.`
          );
        } else {
          Alert.alert('Sync Complete', 'Balances and chain activity were refreshed.');
        }
      }
    } catch (error) {
      console.error('Sync failed:', error);

      await ActivityService.addActivity(
        'SECURITY',
        'Sync Failed',
        'Unexpected sync failure during public-chain refresh'
      );

      if (!silent) {
        Alert.alert('Sync Error', 'Failed to sync balances or chain activity.');
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const openReceive = async (asset: WalletAsset) => {
    try {
      const symbol = asset.symbol.toUpperCase();
      const chain: SupportedChain =
        symbol === 'BTC'
          ? 'BITCOIN'
          : symbol === 'LTC'
            ? 'LITECOIN'
            : symbol === 'SOL'
              ? 'SOLANA'
              : symbol === 'XRP'
                ? 'XRP'
                : symbol === 'XLM'
                  ? 'STELLAR'
                  : symbol === 'ALGO'
                    ? 'ALGORAND'
                    : 'EVM';

      // EVM addresses can be rotated (sweep + retire), which activates a new
      // SPEND identity instead of an INGRESS one. Check for that first so a
      // rotated wallet doesn't keep showing the retired original address.
      const activeSpendIdentity =
        chain === 'EVM'
          ? await IdentityRegistryService.findActive('primary', 'EVM', 'SPEND')
          : null;

      let receiveAddress: string;
      let receiveIdentityId: string | undefined;

      if (activeSpendIdentity) {
        receiveAddress = activeSpendIdentity.address;
        receiveIdentityId = activeSpendIdentity.identityId;
      } else {
        const ingress = await ReceiveIdentityService.getOrCreateIngressIdentity(
          'primary',
          chain,
          0
        );
        receiveAddress = ingress.address.address;
        receiveIdentityId = ingress.identity.identityId;
      }

      await ActivityService.addActivity(
        'RECEIVE_VIEW',
        `Viewed ${asset.symbol} Receive`,
        'Ingress receive identity opened'
      );

      setSelectedAsset({
        symbol: asset.symbol,
        name: asset.name,
        address: receiveAddress,
        identityId: receiveIdentityId,
      });

      setReceiveModalVisible(true);
    } catch (error) {
      console.error('Failed to prepare receive identity:', error);
      Alert.alert(
        'Receive Unavailable',
        'Unable to prepare the receive identity. No funds were moved.'
      );
    }
  };

  const openRotation = async (asset: WalletAsset) => {
    const symbol = asset.symbol.toUpperCase();

    if (!(EVM_FAMILY_SYMBOLS as readonly string[]).includes(symbol)) {
      setRotationTarget({ symbol: asset.symbol, address: asset.address });
      return;
    }

    // Every EVM-family symbol (ETH/AVAX/CRO/BERA/BASE/POL/ARB) shares one
    // address/identity, so rotating any of them is the same real sweep +
    // retire operation - always route through the ETH-labeled flow rather
    // than dead-ending non-ETH symbols with a "coming soon" message.
    const activeSpendIdentity = await IdentityRegistryService.findActive(
      'primary',
      'EVM',
      'SPEND'
    );

    const currentAddress = activeSpendIdentity
      ? activeSpendIdentity.address
      : (await WalletService.getEthereumWallet(0)).address;

    setRotationTarget({ symbol: asset.symbol, address: currentAddress });
  };

  const copyPrimaryAddress = async () => {
    if (!assets[0]) return;
    await Clipboard.setStringAsync(assets[0].address);
  };

  const renderSyncStatus = () => {
    if (!lastSyncedAt && syncIssues.length === 0) return null;

    return (
      <Ron1nCard>
        <Text style={styles.label}>SYNC STATUS</Text>

        {lastSyncedAt ? (
          <Text style={styles.statusBody}>
            Last synced: {new Date(lastSyncedAt).toLocaleString()}
          </Text>
        ) : null}

        {syncIssues.length === 0 ? (
          <View style={styles.syncGoodRow}>
            <Ron1nStatusBadge
              tone={syncFreshness === 'stale' ? 'warning' : 'success'}
              label={syncFreshness === 'stale' ? 'STALE — TAP SYNC TO REFRESH' : 'ALL PROVIDERS OK'}
            />
          </View>
        ) : (
          <View style={styles.issueList}>
            {syncIssues.slice(0, 6).map((issue, index) => (
              <View key={`${issue.symbol}-${issue.type}-${index}`} style={styles.issueRow}>
                <View style={styles.issueHeader}>
                  <Text style={styles.issueSymbol}>{issue.symbol}</Text>
                  <Ron1nStatusBadge tone="danger" label={issue.type} />
                </View>
                <Text style={styles.issueText}>{issue.message}</Text>
              </View>
            ))}

            <View style={styles.retrySyncButton}>
              <Ron1nButton
                label={isSyncing ? 'RETRYING…' : 'RETRY SYNC'}
                variant="outline"
                fullWidth={false}
                busy={isSyncing}
                onPress={requestManualSync}
                accessibilityHint="Retries syncing the assets that failed above"
              />
            </View>
          </View>
        )}
      </Ron1nCard>
    );
  };

  if (loading) {
    return (
      <Ron1nScreen>
        <View style={styles.loading}>
          <Image
            source={require('../../assets/ron1n.png')}
            style={styles.loadingLogo}
          />
          <ActivityIndicator size="small" color={Ron1nColors.white} />
          <Text style={styles.loadingText}>Opening Shogun Wallet</Text>
        </View>
      </Ron1nScreen>
    );
  }

  const actions: Array<{
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    onPress: () => void;
    primary?: boolean;
    disabled?: boolean;
  }> = [
    { icon: 'arrow-up-circle-outline', label: 'Send', onPress: () => navigation.navigate('Send'), primary: true },
    { icon: 'qr-code-outline', label: 'Receive', onPress: () => assets[0] && void openReceive(assets[0]), disabled: assets.length === 0 },
    { icon: 'swap-horizontal-outline', label: 'Swap', onPress: () => navigation.navigate('Swap') },
    { icon: 'shield-checkmark-outline', label: 'Security', onPress: () => navigation.navigate('Security') },
  ];

  return (
    <Ron1nScreen>
      <StatusBar barStyle="light-content" />

          <View style={styles.topRow}>
            <View style={styles.brandRow}>
              <Image source={require('../../assets/rs-gold.png')} style={styles.logo} />
              <View>
                <Text style={styles.brandTitle}>Shogun Wallet</Text>
                <Text style={styles.brandSubtitle}>RON1N</Text>
              </View>
            </View>

            <View style={styles.topActions}>
              <TouchableOpacity
                onPress={() => void loadWalletAssets()}
                accessibilityRole="button"
                accessibilityLabel="Refresh wallet"
                style={styles.iconButton}
                activeOpacity={0.75}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <Ionicons name="refresh-outline" size={18} color={Ron1nColors.white} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => navigation.navigate('Settings')}
                accessibilityRole="button"
                accessibilityLabel="Open settings"
                style={styles.iconButton}
                activeOpacity={0.75}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <Ionicons name="settings-outline" size={18} color={Ron1nColors.white} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <Text style={styles.heroKicker}>Portfolio</Text>

              <TouchableOpacity
                onPress={togglePrivacyMode}
                style={styles.privacyToggle}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Toggle balance privacy"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons
                  name={privacyMode ? 'eye-off-outline' : 'eye-outline'}
                  size={17}
                  color={Ron1nColors.muted}
                />
              </TouchableOpacity>
            </View>

            {privacyMode ? (
              <Text style={styles.heroBalance}>• • • • • •</Text>
            ) : (
              <Ron1nAnimatedBalance
                value={totalBalanceUsd}
                formatter={(v) =>
                  `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                }
                style={styles.heroBalance}
              />
            )}

            <Text style={styles.heroCaption} numberOfLines={1}>
              {privacyMode
                ? 'Balances hidden while Privacy Mode is on'
                : totalBalanceUsd === null
                  ? 'Syncing your balances…'
                  : syncFreshness === 'cached'
                    ? `${assets.length} assets · showing cached balances, tap Sync to refresh`
                    : syncFreshness === 'partial'
                      ? `${assets.length} assets · last good sync, some providers unreachable`
                      : syncFreshness === 'stale'
                        ? `${assets.length} assets · ${syncFreshnessLabel.toLowerCase()}`
                        : unpricedAssetCount > 0
                          ? `${assets.length} assets · ${unpricedAssetCount} not priced yet`
                          : `${assets.length} assets · held locally, self-custody`}
            </Text>

            {assets[0] ? (
              <TouchableOpacity
                onPress={() => void copyPrimaryAddress()}
                style={styles.addressRow}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={`Copy ${assets[0].symbol} address`}
              >
                <Text style={styles.addressText}>{shortAddress(assets[0].address)}</Text>
                <Ionicons name="copy-outline" size={12} color={Ron1nColors.muted} />
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.actionRow}>
            {actions.map((action) => (
              <TouchableOpacity
                key={action.label}
                style={styles.actionItem}
                onPress={action.onPress}
                disabled={action.disabled}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={action.label}
              >
                {action.primary ? (
                  <LinearGradient
                    colors={Ron1nGradients.primaryButton}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.actionIconBadge}
                  >
                    <Ionicons name={action.icon} size={21} color={Ron1nColors.white} />
                  </LinearGradient>
                ) : (
                  <View
                    style={[
                      styles.actionIconBadge,
                      styles.actionIconBadgeFlat,
                      action.disabled && styles.actionIconBadgeDisabled,
                    ]}
                  >
                    <Ionicons
                      name={action.icon}
                      size={21}
                      color={action.disabled ? Ron1nColors.disabled : Ron1nColors.white}
                    />
                  </View>
                )}
                <Text style={[styles.actionLabel, action.disabled && styles.actionLabelDisabled]}>
                  {action.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Your crypto</Text>

            <TouchableOpacity
              onPress={requestManualSync}
              disabled={privacyMode || isSyncing || assets.length === 0}
              style={styles.syncLink}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={`Sync status: ${syncFreshnessLabel}`}
              accessibilityHint="Syncs balances and activity from the public blockchain"
            >
              <View
                style={[
                  styles.syncDot,
                  syncFreshness === 'live' && styles.syncDotLive,
                  (syncFreshness === 'partial' || syncFreshness === 'stale' || syncFreshness === 'cached') &&
                    styles.syncDotStale,
                ]}
              />
              <Text
                style={[
                  styles.syncLinkText,
                  (privacyMode || isSyncing || assets.length === 0) && styles.syncLinkTextDisabled,
                ]}
              >
                {syncFreshnessLabel}
              </Text>
            </TouchableOpacity>
          </View>

          {assets.length === 0 ? (
            <Ron1nCard>
              <Ron1nEmptyState
                icon="wallet-outline"
                title="No wallet yet"
                message="Set up or restore your Shogun wallet to see your balances and addresses here."
              />
            </Ron1nCard>
          ) : (
            <View style={styles.assetList}>
              {assets.map((item) => {
                // The existing visual registry controls the symbol logo/accent.
                // This keeps user-added crypto symbols intact.
                const visual = getAssetVisual(item.symbol);
                const config = getAssetConfig(item.symbol);
                const balance = balances[item.symbol];
                const transactions = history[item.symbol];

                return (
                  <Ron1nAssetCard
                    key={item.symbol}
                    symbol={item.symbol}
                    name={item.name}
                    address={item.address}
                    accent={visual.accent}
                    balance={balance?.confirmed}
                    balanceStatus={balance?.status}
                    transactionCount={transactions?.length}
                    securityLabel={config?.securityLabel}
                    onPress={() => void openReceive(item)}
                    onRotatePress={() => void openRotation(item)}
                    needsRotation={
                      (EVM_FAMILY_SYMBOLS as readonly string[]).includes(item.symbol.toUpperCase()) &&
                      rotationNeeded
                    }
                    isLoading={isSyncing}
                  />
                );
              })}
            </View>
          )}

          {renderSyncStatus()}

          <View style={styles.footerNote}>
            <Ionicons name="lock-closed-outline" size={14} color={Ron1nColors.muted} />
            <Text style={styles.footerNoteText}>
              Receiving is instant. Sending is reviewed, approved with biometrics, and
              confirmed on-chain before anything leaves your wallet.
            </Text>
          </View>

        <ManualSyncConsentModal
          visible={syncConsentVisible}
          onCancel={() => setSyncConsentVisible(false)}
          onConfirm={confirmDisablePrivacyMode}
        />

        <ReceiveModal
          visible={receiveModalVisible}
          onClose={() => setReceiveModalVisible(false)}
          asset={selectedAsset}
          onRotatePress={() => {
            if (selectedAsset) {
              setRotationTarget({ symbol: selectedAsset.symbol, address: selectedAsset.address });
            }
          }}
        />

        <KeyRotationModal
          visible={rotationTarget !== null}
          symbol={rotationTarget?.symbol ?? 'ETH'}
          currentAddress={rotationTarget?.address || 'Address unavailable'}
          onClose={() => {
            setRotationTarget(null);
            void checkEthRotationStatus();
          }}
          onSelectFreshKey={() => {
            setRotationTarget(null);
            void checkEthRotationStatus();
          }}
        />
    </Ron1nScreen>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingLogo: {
    width: 64,
    height: 64,
    borderRadius: 18,
    resizeMode: 'contain',
    marginBottom: 16,
  },
  loadingText: {
    color: Ron1nColors.muted,
    marginTop: 14,
    ...Ron1nTypography.bodySecondary,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Ron1nSpacing.xl,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Ron1nSpacing.md,
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 11,
    resizeMode: 'contain',
  },
  brandTitle: {
    color: Ron1nColors.white,
    ...Ron1nTypography.cardTitle,
  },
  brandSubtitle: {
    color: Ron1nColors.muted,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.4,
    marginTop: 1,
  },
  topActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  heroCard: {
    borderRadius: Ron1nRadii.hero,
    padding: Ron1nSpacing.xl,
    marginBottom: Ron1nSpacing.xl,
    backgroundColor: Ron1nColors.sapphireSurfaceLight,
    ...ron1nLift('md'),
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroKicker: {
    color: Ron1nColors.muted,
    ...Ron1nTypography.bodySecondary,
  },
  privacyToggle: {
    padding: 4,
  },
  heroBalance: {
    color: Ron1nColors.white,
    ...Ron1nTypography.display,
    marginTop: 10,
  },
  heroCaption: {
    color: Ron1nColors.muted,
    ...Ron1nTypography.bodySecondary,
    marginTop: 10,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Ron1nSpacing.lg,
  },
  addressText: {
    color: Ron1nColors.muted,
    fontSize: 11,
    fontFamily: Ron1nMonospace.fontFamily,
  },
  actionRow: {
    flexDirection: 'row',
    marginBottom: Ron1nSpacing.xl,
  },
  actionItem: {
    flex: 1,
    alignItems: 'center',
  },
  actionIconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconBadgeFlat: {
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  actionIconBadgeDisabled: {
    backgroundColor: 'rgba(255,255,255,0.025)',
  },
  actionLabel: {
    color: Ron1nColors.white,
    fontSize: 12,
    fontWeight: '500',
    marginTop: 8,
  },
  actionLabelDisabled: {
    color: Ron1nColors.disabled,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Ron1nSpacing.md,
  },
  sectionTitle: {
    color: Ron1nColors.white,
    ...Ron1nTypography.cardTitle,
  },
  syncLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  syncLinkText: {
    color: Ron1nColors.muted,
    fontSize: 12,
    fontWeight: '500',
  },
  syncLinkTextDisabled: {
    color: Ron1nColors.disabled,
  },
  syncDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Ron1nColors.disabled,
  },
  syncDotLive: {
    backgroundColor: Ron1nColors.green,
  },
  syncDotStale: {
    backgroundColor: Ron1nColors.gold,
  },
  assetList: {
    paddingBottom: 4,
  },
  label: {
    color: Ron1nColors.muted,
    ...Ron1nTypography.label,
    marginBottom: Ron1nSpacing.sm,
  },
  statusBody: {
    color: Ron1nColors.muted,
    ...Ron1nTypography.bodySecondary,
    marginTop: 3,
  },
  syncGoodRow: {
    marginTop: Ron1nSpacing.sm,
  },
  issueList: {
    gap: Ron1nSpacing.sm,
    marginTop: Ron1nSpacing.md,
  },
  retrySyncButton: {
    alignSelf: 'flex-start',
    marginTop: Ron1nSpacing.xs,
  },
  issueRow: {
    borderRadius: 14,
    backgroundColor: `${Ron1nColors.danger}0F`,
    padding: Ron1nSpacing.md,
  },
  issueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Ron1nSpacing.xs + 2,
  },
  issueSymbol: {
    color: Ron1nColors.danger,
    fontSize: 11,
    fontWeight: '700',
  },
  issueText: {
    color: Ron1nColors.gray,
    ...Ron1nTypography.caption,
  },
  emptyTitle: {
    color: Ron1nColors.white,
    ...Ron1nTypography.cardTitle,
  },
  emptyText: {
    color: Ron1nColors.muted,
    ...Ron1nTypography.bodySecondary,
    marginTop: 7,
  },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingTop: Ron1nSpacing.lg,
    marginTop: Ron1nSpacing.sm,
  },
  footerNoteText: {
    flex: 1,
    color: Ron1nColors.muted,
    ...Ron1nTypography.caption,
    marginTop: 1,
  },
});

