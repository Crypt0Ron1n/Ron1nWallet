import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Ron1nPressable from './Ron1nPressable';
import Ron1nSkeleton from './Ron1nSkeleton';
import { Ron1nColors, Ron1nMonospace, Ron1nTypography } from '../theme/ron1nTheme';
import { getAssetVisual } from '../config/assetVisuals';

type Props = {
  symbol: string;
  name: string;
  address: string;
  accent?: string;
  balance?: string;
  balanceStatus?: string;
  transactionCount?: number;
  securityLabel?: string;
  onPress: () => void;
  onRotatePress?: () => void;
  needsRotation?: boolean;
  /** True while a sync is actively fetching this asset's balance for the
   * first time - shows a loading skeleton instead of the "—" placeholder
   * so "no data yet" reads differently from "fetching now". */
  isLoading?: boolean;
};

/**
 * One quiet row per asset - no per-row colored border, no gradient wash,
 * no pair of bordered "RECEIVE"/"ROTATE" badges competing for attention on
 * every row. Tapping the row opens receive (unchanged); rotation becomes a
 * small icon-only affordance that only appears at all when it's actually
 * relevant, via a single amber dot on the icon rather than a permanent
 * labeled button on every asset regardless of state.
 */
export default function Ron1nAssetCard({
  symbol,
  name,
  address,
  accent,
  balance,
  transactionCount,
  onPress,
  onRotatePress,
  needsRotation,
  isLoading,
}: Props) {
  const visual = getAssetVisual(symbol);
  const cardAccent = accent ?? visual.accent;
  const shortAddress =
    address.length > 18 ? `${address.slice(0, 8)}…${address.slice(-6)}` : address;
  const balanceText = balance !== undefined ? balance : '—';
  const metaText =
    transactionCount !== undefined
      ? `${transactionCount} transaction${transactionCount === 1 ? '' : 's'}`
      : shortAddress;

  return (
    <Ron1nPressable
      style={styles.row}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${symbol}`}
      accessibilityHint={`Open ${symbol} receive address`}
    >
      <View style={[styles.iconWrap, { backgroundColor: `${cardAccent}1A` }]}>
        <Image source={visual.logo} style={styles.logo} />
        {needsRotation ? <View style={styles.rotationDot} /> : null}
      </View>

      <View style={styles.mid}>
        <Text style={styles.name} numberOfLines={1}>{name}</Text>
        <Text style={styles.meta} numberOfLines={1}>{metaText}</Text>
      </View>

      <View style={styles.right}>
        {isLoading && balance === undefined ? (
          <Ron1nSkeleton width={56} height={14} style={styles.balanceSkeleton} />
        ) : (
          <Text style={styles.balance} numberOfLines={1}>{balanceText}</Text>
        )}
        <Text style={styles.symbol}>{symbol}</Text>
      </View>

      {onRotatePress && needsRotation ? (
        <Ron1nPressable
          style={styles.rotateButton}
          onPress={onRotatePress}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Rotate ${symbol} address`}
          accessibilityHint="Funds received - rotation recommended, network fee applies"
        >
          <Ionicons name="sync-outline" size={15} color={Ron1nColors.amber} />
        </Ron1nPressable>
      ) : null}
    </Ron1nPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 72,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 24,
    height: 24,
    resizeMode: 'contain',
  },
  rotationDot: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: Ron1nColors.amber,
    borderWidth: 2,
    borderColor: Ron1nColors.abyss,
  },
  mid: {
    flex: 1,
    minWidth: 0,
    marginLeft: 13,
  },
  name: {
    color: Ron1nColors.white,
    ...Ron1nTypography.body,
    fontWeight: '600',
  },
  meta: {
    color: Ron1nColors.muted,
    ...Ron1nTypography.caption,
    marginTop: 2,
    fontFamily: Ron1nMonospace.fontFamily,
    fontSize: 11,
  },
  right: {
    alignItems: 'flex-end',
    marginLeft: 8,
  },
  balance: {
    color: Ron1nColors.white,
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  balanceSkeleton: {
    marginBottom: 2,
  },
  symbol: {
    color: Ron1nColors.muted,
    fontSize: 11,
    marginTop: 2,
    fontWeight: '600',
  },
  rotateButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
    backgroundColor: `${Ron1nColors.amber}18`,
  },
});
