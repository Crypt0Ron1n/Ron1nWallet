import { useRon1nReducedMotion } from '../hooks/useRon1nMotion';
import React, { useEffect, useState } from 'react';
import { Modal, View, Text, ScrollView, StyleSheet, Share, Alert, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import Ron1nButton from './Ron1nButton';
import Ron1nPressable from './Ron1nPressable';
import Ron1nStatusBadge from './Ron1nStatusBadge';
import { Ron1nColors, Ron1nGlass, Ron1nMonospace, Ron1nRadii, Ron1nSpacing, Ron1nTypography } from '../theme/ron1nTheme';
import { IdentityRegistryService } from '../services/identity/IdentityRegistryService';

export type AssetInfo = {
  symbol: string;
  name: string;
  address: string;
  /** Identity registry id for this receive address, if known. Enables the
   * private label editor below - omitted, the editor is simply not shown. */
  identityId?: string;
  /** Pre-loaded label, if the caller already has it. */
  label?: string;
};

interface ReceiveModalProps {
  visible: boolean;
  onClose: () => void;
  asset: AssetInfo | null;
  onRotatePress?: () => void;
}

/**
 * Receive is deliberately simple first - asset, address, QR, copy - with
 * identity/rotation context progressively disclosed below rather than
 * leading with it. Content scrolls independently of the pinned action
 * row/close button so the sheet never gets stuck unscrollable on a small
 * device, regardless of how long the ETH rotation notice gets.
 */
export default function ReceiveModal({ visible, onClose, asset, onRotatePress }: ReceiveModalProps) {
  const reduceMotion = useRon1nReducedMotion();
  const [label, setLabel] = useState<string | undefined>(asset?.label);
  const [isEditingLabel, setIsEditingLabel] = useState(false);
  const [labelDraft, setLabelDraft] = useState('');
  const [savingLabel, setSavingLabel] = useState(false);

  useEffect(() => {
    setLabel(asset?.label);
    setIsEditingLabel(false);
  }, [asset?.identityId, asset?.label]);

  if (!asset) return null;

  const handleStartEditLabel = () => {
    setLabelDraft(label ?? '');
    setIsEditingLabel(true);
  };

  const handleSaveLabel = async () => {
    if (!asset.identityId) return;
    setSavingLabel(true);
    try {
      const updated = await IdentityRegistryService.setLabel(asset.identityId, labelDraft);
      setLabel(updated?.label);
      setIsEditingLabel(false);
    } catch {
      Alert.alert('Label not saved', 'Could not save this label. Try again.');
    } finally {
      setSavingLabel(false);
    }
  };

  const handleCopyAddress = async () => {
    try {
      await Clipboard.setStringAsync(asset.address);
      Alert.alert('Copied', `${asset.symbol} address copied. Verify it before sharing.`);
    } catch {
      Alert.alert('Copy unavailable', 'Select the displayed address to copy it manually.');
    }
  };

  const handleShareAddress = async () => {
    try {
      await Share.share({
        message: `Receive ${asset.symbol} on Shogun Wallet:\n\n${asset.address}\n\nConfirm the asset and network with me before sending.`,
      });
    } catch {
      Alert.alert('Sharing unavailable', 'You can still copy the receive address.');
    }
  };

  return (
    <Modal animationType={reduceMotion ? 'none' : 'slide'} transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <SafeAreaView edges={['bottom']} style={styles.modalContainer}>
          <LinearGradient
            pointerEvents="none"
            colors={[`${Ron1nColors.neonPurple}22`, `${Ron1nColors.neonPurple}00`]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={styles.headerGlow}
          />

          <View style={styles.dragHandle} />

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.header}>
              <Text style={styles.headerText}>RECEIVE {asset.symbol}</Text>
              <Text style={styles.headerSubtitle}>
                Scan the code or share the address below to get paid in {asset.name}.
              </Text>
            </View>

            <View
              style={styles.qrContainer}
              accessible
              accessibilityRole="image"
              accessibilityLabel={`QR code for ${asset.symbol} receive address`}
            >
              <QRCode value={asset.address} size={200} color="#000000" backgroundColor="#FFFFFF" />
            </View>

            <Ron1nStatusBadge tone="danger" label={`${asset.symbol} NETWORK ONLY`} />

            <View style={styles.addressContainer}>
              <Text style={styles.networkWarning}>
                Only send {asset.name} ({asset.symbol}) here — funds sent on the wrong network
                can't be recovered.
              </Text>

              <Text style={styles.addressText} selectable accessibilityLabel={`Address: ${asset.address}`}>
                {asset.address}
              </Text>
            </View>

            <View style={styles.identitySection}>
              <Text style={styles.identityLabel}>RECEIVE IDENTITY</Text>
              <Text style={styles.identityValue}>Public on {asset.name}'s blockchain.</Text>
            </View>

            {asset.identityId ? (
              <View style={styles.labelSection}>
                <Text style={styles.identityLabel}>PRIVATE LABEL</Text>
                {isEditingLabel ? (
                  <View style={styles.labelEditRow}>
                    <TextInput
                      value={labelDraft}
                      onChangeText={setLabelDraft}
                      placeholder="e.g. Exchange deposit"
                      placeholderTextColor={Ron1nColors.muted}
                      style={styles.labelInput}
                      autoFocus
                      maxLength={40}
                      accessibilityLabel="Private label for this address"
                      editable={!savingLabel}
                    />
                    <Ron1nButton
                      label="SAVE"
                      variant="primary"
                      fullWidth={false}
                      busy={savingLabel}
                      onPress={() => void handleSaveLabel()}
                      accessibilityHint="Saves this private label, stored encrypted on this device only"
                    />
                  </View>
                ) : (
                  <View
                    style={styles.labelDisplayRow}
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={label ? `Private label: ${label}. Edit label` : 'Add a private label'}
                  >
                    <Text style={styles.labelValue} numberOfLines={1}>
                      {label ?? 'Not labeled — visible only to you'}
                    </Text>
                    <Ron1nPressable
                      onPress={handleStartEditLabel}
                      hitSlop={12}
                      style={styles.labelEditTarget}
                      accessibilityRole="button"
                      accessibilityLabel="Edit private label"
                    >
                      <Ionicons name="pencil-outline" size={16} color={Ron1nColors.gray} />
                    </Ron1nPressable>
                  </View>
                )}
              </View>
            ) : null}

            {asset.symbol.toUpperCase() === 'ETH' && (
              <View style={styles.rotationNotice}>
                <Text style={styles.rotationNoticeText}>
                  Receiving does not require approval. Your send security policy may require
                  address rotation before spending. Rotation can reduce address reuse, but
                  transfers between addresses remain publicly visible.{'\n\n'}
                  Generating a fresh address is free. Moving funds to it requires approval
                  and a network fee.
                </Text>

                {onRotatePress ? (
                  <View style={styles.rotateNoticeButton}>
                    <Ron1nButton
                      label="ROTATE ADDRESS NOW"
                      variant="outline"
                      fullWidth
                      onPress={() => {
                        onClose();
                        onRotatePress();
                      }}
                      accessibilityHint="Opens key rotation for this ETH address"
                    />
                  </View>
                ) : null}
              </View>
            )}
          </ScrollView>

          <View style={styles.actionRow}>
            <View style={styles.actionButtonWrap}>
              <Ron1nButton
                label="COPY"
                variant="primary"
                icon="copy-outline"
                onPress={() => void handleCopyAddress()}
                accessibilityHint="Copies the receive address to your clipboard"
              />
            </View>

            <View style={styles.actionButtonWrap}>
              <Ron1nButton
                label="SHARE"
                variant="secondary"
                icon="share-outline"
                onPress={() => void handleShareAddress()}
                accessibilityHint="Opens the share sheet for this address"
              />
            </View>
          </View>

          <Ron1nButton label="CLOSE" variant="ghost" onPress={onClose} />
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: Ron1nGlass.modalOverlay,
    justifyContent: 'flex-end',
  },
  modalContainer: {
    maxHeight: '88%',
    backgroundColor: Ron1nColors.sapphireModal,
    borderTopLeftRadius: Ron1nRadii.modal,
    borderTopRightRadius: Ron1nRadii.modal,
    paddingHorizontal: Ron1nSpacing.xl,
    paddingTop: Ron1nSpacing.sm,
    paddingBottom: Ron1nSpacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  headerGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 140,
  },
  dragHandle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    marginBottom: Ron1nSpacing.md,
  },
  scrollContent: {
    alignItems: 'center',
    paddingBottom: Ron1nSpacing.lg,
  },
  header: { marginBottom: Ron1nSpacing.lg, alignItems: 'center' },
  headerText: {
    ...Ron1nTypography.screenTitle,
    color: Ron1nColors.white,
  },
  headerSubtitle: {
    ...Ron1nTypography.bodySecondary,
    color: Ron1nColors.gray,
    textAlign: 'center',
    marginTop: Ron1nSpacing.xs,
    maxWidth: 260,
  },
  qrContainer: {
    padding: Ron1nSpacing.lg,
    backgroundColor: '#FFFFFF',
    borderRadius: Ron1nRadii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: Ron1nSpacing.md,
  },
  addressContainer: {
    width: '100%',
    backgroundColor: Ron1nColors.sapphireSurface,
    padding: Ron1nSpacing.lg,
    borderRadius: Ron1nRadii.sm,
    marginTop: Ron1nSpacing.md,
    marginBottom: Ron1nSpacing.lg,
  },
  networkWarning: {
    ...Ron1nTypography.caption,
    color: Ron1nColors.red,
    textAlign: 'center',
    marginBottom: Ron1nSpacing.sm,
  },
  addressText: {
    color: Ron1nColors.green,
    fontSize: 13,
    textAlign: 'center',
    fontFamily: Ron1nMonospace.fontFamily,
  },
  identitySection: {
    width: '100%',
    marginBottom: Ron1nSpacing.lg,
  },
  identityLabel: {
    ...Ron1nTypography.label,
    color: Ron1nColors.gray,
    marginBottom: Ron1nSpacing.xs,
  },
  identityValue: {
    ...Ron1nTypography.bodySecondary,
    color: Ron1nColors.white,
  },
  labelSection: {
    width: '100%',
    marginBottom: Ron1nSpacing.lg,
  },
  labelDisplayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Ron1nSpacing.xs,
  },
  labelValue: {
    ...Ron1nTypography.bodySecondary,
    color: Ron1nColors.white,
    flexShrink: 1,
  },
  labelEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Ron1nSpacing.sm,
  },
  labelEditTarget: {
    padding: Ron1nSpacing.xs,
    minWidth: 32,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelInput: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: Ron1nRadii.sm,
    paddingHorizontal: Ron1nSpacing.sm,
    paddingVertical: Ron1nSpacing.xs,
    color: Ron1nColors.white,
    fontSize: 14,
  },
  rotationNotice: {
    width: '100%',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: `${Ron1nColors.gold}0D`,
    borderRadius: Ron1nRadii.sm,
    padding: Ron1nSpacing.md,
  },
  rotationNoticeText: {
    color: Ron1nColors.gold,
    fontSize: 10,
    lineHeight: 16,
  },
  rotateNoticeButton: {
    marginTop: Ron1nSpacing.sm + 2,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Ron1nSpacing.sm,
    width: '100%',
    marginTop: Ron1nSpacing.sm,
    marginBottom: Ron1nSpacing.sm,
  },
  actionButtonWrap: {
    flex: 1,
  },
});
