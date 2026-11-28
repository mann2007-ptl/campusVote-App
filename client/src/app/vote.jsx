import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api from '../services/api';
import { COLORS } from '../constants/colors';
import { HoldToVoteButton } from '../components/HoldToVoteButton';
import { BiometricScanModal } from '../components/BiometricScanModal';
import { useAuth } from '../context/AuthContext';

export default function VoteScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { electionId, candidateId, candidateName, candidatePhoto, position } =
    useLocalSearchParams();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [scanVisible, setScanVisible] = useState(false);

  const handleCastVote = async (bioData) => {
    if (user?.role === 'candidate') {
      Alert.alert(
        'Voting Prohibited',
        'Nominated election candidates cannot cast a ballot. Only registered student voters are authorized to vote.'
      );
      return;
    }

    setLoading(true);
    setError('');

    const verifiedBiometricHash = bioData?.faceBiometricHash || user?.faceBiometricHash;

    try {
      const res = await api.post(`/elections/${electionId}/vote`, {
        candidateId,
        verifiedBiometricHash,
      });

      if (res.data?.success) {
        const receiptCode = res.data.receiptCode;
        router.replace({
          pathname: '/receipt',
          params: {
            receiptCode,
            electionId,
            candidateName,
          },
        });
      } else {
        setError(res.data?.message || 'Failed to submit vote.');
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Vote failed.';
      setError(msg);
      if (msg.toLowerCase().includes('already voted')) {
        Alert.alert(
          'Duplicate Vote Blocked',
          'You have already cast your official ballot in this election. Each voter is allowed only one vote per election.',
          [
            {
              text: 'View Results',
              onPress: () =>
                router.replace({ pathname: '/results', params: { id: electionId } }),
            },
          ]
        );
      } else if (msg.toLowerCase().includes('biometric') || msg.toLowerCase().includes('impersonation')) {
        Alert.alert(
          'Biometric Verification Mismatch',
          msg,
          [{ text: 'Try Again', style: 'default' }]
        );
      } else if (err.response?.status === 403) {
        Alert.alert(
          'Authorization Notice',
          msg,
          [{ text: 'OK', style: 'cancel' }]
        );
      } else {
        Alert.alert('Ballot Submission Error', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.pillBadge}>
          <Ionicons name="checkbox-outline" size={14} color={COLORS.primary} />
          <Text style={styles.pillBadgeText}>Official Ballot Confirmation</Text>
        </View>

        <Image
          source={{
            uri:
              candidatePhoto ||
              'https://images.unsplash.com/photo-1534528741775-53994a69daeb',
          }}
          style={styles.avatar}
        />

        <Text style={styles.candidateName}>{candidateName}</Text>
        <Text style={styles.positionText}>Candidate for {position}</Text>

        <View style={styles.privacyNote}>
          <Ionicons name="shield-checkmark" size={18} color={COLORS.emerald} />
          <Text style={styles.privacyNoteText}>
            Zero-Knowledge Secret Ballot: Your choice is permanently decoupled from your student roll number and personal identity.
          </Text>
        </View>
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle" size={17} color={COLORS.rose} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <View style={styles.actionArea}>
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Sealing Ballot on Ledger...</Text>
          </View>
        ) : (
          <HoldToVoteButton onComplete={() => setScanVisible(true)} disabled={loading} />
        )}
      </View>

      <BiometricScanModal
        visible={scanVisible}
        onClose={() => setScanVisible(false)}
        onSuccess={(bioData) => {
          setScanVisible(false);
          handleCastVote(bioData);
        }}
        voterName={user?.name}
        expectedHash={user?.faceBiometricHash}
        studentSeed={user?.studentId}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: 20,
    justifyContent: 'space-between',
    paddingVertical: 24,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  pillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.tintPrimary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 16,
  },
  pillBadgeText: {
    color: COLORS.primary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: COLORS.border,
    marginBottom: 12,
    backgroundColor: COLORS.surfaceLight,
  },
  candidateName: {
    color: COLORS.text,
    fontSize: 23,
    fontWeight: '900',
    marginBottom: 2,
    textAlign: 'center',
  },
  positionText: {
    color: COLORS.textSecondary,
    fontSize: 14.5,
    marginBottom: 16,
    fontWeight: '600',
  },
  privacyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surfaceLight,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  privacyNoteText: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    lineHeight: 19,
    flex: 1,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.tintRose,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
  },
  errorText: {
    color: COLORS.rose,
    fontSize: 13.5,
    fontWeight: '600',
    flex: 1,
  },
  actionArea: {
    alignItems: 'center',
  },
  loadingBox: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  loadingText: {
    color: COLORS.primary,
    fontSize: 14.5,
    fontWeight: '800',
    marginTop: 10,
  },
});
