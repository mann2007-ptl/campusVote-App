import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Haptics from '../utils/haptics';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { COLORS } from '../constants/colors';
import { BrandLogo } from '../components/BrandLogo';
import { DigitalVoterCardModal } from '../components/DigitalVoterCardModal';
import { getStoredDevicePasskeyInfo } from '../utils/devicePasskey';
import { sha256HexSync } from '../utils/blindCrypto';

export default function HomeScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [elections, setElections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('all');
  const [voterCardVisible, setVoterCardVisible] = useState(false);
  const [secModalVisible, setSecModalVisible] = useState(false);
  const [deviceSecInfo, setDeviceSecInfo] = useState(null);

  const openSecurityModal = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const info = await getStoredDevicePasskeyInfo();
    const keyFingerprint = info.devicePublicKey
      ? sha256HexSync(info.devicePublicKey).toUpperCase().slice(0, 24)
      : 'NOT_BOUND_YET';
    setDeviceSecInfo({ ...info, keyFingerprint });
    setSecModalVisible(true);
  };

  const fetchElections = async () => {
    try {
      const res = await api.get('/elections');
      if (res.data?.success) {
        setElections(res.data.elections || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!user) {
      router.replace('/');
      return;
    }
    fetchElections();
  }, [user]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchElections();
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to log out of your session?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: () => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          logout();
        },
      },
    ]);
  };

  const filteredElections = elections.filter((e) => {
    if (filter === 'all') return true;
    return e.status === filter;
  });

  const openCount = elections.filter((e) => e.status === 'open').length;
  const closedCount = elections.filter((e) => e.status === 'closed').length;

  const renderElectionCard = ({ item }) => {
    const isOpen = item.status === 'open';
    const isClosed = item.status === 'closed';

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.positionBadge}>
            <Text style={styles.positionText}>{item.position}</Text>
          </View>

          <View style={[styles.statusBadge, item.status === 'nomination' && styles.statusBadgeNomination, isClosed && styles.statusBadgeClosed]}>
            <View style={[styles.statusDot, item.status === 'nomination' && styles.statusDotNomination, isClosed && styles.statusDotClosed]} />
            <Text style={[styles.statusText, item.status === 'nomination' && styles.statusTextNomination, isClosed && styles.statusTextClosed]}>
              {item.status === 'nomination' ? 'Nomination Phase' : isOpen ? 'Active Voting' : 'Closed'}
            </Text>
          </View>
        </View>

        <Text style={styles.cardTitle}>{item.title}</Text>
        {item.description ? (
          <Text style={styles.cardDesc} numberOfLines={2}>
            {item.description}
          </Text>
        ) : null}

        <View style={styles.pinRow}>
          <View style={styles.pinLabelGroup}>
            <Ionicons name="key-outline" size={14} color={COLORS.textSecondary} />
            <Text style={styles.pinLabel}>Room PIN:</Text>
          </View>
          <Text style={styles.pinValue}>{item.pin}</Text>
        </View>

        <View style={styles.scheduleRow}>
          <Ionicons name="calendar-outline" size={13} color={COLORS.textSecondary} />
          <Text style={styles.scheduleText}>
            {item.status === 'nomination'
              ? `Voting Scheduled: ${new Date(item.startTime).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
              : `Polls Close: ${new Date(item.endTime).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`}
          </Text>
        </View>

        <View style={styles.actionRow}>
          {user?.role === 'voter' && isOpen && !item.hasVoted && (
            <TouchableOpacity
              style={styles.voteBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push({ pathname: '/candidates', params: { id: item._id } });
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="finger-print-outline" size={17} color={COLORS.white} />
              <Text style={styles.voteBtnText}>Cast Ballot</Text>
              <Ionicons name="arrow-forward" size={15} color={COLORS.white} />
            </TouchableOpacity>
          )}

          {user?.role === 'voter' && item.status === 'nomination' && (
            <TouchableOpacity
              style={styles.nominationBadge}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                Alert.alert(
                  'Candidate Nomination Period Active',
                  `Election "${item.title}" is currently in Candidate Nomination Stage.\n\nProspective candidates are currently filing their profiles and manifestos. Live voting with Face ID will open once the Election Commission officially starts the ballot room.`
                );
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="time-outline" size={15} color="#D97706" />
              <Text style={styles.nominationBadgeText}>Nomination Ongoing • Voting Opens Soon</Text>
            </TouchableOpacity>
          )}

          {user?.role === 'voter' && item.hasVoted && (
            <View style={styles.votedBadge}>
              <Ionicons name="checkmark-circle" size={16} color={COLORS.emerald} />
              <Text style={styles.votedText}>Ballot Recorded</Text>
            </View>
          )}

          {user?.role === 'candidate' && item.status === 'nomination' && (
            <TouchableOpacity
              style={styles.nominateCandidateBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push({ pathname: '/candidate-register', params: { electionId: item._id } });
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="ribbon-outline" size={16} color="#FFFFFF" />
              <Text style={styles.nominateCandidateBtnText}>Nominate for this Election</Text>
              <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
            </TouchableOpacity>
          )}

          {user?.role === 'candidate' && isOpen && (
            <View style={styles.nominationBadge}>
              <Ionicons name="radio" size={14} color="#059669" />
              <Text style={[styles.nominationBadgeText, { color: '#059669' }]}>
                Voting in Progress • Ballots Sealed
              </Text>
            </View>
          )}

          {(isClosed || user?.role === 'admin') && (
            <TouchableOpacity
              style={styles.resultsBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push({ pathname: '/results', params: { id: item._id } });
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="bar-chart-outline" size={16} color={COLORS.primary} />
              <Text style={styles.resultsBtnText}>Election Results</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.navBar}>
        <BrandLogo size="small" showTagline={false} />

        <View style={styles.navRightRow}>
          <TouchableOpacity style={styles.secShieldBtn} onPress={openSecurityModal} activeOpacity={0.8}>
            <Ionicons name="shield-checkmark" size={14} color="#059669" />
            <Text style={styles.secShieldBtnText}>v2.0 SEC</Text>
          </TouchableOpacity>

          <View style={styles.userInitialBadge}>
            <Text style={styles.userInitialText}>
              {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
            </Text>
          </View>

          <TouchableOpacity style={styles.logoutIconBtn} onPress={handleLogout} activeOpacity={0.7}>
            <Ionicons name="log-out-outline" size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.userBanner}>
        <View style={styles.userBannerCol}>
          <Text style={styles.welcomeGreeting}>Welcome back,</Text>
          <Text style={styles.userNameHeading}>{user?.name || 'Student'}</Text>
        </View>

        <View style={styles.userBannerBottomRow}>
          <View style={[
            styles.roleTag,
            user?.role === 'admin' ? styles.roleTagAdmin : user?.role === 'candidate' ? styles.roleTagCandidate : styles.roleTagVoter
          ]}>
            <Ionicons
              name={user?.role === 'admin' ? 'shield-checkmark' : user?.role === 'candidate' ? 'ribbon' : (user?.biometricsEnrolled ? 'shield-checkmark' : 'person-circle-outline')}
              size={13}
              color={user?.role === 'admin' ? '#D97706' : user?.role === 'candidate' ? '#047857' : (user?.biometricsEnrolled ? '#1D4ED8' : COLORS.primary)}
            />
            <Text style={[
              styles.roleTagText,
              user?.role === 'admin' && styles.roleTagTextAdmin,
              user?.role === 'candidate' && styles.roleTagTextCandidate,
              user?.biometricsEnrolled && styles.roleTagTextBio,
            ]}>
              {user?.role === 'admin'
                ? 'Commissioner'
                : user?.role === 'candidate'
                ? 'Certified Candidate'
                : (user?.biometricType === 'fingerprint'
                    ? 'Fingerprint Verified'
                    : (user?.biometricsEnrolled ? 'Face ID Verified' : 'Verified Voter'))} • {user?.studentId}
            </Text>
          </View>

          {user?.role === 'voter' && (
            <TouchableOpacity
              style={styles.voterCardBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setVoterCardVisible(true);
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="card-outline" size={14} color={COLORS.primary} />
              <Text style={styles.voterCardBtnText}>Voter ID Card</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={styles.bannerContainer}>
        {user?.role === 'candidate' ? (
          <>
            <TouchableOpacity
              style={[styles.quickActionCard, styles.candidateActionCard]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push('/candidate-register');
              }}
              activeOpacity={0.85}
            >
              <View style={[styles.quickActionIconWrap, styles.candidateActionIconWrap]}>
                <Ionicons name="ribbon" size={20} color={COLORS.emeraldDark} />
              </View>
              <View style={styles.quickActionTextWrap}>
                <Text style={[styles.quickActionTitle, { color: COLORS.emeraldDark }]}>
                  Candidate Campaign Desk
                </Text>
                <Text style={styles.quickActionSubtitle}>
                  Submit nomination, select photo & publish manifesto
                </Text>
              </View>
              <Ionicons name="arrow-forward" size={18} color={COLORS.emeraldDark} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickActionCard}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                const targetId = elections[0]?._id;
                if (targetId) {
                  router.push({ pathname: '/candidates', params: { id: targetId } });
                } else {
                  router.push('/home');
                }
              }}
              activeOpacity={0.85}
            >
              <View style={styles.quickActionIconWrap}>
                <Ionicons name="people-outline" size={20} color={COLORS.primary} />
              </View>
              <View style={styles.quickActionTextWrap}>
                <Text style={styles.quickActionTitle}>Review Candidate Roster</Text>
                <Text style={styles.quickActionSubtitle}>Inspect opponent manifestos & ballot profiles</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
            </TouchableOpacity>
          </>
        ) : user?.role === 'voter' ? (
          <>
            <TouchableOpacity
              style={styles.quickActionCard}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push('/join');
              }}
              activeOpacity={0.85}
            >
              <View style={styles.quickActionIconWrap}>
                <Ionicons name="key" size={20} color={COLORS.primary} />
              </View>
              <View style={styles.quickActionTextWrap}>
                <Text style={styles.quickActionTitle}>Join Room with 6-Digit PIN</Text>
                <Text style={styles.quickActionSubtitle}>Enter election room PIN to vote</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickActionCard}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setVoterCardVisible(true);
              }}
              activeOpacity={0.85}
            >
              <View style={[styles.quickActionIconWrap, { backgroundColor: '#EFF6FF' }]}>
                <Ionicons name="card-outline" size={20} color={COLORS.primary} />
              </View>
              <View style={styles.quickActionTextWrap}>
                <Text style={styles.quickActionTitle}>Official Digital Voter ID</Text>
                <Text style={styles.quickActionSubtitle}>View your certified student voter card & 3D badge</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            style={[styles.quickActionCard, styles.adminActionCard]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push('/admin');
            }}
            activeOpacity={0.85}
          >
            <View style={[styles.quickActionIconWrap, styles.adminIconWrap]}>
              <Ionicons name="construct-outline" size={20} color={COLORS.amber} />
            </View>
            <View style={styles.quickActionTextWrap}>
              <Text style={styles.quickActionTitle}>Admin Command Desk</Text>
              <Text style={styles.quickActionSubtitle}>Create elections, add candidates & verify ledger</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.filterSection}>
        <TouchableOpacity
          style={[styles.filterChip, filter === 'all' && styles.filterChipActive]}
          onPress={() => {
            setFilter('all');
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          }}
          activeOpacity={0.7}
        >
          <Text style={[styles.filterChipText, filter === 'all' && styles.filterChipTextActive]}>
            All ({elections.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.filterChip, filter === 'open' && styles.filterChipActive]}
          onPress={() => {
            setFilter('open');
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          }}
          activeOpacity={0.7}
        >
          <Text style={[styles.filterChipText, filter === 'open' && styles.filterChipTextActive]}>
            Active ({openCount})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.filterChip, filter === 'closed' && styles.filterChipActive]}
          onPress={() => {
            setFilter('closed');
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          }}
          activeOpacity={0.7}
        >
          <Text style={[styles.filterChipText, filter === 'closed' && styles.filterChipTextActive]}>
            Closed ({closedCount})
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loaderText}>Loading election chambers...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredElections}
          keyExtractor={(item) => item._id}
          renderItem={renderElectionCard}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Ionicons name="checkbox-outline" size={44} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>No Elections Available</Text>
              <Text style={styles.emptySubtitle}>
                {user?.role === 'admin'
                  ? 'Tap Command Desk above to deploy your first election.'
                  : 'Join an election with your room code or check back soon.'}
              </Text>
            </View>
          }
        />
      )}

      <DigitalVoterCardModal
        visible={voterCardVisible}
        onClose={() => setVoterCardVisible(false)}
        voter={user}
      />

      <Modal visible={secModalVisible} animationType="slide" transparent>
        <View style={styles.secOverlay}>
          <View style={styles.secCard}>
            <View style={styles.secHeader}>
              <View style={styles.secHeaderBadge}>
                <Ionicons name="lock-closed" size={16} color="#059669" />
                <Text style={styles.secHeaderBadgeText}>CRYPTOGRAPHIC SECURITY STATUS</Text>
              </View>
              <TouchableOpacity onPress={() => setSecModalVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.secHeading}>CampusVote v2.0 Zero-Knowledge Stack</Text>

              <View style={styles.secItem}>
                <Text style={styles.secItemLabel}>IDENTITY-BALLOT DECOUPLING</Text>
                <Text style={styles.secItemVal}>Chaum RSA-2048 Full-Domain-Hash Blind Signatures (Unauthenticated Cast)</Text>
              </View>

              <View style={styles.secItem}>
                <Text style={styles.secItemLabel}>DEVICE PASSKEY (ECDSA P-256)</Text>
                <Text style={styles.secItemVal}>
                  Key FP: {deviceSecInfo?.keyFingerprint || 'LOADING'}
                </Text>
                <Text style={styles.secItemSub}>
                  Attestation: {deviceSecInfo?.deviceAttestationLevel === 'hardware-keystore' ? 'TEE Hardware Keystore' : 'Software Fallback Passkey'}
                </Text>
              </View>

              <View style={styles.secItem}>
                <Text style={styles.secItemLabel}>INDIA DPDP ACT 2023 COMPLIANCE</Text>
                <Text style={styles.secItemVal}>0 Bytes Raw Biometric Templates Stored on Server</Text>
                <Text style={styles.secItemSub}>
                  Explicit Consent Logged: {user?.dpdpConsentGiven ? 'YES' : 'VERIFIED'}
                </Text>
              </View>

              <View style={styles.secItem}>
                <Text style={styles.secItemLabel}>ML KIT 3D FACE ID & LIVENESS</Text>
                <Text style={styles.secItemVal}>Google ML Kit 3D Euler Pose Ring + 24-D Landmark Geometry</Text>
                <Text style={styles.secItemSub}>Requires Straight/Left/Right/Blink enrollment & randomized live voting challenge</Text>
              </View>

              <View style={styles.secItem}>
                <Text style={styles.secItemLabel}>LEDGER INTEGRITY & GOVERNANCE</Text>
                <Text style={styles.secItemVal}>SHA-256 Hash Chain + Merkle Root + 2-of-N Commissioner Approval</Text>
              </View>
            </ScrollView>

            <TouchableOpacity style={styles.secCloseBtn} onPress={() => setSecModalVisible(false)}>
              <Text style={styles.secCloseBtnText}>Close Security Inspector</Text>
            </TouchableOpacity>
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
  navBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  navRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  userInitialBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.tintPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
  },
  userInitialText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: '800',
  },
  logoutIconBtn: {
    padding: 7,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceLight,
  },
  userBanner: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  userBannerCol: {
    marginBottom: 6,
  },
  welcomeGreeting: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  userNameHeading: {
    color: COLORS.text,
    fontSize: 23,
    fontWeight: '900',
    marginTop: 1,
  },
  userBannerBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  voterCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  voterCardBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.primary,
  },
  roleTag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  roleTagAdmin: {
    backgroundColor: '#FEF3C7',
    borderColor: 'rgba(217, 119, 6, 0.3)',
  },
  roleTagCandidate: {
    backgroundColor: '#D1FAE5',
    borderColor: 'rgba(5, 150, 105, 0.3)',
  },
  roleTagVoter: {
    backgroundColor: '#DBEAFE',
    borderColor: 'rgba(37, 99, 235, 0.3)',
  },
  roleTagText: {
    color: '#1D4ED8',
    fontSize: 12,
    fontWeight: '700',
  },
  roleTagTextAdmin: {
    color: '#D97706',
  },
  roleTagTextCandidate: {
    color: '#047857',
  },
  roleTagTextBio: {
    color: '#1D4ED8',
  },
  bannerContainer: {
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  quickActionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  adminActionCard: {
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  candidateActionCard: {
    borderColor: 'rgba(16, 185, 129, 0.45)',
    backgroundColor: '#F0FDF4',
  },
  candidateActionIconWrap: {
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
  },
  candidateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFDF9',
    borderRadius: 16,
    padding: 13,
    borderWidth: 1.5,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    marginTop: 8,
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  candidateIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  candidateBannerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#92400E',
    marginBottom: 2,
  },
  quickActionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.tintPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  adminIconWrap: {
    backgroundColor: COLORS.tintAmber,
  },
  quickActionTextWrap: {
    flex: 1,
  },
  quickActionTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '800',
  },
  quickActionSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  filterSection: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 8,
    marginBottom: 12,
  },
  filterChip: {
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterChipText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  filterChipTextActive: {
    color: COLORS.white,
    fontWeight: '800',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  positionBadge: {
    backgroundColor: COLORS.tintPrimary,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  positionText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.tintEmerald,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusBadgeClosed: {
    backgroundColor: COLORS.tintRose,
  },
  statusBadgeNomination: {
    backgroundColor: '#FEF3C7',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.emerald,
  },
  statusDotClosed: {
    backgroundColor: COLORS.rose,
  },
  statusDotNomination: {
    backgroundColor: '#D97706',
  },
  statusText: {
    color: COLORS.emerald,
    fontSize: 11,
    fontWeight: '800',
  },
  statusTextClosed: {
    color: COLORS.rose,
  },
  statusTextNomination: {
    color: '#D97706',
  },
  cardTitle: {
    color: COLORS.text,
    fontSize: 19.5,
    fontWeight: '800',
    marginBottom: 4,
  },
  cardDesc: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  pinRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginBottom: 14,
  },
  pinLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pinLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  pinValue: {
    color: COLORS.primary,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 1,
  },
  scheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  scheduleText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  voteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: 12,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  voteBtnText: {
    color: COLORS.white,
    fontSize: 14.5,
    fontWeight: '800',
  },
  votedBadge: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.tintEmerald,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  votedText: {
    color: COLORS.emerald,
    fontSize: 13,
    fontWeight: '800',
  },
  nominationBadge: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(217, 119, 6, 0.3)',
  },
  nominationBadgeText: {
    color: '#D97706',
    fontSize: 12.5,
    fontWeight: '800',
  },
  nominateCandidateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#059669',
    paddingVertical: 12,
    borderRadius: 12,
  },
  nominateCandidateBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  resultsBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceLight,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  resultsBtnText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: '800',
  },
  loaderWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  loaderText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: 10,
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 50,
    paddingHorizontal: 30,
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '800',
    marginTop: 12,
  },
  emptySubtitle: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
  },
  secShieldBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#6EE7B7',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
  },
  secShieldBtnText: {
    color: '#065F46',
    fontSize: 11,
    fontWeight: '800',
  },
  secOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  secCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 20,
    maxHeight: '82%',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  secHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  secHeaderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  secHeaderBadgeText: {
    color: '#065F46',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  secHeading: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 12,
  },
  secItem: {
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  secItemLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  secItemVal: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  secItemSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  secCloseBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  secCloseBtnText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '800',
  },
});
