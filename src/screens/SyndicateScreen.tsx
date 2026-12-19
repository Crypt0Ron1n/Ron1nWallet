import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import Ron1nCard from '../components/Ron1nCard';
import Ron1nChartTransition from '../components/Ron1nChartTransition';
import Ron1nScreen from '../components/Ron1nScreen';
import Ron1nScreenHeader from '../components/Ron1nScreenHeader';
import Ron1nStatusBadge from '../components/Ron1nStatusBadge';
import Ron1nEmptyState from '../components/Ron1nEmptyState';
import Ron1nButton from '../components/Ron1nButton';
import Ron1nSparkline from '../components/Ron1nSparkline';
import Ron1nCandlestick from '../components/Ron1nCandlestick';
import type { Candle } from '../utils/candlestickMath';
import { VaultService } from '../services/VaultService';
import { PrivacyModeService } from '../services/PrivacyModeService';
import { ActivityService, type Ron1nActivity } from '../services/transactions/ActivityService';
import { ChainActivityCacheService } from '../services/transactions/ChainActivityCacheService';
import { ExposureScannerService, type ExposureLevel } from '../services/security/ExposureScannerService';
import { ReceiveIdentityService } from '../services/identity/ReceiveIdentityService';
import { PrivacyAssessmentService } from '../services/privacy/PrivacyAssessmentService';
import type { PrivacyLevel } from '../services/privacy/PrivacyTypes';
import {
  SyndicateMarketService,
  type SyndicateCandleTimeframe,
  type SyndicateMarketRow,
} from '../services/syndicate/SyndicateMarketService';
import {
  Ron1nColors,
  Ron1nGlass,
  Ron1nSpacing,
  Ron1nTypography,
  type Ron1nStatusTone,
} from '../theme/ron1nTheme';

const ACCOUNT_ID = 'primary';

function formatTimeAgoShort(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}

const EXPOSURE_TONE: Record<ExposureLevel, Ron1nStatusTone> = {
  FRESH: 'success',
  LOW: 'info',
  ELEVATED: 'danger',
  UNKNOWN: 'neutral',
};

const PRIVACY_TONE: Record<PrivacyLevel, Ron1nStatusTone> = {
  PUBLIC: 'neutral',
  SEPARATED: 'info',
  PRIVATE: 'success',
  MAXIMUM_AVAILABLE: 'success',
};

const PRIVACY_LABEL: Record<PrivacyLevel, string> = {
  PUBLIC: 'PUBLIC',
  SEPARATED: 'SEPARATED',
  PRIVATE: 'PRIVATE',
  MAXIMUM_AVAILABLE: 'MAXIMUM AVAILABLE',
};

