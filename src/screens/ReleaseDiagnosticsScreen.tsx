import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import Ron1nCard from '../components/Ron1nCard';
import Ron1nScreen from '../components/Ron1nScreen';
import Ron1nScreenHeader from '../components/Ron1nScreenHeader';
import Ron1nStatusBadge from '../components/Ron1nStatusBadge';
import Ron1nButton from '../components/Ron1nButton';
import Ron1nLoadingState from '../components/Ron1nLoadingState';
import {
  Ron1nGoLiveGateService,
  type Ron1nGoLiveGateResult,
} from '../services/production/Ron1nGoLiveGateService';
import { ChainMigrationCapabilityRegistry } from '../services/migration/ChainMigrationCapabilityRegistry';
import { Ron1nColors, Ron1nSpacing, Ron1nTypography, type Ron1nStatusTone } from '../theme/ron1nTheme';

// Snapshot from the last completed dependency remediation pass
// (docs/dependency-security-remediation-report.md). Re-running npm audit
// live is a build-time check, not something this runtime screen can do
// honestly - so this is clearly labeled as a point-in-time figure rather
// than presented as a live scan.
const LAST_DEPENDENCY_AUDIT = {
  asOf: '2026 dependency remediation pass (security/dependency-remediation)',
  critical: 1,
  high: 7,
  moderate: 13,
  low: 7,
};

const STATUS_TONE: Record<Ron1nGoLiveGateResult['status'], Ron1nStatusTone> = {
  BLOCKED: 'danger',
  READY_FOR_DEVICE_VALIDATION: 'warning',
  READY_FOR_CONTROLLED_ETH_TEST: 'success',
};

const CAPABILITY_TONE = (value: boolean): Ron1nStatusTone => (value ? 'success' : 'neutral');

/**
 * Read-only release readiness register. Aggregates the existing
 * Ron1nGoLiveGateService / ChainMigrationCapabilityRegistry findings into
 * one screen rather than re-deriving anything - this screen computes
 * nothing about fund safety itself, it only displays what those services
 * already determined. The copy-summary action never includes an address,
 * balance, or key material - only capability flags and counts.
 */
