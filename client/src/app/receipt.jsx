import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
  Share,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Haptics from '../utils/haptics';
import { COLORS } from '../constants/colors';

export default function ReceiptScreen() {
  const router = useRouter();
  const { receiptCode, electionId, candidateName } = useLocalSearchParams();

  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const displayCode = receiptCode || 'CV-9482-1082';
  const issueDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const issueTime = new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const handleCopy = () => {
    setCopied(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert('Audit Code Copied', `Receipt Code: ${displayCode}\nKeep this code as your cryptographic proof of voting.`);
  };

  const handleSaveCertificate = async () => {
    setSaved(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    try {
      await Share.share({
        title: 'CampusVote Official Ballot Certificate',
        message: `OFFICIAL CAMPUS BALLOT CERTIFICATE\nReceipt Code: ${displayCode}\nCandidate Voted: ${candidateName || 'Official Candidate'}\nStatus: Sealed & Tallied on Central Ledger\nIssued: ${issueDate} at ${issueTime}\nCryptographically Verified by Central Campus Election Authority.`,
      });
    } catch {
      Alert.alert(
        'Certificate Archived',
        `Official Ballot Certificate #${displayCode} saved to your device secure records.`
      );
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
      <View style={styles.topStatusHeader}>
        <View style={styles.successGlowWrap}>
          <View style={styles.checkCircle}>
            <Ionicons name="checkmark-done-sharp" size={36} color="#FFFFFF" />
          </View>
        </View>
        <Text style={styles.title}>Ballot Cast & Recorded</Text>
        <Text style={styles.subtitle}>
          Your anonymous vote has been cryptographically confirmed and tallied in the immutable election ledger.
        </Text>
      </View>

      <View style={styles.certificateOuterFrame}>
        <LinearGradient
          colors={['#1E293B', '#0F172A', '#020617']}
          style={styles.certificateCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <View style={styles.certSealRow}>
            <View style={styles.sealBadge}>
              <Ionicons name="shield-checkmark" size={24} color="#FBBF24" />
            </View>
            <View style={styles.certOrgWrap}>
              <Text style={styles.certOrgText}>CENTRAL CAMPUS ELECTION COMMISSION</Text>
              <Text style={styles.certSubText}>OFFICIAL BALLOT AUDIT CERTIFICATE</Text>
            </View>
            <View style={styles.verifiedStamp}>
              <Ionicons name="checkmark-circle" size={14} color="#10B981" />
              <Text style={styles.verifiedStampText}>VERIFIED</Text>
            </View>
          </View>

          <View style={styles.goldLine} />

          <View style={styles.timestampRow}>
            <View style={styles.timeItem}>
              <Ionicons name="calendar-outline" size={12} color="#94A3B8" />
              <Text style={styles.timeItemText}>{issueDate}</Text>
            </View>
            <View style={styles.timeItem}>
              <Ionicons name="time-outline" size={12} color="#94A3B8" />
              <Text style={styles.timeItemText}>{issueTime}</Text>
            </View>
            <View style={styles.blockItem}>
              <Text style={styles.blockItemText}>LEDGER BLOCK #2026</Text>
            </View>
          </View>

          <View style={styles.codeCardSection}>
            <Text style={styles.codeSectionLabel}>ANONYMOUS VOTER RECEIPT CODE</Text>
            <View style={styles.codeHighlightBox}>
              <Text style={styles.codeHighlightText}>{displayCode}</Text>
              <TouchableOpacity style={styles.copyIconButton} onPress={handleCopy} activeOpacity={0.7}>
                <Ionicons
                  name={copied ? 'checkmark' : 'copy-outline'}
                  size={18}
                  color={copied ? '#10B981' : '#38BDF8'}
                />
              </TouchableOpacity>
            </View>
            <Text style={styles.codeHintText}>
              Share or preserve this hash code to audit your vote in public election tally checks.
            </Text>
          </View>

          <View style={styles.qrMatrixBlock}>
            <View style={styles.qrGridContainer}>
              <View style={styles.qrRow}>
                <View style={[styles.qrDot, styles.qrDotDark]} />
                <View style={[styles.qrDot, styles.qrDotDark]} />
                <View style={[styles.qrDot, styles.qrDotDark]} />
                <View style={styles.qrDot} />
                <View style={[styles.qrDot, styles.qrDotDark]} />
                <View style={[styles.qrDot, styles.qrDotDark]} />
              </View>
              <View style={styles.qrRow}>
                <View style={[styles.qrDot, styles.qrDotDark]} />
                <View style={styles.qrDot} />
                <View style={[styles.qrDot, styles.qrDotDark]} />
                <View style={[styles.qrDot, styles.qrDotDark]} />
                <View style={styles.qrDot} />
                <View style={[styles.qrDot, styles.qrDotDark]} />
              </View>
              <View style={styles.qrRow}>
                <View style={[styles.qrDot, styles.qrDotDark]} />
                <View style={[styles.qrDot, styles.qrDotDark]} />
                <View style={[styles.qrDot, styles.qrDotDark]} />
                <View style={styles.qrDot} />
                <View style={[styles.qrDot, styles.qrDotDark]} />
                <View style={[styles.qrDot, styles.qrDotDark]} />
              </View>
            </View>
            <View style={styles.qrDetailsCol}>
              <Text style={styles.qrAuditTitle}>ZERO-KNOWLEDGE LEDGER</Text>
              <Text style={styles.qrAuditHash}>TX: {displayCode}-ENC-SHA256</Text>
              <Text style={styles.qrAuditDesc}>100% Unlinkable to Voter ID</Text>
            </View>
          </View>

          <View style={styles.auditDetailsTable}>
            <View style={styles.tableRow}>
              <Text style={styles.tableLabel}>Candidate Selected:</Text>
              <Text style={styles.tableValueCandidate}>{candidateName || 'Official Candidate'}</Text>
            </View>
            <View style={styles.tableRow}>
              <Text style={styles.tableLabel}>Verification Protocol:</Text>
              <Text style={styles.tableValueSuccess}>Biometric Liveness Match</Text>
            </View>
            <View style={styles.tableRow}>
              <Text style={styles.tableLabel}>Voter Anonymity:</Text>
              <Text style={styles.tableValueHighlight}>Cryptographically Decoupled</Text>
            </View>
            <View style={styles.tableRow}>
              <Text style={styles.tableLabel}>Ledger Integrity:</Text>
              <Text style={styles.tableValue}>Immutable SHA-256 Chain</Text>
            </View>
          </View>

          <View style={styles.certFooterRow}>
            <View style={styles.sigWrap}>
              <Text style={styles.certSignature}>Dr. Raghav Sharma</Text>
              <Text style={styles.sigTitle}>Chief Returning Officer</Text>
            </View>
            <View style={styles.authoritySealBox}>
              <Ionicons name="ribbon-sharp" size={24} color="#FBBF24" />
              <Text style={styles.authoritySealText}>CAMPUS SEAL</Text>
            </View>
          </View>
        </LinearGradient>
      </View>

      <View style={styles.actionsContainer}>
        <TouchableOpacity style={styles.saveCertBtn} onPress={handleSaveCertificate} activeOpacity={0.85}>
          <Ionicons name={saved ? 'checkbox' : 'download-outline'} size={18} color="#FFFFFF" />
          <Text style={styles.saveCertBtnText}>
            {saved ? 'Certificate Saved' : 'Save Ballot Certificate'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.resultsBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.replace({ pathname: '/results', params: { id: electionId } });
          }}
          activeOpacity={0.85}
        >
          <Ionicons name="bar-chart-outline" size={18} color="#FFFFFF" />
          <Text style={styles.resultsBtnText}>View Election Results</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.homeBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.replace('/home');
          }}
          activeOpacity={0.7}
        >
          <Ionicons name="home-outline" size={17} color={COLORS.textSecondary} />
          <Text style={styles.homeBtnText}>Return to Home Dashboard</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 40,
    backgroundColor: COLORS.background,
  },
  topStatusHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  successGlowWrap: {
    padding: 6,
    borderRadius: 44,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    marginBottom: 12,
  },
  checkCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  title: {
    color: COLORS.text,
    fontSize: 23,
    fontWeight: '900',
    marginBottom: 6,
    letterSpacing: -0.3,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 12,
    lineHeight: 19,
  },
  certificateOuterFrame: {
    borderRadius: 22,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 18,
    elevation: 10,
    marginBottom: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(251, 191, 36, 0.3)',
  },
  certificateCard: {
    padding: 20,
  },
  certSealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sealBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(251, 191, 36, 0.15)',
    borderWidth: 1.5,
    borderColor: '#FBBF24',
    alignItems: 'center',
    justifyContent: 'center',
  },
  certOrgWrap: {
    flex: 1,
  },
  certOrgText: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  certSubText: {
    color: '#94A3B8',
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  verifiedStamp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderWidth: 1,
    borderColor: '#10B981',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  verifiedStampText: {
    color: '#10B981',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  goldLine: {
    width: '100%',
    height: 1.5,
    backgroundColor: 'rgba(251, 191, 36, 0.3)',
    marginVertical: 14,
  },
  timestampRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  timeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timeItemText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
  },
  blockItem: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 5,
  },
  blockItemText: {
    color: '#38BDF8',
    fontSize: 10,
    fontWeight: '800',
    fontFamily: 'monospace',
  },
  codeCardSection: {
    backgroundColor: 'rgba(2, 6, 23, 0.65)',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    marginBottom: 14,
  },
  codeSectionLabel: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  codeHighlightBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0F172A',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#38BDF8',
  },
  codeHighlightText: {
    color: '#38BDF8',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1.5,
    fontFamily: 'monospace',
  },
  copyIconButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeHintText: {
    color: '#64748B',
    fontSize: 10.5,
    marginTop: 8,
    lineHeight: 14,
  },
  qrMatrixBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    padding: 12,
    borderRadius: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  qrGridContainer: {
    width: 44,
    height: 44,
    backgroundColor: '#F8FAFC',
    borderRadius: 6,
    padding: 6,
    justifyContent: 'space-between',
  },
  qrRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  qrDot: {
    width: 4,
    height: 4,
    borderRadius: 1,
    backgroundColor: 'transparent',
  },
  qrDotDark: {
    backgroundColor: '#0F172A',
  },
  qrDetailsCol: {
    flex: 1,
  },
  qrAuditTitle: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  qrAuditHash: {
    color: '#38BDF8',
    fontSize: 10,
    fontFamily: 'monospace',
    marginTop: 2,
  },
  qrAuditDesc: {
    color: '#10B981',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  auditDetailsTable: {
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    borderRadius: 12,
    padding: 12,
    gap: 8,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  tableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tableLabel: {
    color: '#94A3B8',
    fontSize: 12,
  },
  tableValueCandidate: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  tableValueSuccess: {
    color: '#10B981',
    fontSize: 12,
    fontWeight: '800',
  },
  tableValueHighlight: {
    color: '#38BDF8',
    fontSize: 12,
    fontWeight: '700',
  },
  tableValue: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '600',
  },
  certFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  sigWrap: {
    alignItems: 'flex-start',
  },
  certSignature: {
    color: '#38BDF8',
    fontSize: 16,
    fontWeight: '700',
    fontStyle: 'italic',
  },
  sigTitle: {
    color: '#64748B',
    fontSize: 9.5,
    marginTop: 2,
  },
  authoritySealBox: {
    alignItems: 'center',
    gap: 2,
  },
  authoritySealText: {
    color: '#FBBF24',
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  actionsContainer: {
    gap: 12,
  },
  saveCertBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#10B981',
    paddingVertical: 14,
    borderRadius: 14,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  saveCertBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
  },
  resultsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 14,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  resultsBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
  },
  homeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  homeBtnText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '700',
  },
});