function trendFromCandles(candles: Candle[]): 'up' | 'down' | 'flat' {
  if (candles.length === 0) return 'flat';
  const first = candles[0].o;
  const last = candles[candles.length - 1].c;
  if (last > first) return 'up';
  if (last < first) return 'down';
  return 'flat';
}

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60000);

  if (minutes < 1) return 'JUST NOW';
  if (minutes < 60) return `${minutes}M AGO`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}H AGO`;

  return `${Math.floor(hours / 24)}D AGO`;
}

export default function SyndicateScreen() {
  const navigation = useNavigation<any>();

  const [hasVault, setHasVault] = useState(false);
  const [privacyMode, setPrivacyMode] = useState(true);
  const [marketRows, setMarketRows] = useState<SyndicateMarketRow[]>([]);
  const [marketLoading, setMarketLoading] = useState(true);
  const marketRequestInFlight = useRef(false);
  const dashboardRequestInFlight = useRef(false);
  const [marketRefreshedAt, setMarketRefreshedAt] = useState<string | null>(null);
  const [chartMode, setChartMode] = useState<'LINE' | 'CANDLES'>('LINE');
  // Other timeframes (5m/15m/24h) are temporarily removed from the UI while
  // a mixup between 4h and 24h is investigated - 4h is the only one wired
  // up right now. SyndicateCandleTimeframe/SyndicateMarketService still
  // support all four so this is a one-line revert once that's sorted.
  const timeframe: SyndicateCandleTimeframe = '4h';
  const [candlesByTimeframe, setCandlesByTimeframe] = useState<
    Partial<Record<SyndicateCandleTimeframe, Record<string, Candle[]>>>
  >({});
  const [loadingTimeframe, setLoadingTimeframe] = useState<SyndicateCandleTimeframe | null>(null);
  const [activities, setActivities] = useState<Ron1nActivity[]>([]);
  const [exposureLevel, setExposureLevel] = useState<ExposureLevel | null>(null);
  const [privacyLevel, setPrivacyLevel] = useState<PrivacyLevel | null>(null);

  const load = useCallback(async () => {
    if (dashboardRequestInFlight.current) return;
    dashboardRequestInFlight.current = true;
    try {
      const [vault, privacy, activityLog, chainCache] = await Promise.all([
        VaultService.hasVault(),
        PrivacyModeService.isEnabled(),
        ActivityService.getActivities(),
        ChainActivityCacheService.getCache(),
      ]);

      setHasVault(vault);
      setPrivacyMode(privacy);
      setActivities(activityLog);

      setExposureLevel(
        Object.keys(chainCache).length > 0
          ? ExposureScannerService.scanPortfolio(chainCache).overallLevel
          : null
      );

      if (vault) {
        const receive = await ReceiveIdentityService.getOrCreateIngressIdentity(ACCOUNT_ID, 'EVM', 0);
        const assessment = await PrivacyAssessmentService.assess(
          ACCOUNT_ID,
          'EVM',
          'ETH',
          receive.address.address
        );
        setPrivacyLevel(assessment.level);
      }
    } catch (error) {
      console.error('Failed to load Syndicate dashboard:', error);
    } finally {
      dashboardRequestInFlight.current = false;
    }
  }, []);

  const loadMarket = useCallback(async () => {
    if (marketRequestInFlight.current) return;
    marketRequestInFlight.current = true;
    try {
      setMarketLoading(true);
      // Market prices are public data - deliberately independent of whether
      // a vault exists. Syndicate never reads a wallet address or balance.
      const snapshot = await SyndicateMarketService.loadLive();
      setMarketRows(snapshot.rows);
      setMarketRefreshedAt(snapshot.refreshedAt);
    } catch (error) {
      console.error('Failed to load Syndicate market data:', error);
      setMarketRows([]);
      setMarketRefreshedAt(null);
    } finally {
      setMarketLoading(false);
      marketRequestInFlight.current = false;
    }
  }, []);

  const loadTimeframeCandles = useCallback(
    (tf: SyndicateCandleTimeframe) => {
      setLoadingTimeframe(tf);

      SyndicateMarketService.loadCandles(tf)
        .then((result) => {
          setCandlesByTimeframe((prev) => ({ ...prev, [tf]: result }));
        })
        .catch((error) => {
          console.error('Failed to load Syndicate candle data:', error);
          setCandlesByTimeframe((prev) => ({ ...prev, [tf]: {} }));
        })
        .finally(() => setLoadingTimeframe((current) => (current === tf ? null : current)));
    },
    []
  );

  const handleSelectChartMode = useCallback((mode: 'LINE' | 'CANDLES') => {
    setChartMode(mode);
  }, []);

  // Both LINE and CANDLES render the same per-timeframe candle series (as a
  // line of closes, or as full OHLC) - so the data must load for the
  // selected timeframe regardless of which chart mode is active, including
  // on first mount. Gated on `!marketLoading` so the heavy per-coin
  // candle/OHLC fetch (12-16 parallel requests) never races the single
  // batched price call - firing both at once was enough to get the price
  // call rate-limited alongside them.
  useEffect(() => {
    if (marketLoading) return;
    if (!candlesByTimeframe[timeframe]) {
      loadTimeframeCandles(timeframe);
    }
  }, [timeframe, candlesByTimeframe, loadTimeframeCandles, marketLoading]);

  useEffect(() => {
    void load();
    void loadMarket();
  }, [load, loadMarket]);

  useFocusEffect(
    useCallback(() => {
      void load();
      void loadMarket();
    }, [load, loadMarket])
  );

  const recentActivity = activities.slice(0, 5);

  // Flat route names - Syndicate, Wallet, Send, Security, AssetProtection,
  // Swap, etc. are all siblings in the same single Tab.Navigator now (see
  // App.tsx). The old `navigate('Shogun', { screen: 'Send' })` nested-
  // navigator syntax stopped resolving once the separate Shogun tab
  // navigator was merged into this one.
  const openSend = () => navigation.navigate('Send');
  const openWallet = () => navigation.navigate('Wallet');
  const openSecurity = () => navigation.navigate('Security');
  const openAssetProtection = () => navigation.navigate('AssetProtection');
  const openSwap = () => navigation.navigate('Swap');

  return (
    <Ron1nScreen>
        <Ron1nScreenHeader
          title="RON1N SYNDICATE"
          subtitle="SELF-CUSTODY • DEFI • SECURITY"
          accent="purple"
        />

        <Text style={styles.welcome}>
          {hasVault
            ? privacyMode
              ? 'Vault secured locally. Privacy Mode is on.'
              : 'Vault secured locally. Public-chain sync is enabled.'
            : 'No local vault yet. Set up Shogun Wallet to begin.'}
        </Text>

        <View style={styles.statusRow}>
          <View style={styles.statusCard}>
            <Text style={styles.statusLabel}>SECURITY STATUS</Text>
            {exposureLevel ? (
              <Ron1nStatusBadge
                tone={EXPOSURE_TONE[exposureLevel]}
                label={exposureLevel === 'FRESH' ? 'FRESH ADDRESS' : exposureLevel}
              />
            ) : (
              <Ron1nStatusBadge tone="neutral" label="NO SCAN YET" />
            )}
          </View>

          <View style={styles.statusCard}>
            <Text style={styles.statusLabel}>PRIVACY STATUS</Text>
            {privacyLevel ? (
              <Ron1nStatusBadge tone={PRIVACY_TONE[privacyLevel]} label={PRIVACY_LABEL[privacyLevel]} />
            ) : (
              <Ron1nStatusBadge tone="neutral" label="NOT AVAILABLE" />
            )}
          </View>
        </View>

        <View style={styles.actionRow}>
          <QuickAction icon="arrow-up-circle-outline" label="SEND" color={Ron1nColors.white} onPress={openSend} />
          <QuickAction icon="qr-code-outline" label="RECEIVE" color={Ron1nColors.green} onPress={openWallet} />
          <QuickAction
            icon="shield-checkmark-outline"
            label="SECURITY"
            color={Ron1nColors.neonPurple}
            onPress={openSecurity}
          />
          <QuickAction
            icon="lock-closed-outline"
            label="PROTECTION"
            color={Ron1nColors.cyan}
            onPress={openAssetProtection}
          />
          <QuickAction
            icon="swap-horizontal-outline"
            label="SWAP"
            color={Ron1nColors.purple}
            onPress={openSwap}
          />
          <QuickAction
            icon="card-outline"
            label="CARD"
            color={Ron1nColors.gold}
            disabled
          />
        </View>

        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>MARKET</Text>
          {marketRefreshedAt ? (
            <Text style={styles.refreshedLabel}>
              UPDATED {formatTimeAgoShort(marketRefreshedAt).toUpperCase()}
            </Text>
          ) : null}
        </View>

        <View style={styles.chartModeToggle}>
          {(['LINE', 'CANDLES'] as const).map((mode) => (
            <TouchableOpacity
              key={mode}
              style={[styles.chartModeOption, chartMode === mode && styles.chartModeOptionActive]}
              onPress={() => handleSelectChartMode(mode)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityState={{ selected: chartMode === mode }}
              accessibilityLabel={`${mode === 'LINE' ? 'Line chart' : 'Candlestick chart'} view`}
            >
              <Text
                style={[
                  styles.chartModeOptionText,
                  chartMode === mode && styles.chartModeOptionTextActive,
                ]}
              >
                {mode === 'LINE' ? 'LINE' : 'CANDLES'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>


        <Ron1nCard glow="cyan">
          {marketLoading ? (
            <Text style={styles.rowMuted}>LOADING MARKET DATA…</Text>
          ) : marketRows.length === 0 ? (
            <Ron1nEmptyState
              icon="alert-circle-outline"
              title="NOT AVAILABLE"
              message="Market data could not be loaded right now."
            />
          ) : (
            marketRows.map((row) => (
              <View key={row.symbol} style={styles.assetRow}>
                <View style={styles.assetRowTop}>
                  <View>
                    <Text style={styles.rowLabel}>{row.symbol}</Text>
                    <Text style={styles.rowSubLabel}>
                      {row.name} • {row.network}
                    </Text>
                  </View>

                  <View style={styles.assetValueBlock}>
                    {row.status === 'LIVE' && row.priceUsd !== null ? (
                      <Text style={styles.rowValue}>
                        ${row.priceUsd.toLocaleString('en-US', {
                          maximumFractionDigits: row.priceUsd < 1 ? 6 : 2,
                        })}
                      </Text>
                    ) : (
                      <Text style={styles.rowMuted}>NO PRICE DATA</Text>
                    )}
                    {row.status === 'LIVE' && row.change24h !== null ? (
                      <Text
                        style={[
                          styles.rowSubLabel,
                          {
                            color:
                              row.change24h > 0
                                ? Ron1nColors.green
                                : row.change24h < 0
                                  ? Ron1nColors.danger
                                  : Ron1nColors.muted,
                          },
                        ]}
                      >
                        {row.change24h >= 0 ? '+' : ''}
                        {row.change24h.toFixed(2)}% 24H
                      </Text>
                    ) : null}
                  </View>
                </View>

                {row.status === 'LIVE' ? (
                  loadingTimeframe === timeframe && !candlesByTimeframe[timeframe]?.[row.symbol] ? (
                    <Text style={styles.rowMuted}>LOADING {timeframe.toUpperCase()}…</Text>
                  ) : candlesByTimeframe[timeframe]?.[row.symbol] ? (
                    <View style={styles.sparklineRow}>
                      <Ron1nChartTransition key={`${chartMode}:${timeframe}`}>
                      {chartMode === 'CANDLES' ? (
                        <Ron1nCandlestick data={candlesByTimeframe[timeframe]![row.symbol]} />
                      ) : (
                        <Ron1nSparkline
                          data={candlesByTimeframe[timeframe]![row.symbol].map((c) => c.c)}
                          trend={trendFromCandles(candlesByTimeframe[timeframe]![row.symbol])}
                        />
                      )}
                      </Ron1nChartTransition>
                    </View>
                  ) : (
                    <Text style={styles.rowMuted}>NO CHART DATA</Text>
                  )
                ) : null}

                <View style={styles.assetBadgeRow}>
                  <Ron1nStatusBadge
                    tone={row.status === 'LIVE' ? 'success' : 'neutral'}
                    label={row.status === 'LIVE' ? 'LIVE' : 'NO PRICE DATA'}
                  />
                </View>
              </View>
            ))
          )}
        </Ron1nCard>

        <Text style={styles.sectionTitle}>RECENT ACTIVITY</Text>
        <Ron1nCard>
          {recentActivity.length === 0 ? (
            <Ron1nEmptyState
              icon="pulse-outline"
              title="NO ACTIVITY YET"
              message="Transactions and security events will appear here when activity occurs."
            />
          ) : (
            recentActivity.map((item) => (
              <View key={item.id} style={styles.activityRow}>
                <Ionicons name="pulse-outline" size={16} color={Ron1nColors.neonPurple} />
                <View style={styles.activityText}>
                  <Text style={styles.rowLabel}>{item.title}</Text>
                  <Text style={styles.rowSubLabel}>{timeAgo(item.createdAt)}</Text>
                </View>
              </View>
            ))
          )}
        </Ron1nCard>

        <View style={styles.footerButton}>
          <Ron1nButton label="OPEN SHOGUN WALLET" variant="secondary" icon="wallet-outline" onPress={openWallet} />
        </View>
    </Ron1nScreen>
  );
}

function QuickAction({
  icon,
  label,
  color,
  onPress,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color: string;
  onPress?: () => void;
  /** No feature exists behind this slot yet - renders muted and non-
   * interactive with a "SOON" caption rather than a dead/fake tap target. */
  disabled?: boolean;
}) {
  const tone = disabled ? Ron1nColors.muted : color;

  return (
    <TouchableOpacity
      style={[styles.actionCard, disabled && styles.actionCardDisabled]}
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={disabled ? `${label}, coming soon` : label}
      accessibilityState={{ disabled: Boolean(disabled) }}
    >
      <Ionicons name={icon} size={20} color={tone} />
      <Text style={[styles.actionTitle, { color: tone }]}>{label}</Text>
      {disabled ? <Text style={styles.actionSoon}>SOON</Text> : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  welcome: {
    ...Ron1nTypography.bodySecondary,
    color: Ron1nColors.gray,
    marginBottom: Ron1nSpacing.lg,
  },
  statusRow: {
    flexDirection: 'row',
    gap: Ron1nSpacing.sm,
    marginBottom: Ron1nSpacing.lg,
  },
  statusCard: {
    flex: 1,
    borderRadius: 18,
    padding: Ron1nSpacing.md,
    backgroundColor: Ron1nColors.sapphireSurface,
    borderWidth: 1,
    borderColor: Ron1nGlass.borderSky,
    gap: Ron1nSpacing.sm,
  },
  statusLabel: {
    ...Ron1nTypography.label,
    color: Ron1nColors.gray,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Ron1nSpacing.sm,
    marginBottom: Ron1nSpacing.xl,
  },
  actionCard: {
    flexBasis: '31%',
    flexGrow: 1,
    minHeight: 84,
    borderRadius: 18,
    padding: Ron1nSpacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Ron1nSpacing.xs,
    backgroundColor: Ron1nColors.sapphireSurface,
    borderWidth: 1,
    borderColor: Ron1nGlass.borderSky,
  },
  actionCardDisabled: {
    opacity: 0.55,
  },
  actionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  actionSoon: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: Ron1nColors.disabled,
    marginTop: -2,
  },
  sectionTitle: {
    ...Ron1nTypography.sectionTitle,
    color: Ron1nColors.white,
    marginBottom: Ron1nSpacing.sm,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  refreshedLabel: {
    ...Ron1nTypography.caption,
    color: Ron1nColors.muted,
    marginBottom: Ron1nSpacing.sm,
  },
  chartModeToggle: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    backgroundColor: Ron1nColors.sapphireSurface,
    borderWidth: 1,
    borderColor: Ron1nGlass.borderSky,
    borderRadius: 999,
    padding: 3,
    marginBottom: Ron1nSpacing.sm,
    gap: 2,
  },
  chartModeOption: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 999,
  },
  chartModeOptionActive: {
    backgroundColor: `${Ron1nColors.cyan}22`,
  },
  chartModeOptionText: {
    ...Ron1nTypography.label,
    fontSize: 11,
    color: Ron1nColors.gray,
  },
  chartModeOptionTextActive: {
    color: Ron1nColors.cyan,
  },
  timeframeRow: {
    flexDirection: 'row',
    gap: Ron1nSpacing.xs,
    marginBottom: Ron1nSpacing.sm,
  },
  timeframeOption: {
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 999,
    backgroundColor: Ron1nColors.sapphireSurface,
  },
  timeframeOptionActive: {
    backgroundColor: `${Ron1nColors.cyan}18`,
  },
  timeframeOptionText: {
    ...Ron1nTypography.caption,
    fontSize: 9,
    fontWeight: '800',
    color: Ron1nColors.muted,
  },
  timeframeOptionTextActive: {
    color: Ron1nColors.cyan,
  },
  assetRow: {
    paddingVertical: Ron1nSpacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Ron1nGlass.borderSky,
    gap: Ron1nSpacing.xs,
  },
  assetRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  assetValueBlock: {
    alignItems: 'flex-end',
  },
  assetBadgeRow: {
    flexDirection: 'row',
    gap: Ron1nSpacing.xs,
    flexWrap: 'wrap',
  },
  sparklineRow: {
    marginTop: Ron1nSpacing.xs,
    marginBottom: Ron1nSpacing.xs,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Ron1nSpacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Ron1nGlass.borderSky,
  },
  rowLabel: {
    ...Ron1nTypography.body,
    fontWeight: '800',
    color: Ron1nColors.white,
    flexShrink: 0,
  },
  rowSubLabel: {
    ...Ron1nTypography.caption,
    color: Ron1nColors.muted,
    marginTop: 2,
  },
  rowValue: {
    color: Ron1nColors.green,
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  rowMuted: {
    ...Ron1nTypography.caption,
    color: Ron1nColors.muted,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Ron1nSpacing.sm + 2,
    paddingVertical: Ron1nSpacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Ron1nGlass.borderSky,
  },
  activityText: { flex: 1 },
  footerButton: {
    marginTop: Ron1nSpacing.sm,
  },
});