export default function ReleaseDiagnosticsScreen() {
  const [result, setResult] = useState<Ron1nGoLiveGateResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const gate = await Ron1nGoLiveGateService.run();
      setResult(gate);
    } catch (e) {
      setError('Unable to run release diagnostics right now.');
      console.error('Release diagnostics failed:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const capabilities = ChainMigrationCapabilityRegistry.list();

  const copySummary = async () => {
    if (!result) return;

    const lines = [
      `RON1N Release Diagnostics`,
      `Status: ${result.status}`,
      `Checked: ${result.checkedAt}`,
      '',
      'Chain capability register:',
      ...capabilities.map(
        (c) =>
          `- ${c.chain}: ${c.status} (receive=${c.receive}, activity=${c.activity}, construction=${c.migrationPlanning}, signing=${c.migrationExecution}, broadcast=${c.broadcast})`
      ),
      '',
      'Blocking reasons:',
      ...(result.blockingReasons.length > 0 ? result.blockingReasons.map((r) => `- ${r}`) : ['- none']),
      '',
      `Dependency advisories as of ${LAST_DEPENDENCY_AUDIT.asOf}: ${LAST_DEPENDENCY_AUDIT.critical} critical, ${LAST_DEPENDENCY_AUDIT.high} high, ${LAST_DEPENDENCY_AUDIT.moderate} moderate, ${LAST_DEPENDENCY_AUDIT.low} low.`,
    ];

    try {
      await Clipboard.setStringAsync(lines.join('\n'));
      Alert.alert('Copied', 'Diagnostics summary copied. Contains no addresses, balances, or key material.');
    } catch {
      Alert.alert('Copy unavailable', 'Could not copy the summary.');
    }
  };

  return (
    <Ron1nScreen>
      <Ron1nScreenHeader
        title="Release diagnostics"
        subtitle="What's tested vs. production-ready, chain by chain"
      />

      {loading ? (
        <Ron1nLoadingState message="Running release diagnostics…" />
      ) : error || !result ? (
        <Ron1nCard>
          <Text style={styles.errorText}>{error ?? 'No diagnostics available.'}</Text>
          <View style={styles.retryWrap}>
            <Ron1nButton label="RETRY" variant="outline" fullWidth={false} onPress={() => void load()} />
          </View>
        </Ron1nCard>
      ) : (
        <>
          <Ron1nCard>
            <View style={styles.statusRow}>
              <Text style={styles.label}>OVERALL STATUS</Text>
              <Ron1nStatusBadge tone={STATUS_TONE[result.status]} label={result.status.replace(/_/g, ' ')} />
            </View>
            <Text style={styles.body}>
              Production execution today is limited to native ETH. Every other chain is
              receive/activity-ready but outbound execution remains intentionally blocked
              until it passes the same independent validation.
            </Text>
          </Ron1nCard>

          <Ron1nCard>
            <Text style={styles.label}>CHAIN CAPABILITY REGISTER</Text>
            <View style={styles.capabilityHeaderRow}>
              <Text style={[styles.capabilityHeaderCell, styles.capabilityChainCell]}>CHAIN</Text>
              <Text style={styles.capabilityHeaderCell}>RECV</Text>
              <Text style={styles.capabilityHeaderCell}>HIST</Text>
              <Text style={styles.capabilityHeaderCell}>SIGN</Text>
              <Text style={styles.capabilityHeaderCell}>SEND</Text>
            </View>
            {capabilities.map((c) => (
              <View key={c.chain} style={styles.capabilityRow}>
                <Text style={[styles.capabilityChainCell, styles.capabilityChainText]}>{c.chain}</Text>
                <Ionicell ok={c.receive} />
                <Ionicell ok={c.activity} />
                <Ionicell ok={c.migrationExecution} />
                <Ionicell ok={c.broadcast} />
              </View>
            ))}
            <Text style={styles.footnote}>
              SIGN = offline construction/signing supported. SEND = live broadcast enabled.
              Every chain other than EVM is intentionally SEND=no today.
            </Text>
          </Ron1nCard>

          {result.blockingReasons.length > 0 ? (
            <Ron1nCard>
              <Text style={styles.label}>BLOCKING REASONS</Text>
              {result.blockingReasons.map((reason, i) => (
                <Text key={i} style={styles.bulletText}>• {reason}</Text>
              ))}
            </Ron1nCard>
          ) : null}

          <Ron1nCard>
            <Text style={styles.label}>DEPENDENCY ADVISORIES</Text>
            <Text style={styles.body}>
              As of the last dependency remediation pass: {LAST_DEPENDENCY_AUDIT.critical} critical,{' '}
              {LAST_DEPENDENCY_AUDIT.high} high, {LAST_DEPENDENCY_AUDIT.moderate} moderate,{' '}
              {LAST_DEPENDENCY_AUDIT.low} low advisories remain. This is a point-in-time snapshot,
              not a live scan - see docs/dependency-security-remediation-report.md for the full
              per-package breakdown and bundled-but-dormant findings.
            </Text>
          </Ron1nCard>

          <Ron1nCard>
            <Text style={styles.label}>MANUAL ACCEPTANCE STILL REQUIRED</Text>
            {result.manualAcceptanceRequired.map((item, i) => (
              <Text key={i} style={styles.bulletText}>• {item}</Text>
            ))}
          </Ron1nCard>

          <Ron1nButton label="COPY SUMMARY" variant="outline" onPress={() => void copySummary()} />
        </>
      )}
    </Ron1nScreen>
  );
}

function Ionicell({ ok }: { ok: boolean }) {
  return (
    <View style={styles.capabilityCell}>
      <Ron1nStatusBadge tone={CAPABILITY_TONE(ok)} label={ok ? 'YES' : 'NO'} />
    </View>
  );
}

const styles = StyleSheet.create({
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Ron1nSpacing.sm,
  },
  label: {
    ...Ron1nTypography.label,
    color: Ron1nColors.gray,
    marginBottom: Ron1nSpacing.sm,
  },
  body: {
    ...Ron1nTypography.bodySecondary,
    color: Ron1nColors.muted,
  },
  errorText: {
    ...Ron1nTypography.bodySecondary,
    color: Ron1nColors.danger,
    marginBottom: Ron1nSpacing.sm,
  },
  retryWrap: {
    alignSelf: 'flex-start',
  },
  capabilityHeaderRow: {
    flexDirection: 'row',
    marginBottom: Ron1nSpacing.xs,
  },
  capabilityHeaderCell: {
    flex: 1,
    ...Ron1nTypography.caption,
    color: Ron1nColors.muted,
    textAlign: 'center',
  },
  capabilityChainCell: {
    flex: 1.4,
    textAlign: 'left',
  },
  capabilityChainText: {
    ...Ron1nTypography.bodySecondary,
    color: Ron1nColors.white,
    fontWeight: '600',
  },
  capabilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  capabilityCell: {
    flex: 1,
    alignItems: 'center',
  },
  footnote: {
    ...Ron1nTypography.caption,
    color: Ron1nColors.muted,
    marginTop: Ron1nSpacing.sm,
  },
  bulletText: {
    ...Ron1nTypography.bodySecondary,
    color: Ron1nColors.muted,
    marginBottom: Ron1nSpacing.xs,
  },
});
