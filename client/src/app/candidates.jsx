import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Dimensions,
  Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Haptics from '../utils/haptics';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../constants/colors';
import { CandidateCard } from '../components/CandidateCard';
import { ManifestoModal } from '../components/ManifestoModal';

const { width } = Dimensions.get('window');

export default function CandidatesScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const { user } = useAuth();

  const [election, setElection] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [manifestoCandidate, setManifestoCandidate] = useState(null);

  useEffect(() => {
    fetchElectionData();
  }, [id]);

  const fetchElectionData = async () => {
    try {
      const res = await api.get(`/elections/${id}`);
      if (res.data?.success) {
        setElection(res.data.election);
        setCandidates(res.data.candidates || []);
        if (res.data.hasVoted) {
          router.replace({ pathname: '/results', params: { id } });
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (candidate) => {
    setSelectedCandidate(candidate);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleProceed = () => {
    if (!selectedCandidate) return;
    if (user?.role === 'candidate' || user?.role === 'observer') {
      Alert.alert(
        'Ballot Casting Restricted',
        'Candidates and Independent Observers cannot cast voter ballots. Only certified student voters may vote.'
      );
      return;
    }
    if (election?.status !== 'open') {
      Alert.alert(
        'Voting Not Open',
        'This election is currently in Candidate Nomination Phase. Ballots can only be cast once the Election Commission opens voting.'
      );
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({
      pathname: '/vote',
      params: {
        electionId: id,
        candidateId: selectedCandidate._id,
        candidateName: selectedCandidate.name,
        candidatePhoto: selectedCandidate.photoUrl,
        position: election?.position || 'Representative',
      },
    });
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading candidates...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerSection}>
        <View style={styles.headerTopRow}>
          <View style={styles.positionBadge}>
            <Text style={styles.positionText}>{election?.position || 'Candidate Roster'}</Text>
          </View>
          <View style={[styles.electionPhaseTag, election?.status === 'nomination' ? styles.tagNomination : styles.tagOpen]}>
            <Ionicons name={election?.status === 'nomination' ? 'time-outline' : 'radio'} size={12} color={election?.status === 'nomination' ? '#D97706' : '#059669'} />
            <Text style={[styles.electionPhaseTagText, election?.status === 'nomination' ? styles.tagTextNomination : styles.tagTextOpen]}>
              {election?.status === 'nomination' ? 'NOMINATION STAGE' : 'VOTING LIVE'}
            </Text>
          </View>
        </View>
        <Text style={styles.electionTitle}>{election?.title}</Text>
        <Text style={styles.swipeHint}>Swipe horizontally to review registered candidates</Text>
      </View>

      <FlatList
        data={candidates}
        keyExtractor={(item) => item._id}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        snapToInterval={width * 0.82 + 20}
        decelerationRate="fast"
        renderItem={({ item }) => (
          <CandidateCard
            candidate={item}
            isSelected={selectedCandidate?._id === item._id}
            onSelect={() => handleSelect(item)}
            onOpenManifesto={() => setManifestoCandidate(item)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="people-outline" size={42} color={COLORS.textMuted} />
            <Text style={styles.emptyText}>No candidates registered yet for this election.</Text>
          </View>
        }
      />

      <View style={styles.bottomBar}>
        {election?.status === 'nomination' ? (
          <View style={styles.nominationWarningBar}>
            <Ionicons name="time-outline" size={17} color="#D97706" />
            <Text style={styles.nominationWarningText}>
              Nomination Phase Active • Voting opens when Commission starts election
            </Text>
          </View>
        ) : user?.role === 'candidate' || user?.role === 'observer' ? (
          <View style={styles.candidateNoticeWrap}>
            <Ionicons name="information-circle" size={17} color="#047857" />
            <Text style={styles.candidateNoticeText}>
              {user?.role === 'observer'
                ? 'Observer Audit View • Observers inspect roster without voting'
                : 'Candidate Roster View • Candidates cannot cast votes'}
            </Text>
          </View>
        ) : selectedCandidate ? (
          <TouchableOpacity
            style={styles.proceedBtn}
            onPress={handleProceed}
            activeOpacity={0.85}
          >
            <Text style={styles.proceedBtnText}>
              Vote for {selectedCandidate.name}
            </Text>
            <Ionicons name="arrow-forward" size={17} color={COLORS.white} />
          </TouchableOpacity>
        ) : (
          <View style={styles.disabledBtn}>
            <Text style={styles.disabledBtnText}>Select a Candidate Above</Text>
          </View>
        )}
      </View>

      <ManifestoModal
        visible={!!manifestoCandidate}
        candidate={manifestoCandidate}
        onClose={() => setManifestoCandidate(null)}
      />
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
  loadingText: {
    color: COLORS.textMuted,
    fontSize: 13,
    marginTop: 10,
  },
  headerSection: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 6,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  positionBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.tintPrimary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  electionPhaseTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  tagNomination: {
    backgroundColor: '#FEF3C7',
  },
  tagOpen: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
  },
  electionPhaseTagText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  tagTextNomination: {
    color: '#D97706',
  },
  tagTextOpen: {
    color: '#059669',
  },
  nominationWarningBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  nominationWarningText: {
    color: '#92400E',
    fontSize: 12.5,
    fontWeight: '800',
  },
  positionText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  electionTitle: {
    color: COLORS.text,
    fontSize: 21,
    fontWeight: '900',
    marginBottom: 4,
  },
  swipeHint: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
  },
  listContent: {
    paddingVertical: 16,
    paddingHorizontal: (width - width * 0.82 - 20) / 2,
    alignItems: 'center',
  },
  emptyContainer: {
    width: width - 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 13.5,
    marginTop: 10,
  },
  bottomBar: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  proceedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 12,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  proceedBtnText: {
    color: COLORS.white,
    fontSize: 15.5,
    fontWeight: '800',
  },
  disabledBtn: {
    backgroundColor: COLORS.surfaceLight,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  disabledBtnText: {
    color: COLORS.textMuted,
    fontSize: 14.5,
    fontWeight: '700',
  },
  candidateNoticeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#10B981',
  },
  candidateNoticeText: {
    color: '#047857',
    fontSize: 13,
    fontWeight: '800',
  },
});
