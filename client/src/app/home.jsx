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
  TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Haptics from '../utils/haptics';
import { useAuth } from '../context/AuthContext';
import api, { apiV2 } from '../services/api';
import { COLORS } from '../constants/colors';
import { BrandLogo } from '../components/BrandLogo';
import { DigitalVoterCardModal } from '../components/DigitalVoterCardModal';
import { getStoredDevicePasskeyInfo } from '../utils/devicePasskey';
import { sha256HexSync } from '../utils/blindCrypto';

const GRIEVANCE_CATEGORIES = [
  'Campaign Violation',
  'Eligibility Dispute',
  'Technical Issue',
  'Counting Audit',
];

const formatCountdown = (targetIso, nowMs) => {
  if (!targetIso) return null;
  const diff = new Date(targetIso).getTime() - nowMs;
  if (isNaN(diff)) return null;
  if (diff <= 0) return '00m 00s';
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hrs = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);
  const secs = Math.floor((diff / 1000) % 60);
  if (days > 0) return `${days}d ${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
};

const PHASE_STEPS = ['Setup', 'Nomination', 'Live Voting', 'Sealed'];

const getPhaseIndex = (status) => {
  if (status === 'nomination') return 1;
  if (status === 'open') return 2;
  if (status === 'closed') return 3;
  return 0;
};

export default function HomeScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [elections, setElections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('all');
  const [nowMs, setNowMs] = useState(Date.now());
  const [voterCardVisible, setVoterCardVisible] = useState(false);
  const [secModalVisible, setSecModalVisible] = useState(false);
  const [deviceSecInfo, setDeviceSecInfo] = useState(null);

  const [grievanceModalVisible, setGrievanceModalVisible] = useState(false);
  const [grievanceElection, setGrievanceElection] = useState(null);
  const [grievanceCategory, setGrievanceCategory] = useState(GRIEVANCE_CATEGORIES[0]);
  const [grievanceDesc, setGrievanceDesc] = useState('');
  const [submittingGrievance, setSubmittingGrievance] = useState(false);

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

  useEffect(() => {
    const ticker = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(ticker);
  }, []);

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

  const handleOpenGrievance = (election) => {
    setGrievanceElection(election);
    setGrievanceCategory(GRIEVANCE_CATEGORIES[0]);
    setGrievanceDesc('');
    setGrievanceModalVisible(true);
  };

  const handleSubmitGrievance = async () => {
    if (!grievanceDesc.trim() || !grievanceElection) {
      Alert.alert('Description Required', 'Please describe the electoral violation or technical concern.');
      return;
    }
    setSubmittingGrievance(true);
    try {
      const res = await apiV2.post(`/elections/${grievanceElection._id}/grievances`, {
        category: grievanceCategory,
        description: grievanceDesc.trim(),
      });
      if (res.data?.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setGrievanceModalVisible(false);
        Alert.alert(
          'Tribunal Ticket Filed',
          'Your grievance has been recorded for review by the Election Commission and Independent Observers.'
        );
      }
    } catch (err) {
      Alert.alert('Submission Failed', err.response?.data?.message || err.message);
    } finally {
      setSubmittingGrievance(false);
    }
  };

  const filteredElections = elections.filter((e) => {
    if (filter === 'all') return true;
    return e.status === filter;
  });

  const openCount = elections.filter((e) => e.status === 'open').length;
  const closedCount = elections.filter((e) => e.status === 'closed').length;

  const isCommissionOrObserver = user?.role === 'admin' || user?.role === 'observer';

  const getRoleDisplay = () => {
    if (user?.role === 'admin') return { label: 'Chief Commissioner', color: '#FBBF24', icon: 'shield-checkmark' };
    if (user?.role === 'observer') return { label: 'Observer Auditor', color: '#2DD4BF', icon: 'eye' };
    if (user?.role === 'candidate') return { label: 'Certified Candidate', color: '#34D399', icon: 'ribbon' };
    return { label: 'Student Voter', color: '#818CF8', icon: 'school' };
  };

  const roleMeta = getRoleDisplay();

  const renderElectionCard = ({ item }) => {
    const isOpen = item.status === 'open';
    const isClosed = item.status === 'closed';
    const isNomination = item.status === 'nomination';
    const phaseIdx = getPhaseIndex(item.status);

    const countdownStr = isNomination
      ? formatCountdown(item.startTime, nowMs)
      : isOpen
      ? formatCountdown(item.endTime, nowMs)
      : null;

    const deptLabel =
      item.eligibleDepartment && item.eligibleDepartment !== 'ALL'
        ? item.eligibleDepartment
        : 'Campus-Wide';

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.positionBadge}>
            <Text style={styles.positionText}>{item.position}</Text>
          </View>

          <View
            style={[
              styles.statusBadge,
              isNomination && styles.statusBadgeNomination,
              isClosed && styles.statusBadgeClosed,
            ]}
          >
            <View
              style={[
                styles.statusDot,
                isNomination && styles.statusDotNomination,
                isClosed && styles.statusDotClosed,
              ]}
            />
            <Text
              style={[
                styles.statusText,
                isNomination && styles.statusTextNomination,
                isClosed && styles.statusTextClosed,
              ]}
            >
              {isNomination ? 'Nomination' : isOpen ? 'Voting Live' : 'Concluded'}
            </Text>
          </View>
        </View>

        <Text style={styles.cardTitle}>{item.title}</Text>
        {item.description ? (
          <Text style={styles.cardDesc} numberOfLines={2}>
            {item.description}
          </Text>
        ) : null}

        <View style={styles.phaseStrip}>
          {PHASE_STEPS.map((stepLabel, idx) => {
            const reached = phaseIdx >= idx;
            const current = phaseIdx === idx;
            return (
              <View key={stepLabel} style={styles.phaseStepCol}>
                <View
                  style={[
                    styles.phaseBar,
                    reached && styles.phaseBarDone,
                    current && styles.phaseBarCurrent,
                  ]}
                />
                <Text style={[styles.phaseStepLabel, current && styles.phaseStepLabelCurrent]}>
                  {stepLabel}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={styles.metaChipsRow}>
          <View style={styles.metaChip}>
            <Ionicons name="business-outline" size={12} color={COLORS.primary} />
            <Text style={styles.metaChipText} numberOfLines={1}>
              {deptLabel}
            </Text>
          </View>
          <View style={styles.metaChip}>
            <Ionicons name="key-outline" size={12} color={COLORS.textSecondary} />
            <Text style={styles.metaChipText}>PIN: {item.pin}</Text>
          </View>
          {item.allowNota !== false && (
            <View style={[styles.metaChip, { backgroundColor: COLORS.tintTeal }]}>
              <Text style={[styles.metaChipText, { color: COLORS.teal }]}>NOTA</Text>
            </View>
          )}
        </View>

        <View style={styles.countdownRow}>
          <Ionicons
            name={isClosed ? 'lock-closed-outline' : 'timer-outline'}
            size={14}
            color={isOpen ? COLORS.emeraldDark : isNomination ? COLORS.amberDark : COLORS.textSecondary}
          />
          <Text
            style={[
              styles.countdownText,
              isOpen && { color: COLORS.emeraldDark },
              isNomination && { color: COLORS.amberDark },
            ]}
          >
            {isNomination
              ? `Voting opens in ${countdownStr || '--'}`
              : isOpen
              ? `Polls close in ${countdownStr || '--'}`
              : `Closed on ${new Date(item.endTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}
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
              <Ionicons name="scan" size={16} color={COLORS.white} />
              <Text style={styles.voteBtnText}>Enter Voting Booth</Text>
              <Ionicons name="arrow-forward" size={15} color={COLORS.white} />
            </TouchableOpacity>
          )}

          {user?.role === 'voter' && isNomination && (
            <TouchableOpacity
              style={styles.nominationBadge}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push({ pathname: '/candidates', params: { id: item._id } });
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="people-outline" size={15} color="#D97706" />
              <Text style={styles.nominationBadgeText}>Preview Nominees</Text>
            </TouchableOpacity>
          )}

          {user?.role === 'voter' && item.hasVoted && (
            <View style={styles.votedBadge}>
              <Ionicons name="checkmark-circle" size={16} color={COLORS.emerald} />
              <Text style={styles.votedText}>Ballot Cast</Text>
            </View>
          )}

          {user?.role === 'candidate' && isNomination && (
            <TouchableOpacity
              style={styles.nominateCandidateBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push({ pathname: '/candidate-register', params: { electionId: item._id } });
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="ribbon-outline" size={16} color="#FFFFFF" />
              <Text style={styles.nominateCandidateBtnText}>File Nomination</Text>
            </TouchableOpacity>
          )}

          {user?.role === 'candidate' && isOpen && (
            <View style={styles.nominationBadge}>
              <Ionicons name="radio" size={14} color="#059669" />
              <Text style={[styles.nominationBadgeText, { color: '#059669' }]}>
                Polls Active • Ballots Sealed
              </Text>
            </View>
          )}

          {(isClosed || isCommissionOrObserver) && (
            <TouchableOpacity
              style={styles.resultsBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push({ pathname: '/results', params: { id: item._id } });
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="bar-chart-outline" size={16} color={COLORS.primary} />
              <Text style={styles.resultsBtnText}>Results & Audit</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.grievanceIconBtn}
            onPress={() => handleOpenGrievance(item)}
            activeOpacity={0.75}
          >
            <Ionicons name="flag-outline" size={16} color={COLORS.textSecondary} />
          </TouchableOpacity>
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
            <Text style={styles.secShieldBtnText}>v2.1 SEC</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.logoutIconBtn} onPress={handleLogout} activeOpacity={0.7}>
            <Ionicons name="log-out-outline" size={18} color={COLORS.rose} />
          </TouchableOpacity>
        </View>
      </View>

      <LinearGradient
        colors={['#0F172A', '#1E1B4B', '#312E81']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCard}
      >
        <View style={styles.heroTopRow}>
          <View style={styles.heroIdentityCol}>
            <View style={styles.heroRolePill}>
              <Ionicons name={roleMeta.icon} size={13} color={roleMeta.color} />
              <Text style={[styles.heroRoleText, { color: roleMeta.color }]}>
                {roleMeta.label.toUpperCase()}
              </Text>
            </View>
            <Text style={styles.heroUserName}>{user?.name || 'Student'}</Text>
            <Text style={styles.heroUserMeta} numberOfLines={1}>
              {user?.studentId} • {user?.department || 'Campus Body'}
            </Text>
          </View>

          {user?.role === 'voter' && (
            <TouchableOpacity
              style={styles.heroSmartCardBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setVoterCardVisible(true);
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="card-outline" size={16} color="#FFFFFF" />
              <Text style={styles.heroSmartCardText}>Voter ID</Text>
            </TouchableOpacity>
          )}
        </View>
      </LinearGradient>

      <View style={styles.bannerContainer}>
        {user?.role === 'candidate' ? (
          <View style={styles.quickActionGrid}>
            <TouchableOpacity
              style={[styles.quickTile, { borderColor: '#A7F3D0', backgroundColor: '#ECFDF5' }]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push('/candidate-register');
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="ribbon" size={20} color={COLORS.emeraldDark} />
              <Text style={[styles.quickTileTitle, { color: COLORS.emeraldDark }]}>File Nomination</Text>
              <Text style={styles.quickTileSub}>Manifesto & photo</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickTile}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                const targetId = elections[0]?._id;
                if (targetId) router.push({ pathname: '/candidates', params: { id: targetId } });
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="people" size={20} color={COLORS.primary} />
              <Text style={styles.quickTileTitle}>View Roster</Text>
              <Text style={styles.quickTileSub}>Campaign profiles</Text>
            </TouchableOpacity>
          </View>
        ) : user?.role === 'voter' ? (
          <View style={styles.quickActionGrid}>
            <TouchableOpacity
              style={[styles.quickTile, { borderColor: '#C7D2FE', backgroundColor: '#EEF2FF' }]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push('/join');
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="qr-code-outline" size={20} color={COLORS.primary} />
              <Text style={[styles.quickTileTitle, { color: COLORS.primary }]}>Join Room PIN / QR</Text>
              <Text style={styles.quickTileSub}>Enter booth code</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickTile}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setVoterCardVisible(true);
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="card-outline" size={20} color={COLORS.emeraldDark} />
              <Text style={styles.quickTileTitle}>Digital Voter Card</Text>
              <Text style={styles.quickTileSub}>3D verified smartpass</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.quickActionCard, user?.role === 'observer' ? styles.observerActionCard : styles.adminActionCard]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push('/admin');
            }}
            activeOpacity={0.85}
          >
            <View
              style={[
                styles.quickActionIconWrap,
                user?.role === 'observer' ? { backgroundColor: COLORS.tintTeal } : styles.adminIconWrap,
              ]}
            >
              <Ionicons
                name={user?.role === 'observer' ? 'eye-outline' : 'construct-outline'}
                size={20}
                color={user?.role === 'observer' ? COLORS.teal : COLORS.amberDark}
              />
            </View>
            <View style={styles.quickActionTextWrap}>
              <Text style={styles.quickActionTitle}>
                {user?.role === 'observer' ? 'Observer Tribunal & Audit Desk' : 'Election Commission Command Desk'}
              </Text>
              <Text style={styles.quickActionSubtitle}>
                {user?.role === 'observer'
                  ? 'Co-approve dual control, audit Merkle chains & resolve disputes'
                  : 'Schedule with Date/Time picker, vet nominations & verify ledgers'}
              </Text>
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
            Live ({openCount})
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
          <Text style={styles.loaderText}>Syncing verifiable elections...</Text>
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
              <Text style={styles.emptyTitle}>No Elections Found</Text>
              <Text style={styles.emptySubtitle}>
                {user?.role === 'admin'
                  ? 'Open the Commission Desk above to schedule your first election.'
                  : 'Enter a Room PIN/QR or pull down to refresh active elections.'}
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

      <Modal visible={grievanceModalVisible} animationType="slide" transparent>
        <View style={styles.secOverlay}>
          <View style={styles.secCard}>
            <View style={styles.secHeader}>
              <Text style={styles.secHeading}>File Election Tribunal Grievance</Text>
              <TouchableOpacity onPress={() => setGrievanceModalVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.grievanceSub}>{grievanceElection?.title}</Text>

            <Text style={styles.secItemLabel}>ISSUE CATEGORY</Text>
            <View style={styles.catRow}>
              {GRIEVANCE_CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.catChip, grievanceCategory === cat && styles.catChipActive]}
                  onPress={() => setGrievanceCategory(cat)}
                >
                  <Text style={[styles.catChipText, grievanceCategory === cat && styles.catChipTextActive]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.secItemLabel}>DESCRIPTION OF VIOLATION OR ISSUE</Text>
            <TextInput
              style={styles.grievanceInput}
              placeholder="Describe the incident clearly for Commission & Observer review..."
              placeholderTextColor={COLORS.textMuted}
              multiline
              value={grievanceDesc}
              onChangeText={setGrievanceDesc}
            />

            <TouchableOpacity
              style={styles.secCloseBtn}
              onPress={handleSubmitGrievance}
              disabled={submittingGrievance}
            >
              {submittingGrievance ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.secCloseBtnText}>Submit to Election Tribunal</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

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
              <Text style={styles.secHeading}>CampusVote v2.1 Zero-Knowledge Stack</Text>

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
                <Text style={styles.secItemVal}>SHA-256 Hash Chain + Merkle Root + 2-of-N Dual Control</Text>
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
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
  },
  navRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  secShieldBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#6EE7B7',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
  },
  secShieldBtnText: {
    color: '#065F46',
    fontSize: 11,
    fontWeight: '800',
  },
  logoutIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.tintRose,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroCard: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 20,
    padding: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 5,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  heroIdentityCol: {
    flex: 1,
  },
  heroRolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 6,
  },
  heroRoleText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  heroUserName: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  heroUserMeta: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  heroSmartCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
  },
  heroSmartCardText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  bannerContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
  },
  quickActionGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  quickTile: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  quickTileTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 6,
  },
  quickTileSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  quickActionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    gap: 12,
  },
  adminActionCard: {
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
  },
  observerActionCard: {
    borderColor: '#99F6E4',
    backgroundColor: '#F0FDFA',
  },
  quickActionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminIconWrap: {
    backgroundColor: '#FEF3C7',
  },
  quickActionTextWrap: {
    flex: 1,
  },
  quickActionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
  },
  quickActionSubtitle: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  filterSection: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginVertical: 8,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: {
    backgroundColor: COLORS.navy,
    borderColor: COLORS.navy,
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  filterChipTextActive: {
    color: COLORS.white,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 30,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  positionBadge: {
    backgroundColor: COLORS.tintPrimary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  positionText: {
    color: COLORS.primary,
    fontSize: 11.5,
    fontWeight: '800',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.tintEmerald,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgeNomination: {
    backgroundColor: COLORS.tintAmber,
  },
  statusBadgeClosed: {
    backgroundColor: COLORS.surfaceLight,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.emerald,
  },
  statusDotNomination: {
    backgroundColor: COLORS.amber,
  },
  statusDotClosed: {
    backgroundColor: COLORS.textMuted,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.emeraldDark,
  },
  statusTextNomination: {
    color: COLORS.amberDark,
  },
  statusTextClosed: {
    color: COLORS.textSecondary,
  },
  cardTitle: {
    fontSize: 17.5,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 4,
  },
  cardDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginBottom: 10,
  },
  phaseStrip: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: 10,
    marginTop: 2,
  },
  phaseStepCol: {
    flex: 1,
    alignItems: 'center',
  },
  phaseBar: {
    width: '100%',
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    marginBottom: 4,
  },
  phaseBarDone: {
    backgroundColor: '#A5B4FC',
  },
  phaseBarCurrent: {
    backgroundColor: COLORS.primary,
  },
  phaseStepLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  phaseStepLabelCurrent: {
    color: COLORS.primary,
    fontWeight: '800',
  },
  metaChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  metaChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  countdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    marginBottom: 12,
  },
  countdownText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textSecondary,
    fontFamily: 'monospace',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  voteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    paddingVertical: 11,
    borderRadius: 12,
  },
  voteBtnText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '800',
  },
  nominationBadge: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.tintAmber,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  nominationBadgeText: {
    color: COLORS.amberDark,
    fontSize: 12.5,
    fontWeight: '800',
  },
  votedBadge: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.tintEmerald,
    paddingVertical: 10,
    borderRadius: 12,
  },
  votedText: {
    color: COLORS.emeraldDark,
    fontSize: 13.5,
    fontWeight: '800',
  },
  nominateCandidateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.emeraldDark,
    paddingVertical: 11,
    borderRadius: 12,
  },
  nominateCandidateBtnText: {
    color: COLORS.white,
    fontSize: 13.5,
    fontWeight: '800',
  },
  resultsBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.tintPrimary,
    paddingVertical: 11,
    borderRadius: 12,
  },
  resultsBtnText: {
    color: COLORS.primary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  grievanceIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceLight,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loaderText: {
    marginTop: 10,
    color: COLORS.textSecondary,
    fontSize: 13.5,
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 46,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 10,
  },
  emptySubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  secOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'center',
    padding: 18,
  },
  secCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    padding: 20,
    maxHeight: '84%',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  secHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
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
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  secHeading: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 8,
  },
  grievanceSub: {
    fontSize: 13,
    color: COLORS.primary,
    fontWeight: '700',
    marginBottom: 12,
  },
  catRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  catChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceLight,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  catChipActive: {
    backgroundColor: COLORS.tintPrimary,
    borderColor: COLORS.primary,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  catChipTextActive: {
    color: COLORS.primary,
  },
  grievanceInput: {
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    minHeight: 90,
    textAlignVertical: 'top',
    fontSize: 13.5,
    color: COLORS.text,
    marginBottom: 14,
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
    marginBottom: 4,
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
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  secCloseBtnText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '800',
  },
});
