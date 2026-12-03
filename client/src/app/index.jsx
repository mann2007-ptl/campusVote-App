import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Haptics from '../utils/haptics';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/colors';
import { BrandLogo } from '../components/BrandLogo';
import { updateApiUrl, testServerHealth, getDynamicBaseUrl } from '../services/api';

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
        <LinearGradient
          colors={['#0F172A', '#1E1B4B', '#312E81']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroBanner}
        >
          <View style={styles.topBar}>
            <View style={styles.campusBadge}>
              <View style={styles.statusDot} />
              <Text style={styles.campusBadgeText}>INSTITUTIONAL CIVIC GOVERNANCE v2.1</Text>
            </View>

            <TouchableOpacity
              style={styles.settingsIconBtn}
              onPress={() => {
                setSettingsModal(true);
                handleTestPing();
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="settings-outline" size={16} color="#E2E8F0" />
            </TouchableOpacity>
          </View>

          <View style={styles.heroInner}>
            <View style={styles.logoFrame}>
              <BrandLogo size="large" showTagline={false} />
            </View>
            <Text style={styles.heroHeading}>Verifiable Campus Elections</Text>
            <Text style={styles.heroDescription}>
              Built with Google ML Kit 3D Face ID, Chaum RSA-2048 blind signatures, hash-chained Merkle ledgers, and dual-control tribunal governance.
            </Text>

            <View style={styles.heroStatRow}>
              <View style={styles.heroStatPill}>
                <Ionicons name="shield-checkmark" size={13} color="#34D399" />
                <Text style={styles.heroStatText}>Zero Server Biometrics</Text>
              </View>
              <View style={styles.heroStatPill}>
                <Ionicons name="lock-closed" size={13} color="#38BDF8" />
                <Text style={styles.heroStatText}>DPDP 2023 Compliant</Text>
              </View>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.bodyContent}>
          <Text style={styles.sectionKicker}>FOUR-TIER DEMOCRATIC ARCHITECTURE</Text>
          <View style={styles.rolesGrid}>
            <TouchableOpacity
              style={[styles.roleMiniCard, { borderColor: '#C7D2FE' }]}
              onPress={() => navigateToAuth('register', 'voter')}
              activeOpacity={0.8}
            >
              <View style={[styles.roleMiniIcon, { backgroundColor: COLORS.tintPrimary }]}>
                <Ionicons name="school" size={18} color={COLORS.primary} />
              </View>
              <Text style={styles.roleMiniTitle}>Student Voter</Text>
              <Text style={styles.roleMiniSub}>3D Face ID, secret ballot & Merkle proof</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.roleMiniCard, { borderColor: '#A7F3D0' }]}
              onPress={() => navigateToAuth('register', 'candidate')}
              activeOpacity={0.8}
            >
              <View style={[styles.roleMiniIcon, { backgroundColor: COLORS.tintEmerald }]}>
                <Ionicons name="ribbon" size={18} color={COLORS.emeraldDark} />
              </View>
              <Text style={styles.roleMiniTitle}>Candidate</Text>
              <Text style={styles.roleMiniSub}>File vetted papers & manifesto</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.roleMiniCard, { borderColor: '#FDE68A' }]}
              onPress={() => navigateToAuth('login', 'admin')}
              activeOpacity={0.8}
            >
              <View style={[styles.roleMiniIcon, { backgroundColor: COLORS.tintAmber }]}>
                <Ionicons name="shield-checkmark" size={18} color={COLORS.amberDark} />
              </View>
              <Text style={styles.roleMiniTitle}>Commissioner</Text>
              <Text style={styles.roleMiniSub}>Schedule polls, vet candidates & seal</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.roleMiniCard, { borderColor: '#99F6E4' }]}
              onPress={() => navigateToAuth('login', 'observer')}
              activeOpacity={0.8}
            >
              <View style={[styles.roleMiniIcon, { backgroundColor: COLORS.tintTeal }]}>
                <Ionicons name="eye" size={18} color={COLORS.teal} />
              </View>
              <Text style={styles.roleMiniTitle}>Observer Auditor</Text>
              <Text style={styles.roleMiniSub}>Co-approve phases & resolve disputes</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionKicker}>CORE SECURITY GUARANTEES</Text>
          <View style={styles.featuresContainer}>
            <View style={styles.featureCard}>
              <View style={[styles.featureIconWrap, { backgroundColor: '#EEF2FF' }]}>
                <Ionicons name="scan-outline" size={22} color={COLORS.primary} />
              </View>
              <View style={styles.featureTextCol}>
                <View style={styles.featureHeaderRow}>
                  <Text style={styles.featureTitle}>ML Kit 3D Face ID Ring</Text>
                  <View style={styles.featurePill}>
                    <Text style={styles.featurePillText}>ACTIVE LIVENESS</Text>
                  </View>
                </View>
                <Text style={styles.featureDesc}>
                  Guided head-turn and blink verification matches on-device facial geometry with ECDSA P-256 hardware key assertions.
                </Text>
              </View>
            </View>

            <View style={styles.featureCard}>
              <View style={[styles.featureIconWrap, { backgroundColor: '#ECFDF5' }]}>
                <Ionicons name="git-network-outline" size={22} color={COLORS.emeraldDark} />
              </View>
              <View style={styles.featureTextCol}>
                <View style={styles.featureHeaderRow}>
                  <Text style={styles.featureTitle}>Blind Tokens & Merkle Proofs</Text>
                  <View style={[styles.featurePill, { backgroundColor: '#D1FAE5' }]}>
                    <Text style={[styles.featurePillText, { color: '#047857' }]}>UNLINKABLE</Text>
                  </View>
                </View>
                <Text style={styles.featureDesc}>
                  Chaum blind signatures decouple identity from ballot choice while SHA-256 hash chaining exposes any DB tampering.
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
              <Text style={styles.primaryActionBtnText}>Register Student Identity</Text>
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
          </View>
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
              CampusVote connects to your cloud Render instance automatically. You may override the API URL for local testing.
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
    paddingBottom: 42,
  },
  heroBanner: {
    paddingTop: 52,
    paddingBottom: 28,
    paddingHorizontal: 22,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 8,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 22,
  },
  campusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#34D399',
  },
  campusBadgeText: {
    color: '#F8FAFC',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  settingsIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  heroInner: {
    alignItems: 'center',
  },
  logoFrame: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 22,
    marginBottom: 16,
  },
  heroHeading: {
    color: '#FFFFFF',
    fontSize: 27,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -0.6,
    marginBottom: 8,
  },
  heroDescription: {
    color: '#CBD5E1',
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 8,
    marginBottom: 16,
  },
  heroStatRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  heroStatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
  },
  heroStatText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '700',
  },
  bodyContent: {
    paddingHorizontal: 20,
    paddingTop: 22,
  },
  sectionKicker: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textSecondary,
    letterSpacing: 0.9,
    marginBottom: 10,
    marginLeft: 2,
  },
  rolesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 22,
  },
  roleMiniCard: {
    width: '48.4%',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1.5,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  roleMiniIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  roleMiniTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 2,
  },
  roleMiniSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    lineHeight: 15,
  },
  featuresContainer: {
    gap: 10,
    marginBottom: 24,
  },
  featureCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
    alignItems: 'flex-start',
  },
  featureIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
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
    gap: 6,
  },
  featureTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.text,
  },
  featurePill: {
    backgroundColor: COLORS.tintPrimary,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  featurePillText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.primary,
  },
  featureDesc: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  actionsSection: {
    gap: 10,
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 15,
    borderRadius: 14,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 4,
  },
  primaryActionBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  secondaryActionBtnText: {
    color: COLORS.primary,
    fontSize: 15,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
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
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalDesc: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    marginBottom: 14,
    lineHeight: 18,
  },
  modalInputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textSecondary,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  modalInputWrap: {
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  modalInput: {
    height: 44,
    fontSize: 13.5,
    color: COLORS.text,
    fontFamily: 'monospace',
  },
  pingResultBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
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
    color: COLORS.emeraldDark,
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
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceLight,
  },
  modalCancelBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  modalSaveBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
  },
  modalSaveBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.white,
  },
});
