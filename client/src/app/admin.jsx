import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Modal,
  Alert,
  Image,
  Platform,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Haptics from '../utils/haptics';
import api, { apiV2 } from '../services/api';
import { COLORS } from '../constants/colors';
import { RoomQrModal } from '../components/RoomQrModal';
import { useAuth } from '../context/AuthContext';

const ELIGIBLE_DEPARTMENTS = [
  'ALL',
  'Computer Science & Engineering',
  'Information Technology',
  'Electronics & Comm',
  'Mechanical Engineering',
];

export default function AdminScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const isObserver = user?.role === 'observer';
  const [elections, setElections] = useState([]);
  const [loading, setLoading] = useState(true);

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Sign out of Election Commissioner session?', [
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

  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [selectedQrElection, setSelectedQrElection] = useState(null);

  const [createModal, setCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [position, setPosition] = useState('');
  const [description, setDescription] = useState('');
  const [scheduleMode, setScheduleMode] = useState('now');
  const [customStartDate, setCustomStartDate] = useState(new Date());
  const [customEndDate, setCustomEndDate] = useState(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
  const [pickerState, setPickerState] = useState({ visible: false, target: 'start', mode: 'date' });
  const [eligibleDepartment, setEligibleDepartment] = useState('ALL');
  const [allowNota, setAllowNota] = useState(true);
  const [requiredApprovals, setRequiredApprovals] = useState(2);
  const [allowSoftwareFallback, setAllowSoftwareFallback] = useState(true);

  const [chainModalVisible, setChainModalVisible] = useState(false);
  const [chainAuditLoading, setChainAuditLoading] = useState(false);
  const [chainAuditData, setChainAuditData] = useState(null);

  const [grievancesModalVisible, setGrievancesModalVisible] = useState(false);
  const [grievancesLoading, setGrievancesLoading] = useState(false);
  const [activeGrievanceElection, setActiveGrievanceElection] = useState(null);
  const [grievancesList, setGrievancesList] = useState([]);
  const [resolutionNotes, setResolutionNotes] = useState({});

  const [candidateModal, setCandidateModal] = useState(false);
  const [targetElectionId, setTargetElectionId] = useState('');
  const [candName, setCandName] = useState('');
  const [candPhoto, setCandPhoto] = useState('');
  const [candManifesto, setCandManifesto] = useState('');

  const [receiptQuery, setReceiptQuery] = useState('');
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditResult, setAuditResult] = useState(null);

  const [certModal, setCertModal] = useState(false);
  const [certData, setCertData] = useState(null);

  const fetchAdminElections = async () => {
    try {
      const res = await api.get('/elections');
      if (res.data?.success) {
        setElections(res.data.elections || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminElections();
  }, []);

  const applySchedulePreset = (preset) => {
    setScheduleMode(preset);
    const now = new Date();
    if (preset === 'now') {
      setCustomStartDate(now);
      setCustomEndDate(new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000));
    } else if (preset === '24h') {
      const s = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      setCustomStartDate(s);
      setCustomEndDate(new Date(s.getTime() + 7 * 24 * 60 * 60 * 1000));
    } else if (preset === '48h') {
      const s = new Date(now.getTime() + 48 * 60 * 60 * 1000);
      setCustomStartDate(s);
      setCustomEndDate(new Date(s.getTime() + 7 * 24 * 60 * 60 * 1000));
    }
  };

  const handlePickerChange = (event, selectedDate) => {
    if (Platform.OS === 'android') {
      setPickerState((prev) => ({ ...prev, visible: false }));
    }
    if (event?.type === 'dismissed' || !selectedDate) {
      return;
    }
    if (pickerState.target === 'start') {
      const nextStart = new Date(customStartDate);
      if (pickerState.mode === 'date') {
        nextStart.setFullYear(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
        setCustomStartDate(nextStart);
        if (Platform.OS === 'android') {
          setTimeout(() => setPickerState({ visible: true, target: 'start', mode: 'time' }), 80);
        }
      } else {
        nextStart.setHours(selectedDate.getHours(), selectedDate.getMinutes(), 0, 0);
        setCustomStartDate(nextStart);
      }
      setScheduleMode('custom');
    } else {
      const nextEnd = new Date(customEndDate);
      if (pickerState.mode === 'date') {
        nextEnd.setFullYear(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
        setCustomEndDate(nextEnd);
        if (Platform.OS === 'android') {
          setTimeout(() => setPickerState({ visible: true, target: 'end', mode: 'time' }), 80);
        }
      } else {
        nextEnd.setHours(selectedDate.getHours(), selectedDate.getMinutes(), 0, 0);
        setCustomEndDate(nextEnd);
      }
    }
  };

  const handleCreateElection = async () => {
    if (!title || !position) {
      Alert.alert('Required Fields', 'Please provide election title and position.');
      return;
    }

    if (customEndDate <= customStartDate) {
      Alert.alert('Invalid Schedule', 'Poll closing date/time must be after the voting start date/time.');
      return;
    }

    try {
      const startsInFuture = customStartDate.getTime() > Date.now() + 60 * 1000;
      const initialStatus = startsInFuture ? 'nomination' : 'open';

      const res = await apiV2.post('/elections', {
        title,
        position,
        description,
        startTime: customStartDate,
        nominationEndTime: customStartDate,
        endTime: customEndDate,
        eligibleDepartment,
        allowNota,
        status: initialStatus,
        requiredApprovals,
        allowSoftwareFallback,
      });

      if (res.data?.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        const scheduleNote = startsInFuture
          ? `Nomination Phase active until ${customStartDate.toLocaleString()}`
          : 'Voting is live immediately for eligible voters.';
        Alert.alert(
          'Cryptographic v2.1 Election Deployed!',
          `Room PIN: ${res.data.election.pin}\nEligibility: ${eligibleDepartment === 'ALL' ? 'Campus-Wide' : eligibleDepartment}\nGovernance: ${requiredApprovals === 2 ? '2-of-N Dual-Control' : 'Single Admin'}\n\n${scheduleNote}`
        );
        setCreateModal(false);
        setTitle('');
        setPosition('');
        setDescription('');
        applySchedulePreset('now');
        fetchAdminElections();
      }
    } catch (err) {
      Alert.alert('Creation Failed', err.response?.data?.message || err.message);
    }
  };

  const handleReviewCandidate = async (electionId, candidateId, nominationStatus) => {
    try {
      const res = await apiV2.patch(`/elections/${electionId}/candidates/${candidateId}/review`, {
        nominationStatus,
      });
      if (res.data?.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        fetchAdminElections();
      }
    } catch (err) {
      Alert.alert('Review Failed', err.response?.data?.message || err.message);
    }
  };

  const handleOpenGrievancesModal = async (election) => {
    setActiveGrievanceElection(election);
    setGrievancesModalVisible(true);
    setGrievancesLoading(true);
    try {
      const res = await apiV2.get(`/elections/${election._id}/grievances`);
      if (res.data?.success) {
        setGrievancesList(res.data.grievances || []);
      }
    } catch (err) {
      Alert.alert('Tribunal Error', err.response?.data?.message || err.message);
    } finally {
      setGrievancesLoading(false);
    }
  };

  const handleResolveGrievance = async (grievanceId, nextStatus) => {
    if (!activeGrievanceElection) return;
    try {
      const note = resolutionNotes[grievanceId] || `Reviewed & marked ${nextStatus} by Tribunal`;
      const res = await apiV2.patch(
        `/elections/${activeGrievanceElection._id}/grievances/${grievanceId}`,
        { status: nextStatus, resolutionNote: note }
      );
      if (res.data?.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        handleOpenGrievancesModal(activeGrievanceElection);
      }
    } catch (err) {
      Alert.alert('Tribunal Ruling Failed', err.response?.data?.message || err.message);
    }
  };

  const handleAddCandidate = async () => {
    if (!candName) {
      Alert.alert('Required Field', 'Please enter candidate name.');
      return;
    }

    try {
      const res = await api.post(`/elections/${targetElectionId}/candidates`, {
        name: candName,
        photoUrl: candPhoto || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb',
        manifesto: candManifesto.split('\n').filter((p) => p.trim().length > 0),
      });

      if (res.data?.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert('Success', 'Candidate added successfully.');
        setCandidateModal(false);
        setCandName('');
        setCandPhoto('');
        setCandManifesto('');
        fetchAdminElections();
      }
    } catch (err) {
      Alert.alert('Failed to add candidate', err.response?.data?.message || err.message);
    }
  };

  const executeGovernanceRequest = async (electionId, targetStatus, titleText, pin) => {
    try {
      const res = await apiV2.post(`/elections/${electionId}/governance/request-action`, { targetStatus });
      if (res.data?.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        if (res.data.pendingCoApproval) {
          Alert.alert(
            'Dual-Control Proposal Logged',
            `Proposal to set "${titleText}" to ${targetStatus.toUpperCase()} is recorded in the hash-chained Audit Log.\n\nA 2nd Commissioner must tap "Co-Approve" to execute.`
          );
        } else {
          Alert.alert(
            'Governance Action Executed',
            `Election "${titleText}" (${pin}) is now ${targetStatus.toUpperCase()}.`
          );
        }
        fetchAdminElections();
      }
    } catch (err) {
      Alert.alert('Governance Action Failed', err.response?.data?.message || err.message);
    }
  };

  const handleCoApproveGovernance = async (election) => {
    try {
      const res = await apiV2.post(`/elections/${election._id}/governance/approve`);
      if (res.data?.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert('Dual-Control Approved!', res.data.message || 'Election status updated.');
        fetchAdminElections();
      }
    } catch (err) {
      Alert.alert('Co-Approval Blocked', err.response?.data?.message || err.message);
    }
  };

  const handleOpenChainAudit = async (election) => {
    setChainModalVisible(true);
    setChainAuditLoading(true);
    setChainAuditData(null);
    try {
      const res = await apiV2.get(`/elections/${election._id}/audit-chain`);
      if (res.data?.success) {
        setChainAuditData({ ...res.data, title: election.title });
      }
    } catch (err) {
      Alert.alert('Audit Chain Error', err.response?.data?.message || err.message);
      setChainModalVisible(false);
    } finally {
      setChainAuditLoading(false);
    }
  };

  const handleToggleStatus = (election) => {
    const electionId = election._id;
    const currentStatus = election.status;
    const title = election.title;
    const pin = election.pin;

    if (currentStatus === 'nomination' || currentStatus === 'draft') {
      Alert.alert(
        'Open Live Voting?',
        `Request transition to LIVE VOTING for "${title}" (PIN: ${pin}). Dual-Control elections require a 2nd Commissioner co-signature.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Proceed',
            onPress: () => executeGovernanceRequest(electionId, 'open', title, pin),
          },
        ]
      );
    } else if (currentStatus === 'open') {
      Alert.alert(
        'Close Voting & Seal Merkle Root?',
        `Request closing "${title}" and finalizing the SHA-256 Merkle root + public receipt bulletin.`,
        [
          { text: 'Keep Voting Open', style: 'cancel' },
          {
            text: 'Close & Seal',
            style: 'destructive',
            onPress: () => executeGovernanceRequest(electionId, 'closed', title, pin),
          },
        ]
      );
    } else {
      Alert.alert(
        'Re-open Candidate Nomination?',
        `Request setting "${title}" back to Candidate Nomination Stage.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Request Re-open',
            onPress: () => executeGovernanceRequest(electionId, 'nomination', title, pin),
          },
        ]
      );
    }
  };

  const handleVerifyReceipt = async () => {
    if (!receiptQuery.trim()) {
      Alert.alert('Enter Code', 'Please enter a receipt code to audit.');
      return;
    }

    setAuditLoading(true);
    setAuditResult(null);

    try {
      const res = await api.get(`/elections/verify-receipt/${receiptQuery.trim()}`);
      if (res.data?.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setAuditResult(res.data);
      } else {
        setAuditResult({ verified: false, message: 'Receipt not found in ledger.' });
      }
    } catch (err) {
      setAuditResult({
        verified: false,
        message: err.response?.data?.message || 'Receipt not recognized in audit ledger.',
      });
    } finally {
      setAuditLoading(false);
    }
  };

  const handleOpenCertificate = async (election) => {
    try {
      const res = await api.get(`/elections/${election._id}/results`);
      if (res.data?.success) {
        setCertData({
          election,
          results: res.data,
          winner: res.data.winner || res.data.candidates?.[0],
        });
        setCertModal(true);
      }
    } catch (err) {
      Alert.alert('Error', 'Unable to generate victory certificate.');
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.topBarRow}>
          <View style={[styles.adminBadge, isObserver && { backgroundColor: COLORS.tintTeal, borderColor: '#99F6E4' }]}>
            <Ionicons name={isObserver ? 'eye' : 'shield-checkmark'} size={14} color={isObserver ? COLORS.teal : '#D97706'} />
            <Text style={[styles.adminBadgeText, isObserver && { color: COLORS.teal }]}>
              {isObserver ? 'OBSERVER TRIBUNAL DESK' : 'COMMISSIONER DESK'}
            </Text>
          </View>
          <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.7}>
            <Ionicons name="log-out-outline" size={15} color={COLORS.rose} />
            <Text style={styles.logoutBtnText}>Sign Out</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.auditBox}>
          <View style={styles.auditHeader}>
            <Ionicons name="search-outline" size={16} color={COLORS.primary} />
            <Text style={styles.auditTitle}>CRYPTOGRAPHIC AUDIT LEDGER</Text>
          </View>
          <Text style={styles.auditSubtitle}>
            Verify any voter receipt code against the immutable anonymous ballot ledger.
          </Text>

          <View style={styles.auditInputRow}>
            <TextInput
              style={styles.auditInput}
              placeholder="e.g. CV-2E45-F171"
              placeholderTextColor={COLORS.textMuted}
              value={receiptQuery}
              onChangeText={setReceiptQuery}
              autoCapitalize="characters"
            />
            <TouchableOpacity style={styles.auditBtn} onPress={handleVerifyReceipt} disabled={auditLoading}>
              {auditLoading ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <Text style={styles.auditBtnText}>Verify</Text>
              )}
            </TouchableOpacity>
          </View>

          {auditResult ? (
            <View
              style={[
                styles.auditResultBox,
                auditResult.verified ? styles.auditSuccess : styles.auditFail,
              ]}
            >
              <Ionicons
                name={auditResult.verified ? 'checkmark-circle' : 'close-circle'}
                size={18}
                color={auditResult.verified ? COLORS.emerald : COLORS.rose}
              />
              <View style={styles.auditResultTextCol}>
                <Text
                  style={[
                    styles.auditResultTitle,
                    auditResult.verified ? styles.textSuccess : styles.textDanger,
                  ]}
                >
                  {auditResult.verified ? 'SEALED & RECORDED IN LEDGER' : 'INVALID AUDIT CODE'}
                </Text>
                <Text style={styles.auditResultDesc}>
                  {auditResult.verified
                    ? `${auditResult.electionTitle} • ${auditResult.receiptCode}`
                    : auditResult.message}
                </Text>
              </View>
            </View>
          ) : null}
        </View>

        {!isObserver && (
          <TouchableOpacity
            style={styles.createBtn}
            onPress={() => setCreateModal(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="add-circle-outline" size={18} color={COLORS.white} />
            <Text style={styles.createBtnText}>Schedule & Deploy New Election</Text>
          </TouchableOpacity>
        )}

        <Text style={styles.sectionHeader}>MANAGE ELECTIONS ({elections.length})</Text>

        {elections.map((item) => {
          const isOpen = item.status === 'open';

          return (
            <View key={item._id} style={styles.card}>
              <View style={styles.cardTopRow}>
                <View style={styles.pinQrGroup}>
                  <View style={styles.pinPill}>
                    <Text style={styles.pinPillText}>PIN: {item.pin}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.showQrBtn}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setSelectedQrElection(item);
                      setQrModalVisible(true);
                    }}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="qr-code-outline" size={13} color={COLORS.primary} />
                    <Text style={styles.showQrBtnText}>QR</Text>
                  </TouchableOpacity>

                  <View
                    style={[
                      styles.phaseBadge,
                      item.status === 'nomination' && styles.phaseBadgeNomination,
                      item.status === 'open' && styles.phaseBadgeOpen,
                      item.status === 'closed' && styles.phaseBadgeClosed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.phaseBadgeText,
                        item.status === 'nomination' && styles.phaseBadgeTextNomination,
                        item.status === 'open' && styles.phaseBadgeTextOpen,
                        item.status === 'closed' && styles.phaseBadgeTextClosed,
                      ]}
                    >
                      {item.status === 'nomination'
                        ? 'NOMINATION'
                        : item.status === 'open'
                        ? 'VOTING LIVE'
                        : 'CLOSED'}
                    </Text>
                  </View>
                </View>

                {!isObserver && (
                  <TouchableOpacity
                    style={[
                      styles.statusToggleBtn,
                      item.status === 'open' ? styles.closeBtn : styles.openBtn,
                    ]}
                    onPress={() => handleToggleStatus(item)}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name={item.status === 'open' ? 'lock-closed' : 'lock-open'}
                      size={12}
                      color={COLORS.white}
                    />
                    <Text style={styles.statusToggleText}>
                      {item.status === 'nomination'
                        ? 'Open Voting'
                        : item.status === 'open'
                        ? 'Close Voting'
                        : 'Re-open'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              <Text style={styles.electionTitle}>{item.title}</Text>
              <Text style={styles.positionSubtitle}>{item.position}</Text>

              <View style={styles.adminScheduleRow}>
                <Ionicons name="calendar-outline" size={13} color={COLORS.textSecondary} />
                <Text style={styles.adminScheduleText}>
                  {item.status === 'nomination'
                    ? `Voting starts: ${new Date(item.startTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
                    : `Polls close: ${new Date(item.endTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`}
                </Text>
              </View>

              {item.governancePolicy?.pendingAction?.targetStatus ? (
                <View style={styles.pendingGovBanner}>
                  <View style={styles.pendingGovInfo}>
                    <Ionicons name="people-circle-outline" size={16} color="#92400E" />
                    <Text style={styles.pendingGovText}>
                      Pending Dual-Control: Set "{item.governancePolicy.pendingAction.targetStatus.toUpperCase()}" ({item.governancePolicy.pendingAction.approvals?.length || 1}/{item.governancePolicy.requiredApprovals || 2} signed)
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.coApproveBtn}
                    onPress={() => handleCoApproveGovernance(item)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.coApproveBtnText}>Co-Approve</Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              {item.candidates && item.candidates.length > 0 ? (
                <View style={styles.adminCandListWrap}>
                  <Text style={styles.adminCandListLabel}>
                    NOMINATED CANDIDATES ({item.candidates.length}):
                  </Text>
                  {item.candidates.map((cand) => {
                    const isPending = cand.nominationStatus === 'pending';
                    const isRejected = cand.nominationStatus === 'rejected';
                    return (
                      <View key={cand._id || cand.studentId} style={styles.adminCandRow}>
                        <View style={styles.adminCandAvatarWrap}>
                          {cand.photoUrl ? (
                            <Image source={{ uri: cand.photoUrl }} style={styles.adminCandAvatar} />
                          ) : (
                            <Ionicons name="person" size={13} color="#FFFFFF" />
                          )}
                        </View>
                        <View style={styles.adminCandInfoCol}>
                          <Text style={styles.adminCandName} numberOfLines={1}>
                            {cand.name}
                          </Text>
                          <Text style={styles.adminCandMeta} numberOfLines={1}>
                            {cand.studentId} • {cand.slogan || 'Candidate on Ballot'}
                          </Text>
                        </View>

                        {isPending && !isObserver ? (
                          <View style={styles.vetActionGroup}>
                            <TouchableOpacity
                              style={styles.vetApproveBtn}
                              onPress={() => handleReviewCandidate(item._id, cand._id, 'approved')}
                            >
                              <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.vetRejectBtn}
                              onPress={() => handleReviewCandidate(item._id, cand._id, 'rejected')}
                            >
                              <Ionicons name="close" size={14} color="#FFFFFF" />
                            </TouchableOpacity>
                          </View>
                        ) : (
                          <View
                            style={[
                              styles.adminCandStatusPill,
                              isPending && { backgroundColor: COLORS.tintAmber },
                              isRejected && { backgroundColor: COLORS.tintRose },
                              cand.isNota && { backgroundColor: COLORS.tintTeal },
                            ]}
                          >
                            <Text
                              style={[
                                styles.adminCandStatusPillText,
                                isPending && { color: COLORS.amberDark },
                                isRejected && { color: COLORS.rose },
                                cand.isNota && { color: COLORS.teal },
                              ]}
                            >
                              {isPending
                                ? 'PENDING'
                                : isRejected
                                ? 'REJECTED'
                                : cand.isNota
                                ? 'NOTA OPTION'
                                : 'BALLOT READY'}
                            </Text>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              ) : (
                <View style={styles.adminNoCandWrap}>
                  <Text style={styles.adminNoCandText}>No candidates nominated yet for this election.</Text>
                </View>
              )}

              <View style={styles.btnRow}>
                {!isObserver && (
                  <TouchableOpacity
                    style={styles.addCandBtn}
                    onPress={() => {
                      setTargetElectionId(item._id);
                      setCandidateModal(true);
                    }}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="person-add-outline" size={14} color={COLORS.primary} />
                    <Text style={styles.addCandText}>Add Candidate</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.viewResultsBtn}
                  onPress={() => router.push({ pathname: '/results', params: { id: item._id } })}
                  activeOpacity={0.8}
                >
                  <Ionicons name="bar-chart-outline" size={14} color={COLORS.white} />
                  <Text style={styles.viewResultsText}>Results</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.chainAuditBtn}
                  onPress={() => handleOpenChainAudit(item)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="git-branch-outline" size={14} color="#0F172A" />
                  <Text style={styles.chainAuditBtnText}>Chain</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.chainAuditBtn}
                  onPress={() => handleOpenGrievancesModal(item)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="flag-outline" size={14} color={COLORS.roseDark} />
                  <Text style={[styles.chainAuditBtnText, { color: COLORS.roseDark }]}>Disputes</Text>
                </TouchableOpacity>

                {!isOpen && !isObserver && (
                  <TouchableOpacity
                    style={styles.certBtn}
                    onPress={() => handleOpenCertificate(item)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="ribbon-outline" size={14} color={COLORS.amberDark} />
                    <Text style={styles.certBtnText}>Certificate</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>

      <Modal visible={createModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '88%' }]}>
            <Text style={styles.modalTitle}>Schedule &amp; Deploy Election</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>ELECTION TITLE</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. CS Representative 2026"
                placeholderTextColor={COLORS.textMuted}
                value={title}
                onChangeText={setTitle}
              />

              <Text style={styles.inputLabel}>POSITION</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. Class Representative"
                placeholderTextColor={COLORS.textMuted}
                value={position}
                onChangeText={setPosition}
              />

              <Text style={styles.inputLabel}>DESCRIPTION</Text>
              <TextInput
                style={[styles.modalInput, styles.textArea]}
                placeholder="Election guidelines"
                placeholderTextColor={COLORS.textMuted}
                value={description}
                onChangeText={setDescription}
                multiline
              />

              <Text style={styles.inputLabel}>QUICK SCHEDULE PRESET</Text>
              <View style={styles.scheduleChipsRow}>
                {[
                  { id: 'now', label: 'Start Immediately' },
                  { id: '24h', label: 'In 24 Hours' },
                  { id: '48h', label: 'In 48 Hours' },
                ].map((opt) => (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.scheduleChip, scheduleMode === opt.id && styles.scheduleChipActive]}
                    onPress={() => applySchedulePreset(opt.id)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.scheduleChipText, scheduleMode === opt.id && styles.scheduleChipTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>VOTING START DATE &amp; TIME PICKER</Text>
              <TouchableOpacity
                style={styles.datePickerTrigger}
                onPress={() => setPickerState({ visible: true, target: 'start', mode: 'date' })}
              >
                <Ionicons name="calendar" size={16} color={COLORS.primary} />
                <Text style={styles.datePickerTriggerText}>
                  {customStartDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} • {customStartDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </Text>
              </TouchableOpacity>

              <Text style={styles.inputLabel}>POLL CLOSING DATE &amp; TIME PICKER</Text>
              <TouchableOpacity
                style={styles.datePickerTrigger}
                onPress={() => setPickerState({ visible: true, target: 'end', mode: 'date' })}
              >
                <Ionicons name="time" size={16} color={COLORS.emeraldDark} />
                <Text style={styles.datePickerTriggerText}>
                  {customEndDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} • {customEndDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </Text>
              </TouchableOpacity>

              {pickerState.visible && (
                <DateTimePicker
                  value={pickerState.target === 'start' ? customStartDate : customEndDate}
                  mode={pickerState.mode}
                  is24Hour={false}
                  display="default"
                  onChange={handlePickerChange}
                />
              )}

              <Text style={styles.inputLabel}>ELIGIBLE VOTER DEPARTMENT</Text>
              <View style={styles.scheduleChipsRow}>
                {ELIGIBLE_DEPARTMENTS.map((dept) => (
                  <TouchableOpacity
                    key={dept}
                    style={[styles.scheduleChip, eligibleDepartment === dept && styles.scheduleChipActive]}
                    onPress={() => setEligibleDepartment(dept)}
                  >
                    <Text style={[styles.scheduleChipText, eligibleDepartment === dept && styles.scheduleChipTextActive]}>
                      {dept === 'ALL' ? 'All Departments' : dept}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>DEMOCRATIC NOTA BALLOT OPTION</Text>
              <View style={styles.scheduleChipsRow}>
                {[
                  { val: true, label: 'Include NOTA (Abstain)' },
                  { val: false, label: 'Candidates Only' },
                ].map((opt) => (
                  <TouchableOpacity
                    key={String(opt.val)}
                    style={[styles.scheduleChip, allowNota === opt.val && styles.scheduleChipActive]}
                    onPress={() => setAllowNota(opt.val)}
                  >
                    <Text style={[styles.scheduleChipText, allowNota === opt.val && styles.scheduleChipTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>COMMISSIONER GOVERNANCE THRESHOLD</Text>
              <View style={styles.scheduleChipsRow}>
                {[
                  { val: 2, label: '2-of-N Dual Control (Research)' },
                  { val: 1, label: '1-Admin Instant (Demo)' },
                ].map((opt) => (
                  <TouchableOpacity
                    key={opt.val}
                    style={[styles.scheduleChip, requiredApprovals === opt.val && styles.scheduleChipActive]}
                    onPress={() => setRequiredApprovals(opt.val)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.scheduleChipText, requiredApprovals === opt.val && styles.scheduleChipTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>DEVICE ATTESTATION POLICY</Text>
              <View style={styles.scheduleChipsRow}>
                {[
                  { val: true, label: 'Allow Legacy Software Fallback' },
                  { val: false, label: 'Hardware Keystore Strict' },
                ].map((opt) => (
                  <TouchableOpacity
                    key={String(opt.val)}
                    style={[styles.scheduleChip, allowSoftwareFallback === opt.val && styles.scheduleChipActive]}
                    onPress={() => setAllowSoftwareFallback(opt.val)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.scheduleChipText, allowSoftwareFallback === opt.val && styles.scheduleChipTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <View style={styles.modalActionRow}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setCreateModal(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSubmitBtn} onPress={handleCreateElection}>
                <Text style={styles.modalSubmitText}>Deploy</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={candidateModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Candidate</Text>

            <Text style={styles.inputLabel}>CANDIDATE FULL NAME</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. Sarah Jenkins"
              placeholderTextColor={COLORS.textMuted}
              value={candName}
              onChangeText={setCandName}
            />

            <Text style={styles.inputLabel}>PHOTO URL (OPTIONAL)</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="https://..."
              placeholderTextColor={COLORS.textMuted}
              value={candPhoto}
              onChangeText={setCandPhoto}
            />

            <Text style={styles.inputLabel}>MANIFESTO PROMISES (1 PER LINE)</Text>
            <TextInput
              style={[styles.modalInput, styles.textArea]}
              placeholder="Promise 1&#10;Promise 2&#10;Promise 3"
              placeholderTextColor={COLORS.textMuted}
              value={candManifesto}
              onChangeText={setCandManifesto}
              multiline
            />

            <View style={styles.modalActionRow}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setCandidateModal(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSubmitBtn} onPress={handleAddCandidate}>
                <Text style={styles.modalSubmitText}>Save Candidate</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={certModal} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.certCard}>
            <View style={styles.certHeader}>
              <Ionicons name="ribbon" size={32} color={COLORS.amber} />
              <Text style={styles.certOrg}>OFFICIAL ELECTION COMMISSION</Text>
              <Text style={styles.certDocTitle}>Certificate of Democratic Election</Text>
            </View>

            <View style={styles.certDivider} />

            <Text style={styles.certBodyText}>This is to officially certify that</Text>
            <Text style={styles.certWinnerName}>{certData?.winner?.name || 'Candidate'}</Text>
            <Text style={styles.certBodyText}>has been elected to the office of</Text>
            <Text style={styles.certPosition}>{certData?.election?.position || 'Representative'}</Text>

            <Text style={styles.certStats}>
              Secured: {certData?.winner?.votes || 0} Votes ({certData?.winner?.percentage || 0}%)
            </Text>

            <View style={styles.certFooter}>
              <View style={styles.certSealBox}>
                <Ionicons name="shield-checkmark" size={18} color={COLORS.emerald} />
                <Text style={styles.certSealText}>OFFICIALLY SEALED</Text>
              </View>
              <TouchableOpacity style={styles.certDoneBtn} onPress={() => setCertModal(false)}>
                <Text style={styles.certDoneText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <RoomQrModal
        visible={qrModalVisible}
        onClose={() => setQrModalVisible(false)}
        electionTitle={selectedQrElection?.title}
        roomPin={selectedQrElection?.pin}
      />

      <Modal visible={chainModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '85%' }]}>
            <Text style={styles.modalTitle}>Cryptographic Audit &amp; Logs</Text>
            {chainAuditLoading ? (
              <ActivityIndicator size="large" color={COLORS.primary} style={{ marginVertical: 24 }} />
            ) : chainAuditData ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.auditModalSub}>{chainAuditData.title}</Text>
                <View
                  style={[
                    styles.chainStatusPill,
                    chainAuditData.ballotChainValid ? styles.chainStatusOk : styles.chainStatusBad,
                  ]}
                >
                  <Text
                    style={[
                      styles.chainStatusPillText,
                      { color: chainAuditData.ballotChainValid ? COLORS.emeraldDark : COLORS.rose },
                    ]}
                  >
                    {chainAuditData.ballotChainValid
                      ? `BALLOT HASH CHAIN INTACT (${chainAuditData.totalBallots} BLOCKS)`
                      : `TAMPER DETECTED AT BLOCK #${chainAuditData.tamperedBlockIndex ?? '?'}`}
                  </Text>
                </View>

                <Text style={styles.inputLabel}>GENESIS HASH</Text>
                <Text style={styles.monoBlockText}>{chainAuditData.genesisHash || 'N/A'}</Text>

                <Text style={styles.inputLabel}>COMPUTED MERKLE ROOT</Text>
                <Text style={styles.monoBlockText}>{chainAuditData.computedMerkleRoot || 'N/A'}</Text>

                <Text style={styles.inputLabel}>
                  APPEND-ONLY ADMIN GOVERNANCE LOGS ({chainAuditData.adminLogChainValid ? 'VERIFIED' : 'BROKEN'})
                </Text>
                {(chainAuditData.adminLogs || []).map((log) => (
                  <View key={log.sequenceIndex} style={styles.adminLogEntry}>
                    <Text style={styles.adminLogAction}>
                      #{log.sequenceIndex} • {log.action}
                    </Text>
                    <Text style={styles.adminLogMeta}>
                      By {log.actorName} ({log.actorRole})
                    </Text>
                    <Text style={styles.monoBlockText} numberOfLines={1}>
                      Hash: {log.logHash}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            ) : null}

            <TouchableOpacity
              style={[styles.modalSubmitBtn, { marginTop: 14, flex: 0 }]}
              onPress={() => setChainModalVisible(false)}
            >
              <Text style={styles.modalSubmitText}>Close Audit Inspector</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={grievancesModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '85%' }]}>
            <Text style={styles.modalTitle}>Election Tribunal &amp; Disputes</Text>
            <Text style={styles.auditModalSub}>{activeGrievanceElection?.title}</Text>
            {grievancesLoading ? (
              <ActivityIndicator size="large" color={COLORS.primary} style={{ marginVertical: 20 }} />
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                {grievancesList.length === 0 ? (
                  <Text style={styles.adminNoCandText}>No violation reports filed for this election.</Text>
                ) : (
                  grievancesList.map((g) => (
                    <View key={g._id} style={styles.adminLogEntry}>
                      <Text style={styles.adminLogAction}>
                        {g.category} • [{String(g.status).toUpperCase()}]
                      </Text>
                      <Text style={styles.adminLogMeta}>
                        Filed by {g.reporterName} ({g.reporterRole})
                      </Text>
                      <Text style={{ fontSize: 12.5, color: COLORS.text, marginBottom: 6 }}>
                        {g.description}
                      </Text>
                      {g.status === 'open' || g.status === 'under_review' ? (
                        <>
                          <TextInput
                            style={[styles.modalInput, { marginBottom: 6, height: 38, fontSize: 12 }]}
                            placeholder="Tribunal ruling note..."
                            placeholderTextColor={COLORS.textMuted}
                            value={resolutionNotes[g._id] || ''}
                            onChangeText={(txt) => setResolutionNotes((p) => ({ ...p, [g._id]: txt }))}
                          />
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <TouchableOpacity
                              style={[styles.coApproveBtn, { backgroundColor: COLORS.emeraldDark }]}
                              onPress={() => handleResolveGrievance(g._id, 'resolved')}
                            >
                              <Text style={styles.coApproveBtnText}>Mark Resolved</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.coApproveBtn, { backgroundColor: COLORS.textSecondary }]}
                              onPress={() => handleResolveGrievance(g._id, 'dismissed')}
                            >
                              <Text style={styles.coApproveBtnText}>Dismiss</Text>
                            </TouchableOpacity>
                          </View>
                        </>
                      ) : (
                        <Text style={{ fontSize: 11.5, color: COLORS.emeraldDark, fontWeight: '700' }}>
                          Ruling: {g.resolutionNote || 'Closed'}
                        </Text>
                      )}
                    </View>
                  ))
                )}
              </ScrollView>
            )}
            <TouchableOpacity
              style={[styles.modalSubmitBtn, { marginTop: 12, flex: 0 }]}
              onPress={() => setGrievancesModalVisible(false)}
            >
              <Text style={styles.modalSubmitText}>Close Tribunal Desk</Text>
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
  centerContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  topBarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  adminBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  adminBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#92400E',
    letterSpacing: 0.6,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  logoutBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.rose,
  },
  auditBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  auditHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  auditTitle: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  auditSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    lineHeight: 18,
    marginBottom: 12,
  },
  auditInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  auditInput: {
    flex: 1,
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: COLORS.text,
    fontSize: 14.5,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  auditBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  auditBtnText: {
    color: COLORS.white,
    fontSize: 13.5,
    fontWeight: '700',
  },
  auditResultBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
  },
  auditSuccess: {
    backgroundColor: COLORS.tintEmerald,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  auditFail: {
    backgroundColor: COLORS.tintRose,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
  },
  auditResultTextCol: {
    flex: 1,
  },
  auditResultTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  auditResultDesc: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 1,
  },
  textSuccess: {
    color: COLORS.emerald,
  },
  textDanger: {
    color: COLORS.rose,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 12,
    marginBottom: 18,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  createBtnText: {
    color: COLORS.white,
    fontSize: 15.5,
    fontWeight: '800',
  },
  sectionHeader: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  pinQrGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  showQrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  showQrBtnText: {
    color: COLORS.primary,
    fontSize: 11.5,
    fontWeight: '800',
  },
  pinPill: {
    backgroundColor: COLORS.tintPrimary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  phaseBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#FEF3C7',
  },
  phaseBadgeNomination: {
    backgroundColor: '#FEF3C7',
  },
  phaseBadgeOpen: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
  },
  phaseBadgeClosed: {
    backgroundColor: '#F1F5F9',
  },
  phaseBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  phaseBadgeTextNomination: {
    color: '#D97706',
  },
  phaseBadgeTextOpen: {
    color: '#059669',
  },
  phaseBadgeTextClosed: {
    color: '#64748B',
  },
  pinPillText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  statusToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  closeBtn: {
    backgroundColor: COLORS.rose,
  },
  openBtn: {
    backgroundColor: COLORS.emerald,
  },
  statusToggleText: {
    color: COLORS.white,
    fontSize: 11.5,
    fontWeight: '700',
  },
  electionTitle: {
    color: COLORS.text,
    fontSize: 17.5,
    fontWeight: '800',
    marginBottom: 2,
  },
  positionSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    marginBottom: 12,
  },
  adminCandListWrap: {
    backgroundColor: COLORS.surfaceLight,
    padding: 10,
    borderRadius: 12,
    marginBottom: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  adminCandListLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textSecondary,
    letterSpacing: 0.6,
  },
  adminCandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    padding: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  adminCandAvatarWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  adminCandAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 17,
  },
  adminCandInfoCol: {
    flex: 1,
  },
  adminCandName: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },
  adminCandMeta: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  adminCandStatusPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
  },
  adminCandStatusPillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#059669',
  },
  adminNoCandWrap: {
    backgroundColor: COLORS.surfaceLight,
    padding: 10,
    borderRadius: 10,
    marginBottom: 14,
  },
  adminNoCandText: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    fontStyle: 'italic',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  addCandBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceLight,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  addCandText: {
    color: COLORS.primary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  viewResultsBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: COLORS.primary,
    paddingVertical: 9,
    borderRadius: 8,
  },
  viewResultsText: {
    color: COLORS.white,
    fontSize: 12.5,
    fontWeight: '700',
  },
  certBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: COLORS.tintAmber,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  certBtnText: {
    color: COLORS.amberDark,
    fontSize: 11,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 6,
  },
  modalTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 14,
  },
  inputLabel: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 5,
    marginTop: 8,
  },
  modalInput: {
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: COLORS.text,
    fontSize: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  textArea: {
    height: 64,
    textAlignVertical: 'top',
  },
  modalActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceLight,
    alignItems: 'center',
  },
  modalCancelText: {
    color: COLORS.textSecondary,
    fontWeight: '700',
  },
  modalSubmitBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
  },
  modalSubmitText: {
    color: COLORS.white,
    fontWeight: '700',
  },
  certCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    padding: 22,
    borderWidth: 1.5,
    borderColor: COLORS.amber,
    alignItems: 'center',
    shadowColor: COLORS.amber,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 6,
  },
  certHeader: {
    alignItems: 'center',
    marginBottom: 12,
  },
  certOrg: {
    color: COLORS.amberDark,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginTop: 6,
  },
  certDocTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
    textAlign: 'center',
  },
  certDivider: {
    width: '80%',
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 12,
  },
  certBodyText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    marginBottom: 3,
  },
  certWinnerName: {
    color: COLORS.primary,
    fontSize: 20,
    fontWeight: '900',
    marginBottom: 6,
  },
  certPosition: {
    color: COLORS.amberDark,
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 10,
  },
  certStats: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginBottom: 16,
    fontWeight: '600',
  },
  certFooter: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  certSealBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  certSealText: {
    color: COLORS.emerald,
    fontSize: 10,
    fontWeight: '800',
  },
  certDoneBtn: {
    backgroundColor: COLORS.surfaceLight,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  certDoneText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
  },
  scheduleChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  scheduleChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceLight,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  scheduleChipActive: {
    backgroundColor: COLORS.tintPrimary,
    borderColor: COLORS.primary,
  },
  scheduleChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  scheduleChipTextActive: {
    color: COLORS.primary,
  },
  adminScheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  adminScheduleText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  pendingGovBanner: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pendingGovInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  pendingGovText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#92400E',
    flex: 1,
  },
  coApproveBtn: {
    backgroundColor: '#D97706',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  coApproveBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  chainAuditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#E2E8F0',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  chainAuditBtnText: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '800',
  },
  auditModalSub: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 10,
  },
  chainStatusPill: {
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
  },
  chainStatusOk: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  chainStatusBad: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  chainStatusPillText: {
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  monoBlockText: {
    fontFamily: 'monospace',
    fontSize: 11,
    color: COLORS.text,
    backgroundColor: COLORS.surfaceLight,
    padding: 8,
    borderRadius: 8,
    marginBottom: 10,
  },
  adminLogEntry: {
    backgroundColor: COLORS.surfaceLight,
    borderRadius: 10,
    padding: 9,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  adminLogAction: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
  },
  adminLogMeta: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginBottom: 4,
  },
  datePickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceLight,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 12,
  },
  datePickerTriggerText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  vetActionGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  vetApproveBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: COLORS.emeraldDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vetRejectBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: COLORS.rose,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
