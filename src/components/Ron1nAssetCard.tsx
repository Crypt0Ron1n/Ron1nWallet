import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import Ron1nPressable from './Ron1nPressable';
import { Ron1nColors, Ron1nMonospace, Ron1nRadii } from '../theme/ron1nTheme';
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
};

export default function Ron1nAssetCard({
  symbol,
  name,
  address,
  accent,
  balance,
  balanceStatus,
  transactionCount,
  securityLabel,
  onPress,
  onRotatePress,
  needsRotation,
}: Props) {
  const visual = getAssetVisual(symbol);
  const cardAccent = accent ?? visual.accent;
  const shortAddress =
    address.length > 18 ? `${address.slice(0, 10)}...${address.slice(-6)}` : address;
  const balanceText = balance !== undefined ? `${balance} ${symbol}` : 'Not synced yet';

  const statusLabel: Record<string, string> = {
    ACTIVE: 'Funded',
    EMPTY: 'No balance',
    UNFUNDED: 'Not activated',
    ERROR: 'Sync issue',
  };
  const statusText = balanceStatus ? statusLabel[balanceStatus] ?? balanceStatus : 'Not synced';

  const historyText =
    transactionCount !== undefined
      ? `${transactionCount} transaction${transactionCount === 1 ? '' : 's'}`
      : 'History not synced';

  return (
    <Ron1nPressable
      style={[
        styles.card,
        {
          borderColor: needsRotation ? Ron1nColors.gold : `${cardAccent}55`,
        },
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${symbol}`}
      accessibilityHint={`Open ${symbol} receive address`}
      accessibilityState={{ disabled: false }}
    >
      <LinearGradient
        pointerEvents="none"
        colors={[`${cardAccent}14`, `${cardAccent}00`]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <View
        style={[
          styles.iconWrap,
          {
            backgroundColor: `${cardAccent}18`,
            borderColor: `${cardAccent}99`,
          },
        ]}
        accessible
        accessibilityLabel={`${symbol} cryptocurrency logo`}
      >
        <Image source={visual.logo} style={styles.logo} />
      </View>

      <View style={styles.mid}>
        <View style={styles.titleRow}>
          <Text style={styles.name}>{name}</Text>
          <Text style={[styles.symbolInline, { color: cardAccent }]}>{symbol}</Text>
        </View>

        <Text style={styles.address} numberOfLines={1}>
          {shortAddress}
        </Text>

        <View style={styles.metaRow}>
          <Text style={styles.balance}>{balanceText}</Text>
          <Text style={styles.metaDot}>•</Text>
          <Text style={styles.metaText}>{historyText}</Text>
        </View>

        {securityLabel ? (
          <Text style={styles.securityLabel}>{securityLabel}</Text>
        ) : null}

        {needsRotation ? (
          <Text style={styles.rotationNotice}>
            Funds received — rotate recommended (network fee applies)
          </Text>
        ) : null}
      </View>

      <View style={styles.right}>
        <Text style={[styles.status, { color: cardAccent }]}>{statusText}</Text>
        <View style={[styles.receiveBadge, { borderColor: cardAccent }]}>
          <Text style={[styles.action, { color: cardAccent }]}>RECEIVE</Text>
        </View>

        {onRotatePress ? (
          <TouchableOpacity
            onPress={onRotatePress}
            style={[
              styles.rotateBadge,
              { borderColor: needsRotation ? Ron1nColors.gold : Ron1nColors.disabled },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Rotate ${symbol} address`}
          >
            <Text
              style={[
                styles.action,
                { color: needsRotation ? Ron1nColors.gold : Ron1nColors.muted },
              ]}
            >
              ROTATE
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </Ron1nPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 112,
    borderRadius: Ron1nRadii.card,
    padding: 14,
    marginBottom: 12,
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: Ron1nColors.sapphireSurfaceLight,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logo: {
    width: 30,
    height: 30,
    resizeMode: 'contain',
  },
  mid: {
    flex: 1,
    marginLeft: 13,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexWrap: 'wrap',
  },
  name: {
    color: Ron1nColors.white,
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '700',
    flexShrink: 1,
  },
  symbolInline: {
    fontSize: 12,
    fontWeight: '900',
  },
  address: {
    color: Ron1nColors.gray,
    fontSize: 11,
    marginTop: 4,
    fontFamily: Ron1nMonospace.fontFamily,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 7,
    gap: 6,
    flexWrap: 'wrap',
  },
  balance: {
    color: Ron1nColors.white,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  metaText: {
    color: Ron1nColors.gray,
    fontSize: 10,
  },
  metaDot: {
    color: Ron1nColors.muted,
    fontSize: 10,
  },
  securityLabel: {
    color: Ron1nColors.green,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '700',
    marginTop: 6,
  },
  rotationNotice: {
    color: Ron1nColors.gold,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '700',
    marginTop: 6,
  },
  right: {
    alignItems: 'flex-end',
    marginLeft: 8,
  },
  status: {
    fontSize: 10,
    fontWeight: '900',
  },
  receiveBadge: {
    minWidth: 68,
    minHeight: 40,
    paddingHorizontal: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    backgroundColor: Ron1nColors.black,
  },
  rotateBadge: {
    minWidth: 68,
    minHeight: 40,
    paddingHorizontal: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    backgroundColor: Ron1nColors.black,
  },
  action: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
});
