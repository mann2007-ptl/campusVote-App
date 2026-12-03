import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  ActivityIndicator,
  Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { apiV2, anonApiV2 } from '../services/api';
import { COLORS } from '../constants/colors';
import { HoldToVoteButton } from '../components/HoldToVoteButton';
import { BiometricScanModal } from '../components/BiometricScanModal';
import { useAuth } from '../context/AuthContext';
import { createBlindedVotePayload, unblindVoteSignature } from '../utils/blindCrypto';
import { enrollDevicePasskey, getStoredDevicePasskeyInfo, signWithEnrolledDeviceKey } from '../utils/devicePasskey';

export default function VoteScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { electionId, candidateId, candidateName, candidatePhoto, position } =
    useLocalSearchParams();

  const [loading, setLoading] = useState(false);
  const [phaseLabel, setPhaseLabel] = useState('Blinding Ballot Token...');
  const [error, setError] = useState('');
  const [scanVisible, setScanVisible] = useState(false);
  const [localFaceHash, setLocalFaceHash] = useState(null);

  useEffect(() => {
    AsyncStorage.getItem('enrolled_face_hash').then((h) => {
      if (h) setLocalFaceHash(h);
    });
  }, []);

  const ensureLocalKeyBound = async () => {
    const info = await getStoredDevicePasskeyInfo();
    if (info.hasPrivateKey && info.devicePublicKey) {
      return info;
    }
    const bundle = await enrollDevicePasskey();
    try {
      await apiV2.post('/auth/enroll-device-key', {
        devicePublicKey: bundle.devicePublicKey,
        deviceAttestationLevel: bundle.deviceAttestationLevel,
        dpdpConsentGiven: true,
        purgeLegacyBiometric: true,
      });
    } catch {}
    return bundle;
  };

  const handleCastVote = async () => {
    if (user?.role === 'candidate') {
      Alert.alert(
        'Voting Prohibited',
        'Nominated election candidates cannot cast a ballot. Only registered student voters are authorized to vote.'
      );
      return;
    }

    setLoading(true);
    setError('');
    setPhaseLabel('Fetching Election RSA-2048 Public Key...');

    try {
      await ensureLocalKeyBound();

      const [cryptoRes, blindNonceRes] = await Promise.all([
        apiV2.get(`/elections/${electionId}/crypto-params`),
        apiV2.get(`/elections/${electionId}/blind-nonce`),
      ]);

      const { nHex, eHex } = cryptoRes.data.blindRsaPublic;
      const blindNonce = blindNonceRes.data.nonce;

      setPhaseLabel('Blinding Voting Token Locally...');
      const { tokenMessage, blindedMessageHex, rHex } = await createBlindedVotePayload(eHex, nHex);

      setPhaseLabel('Signing Assertion with Device Keystore...');
      const challengePayload = `${blindNonce}:${electionId}:${blindedMessageHex}`;
      const deviceSignature = await signWithEnrolledDeviceKey(challengePayload);

      setPhaseLabel('Obtaining Blind Signature from Authority...');
      const signRes = await apiV2.post(`/elections/${electionId}/blind-sign`, {
        blindedMessageHex,
        nonce: blindNonce,
        deviceSignature,
      });

      const { blindSignatureHex, attestationLevel } = signRes.data;

      setPhaseLabel('Unblinding Token & Randomizing Cast Window...');
      const unblindedSignatureHex = unblindVoteSignature(blindSignatureHex, rHex, nHex);
      const jitterMs = 800 + Math.floor(Math.random() * 1400);
      await new Promise((resolve) => setTimeout(resolve, jitterMs));

      const castNonceRes = await anonApiV2.get(`/elections/${electionId}/cast-nonce`);
      const castNonce = castNonceRes.data.castNonce;

      setPhaseLabel('Sealing Unlinkable Ballot on Hash-Chained Ledger...');
      const castRes = await anonApiV2.post(`/elections/${electionId}/anonymous-cast`, {
        candidateId,
        tokenMessage,
        unblindedSignatureHex,
        castNonce,
      });

      if (castRes.data?.success) {
        router.replace({
          pathname: '/receipt',
          params: {
            receiptCode: castRes.data.receiptCode,
            inclusionReceiptHash: castRes.data.inclusionReceiptHash,
            sequenceIndex: String(castRes.data.sequenceIndex || (castRes.data.queuedInMixBatch ? 'QUEUED' : 1)),
            blockHash: castRes.data.ballotHash || (castRes.data.queuedInMixBatch ? 'MIX-POOL-PENDING' : ''),
            merkleRoot: castRes.data.merkleRoot || '',
            attestationLevel: attestationLevel || 'software-fallback',
            electionId,
          },
        });
      } else {
        setError(castRes.data?.message || 'Failed to submit vote.');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Vote failed.';
      setError(msg);
      if (msg.toLowerCase().includes('already') || msg.toLowerCase().includes('duplicate')) {
        Alert.alert(
          'Duplicate Vote Blocked',
          'You have already obtained and redeemed your one-time voting token in this election.',
          [
            {
              text: 'View Results',
              onPress: () => router.replace({ pathname: '/results', params: { id: electionId } }),
            },
          ]
        );
      } else if (msg.toLowerCase().includes('replay')) {
        Alert.alert('Replay Attack Blocked', msg);
      } else if (err.response?.status === 403 || err.response?.status === 409) {
        Alert.alert('Cryptographic Security Notice', msg);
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
          <Ionicons name="shield-checkmark-outline" size={14} color={COLORS.primary} />
          <Text style={styles.pillBadgeText}>Chaum Blind-Signed Ballot Confirmation</Text>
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
          <Ionicons name="lock-closed" size={18} color={COLORS.emerald} />
          <Text style={styles.privacyNoteText}>
            Irreversible Secret Ballot Warning: Hold below and pass 3D Face ID to seal this choice via an unlinkable Chaum RSA-2048 blind token. Your vote cannot be changed once submitted.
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
            <Text style={styles.loadingText}>{phaseLabel}</Text>
          </View>
        ) : (
          <HoldToVoteButton onComplete={() => setScanVisible(true)} disabled={loading} />
        )}
      </View>

      <BiometricScanModal
        visible={scanVisible}
        onClose={() => setScanVisible(false)}
        onSuccess={() => {
          setScanVisible(false);
          handleCastVote();
        }}
        voterName={user?.name}
        expectedHash={localFaceHash}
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
    fontSize: 12,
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
    fontSize: 13,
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
    fontSize: 14,
    fontWeight: '800',
    marginTop: 10,
    textAlign: 'center',
  },
});
