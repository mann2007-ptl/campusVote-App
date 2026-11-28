import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Modal,
  Platform,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Haptics from '../utils/haptics';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/colors';
import { BrandLogo } from '../components/BrandLogo';
import api, { updateApiUrl, testServerHealth, getDynamicBaseUrl } from '../services/api';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function WelcomeScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [settingsModal, setSettingsModal] = useState(false);
  const [serverUrl, setServerUrl] = useState(getDynamicBaseUrl());
  const [pingStatus, setPingStatus] = useState(null);
  const [pingLoading, setPingLoading] = useState(false);

  useEffect(() => {
    if (user) {
      router.replace('/home');
    }
  }, [user]);

  const handleTestPing = async (urlToTest) => {
    setPingLoading(true);
    setPingStatus(null);
    const res = await testServerHealth(urlToTest || serverUrl);
    setPingStatus(res);
    setPingLoading(false);
  };

  const handleSaveServerUrl = async (newUrl) => {
    const updated = await updateApiUrl(newUrl);
    setServerUrl(updated);
    await handleTestPing(updated);
  };

  const navigateToAuth = (mode = 'register', role = 'voter') => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({
      pathname: '/auth',
      params: { initialMode: mode, initialRole: role },
    });
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <View style={styles.campusBadge}>
            <View style={styles.statusDot} />
            <Text style={styles.campusBadgeText}>OFFICIAL UNIVERSITY PORTAL</Text>
          </View>

          <TouchableOpacity
            style={styles.settingsIconBtn}
            onPress={() => {
              setSettingsModal(true);
              handleTestPing();
            }}
            activeOpacity={0.7}
          >
            <Ionicons name="settings-outline" size={16} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.heroSection}>
          <BrandLogo size="large" showTagline={true} />

          <Text style={styles.heroHeading}>Next-Gen Campus Democracy</Text>
          <Text style={styles.heroDescription}>
            The high-integrity student election ecosystem engineered with front-camera biometric verification, cryptographic digital voter cards, and live audit-grade ballot counting.
          </Text>
        </View>

        <View style={styles.featuresContainer}>
          <View style={styles.featureCard}>
            <View style={[styles.featureIconWrap, { backgroundColor: '#EEF2FF' }]}>
              <Ionicons name="scan-outline" size={24} color={COLORS.primary} />
            </View>
            <View style={styles.featureTextCol}>
              <View style={styles.featureHeaderRow}>
                <Text style={styles.featureTitle}>Live Face ID Biometrics</Text>
                <View style={styles.featurePill}>
                  <Text style={styles.featurePillText}>468 LANDMARKS</Text>
                </View>
              </View>
              <Text style={styles.featureDesc}>
                Front camera facial mesh analysis authenticates authentic student identity before casting ballots, preventing proxy or duplicate voting.
              </Text>
            </View>
          </View>

          <View style={styles.featureCard}>
            <View style={[styles.featureIconWrap, { backgroundColor: '#ECFDF5' }]}>
              <Ionicons name="card-outline" size={24} color="#10B981" />
            </View>
            <View style={styles.featureTextCol}>
              <View style={styles.featureHeaderRow}>
                <Text style={styles.featureTitle}>Digital Voter ID Smartcard</Text>
                <View style={[styles.featurePill, { backgroundColor: '#D1FAE5' }]}>
                  <Text style={[styles.featurePillText, { color: '#047857' }]}>3D FLIP PASS</Text>
                </View>
              </View>
              <Text style={styles.featureDesc}>
                Interactive cryptographic smartcard complete with student roll credentials, tamper-proof barcode, and commissioner security seal.
              </Text>
            </View>
          </View>

          <View style={styles.featureCard}>
            <View style={[styles.featureIconWrap, { backgroundColor: '#F0FDF4' }]}>
              <Ionicons name="qr-code-outline" size={24} color="#16A34A" />
            </View>
            <View style={styles.featureTextCol}>
              <View style={styles.featureHeaderRow}>
                <Text style={styles.featureTitle}>Instant QR Voting Booth</Text>
                <View style={[styles.featurePill, { backgroundColor: '#DCFCE7' }]}>
                  <Text style={[styles.featurePillText, { color: '#15803D' }]}>1-SEC ENTRY</Text>
                </View>
              </View>
              <Text style={styles.featureDesc}>
                Scan your classroom election QR code to instantly bypass manual codes and enter the secure voting chamber.
              </Text>
            </View>
          </View>

          <View style={styles.featureCard}>
            <View style={[styles.featureIconWrap, { backgroundColor: '#FEF3C7' }]}>
              <Ionicons name="bar-chart-outline" size={24} color="#D97706" />
            </View>
            <View style={styles.featureTextCol}>
              <View style={styles.featureHeaderRow}>
                <Text style={styles.featureTitle}>Live Turnout & Results</Text>
                <View style={[styles.featurePill, { backgroundColor: '#FDE68A' }]}>
                  <Text style={[styles.featurePillText, { color: '#B45309' }]}>REAL-TIME</Text>
                </View>
              </View>
              <Text style={styles.featureDesc}>
                Democratic turnout meter, automated vote counting, suspense countdown, and immutable receipt verification ledger.
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.actionsSection}>
          <TouchableOpacity
            style={styles.primaryActionBtn}
            onPress={() => navigateToAuth('register', 'voter')}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryActionBtnText}>Enter Portal & Register</Text>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryActionBtn}
            onPress={() => navigateToAuth('login', 'voter')}
            activeOpacity={0.8}
          >
            <Ionicons name="log-in-outline" size={18} color={COLORS.primary} />
            <Text style={styles.secondaryActionBtnText}>Sign In to Existing Account</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.commissionerLinkBtn}
            onPress={() => navigateToAuth('login', 'admin')}
            activeOpacity={0.7}
          >
            <Ionicons name="key-outline" size={14} color={COLORS.amberDark} />
            <Text style={styles.commissionerLinkText}>Election Commissioner Desk Login</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <Modal
        visible={settingsModal}
        transparent
        animationType="fade"
        onRequestClose={() => setSettingsModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleWrap}>
                <Ionicons name="server" size={18} color={COLORS.primary} />
                <Text style={styles.modalTitle}>Server Connection Settings</Text>
              </View>
              <TouchableOpacity onPress={() => setSettingsModal(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={18} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalDesc}>
              CampusVote automatically detects your computer's local Wi-Fi IP address. You can adjust the endpoint if needed.
            </Text>

            <Text style={styles.modalInputLabel}>API Base URL</Text>
            <View style={styles.modalInputWrap}>
              <TextInput
                style={styles.modalInput}
                value={serverUrl}
                onChangeText={setServerUrl}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="https://campusvote-app-1.onrender.com/api"
                placeholderTextColor={COLORS.textMuted}
              />
            </View>

            {pingStatus && (
              <View style={[styles.pingResultBox, pingStatus.success ? styles.pingSuccess : styles.pingFail]}>
                <Ionicons
                  name={pingStatus.success ? 'checkmark-circle' : 'alert-circle'}
                  size={16}
                  color={pingStatus.success ? COLORS.emerald : COLORS.rose}
                />
                <Text style={[styles.pingResultText, pingStatus.success ? styles.pingTextSuccess : styles.pingTextFail]}>
                  {pingStatus.message}
                </Text>
              </View>
            )}

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => handleTestPing(serverUrl)}
                disabled={pingLoading}
                activeOpacity={0.7}
              >
                <Ionicons name="pulse" size={15} color={COLORS.textSecondary} />
                <Text style={styles.modalCancelBtnText}>Test Ping</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalSaveBtn}
                onPress={async () => {
                  await handleSaveServerUrl(serverUrl);
                  setSettingsModal(false);
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.modalSaveBtnText}>Save & Apply</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 48,
    paddingBottom: 40,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  campusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: COLORS.emerald,
  },
  campusBadgeText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  settingsIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  heroSection: {
    alignItems: 'center',
    marginBottom: 28,
  },
  heroHeading: {
    fontSize: 26,
    fontWeight: '900',
    color: COLORS.textPrimary,
    textAlign: 'center',
    marginTop: 18,
    marginBottom: 8,
  },
  heroDescription: {
    fontSize: 14.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 8,
  },
  featuresContainer: {
    gap: 12,
    marginBottom: 28,
  },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
    gap: 14,
  },
  featureIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureTextCol: {
    flex: 1,
  },
  featureHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  featureTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  featurePill: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  featurePillText: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.5,
  },
  featureDesc: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  actionsSection: {
    gap: 12,
    alignItems: 'center',
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: COLORS.primary,
    width: '100%',
    paddingVertical: 15,
    borderRadius: 16,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryActionBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    width: '100%',
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  secondaryActionBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  commissionerLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  commissionerLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.amberDark,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  modalCard: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 14,
    elevation: 6,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  modalTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: COLORS.text,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginBottom: 14,
  },
  modalInputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
  },
  modalInputWrap: {
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  modalInput: {
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
    fontFamily: 'monospace',
  },
  pingResultBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 8,
    marginBottom: 14,
  },
  pingSuccess: {
    backgroundColor: COLORS.tintEmerald,
  },
  pingFail: {
    backgroundColor: COLORS.tintRose,
  },
  pingResultText: {
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  pingTextSuccess: {
    color: COLORS.emerald,
  },
  pingTextFail: {
    color: COLORS.rose,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceLight,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalCancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  modalSaveBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
  },
  modalSaveBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.white,
  },
});
